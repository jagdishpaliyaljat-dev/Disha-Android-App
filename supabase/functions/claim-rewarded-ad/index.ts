import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit, type RateLimitEntry } from "../_shared/rateLimit.ts";

/**
 * Server-authoritative rewarded ad claim endpoint.
 * Replaces direct client calls to credit_coin_wallet_reward and
 * grant_daily_feature_bonus so clients can never forge reward amounts,
 * daily caps, or colliding transaction ref_ids.
 */
const DEFAULT_ORIGIN = Deno.env.get("APP_URL") || "https://app.dishapyq.online";
const ALLOWED_ORIGINS = [
  DEFAULT_ORIGIN,
  "https://app.dishapyq.online",
  "https://dishapyq.online",
  "https://www.dishapyq.online",
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
];

const memoryHits = new Map<string, RateLimitEntry>();
const ALLOWED_REWARD_TYPES = new Set(["video_notes_coins", "ai_doubts"]);

function corsHeaders(origin: string | null): Record<string, string> {
  const allowOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(payload: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405, cors);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceKey) {
      return json({ success: false, error: "Server not configured" }, 500, cors);
    }

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return json({ success: false, error: "Authentication required" }, 401, cors);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    const user = userRes?.user;
    if (userErr || !user || user.is_anonymous) {
      return json({ success: false, error: "Authentication required" }, 401, cors);
    }

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const rewardType = String(body.rewardType || "").trim();
    const claimToken = typeof body.token === "string"
      ? body.token.trim().slice(0, 100)
      : `claim_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const adUnit = typeof body.adUnit === "string" ? body.adUnit.trim().slice(0, 160) : "";

    if (!ALLOWED_REWARD_TYPES.has(rewardType)) {
      return json({ success: false, error: "Unsupported reward type" }, 400, cors);
    }

    // Distributed burst guard: max 6 claims per minute per user
    const rl = await checkDistributedRateLimit(admin, {
      key: `fn:claim-rewarded-ad:${user.id}:${rewardType}`,
      limit: 6,
      windowMs: 60_000,
      fallbackMap: memoryHits,
    });
    if (!rl.allowed) {
      return json({ success: false, error: "Too many reward requests. Please wait a moment." }, 429, cors);
    }

    // Enforce admin kill switches from authoritative app_settings
    const { data: cfgRow } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "admob_config")
      .maybeSingle();
    const cfg = (cfgRow?.value || {}) as Record<string, any>;

    if (
      cfg.emergencyKillSwitch === true ||
      cfg.enabled === false ||
      cfg.formats?.rewarded?.enabled === false ||
      cfg.rewarded?.enabled === false
    ) {
      return json({ success: false, error: "Rewarded ads are currently paused by admin" }, 403, cors);
    }

    if (rewardType === "video_notes_coins") {
      if (
        cfg.screenPlacements?.ai_video_notes?.enabled === false ||
        cfg.videoNotesCoins?.rewardedEnabled === false
      ) {
        return json({ success: false, error: "Video Notes rewarded ads are currently paused" }, 403, cors);
      }

      const { data, error } = await admin.rpc("service_credit_coin_wallet_reward", {
        p_user_id: user.id,
        p_token: claimToken,
        p_ad_unit: adUnit || null,
      });
      if (error) {
        console.error("[claim-rewarded-ad] coin credit error:", error.message);
        return json({ success: false, error: "Failed to credit coin reward" }, 500, cors);
      }
      const status = data?.success ? 200 : data?.cooldown ? 429 : 400;
      return json(data || { success: false, error: "Reward claim failed" }, status, cors);
    }

    // ai_doubts -> server-authoritative bonus daily quota for ai_tutor
    const { data, error } = await admin.rpc("service_grant_daily_feature_bonus", {
      p_user_id: user.id,
      p_feature_key: "ai_tutor",
      p_amount: null,
      p_idempotency_key: claimToken,
    });
    if (error) {
      console.error("[claim-rewarded-ad] bonus grant error:", error.message);
      return json({ success: false, error: "Failed to grant AI doubt bonus" }, 500, cors);
    }
    const status = data?.ok ? 200 : data?.reason === "cooldown_active" ? 429 : 400;
    return json(
      {
        success: Boolean(data?.ok),
        ...(typeof data === "object" && data ? data : {}),
      },
      status,
      cors
    );
  } catch (err) {
    console.error("[claim-rewarded-ad] unhandled error:", err instanceof Error ? err.message : String(err));
    return json({ success: false, error: "Internal server error" }, 500, cors);
  }
});
