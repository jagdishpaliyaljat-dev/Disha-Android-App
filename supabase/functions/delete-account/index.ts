import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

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



// Per-instance IP rate limit (E2E audit P1-3). In-memory map resets on cold
// start — a defence-in-depth throttle against order/push spam, not a
// distributed quota. Sibling of the admin-crm-config pattern.
const rateLimitHits = new Map<string, { start: number; count: number }>();
function isRateLimitedIp(req: Request, limitPerMinute: number): boolean {
  const ip =
    (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()) ||
    req.headers.get("cf-connecting-ip") ||
    "unknown";
  const now = Date.now();
  const entry = rateLimitHits.get(ip);
  if (!entry || now - entry.start > 60_000) {
    rateLimitHits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > limitPerMinute;
}
Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (isRateLimitedIp(req, 5)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Server configuration missing" }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return json({ error: "Missing authorization token" }, 401);
  }

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  if (body.confirm !== "DELETE") {
    return json({ error: "Explicit confirmation required" }, 400);
  }

  const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser(token);
  if (userErr || !userData?.user?.id) {
    return json({ error: "Invalid or expired session" }, 401);
  }

  const userId = userData.user.id;
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Best-effort cancellation of any active Cashfree AutoPay subscriptions before deleting account
  try {
    const cashfreeAppId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
    const cashfreeSecret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    let cashfreeEnv = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();
    const { data: gwCfgRow } = await adminClient
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();
    const dbEnv = String(gwCfgRow?.value?.cashfree?.environment || "").toUpperCase();
    if (dbEnv === "SANDBOX" || dbEnv === "TEST" || dbEnv === "PRODUCTION") {
      cashfreeEnv = dbEnv;
    }
    const cfBaseUrl = cashfreeEnv === "SANDBOX" || cashfreeEnv === "TEST"
      ? "https://sandbox.cashfree.com/pg"
      : "https://api.cashfree.com/pg";

    if (cashfreeAppId && cashfreeSecret) {
      const { data: activeSubs } = await adminClient
        .from("cashfree_subscriptions")
        .select("subscription_id")
        .eq("user_id", userId)
        .in("status", ["ACTIVE", "BANK_APPROVAL_PENDING", "INITIALIZED"]);

      for (const sub of activeSubs || []) {
        if (!sub?.subscription_id) continue;
        try {
          await fetch(`${cfBaseUrl}/subscriptions/${encodeURIComponent(sub.subscription_id)}/manage`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-version": "2026-01-01",
              "x-client-id": cashfreeAppId,
              "x-client-secret": cashfreeSecret,
            },
            body: JSON.stringify({ subscription_id: sub.subscription_id, action: "CANCEL" }),
            signal: AbortSignal.timeout(10_000),
          });
        } catch (cfCancelErr) {
          console.warn("[delete-account] Cashfree subscription cancel warning:", cfCancelErr);
        }
      }
    }
  } catch (subLookupErr) {
    console.warn("[delete-account] Subscription cleanup warning:", subLookupErr);
  }

  // Best-effort cleanup of user-owned tables before deleting the auth record
  const cleanupTargets: Array<{ table: string; column: string }> = [
    { table: "user_direct_notifications", column: "user_id" },
    { table: "push_subscriptions", column: "user_id" },
    { table: "user_progress", column: "user_id" },
    { table: "profiles", column: "id" },
  ];

  for (const target of cleanupTargets) {
    try {
      await adminClient.from(target.table).delete().eq(target.column, userId);
    } catch {
      // Ignore optional/non-existent tables so auth deletion still proceeds
    }
  }

  const { error: deleteErr } = await adminClient.auth.admin.deleteUser(userId);
  if (deleteErr) {
    console.error("[delete-account] deleteUser failed:", deleteErr.message);
    return json({ error: "Failed to delete auth account. Please try again or contact support." }, 500);
  }

  return json({ success: true, deletedUserId: userId });
});
