import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit, type RateLimitEntry } from "../_shared/rateLimit.ts";

const PHONE_AUTH_DOMAIN = "phone.disha.app";
const MOBILE_PATTERN = /^(?:\+?91|0)?([6-9]\d{9})$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_ATTEMPTS = 10;
const rateBuckets = new Map<string, RateLimitEntry>();

function normalizeIndianMobile(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const compact = raw.trim().replace(/[\s()-]/g, "");
  const match = compact.match(MOBILE_PATTERN);
  return match ? match[1] : null;
}

const DEFAULT_ORIGIN = (() => {
  const raw = Deno.env.get("APP_URL") || Deno.env.get("SITE_URL") || "";
  try {
    if (raw) {
      const u = new URL(raw.includes("://") ? raw : `https://${raw}`);
      if (u.protocol === "https:") return u.origin;
    }
  } catch {}
  return "https://dishapyq.online";
})();

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [
    DEFAULT_ORIGIN,
    "https://dishapyq.online",
    "https://www.dishapyq.online",
    "https://app.dishapyq.online",
    "https://localhost",
    "http://localhost",
    "http://localhost:5173",
    "http://localhost:3000",
    "capacitor://localhost",
  ];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return json({ error: "Server configuration missing" }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const clientIp = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const ipLimit = await checkDistributedRateLimit(adminClient, {
    key: `fn:phone-email-login:ip:${clientIp}`,
    limit: RATE_MAX_ATTEMPTS,
    windowMs: RATE_WINDOW_MS,
    fallbackMap: rateBuckets,
  });
  if (!ipLimit.allowed) {
    return json({ error: "Too many login attempts. Please wait a minute and try again." }, 429);
  }

  let body: { phone?: string; email?: string; password?: string } = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid request payload" }, 400);
  }

  const normalizedPhone = normalizeIndianMobile(body.phone);
  const rawEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const normalizedEmail = !normalizedPhone && EMAIL_PATTERN.test(rawEmail) ? rawEmail : null;
  const password = typeof body.password === "string" ? body.password : "";

  if ((!normalizedPhone && !normalizedEmail) || password.length < 6) {
    return json({ error: "Valid email or 10-digit mobile number and password are required." }, 400);
  }

  if (normalizedEmail) {
    const emailLimit = await checkDistributedRateLimit(adminClient, {
      key: `fn:phone-email-login:email:${normalizedEmail}`,
      limit: RATE_MAX_ATTEMPTS,
      windowMs: RATE_WINDOW_MS,
      fallbackMap: rateBuckets,
    });
    if (!emailLimit.allowed) {
      return json({ error: "Too many login attempts for this email. Please wait a minute." }, 429);
    }

    const { data: emailProfile, error: emailLookupError } = await adminClient
      .from("profiles")
      .select("id")
      .ilike("email", escapeLike(normalizedEmail))
      .limit(1)
      .maybeSingle();

    if (emailLookupError) {
      return json({ error: "Invalid login credentials" }, 401);
    }

    if (!emailProfile?.id) {
      return json(
        { error: "Account not found. Please create an account.", code: "ACCOUNT_NOT_FOUND" },
        404
      );
    }

    return json(
      { error: "Incorrect password. Please try again.", code: "INVALID_PASSWORD" },
      401
    );
  }

  const phoneLimit = await checkDistributedRateLimit(adminClient, {
    key: `fn:phone-email-login:phone:${normalizedPhone}`,
    limit: RATE_MAX_ATTEMPTS,
    windowMs: RATE_WINDOW_MS,
    fallbackMap: rateBuckets,
  });
  if (!phoneLimit.allowed) {
    return json({ error: "Too many login attempts for this mobile number. Please wait a minute." }, 429);
  }

  // Resolve candidate auth emails for this phone number without exposing PII on failure
  const candidateEmails: string[] = [];
  let accountExists = false;
  let lookupFailed = false;

  const { data: profileRow, error: phoneLookupError } = await adminClient
    .from("profiles")
    .select("id, email")
    .eq("phone", normalizedPhone)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (phoneLookupError) {
    lookupFailed = true;
  } else if (profileRow?.id) {
    accountExists = true;
    const { data: authUserData } = await adminClient.auth.admin.getUserById(profileRow.id);
    if (authUserData?.user?.email) {
      candidateEmails.push(authUserData.user.email);
    }
  }
  if (
    profileRow?.email &&
    typeof profileRow.email === "string" &&
    profileRow.email.includes("@") &&
    !candidateEmails.includes(profileRow.email.trim())
  ) {
    candidateEmails.push(profileRow.email.trim());
  }

  const syntheticEmail = `${normalizedPhone}@${PHONE_AUTH_DOMAIN}`;
  if (!accountExists) {
    const { data: syntheticProfile, error: syntheticLookupError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", syntheticEmail)
      .limit(1)
      .maybeSingle();
    if (syntheticLookupError) {
      lookupFailed = true;
    } else if (syntheticProfile?.id) {
      accountExists = true;
    }
  }

  if (!candidateEmails.includes(syntheticEmail)) {
    candidateEmails.push(syntheticEmail);
  }

  for (const email of candidateEmails) {
    try {
      const tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey,
        },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(8000),
      });

      if (tokenRes.ok) {
        const sessionData = await tokenRes.json();
        if (sessionData?.access_token && sessionData?.refresh_token) {
          return json({
            session: {
              access_token: sessionData.access_token,
              refresh_token: sessionData.refresh_token,
              expires_in: sessionData.expires_in,
              token_type: sessionData.token_type,
              user: sessionData.user,
            },
          });
        }
      }
    } catch {
      // Try next candidate or return credentials error
    }
  }

  if (lookupFailed) {
    return json({ error: "Invalid login credentials" }, 401);
  }

  if (!accountExists) {
    return json(
      { error: "Account not found. Please create an account.", code: "ACCOUNT_NOT_FOUND" },
      404
    );
  }

  return json(
    { error: "Incorrect password. Please try again.", code: "INVALID_PASSWORD" },
    401
  );
});
