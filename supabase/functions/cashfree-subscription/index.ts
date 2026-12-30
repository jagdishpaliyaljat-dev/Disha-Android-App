import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const FALLBACK_ORIGIN = "https://dishapyq.online";

function normalizeOrigin(raw: string | undefined | null): string {
  if (!raw || !raw.trim()) return FALLBACK_ORIGIN;
  try {
    const value = raw.trim();
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    const host = url.hostname.toLowerCase();
    if (url.protocol === "https:" && host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && !host.endsWith(".localhost")) {
      return url.origin;
    }
  } catch {}
  return FALLBACK_ORIGIN;
}

const ALLOWED_ORIGIN = normalizeOrigin(
  Deno.env.get("APP_URL") || Deno.env.get("NEXT_PUBLIC_APP_URL") || Deno.env.get("SITE_URL")
);

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [
    ALLOWED_ORIGIN,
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

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });
}



// Per-instance IP rate limit (E2E audit P1-3). In-memory map resets on cold
// start — a defence-in-depth throttle against order/push spam, not a
// distributed quota. Sibling of the admin-crm-config pattern.
const rateLimitHits = new Map<string, { start: number; count: number }>();
function isRateLimitedIp(req: Request, limitPerMinute: number): boolean {
  const ip =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()) ||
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

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (isRateLimitedIp(req, 30)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    // ---- Mandatory caller authentication ----
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || token === anonKey) {
      return json({ error: "Please sign in first." }, 401, cors);
    }
    const { data: { user }, error: authError } = await createClient(supabaseUrl, anonKey).auth.getUser(token);
    if (authError || !user) {
      return json({ error: "Session expired. Please sign in again." }, 401, cors);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "status").toLowerCase();
    const subscriptionId = String(body?.subscriptionId || body?.subscription_id || "").trim();
    if (!/^[A-Za-z0-9_.-]{4,120}$/.test(subscriptionId)) {
      return json({ error: "Invalid subscription id." }, 400, cors);
    }
    if (!["status", "verify", "cancel", "session"].includes(action)) {
      return json({ error: "Invalid action." }, 400, cors);
    }

    // ---- Ownership comes from the DB, never from the browser ----
    const { data: sub, error: subErr } = await supabaseAdmin
      .from("cashfree_subscriptions")
      .select("subscription_id, cf_subscription_id, user_id, order_id, plan_id, recurring_amount, status, authorization_status, next_charge_at, cancelled_at")
      .eq("subscription_id", subscriptionId)
      .maybeSingle();

    if (subErr || !sub?.user_id) {
      return json({ error: "Subscription not found." }, 404, cors);
    }
    if (sub.user_id !== user.id) {
      return json({ error: "This subscription belongs to another user." }, 403, cors);
    }

    // ---- Gateway credentials & environment ----
    const appId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
    const secret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    let env = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();

    const { data: gwCfgRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();
    const dbEnv = String(gwCfgRow?.value?.cashfree?.environment || "").toUpperCase();
    if (dbEnv === "SANDBOX" || dbEnv === "TEST" || dbEnv === "PRODUCTION") {
      env = dbEnv;
    }

    if (!appId || !secret) {
      console.error("[cashfree-subscription] CASHFREE_APP_ID or CASHFREE_SECRET_KEY is missing from Supabase secrets.");
      return json({ error: "Payment gateway is not configured." }, 500, cors);
    }

    const isTestKey = appId.startsWith("TEST") || secret.startsWith("cfsk_ma_test");
    const isProdEnv = env === "PRODUCTION";
    if (isProdEnv && isTestKey) {
      return json({ error: "Gateway environment mismatch." }, 500, cors);
    }
    if (!isProdEnv && !isTestKey && secret.startsWith("cfsk_ma_prod")) {
      return json({ error: "Gateway environment mismatch." }, 500, cors);
    }

    const baseUrl = env === "SANDBOX" || env === "TEST"
      ? "https://sandbox.cashfree.com/pg"
      : "https://api.cashfree.com/pg";
    const headers = {
      "Content-Type": "application/json",
      "x-api-version": "2026-01-01",
      "x-client-id": appId,
      "x-client-secret": secret,
    };

    const cfResponse = await fetch(`${baseUrl}/subscriptions/${encodeURIComponent(subscriptionId)}`, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(15000),
    });
    const cfSub = await cfResponse.json().catch(() => ({}));
    if (!cfResponse.ok) {
      console.error("[cashfree-subscription] gateway fetch failed:", subscriptionId, cfResponse.status);
      return json({ error: "Could not fetch subscription status." }, 502, cors);
    }

    const gatewayCfId = String(cfSub.cf_subscription_id || "");
    if (sub.cf_subscription_id && gatewayCfId && gatewayCfId !== String(sub.cf_subscription_id)) {
      return json({ error: "Gateway subscription mismatch." }, 409, cors);
    }

    const authStatus = String(cfSub.authorization_details?.authorization_status || "").toUpperCase();
    const authSuccess = ["SUCCESS", "ACTIVE", "AUTHORIZED", "AUTHORISED"].includes(authStatus);

    // Keep our record in sync with the gateway (no VIP is granted here).
    const { error: markErr } = await supabaseAdmin.rpc("mark_cashfree_subscription", {
      p_subscription_id: subscriptionId,
      p_status: String(cfSub.subscription_status || sub.status),
      p_authorization_status: authStatus || null,
      p_next_charge_at: cfSub.next_schedule_date || cfSub.subscription_first_charge_time || null,
    });
    if (markErr) {
      console.warn("[cashfree-subscription] mark_cashfree_subscription warning:", markErr.message);
    }

    // ---- Verify: fallback activation after the return redirect ----
    if (action === "verify") {
      if (!authSuccess) {
        return json({ success: false, status: authStatus || "PENDING", isPremium: false, message: "Mandate not authorised yet." }, 200, cors);
      }
      const rawAuthAmt = cfSub.authorization_details?.authorization_amount;
      const authAmount = rawAuthAmt !== undefined && rawAuthAmt !== null ? Number(rawAuthAmt) : NaN;
      const { data: order, error: orderErr } = await supabaseAdmin
        .from("orders")
        .select("order_id, status, amount, plan_id, refund_status")
        .eq("order_id", sub.order_id)
        .maybeSingle();

      if (orderErr || !order || !Number.isFinite(Number(order.amount))) {
        return json({ error: "Associated order not found or invalid." }, 404, cors);
      }

      const terminalStatuses = new Set(["FAILED", "CANCELLED", "REFUNDED", "REJECTED"]);
      const orderStatus = String(order.status || "").toUpperCase();
      if (terminalStatuses.has(orderStatus) || String(order.refund_status || "").toUpperCase() === "REFUNDED") {
        return json({ success: false, isPremium: false, status: orderStatus || "REFUNDED", orderId: sub.order_id }, 200, cors);
      }

      const expectedAmt = Number(order.amount);
      const maxTol = expectedAmt <= 1 ? 0 : 1;
      if (!Number.isFinite(authAmount) || Math.abs(authAmount - expectedAmt) > maxTol) {
        return json({ error: "Authorization amount mismatch with order." }, 409, cors);
      }

      if (["PENDING", "PENDING_VERIFICATION", "ACTIVE"].includes(orderStatus)) {
        const { error: rpcErr } = await supabaseAdmin.rpc("activate_user_subscription", {
          p_user_id: sub.user_id,
          p_order_id: sub.order_id,
          p_plan_id: sub.plan_id,
          p_cf_payment_id: String(cfSub.authorization_details?.payment_id || "") || null,
          p_payment_method: String(cfSub.authorization_details?.payment_group || "UPI_AUTOPAY"),
          p_paid_amount: authAmount,
        });
        if (rpcErr) {
          console.error("[cashfree-subscription] activation failed:", subscriptionId, rpcErr.message);
          return json({ error: "Activation failed." }, 500, cors);
        }
        return json({ success: true, isPremium: true, subscriptionId, orderId: sub.order_id }, 200, cors);
      }

      const isPaidAndVerified = orderStatus === "PAID";
      return json({ success: isPaidAndVerified, isPremium: isPaidAndVerified, status: orderStatus, subscriptionId, orderId: sub.order_id }, 200, cors);
    }

    // ---- Cancel: stop future debits; already-paid VIP stays active till expiry ----
    if (action === "cancel") {
      if (String(cfSub.subscription_status || "").toUpperCase().includes("CANCEL")) {
        if (String(sub.status || "").toUpperCase() !== "CANCELLED") {
          await supabaseAdmin.rpc("mark_cashfree_subscription", {
            p_subscription_id: subscriptionId,
            p_status: "CANCELLED",
            p_authorization_status: authStatus || null,
            p_next_charge_at: null,
          });
        }
        return json({ success: true, alreadyCancelled: true, status: cfSub.subscription_status }, 200, cors);
      }
      const manageResponse = await fetch(
        `${baseUrl}/subscriptions/${encodeURIComponent(subscriptionId)}/manage`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({ subscription_id: subscriptionId, action: "CANCEL" }),
          signal: AbortSignal.timeout(15000),
        }
      );
      await manageResponse.json().catch(() => ({}));
      if (!manageResponse.ok) {
        console.error("[cashfree-subscription] cancel failed:", subscriptionId, manageResponse.status);
        return json({ error: "Could not cancel AutoPay. Please try again." }, 502, cors);
      }
      const { error: cancelMarkErr } = await supabaseAdmin.rpc("mark_cashfree_subscription", {
        p_subscription_id: subscriptionId,
        p_status: "CANCELLED",
        p_authorization_status: authStatus || null,
        p_next_charge_at: null,
      });
      if (cancelMarkErr) {
        console.error("[cashfree-subscription] cancel mark failed:", cancelMarkErr.message);
        return json({ error: "Cancelled at gateway, local sync pending." }, 500, cors);
      }
      return json({ success: true, status: "CANCELLED" }, 200, cors);
    }

    // ---- status / session: return a fresh session id (sessions expire in ~2h) ----
    return json({
      success: true,
      subscriptionId,
      gatewayStatus: cfSub.subscription_status || null,
      authorizationStatus: authStatus || null,
      recurringAmount: Number(cfSub.plan_details?.plan_recurring_amount ?? sub.recurring_amount),
      nextChargeAt: cfSub.next_schedule_date || cfSub.subscription_first_charge_time || null,
      cancelledAt: sub.cancelled_at || null,
      subscriptionSessionId: cfSub.subscription_session_id || null,
      isAuthorised: authSuccess,
    }, 200, cors);
  } catch (err: any) {
    console.error("[cashfree-subscription] Exception:", err?.message || err);
    return json({ error: "Internal server error." }, 500, cors);
  }
});
