import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit, type RateLimitEntry } from "../_shared/rateLimit.ts";
import { buildCorsHeaders, jsonResponse } from "../_shared/http.ts";
import { parseAdMobSsvUrl, verifyAdMobSsvSignature } from "../_shared/admobSsv.ts";

/**
 * Server-authoritative rewarded ad claim & Google AdMob SSV callback endpoint.
 *
 * - GET:  Google AdMob Server-Side Verification (SSV) callback. Verifies
 *         Google's ECDSA-SHA256 signature, records `transaction_id` in
 *         `public.rewarded_ad_ssv_events` (replay-safe), credits the reward,
 *         and marks `consumed_at` ONLY after crediting succeeds (so Google
 *         retries after transient 500/429 never permanently lose a reward).
 * - POST: Authenticated client claim or `action: "log_reward"` analytics write
 *         (replaces direct client RPC access to `record_admob_reward_claim`).
 *         Prevents double-crediting with recent SSV events and supports
 *         `ADMOB_REQUIRE_SSV=true` without requiring the Android SDK to know
 *         Google's server-only `transaction_id`.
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
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Google AdMob retries failed SSV callbacks with backoff for up to 24 hours.
const MAX_SSV_AGE_MS = 24 * 60 * 60 * 1000;
const SSV_DEDUP_WINDOW_MS = 120 * 1000;

function resolveServerRewardAmount(cfg: Record<string, any>, rewardType: string): number {
  if (rewardType === "video_notes_coins") {
    const raw = Number(
      cfg.videoNotesCoins?.coinsPerRewardedAd ??
        cfg.rewardedConfig?.rewards?.video_notes_coins?.amount ??
        5
    );
    return Number.isFinite(raw) ? Math.max(1, Math.min(50, Math.floor(raw))) : 5;
  }
  // Matches Postgres (20261234) and admobService.ts config schema first.
  const raw = Number(
    cfg.rewardedConfig?.rewards?.ai_doubts?.amount ??
      cfg.rewarded?.rewardDoubtsCount ??
      (typeof cfg.rewards?.ai_doubts === "number" ? cfg.rewards.ai_doubts : undefined) ??
      cfg.formats?.rewarded?.aiDoubtsPerAd ??
      5
  );
  return Number.isFinite(raw) ? Math.max(1, Math.min(50, Math.floor(raw))) : 5;
}

function isRewardedPausedByAdmin(cfg: Record<string, any>, rewardType: string): string | null {
  if (
    cfg.emergencyKillSwitch === true ||
    cfg.enabled === false ||
    cfg.formats?.rewarded?.enabled === false ||
    cfg.rewarded?.enabled === false
  ) {
    return "Rewarded ads are currently paused by admin";
  }
  if (
    rewardType === "video_notes_coins" &&
    (cfg.screenPlacements?.ai_video_notes?.enabled === false ||
      cfg.videoNotesCoins?.rewardedEnabled === false)
  ) {
    return "Video Notes rewarded ads are currently paused";
  }
  return null;
}

async function grantAuthoritativeReward(
  admin: any,
  userId: string,
  rewardType: string,
  claimToken: string,
  adUnit: string,
  cors: Record<string, string>
): Promise<Response> {
  if (rewardType === "video_notes_coins") {
    const { data, error } = await admin.rpc("service_credit_coin_wallet_reward", {
      p_user_id: userId,
      p_token: claimToken,
      p_ad_unit: adUnit || null,
    });
    if (error) {
      console.error("[claim-rewarded-ad] coin credit error:", error.message);
      return jsonResponse({ success: false, error: "Failed to credit coin reward" }, 500, cors);
    }
    const status = data?.success ? 200 : data?.cooldown ? 429 : 400;
    return jsonResponse(data || { success: false, error: "Reward claim failed" }, status, cors);
  }

  // ai_doubts -> server-authoritative bonus daily quota for ai_tutor
  const { data, error } = await admin.rpc("service_grant_daily_feature_bonus", {
    p_user_id: userId,
    p_feature_key: "ai_tutor",
    p_amount: null,
    p_idempotency_key: claimToken,
  });
  if (error) {
    console.error("[claim-rewarded-ad] bonus grant error:", error.message);
    return jsonResponse({ success: false, error: "Failed to grant AI doubt bonus" }, 500, cors);
  }
  const status = data?.ok ? 200 : data?.reason === "cooldown_active" ? 429 : 400;
  return jsonResponse(
    {
      success: Boolean(data?.ok),
      ...(typeof data === "object" && data ? data : {}),
    },
    status,
    cors
  );
}

async function markSsvConsumed(admin: any, transactionId: string): Promise<void> {
  await admin
    .from("rewarded_ad_ssv_events")
    .update({ consumed_at: new Date().toISOString() })
    .eq("transaction_id", transactionId)
    .is("consumed_at", null);
}

Deno.serve(async (req) => {
  const cors = buildCorsHeaders(req.headers.get("Origin"), {
    allowedOrigins: ALLOWED_ORIGINS,
    defaultOrigin: DEFAULT_ORIGIN,
    allowMethods: "GET, POST, OPTIONS",
  });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ success: false, error: "Server not configured" }, 500, cors);
  }
  const admin = createClient(supabaseUrl, serviceKey);

  // ── GET: Google AdMob Server-Side Verification (SSV) callback ──────────────
  if (req.method === "GET") {
    try {
      const parsed = parseAdMobSsvUrl(req.url);
      if (!parsed) {
        return jsonResponse({ success: false, error: "Invalid SSV callback parameters" }, 400, cors);
      }

      if (parsed.timestampMs !== null && Math.abs(Date.now() - parsed.timestampMs) > MAX_SSV_AGE_MS) {
        return jsonResponse({ success: false, error: "SSV callback timestamp expired" }, 403, cors);
      }

      const verifyResult = await verifyAdMobSsvSignature(parsed);
      if (!verifyResult.valid) {
        console.warn("[claim-rewarded-ad] SSV signature rejected:", verifyResult.reason);
        return jsonResponse({ success: false, error: "Invalid SSV signature" }, 403, cors);
      }

      const rewardType = ALLOWED_REWARD_TYPES.has(parsed.customData)
        ? parsed.customData
        : ALLOWED_REWARD_TYPES.has(parsed.rewardItem)
          ? parsed.rewardItem
          : "video_notes_coins";
      const validUserId = UUID_RE.test(parsed.userId) ? parsed.userId : null;

      const { data: cfgRow } = await admin
        .from("app_settings")
        .select("value")
        .eq("key", "admob_config")
        .maybeSingle();
      const cfg = (cfgRow?.value || {}) as Record<string, any>;
      const serverAmount = resolveServerRewardAmount(cfg, rewardType);

      // Record idempotently; on duplicate (23505), retry granting ONLY if consumed_at IS NULL.
      const { error: insertErr } = await admin
        .from("rewarded_ad_ssv_events")
        .insert({
          transaction_id: parsed.transactionId,
          user_id: validUserId,
          reward_type: rewardType,
          ad_unit: parsed.adUnit || null,
          key_id: parsed.keyId,
          custom_data: parsed.customData || null,
          reward_amount: serverAmount,
        });

      if (insertErr) {
        if (insertErr.code === "23505") {
          const { data: existingEvent } = await admin
            .from("rewarded_ad_ssv_events")
            .select("consumed_at, user_id, reward_type, ad_unit")
            .eq("transaction_id", parsed.transactionId)
            .maybeSingle();

          if (existingEvent?.consumed_at) {
            return jsonResponse({ success: true, duplicate: true }, 200, cors);
          }

          // Transient prior failure left consumed_at NULL — retry credit now.
          const retryUserId = existingEvent?.user_id || validUserId;
          const retryRewardType = existingEvent?.reward_type || rewardType;
          if (retryUserId && !isRewardedPausedByAdmin(cfg, retryRewardType)) {
            const retryRes = await grantAuthoritativeReward(
              admin,
              retryUserId,
              retryRewardType,
              `ssv_${parsed.transactionId}`,
              existingEvent?.ad_unit || parsed.adUnit,
              cors
            );
            if (retryRes.ok) {
              await markSsvConsumed(admin, parsed.transactionId);
            }
            return retryRes;
          }
          return jsonResponse({ success: true, verified: true, pending: true }, 200, cors);
        }
        console.error("[claim-rewarded-ad] SSV insert error:", insertErr.message);
        return jsonResponse({ success: false, error: "Failed to persist SSV event" }, 500, cors);
      }

      if (validUserId && !isRewardedPausedByAdmin(cfg, rewardType)) {
        const res = await grantAuthoritativeReward(
          admin,
          validUserId,
          rewardType,
          `ssv_${parsed.transactionId}`,
          parsed.adUnit,
          cors
        );
        if (res.ok) {
          await markSsvConsumed(admin, parsed.transactionId);
        }
        return res;
      }

      return jsonResponse({ success: true, verified: true }, 200, cors);
    } catch (err) {
      console.error("[claim-rewarded-ad] SSV handler error:", err instanceof Error ? err.message : String(err));
      return jsonResponse({ success: false, error: "SSV processing error" }, 500, cors);
    }
  }

  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed" }, 405, cors);
  }

  // ── POST: Authenticated reward claim / server-authoritative audit log ──────
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return jsonResponse({ success: false, error: "Authentication required" }, 401, cors);
    }

    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    const user = userRes?.user;
    if (userErr || !user || user.is_anonymous) {
      return jsonResponse({ success: false, error: "Authentication required" }, 401, cors);
    }

    const body = await req.json().catch(() => ({})) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action.trim() : "claim";
    const rewardType = String(body.rewardType || "").trim();
    const claimToken = typeof body.token === "string"
      ? body.token.trim().slice(0, 100)
      : `claim_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
    const ssvTransactionId = typeof body.ssvTransactionId === "string"
      ? body.ssvTransactionId.trim().slice(0, 160)
      : "";
    const adUnit = typeof body.adUnit === "string" ? body.adUnit.trim().slice(0, 160) : "";

    if (!ALLOWED_REWARD_TYPES.has(rewardType)) {
      return jsonResponse({ success: false, error: "Unsupported reward type" }, 400, cors);
    }

    // Distributed burst guard: max 6 claims per minute per user
    const rl = await checkDistributedRateLimit(admin, {
      key: `fn:claim-rewarded-ad:${user.id}:${action}:${rewardType}`,
      limit: 6,
      windowMs: 60_000,
      fallbackMap: memoryHits,
    });
    if (!rl.allowed) {
      return jsonResponse({ success: false, error: "Too many reward requests. Please wait a moment." }, 429, cors);
    }

    // Enforce admin kill switches & derive reward amounts from authoritative app_settings
    const { data: cfgRow } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "admob_config")
      .maybeSingle();
    const cfg = (cfgRow?.value || {}) as Record<string, any>;

    // Server-authoritative reward logging (replaces direct client RPC access)
    if (action === "log_reward") {
      const serverAmount = resolveServerRewardAmount(cfg, rewardType);
      const { data: logData, error: logErr } = await admin.rpc("record_admob_reward_claim", {
        p_user_id: user.id,
        p_reward_type: rewardType,
        p_amount: serverAmount,
        p_token: claimToken,
        p_ad_unit: adUnit || null,
      });
      if (logErr) {
        console.error("[claim-rewarded-ad] record_admob_reward_claim error:", logErr.message);
        return jsonResponse({ success: false, error: "Failed to log rewarded ad" }, 500, cors);
      }
      return jsonResponse(
        {
          success: Boolean(logData?.success),
          claim_id: logData?.claim_id || claimToken,
          error: logData?.error,
        },
        logData?.success ? 200 : 400,
        cors
      );
    }

    const pausedReason = isRewardedPausedByAdmin(cfg, rewardType);
    if (pausedReason) {
      return jsonResponse({ success: false, error: pausedReason }, 403, cors);
    }

    const requireSsv =
      Deno.env.get("ADMOB_REQUIRE_SSV") === "true" ||
      cfg.requireSsv === true ||
      cfg.ssv?.required === true;

    // 1. Explicit SSV transaction ID supplied (e.g. direct verification / tests)
    if (ssvTransactionId) {
      const { data: claimedRow, error: ssvErr } = await admin
        .from("rewarded_ad_ssv_events")
        .update({ consumed_at: new Date().toISOString() })
        .eq("transaction_id", ssvTransactionId)
        .eq("user_id", user.id)
        .eq("reward_type", rewardType)
        .is("consumed_at", null)
        .select("transaction_id")
        .maybeSingle();

      if (ssvErr || !claimedRow?.transaction_id) {
        return jsonResponse(
          { success: false, error: "Reward verification not found or already claimed" },
          403,
          cors
        );
      }
      return await grantAuthoritativeReward(
        admin,
        user.id,
        rewardType,
        `ssv_${claimedRow.transaction_id}`,
        adUnit,
        cors
      );
    }

    // 2. Check recent verified SSV events for this user so GET + POST never double-credit
    //    AND strict ADMOB_REQUIRE_SSV mode works seamlessly without client-side transaction_id.
    const cutoffIso = new Date(Date.now() - SSV_DEDUP_WINDOW_MS).toISOString();
    const { data: recentEvents } = await admin
      .from("rewarded_ad_ssv_events")
      .select("transaction_id, consumed_at, ad_unit")
      .eq("user_id", user.id)
      .eq("reward_type", rewardType)
      .gte("verified_at", cutoffIso)
      .order("verified_at", { ascending: false })
      .limit(5);

    const unconsumed = (recentEvents || []).find((ev: any) => !ev?.consumed_at);
    if (unconsumed?.transaction_id) {
      const { data: claimedRow } = await admin
        .from("rewarded_ad_ssv_events")
        .update({ consumed_at: new Date().toISOString() })
        .eq("transaction_id", unconsumed.transaction_id)
        .eq("user_id", user.id)
        .is("consumed_at", null)
        .select("transaction_id")
        .maybeSingle();

      if (claimedRow?.transaction_id) {
        return await grantAuthoritativeReward(
          admin,
          user.id,
          rewardType,
          `ssv_${claimedRow.transaction_id}`,
          unconsumed.ad_unit || adUnit,
          cors
        );
      }
    }

    const alreadyCredited = (recentEvents || []).find((ev: any) => Boolean(ev?.consumed_at));
    if (alreadyCredited?.transaction_id) {
      return jsonResponse(
        {
          success: true,
          alreadyCreditedViaSsv: true,
          transactionId: alreadyCredited.transaction_id,
        },
        200,
        cors
      );
    }

    if (requireSsv) {
      // Android SDK never exposes Google's transaction_id to JS; return 202 while SSV callback arrives.
      return jsonResponse(
        {
          success: false,
          pendingVerification: true,
          error: "Waiting for AdMob server-side verification",
        },
        202,
        cors
      );
    }

    return await grantAuthoritativeReward(admin, user.id, rewardType, claimToken, adUnit, cors);
  } catch (err) {
    console.error("[claim-rewarded-ad] unhandled error:", err instanceof Error ? err.message : String(err));
    return jsonResponse({ success: false, error: "Internal server error" }, 500, cors);
  }
});
