import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { buildCorsHeaders, jsonResponse } from "../_shared/http.ts";
import { createIpRateLimiter } from "../_shared/rateLimit.ts";

// Per-instance bounded IP rate limit using trusted cf-connecting-ip / x-real-ip.
const isRateLimitedIp = createIpRateLimiter(60_000, 5000);

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors);

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (isRateLimitedIp(req, 5)) {
    return jsonResponse(
      { error: "Too many requests. Please try again shortly." },
      429,
      cors,
      { "Retry-After": "60" }
    );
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

  // Cancel active Cashfree AutoPay subscriptions BEFORE deleting the auth record
  // so deleted users are never left with active recurring charges.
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

    const { data: activeSubs, error: subQueryErr } = await adminClient
      .from("cashfree_subscriptions")
      .select("subscription_id")
      .eq("user_id", userId)
      .in("status", ["ACTIVE", "BANK_APPROVAL_PENDING", "INITIALIZED"]);

    if (subQueryErr) {
      console.error("[delete-account] Subscription lookup failed:", subQueryErr.message);
      return json(
        {
          error: "Could not verify AutoPay subscription status. Your account was not deleted. Please try again shortly.",
          code: "AUTOPAY_LOOKUP_FAILED",
        },
        503
      );
    }

    if ((activeSubs || []).length > 0) {
      if (!cashfreeAppId || !cashfreeSecret) {
        return json(
          {
            error: "Unable to cancel active AutoPay subscription right now. Please cancel AutoPay from Manage Subscription or contact support before deleting your account.",
            code: "AUTOPAY_CANCEL_UNAVAILABLE",
          },
          503
        );
      }

      const terminalStatuses = new Set([
        "CANCELLED",
        "COMPLETED",
        "EXPIRED",
        "CUSTOMER_CANCELLED",
        "FAILED",
        "INITIALIZED",
        "PENDING",
        "LINK_EXPIRED",
      ]);
      const cfHeaders = {
        "Content-Type": "application/json",
        "x-api-version": "2026-01-01",
        "x-client-id": cashfreeAppId,
        "x-client-secret": cashfreeSecret,
      };
      const failedSubs: string[] = [];
      for (const sub of activeSubs || []) {
        if (!sub?.subscription_id) continue;
        const encodedId = encodeURIComponent(sub.subscription_id);
        try {
          const cfRes = await fetch(
            `${cfBaseUrl}/subscriptions/${encodedId}/manage`,
            {
              method: "POST",
              headers: cfHeaders,
              body: JSON.stringify({ subscription_id: sub.subscription_id, action: "CANCEL" }),
              signal: AbortSignal.timeout(10_000),
            }
          );
          if (!cfRes.ok) {
            const errText = await cfRes.text().catch(() => "");
            if (/already\s*(cancel|complet|expir)/i.test(errText) || cfRes.status === 404) {
              continue;
            }
            // Verify authoritative gateway status so non-active/initialized mandates
            // never permanently block Play Store account deletion.
            const statusRes = await fetch(`${cfBaseUrl}/subscriptions/${encodedId}`, {
              method: "GET",
              headers: cfHeaders,
              signal: AbortSignal.timeout(10_000),
            }).catch(() => null);
            if (statusRes?.status === 404) {
              continue;
            }
            const statusPayload = statusRes?.ok ? await statusRes.json().catch(() => ({})) : null;
            const liveStatus = String(statusPayload?.subscription_status || "").toUpperCase();
            if (liveStatus && terminalStatuses.has(liveStatus)) {
              continue;
            }
            console.error(
              "[delete-account] Cashfree cancel failed:",
              sub.subscription_id,
              cfRes.status,
              liveStatus || errText.slice(0, 200)
            );
            failedSubs.push(sub.subscription_id);
          }
        } catch (cfCancelErr) {
          console.error("[delete-account] Cashfree subscription cancel error:", sub.subscription_id, cfCancelErr);
          failedSubs.push(sub.subscription_id);
        }
      }

      if (failedSubs.length > 0) {
        return json(
          {
            error: "Could not cancel your active AutoPay subscription. Your account was not deleted to prevent future billing. Please cancel AutoPay first or try again shortly.",
            code: "AUTOPAY_CANCEL_FAILED",
          },
          502
        );
      }
    }
  } catch (subLookupErr) {
    console.error("[delete-account] Subscription cleanup failed:", subLookupErr);
    return json(
      {
        error: "Could not verify AutoPay subscription status. Your account was not deleted. Please try again shortly.",
        code: "AUTOPAY_LOOKUP_FAILED",
      },
      503
    );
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
