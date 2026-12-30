import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit } from "../_shared/rateLimit.ts";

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
  const allowed = [DEFAULT_ORIGIN, "https://app.dishapyq.online", "https://dishapyq.online", "https://www.dishapyq.online", "https://localhost", "http://localhost", "capacitor://localhost"];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

const KNOWN_FEATURE_KEYS = new Set([
  "pyq_practice",
  "mcq_practice",
  "topic_tests",
  "chapter_tests",
  "subject_tests",
  "mock_tests",
  "full_length_tests",
  "mistake_bank",
  "bookmarks",
  "revision_tracker",
  "test_history",
  "performance_analytics",
  "leaderboard",
  "live_battle",
  "custom_test",
  "omr_scanner",
  "pyq_solutions",
  "state_merit_rank",
  "pdf_export",
  "ad_free",
  "ai_tutor",
  "daily_challenge",
  "combined_practice_test",
]);



// Distributed IP rate limit backed by Postgres check_rate_limit RPC
// with safe in-memory fallback on transient DB errors.
const rateLimitHits = new Map<string, { start: number; count: number }>();
async function isRateLimitedIp(req: Request, limitPerMinute: number): Promise<boolean> {
  const ip =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()) ||
    "unknown";
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const admin = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  const res = await checkDistributedRateLimit(admin, {
    key: `fn:entitlement-guard:ip:${ip}`,
    limit: limitPerMinute,
    windowMs: 60_000,
    fallbackMap: rateLimitHits,
  });
  return !res.allowed;
}
Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (await isRateLimitedIp(req, 180)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }
  if (req.method !== "POST") return json({ allowed: false, error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!token || token === supabaseAnonKey) {
      return json({ allowed: false, error: "Authentication required" }, 401);
    }

    // Create caller-scoped client (RLS & auth.uid() derived strictly from signed JWT)
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    const { data: { user }, error: authErr } = await callerClient.auth.getUser(token);
    if (authErr || !user) {
      return json({ allowed: false, error: "Session expired" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    if (action === "get_entitlements") {
      const { data, error } = await callerClient.rpc("get_my_entitlement_snapshot");
      if (error) {
        console.error("[entitlement-guard] get_my_entitlement_snapshot error:", error.message);
        return json({ allowed: false, error: "Could not load entitlements" }, 500);
      }
      return json({ success: true, snapshot: data });
    }

    if (action === "check_access") {
      const featureKey = String(body?.featureKey || "").trim();
      if (!/^[a-z0-9_]{2,64}$/.test(featureKey)) {
        return json({ allowed: false, reason: "unknown_feature_denied", upgrade_required: true }, 403);
      }
      const { data, error } = await callerClient.rpc("check_feature_access", {
        p_feature_key: featureKey,
      });
      if (error) {
        console.error("[entitlement-guard] check_feature_access error:", error.message);
        return json({ allowed: false, error: "Entitlement verification failed" }, 500);
      }
      return json(data, (data as any)?.allowed ? 200 : 403);
    }

    if (action === "authorize_and_consume") {
      const featureKey = String(body?.featureKey || "").trim();
      const rawAmount = body?.amount !== undefined && body?.amount !== null ? Number(body.amount) : 1;
      if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || rawAmount < 1 || rawAmount > 500) {
        return json({ allowed: false, error: "Invalid consumption amount" }, 400);
      }
      const amount = rawAmount;
      const idempotencyKey = body?.idempotencyKey ? String(body.idempotencyKey).slice(0, 120) : null;

      if (!/^[a-z0-9_]{2,64}$/.test(featureKey)) {
        return json({ allowed: false, reason: "unknown_feature_denied", upgrade_required: true }, 403);
      }

      const { data, error } = await callerClient.rpc("consume_feature_quota", {
        p_feature_key: featureKey,
        p_amount: amount,
        p_idempotency_key: idempotencyKey,
      });
      if (error) {
        console.error("[entitlement-guard] consume_feature_quota error:", error.message);
        return json({ allowed: false, error: "Quota consumption failed" }, 500);
      }
      return json(data, (data as any)?.allowed ? 200 : 403);
    }

    if (action === "toggle_bookmark") {
      const questionId = String(body?.questionId || "").trim();
      const bookmarked = Boolean(body?.bookmarked);
      if (!questionId) return json({ allowed: false, error: "questionId is required" }, 400);

      if (!bookmarked) {
        const { error } = await callerClient
          .from("bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("question_id", questionId);
        if (error) {
          console.error("[entitlement-guard] bookmark delete error:", error.message);
          return json({ allowed: false, error: "Could not remove bookmark" }, 500);
        }
        return json({ allowed: true, bookmarked: false });
      }

      const { error } = await callerClient
        .from("bookmarks")
        .upsert({ user_id: user.id, question_id: questionId }, { onConflict: "user_id,question_id" });

      if (error) {
        const msg = error.message || "Bookmark denied";
        return json(
          {
            allowed: false,
            reason: msg.includes("BOOKMARK_CAP_REACHED") ? "bookmark_limit_exceeded" : "bookmark_denied",
            upgrade_required: true,
            message: msg.includes("BOOKMARK_CAP_REACHED") ? "Bookmark limit reached for Free Plan." : "Bookmark denied",
          },
          403
        );
      }
      return json({ allowed: true, bookmarked: true });
    }

    if (action === "fetch_filtered_history") {
      const { data, error } = await callerClient.rpc("get_student_test_history_filtered");
      if (error) {
        console.error("[entitlement-guard] fetch_filtered_history error:", error.message);
        return json({ allowed: false, error: "Could not load filtered history" }, 500);
      }
      return json(data, (data as any)?.allowed ? 200 : 403);
    }

    return json({ allowed: false, error: `Unknown action: ${action}` }, 400);
  } catch (err: any) {
    console.error("[entitlement-guard] Error:", err?.message || err);
    return json({ allowed: false, error: "Internal server error" }, 500);
  }
});
