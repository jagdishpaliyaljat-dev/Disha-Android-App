import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit, getClientIp, type RateLimitEntry } from "../_shared/rateLimit.ts";
import { buildCorsHeaders, jsonResponse } from "../_shared/http.ts";

const PHONE_AUTH_DOMAIN = "phone.disha.app";
const MOBILE_PATTERN = /^(?:\+?91|0)?([6-9]\d{9})$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_ATTEMPTS = 8;
const rateBuckets = new Map<string, RateLimitEntry>();

function normalizeIndianMobile(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const compact = raw.trim().replace(/[\s()-]/g, "");
  const match = compact.match(MOBILE_PATTERN);
  return match ? match[1] : null;
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors);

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

  const clientIp = getClientIp(req);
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

  // Prevent account enumeration: return a uniform 401 response for email checks
  // rather than distinguishing ACCOUNT_NOT_FOUND from INVALID_PASSWORD.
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

    return json({ error: "Invalid login credentials", code: "INVALID_CREDENTIALS" }, 401);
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

  // Resolve candidate auth emails for this phone number without exposing PII or account existence on failure
  const candidateEmails: string[] = [];

  const { data: profileRow } = await adminClient
    .from("profiles")
    .select("id, email")
    .eq("phone", normalizedPhone)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (profileRow?.id) {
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
      // Try next candidate or return uniform credentials error
    }
  }

  return json({ error: "Invalid login credentials", code: "INVALID_CREDENTIALS" }, 401);
});
