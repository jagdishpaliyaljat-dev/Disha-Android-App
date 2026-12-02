import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

/** Trusted current payment state for one of the signed-in user's orders. */
const API_VERSION = "2025-01-01";
const DEFAULT_ORIGIN = Deno.env.get("APP_URL") || "https://dishapyq.online";

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [DEFAULT_ORIGIN, "https://dishapyq.online", "https://www.dishapyq.online", "https://localhost", "http://localhost", "capacitor://localhost"];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

function cashfreeBase(env: string): string {
  return env === "SANDBOX" || env === "TEST"
    ? "https://sandbox.cashfree.com/pg"
    : "https://api.cashfree.com/pg";
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceKey) return json({ error: "server_not_configured" }, 500, cors);

    const header = req.headers.get("Authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return json({ error: "unauthorized" }, 401, cors);

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: authData, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !authData.user) return json({ error: "unauthorized" }, 401, cors);
    const user = authData.user;

    const url = new URL(req.url);
    let orderId = (url.searchParams.get("order_id") || "").trim();
    if (!orderId && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      orderId = String(body?.orderId || body?.order_id || "").trim();
    }
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) return json({ error: "order_id_required" }, 400, cors);

    const { data: order, error: orderErr } = await admin
      .from("orders")
      .select("id, order_id, user_id, plan_id, amount, currency, status, cf_order_status, cf_payment_id, payment_method, payment_session_id, paid_at, created_at, expires_at, is_autopay, refund_status")
      .eq("order_id", orderId)
      .maybeSingle();
    if (orderErr) return json({ error: "order_lookup_failed" }, 500, cors);
    if (!order || order.user_id !== user.id) return json({ error: "order_not_found" }, 404, cors);

    const { data: subscription } = await admin
      .from("user_subscriptions")
      .select("status, starts_at, expires_at, plan_id")
      .eq("order_id", orderId)
      .maybeSingle();
    const { data: profile } = await admin
      .from("profiles")
      .select("is_premium, premium_plan, premium_until, vip_expiry")
      .eq("id", user.id)
      .maybeSingle();

    const expiryIso = subscription?.expires_at || profile?.premium_until || profile?.vip_expiry || null;
    const isActiveSub = subscription?.status === "active" && (!subscription.expires_at || new Date(subscription.expires_at) > new Date());
    const isFutureProfilePremium = Boolean(profile?.is_premium) && Boolean(expiryIso && new Date(expiryIso) > new Date());

    const state = {
      success: true,
      orderId: order.order_id,
      status: order.status,
      gatewayStatus: order.cf_order_status,
      amount: order.amount,
      currency: order.currency,
      planId: order.plan_id,
      paidAt: order.paid_at,
      expiresAt: order.expires_at,
      isPremium: isActiveSub || isFutureProfilePremium,
      subscription: subscription
        ? { status: subscription.status, startsAt: subscription.starts_at, expiresAt: subscription.expires_at, planId: subscription.plan_id }
        : null,
      reconciled: false,
    };

    if (order.status === "PAID" || order.is_autopay || String(order.refund_status || "").toUpperCase() === "REFUNDED") {
      return json(state, 200, cors);
    }

    try {
      let env = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();
      const { data: gwCfg } = await admin
        .from("app_settings")
        .select("value")
        .eq("key", "payment_gateway_config")
        .maybeSingle();
      const dbEnv = String(gwCfg?.value?.cashfree?.environment || "").toUpperCase();
      if (dbEnv === "SANDBOX" || dbEnv === "TEST" || dbEnv === "PRODUCTION") env = dbEnv;

      const appId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
      const secret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
      if (!appId || !secret) return json(state, 200, cors);

      const cfHeaders = {
        "x-client-id": appId,
        "x-client-secret": secret,
        "x-api-version": API_VERSION,
      };
      const res = await fetch(`${cashfreeBase(env)}/orders/${encodeURIComponent(orderId)}`, { headers: cfHeaders });
      if (res.ok) {
        const gw = await res.json().catch(() => ({}));
        const gwStatus = String(gw.order_status || "");
        if (gwStatus) {
          await admin.from("orders").update({ cf_order_status: gwStatus, updated_at: new Date().toISOString() }).eq("order_id", orderId);
          state.gatewayStatus = gwStatus;
        }

        if (gwStatus === "PAID") {
          let paidPayment: any = null;
          try {
            const payRes = await fetch(`${cashfreeBase(env)}/orders/${encodeURIComponent(orderId)}/payments`, { headers: cfHeaders });
            if (payRes.ok) {
              const payList = await payRes.json().catch(() => []);
              if (Array.isArray(payList)) {
                paidPayment = payList.find((p: any) => String(p.payment_status).toUpperCase() === "SUCCESS");
              }
            }
          } catch {}

          const paidAmount = Number(paidPayment?.payment_amount ?? gw.order_amount);
          const expectedAmount = Number(order.amount);
          const maxTol = expectedAmount <= 1 ? 0 : 1;
          const gwCurrency = String(gw.order_currency || order.currency || "INR").toUpperCase();

          if (
            Number.isFinite(paidAmount) &&
            Number.isFinite(expectedAmount) &&
            Math.abs(paidAmount - expectedAmount) <= maxTol &&
            gwCurrency === String(order.currency || "INR").toUpperCase()
          ) {
            const { error: rpcErr } = await admin.rpc("activate_user_subscription", {
              p_user_id: user.id,
              p_order_id: orderId,
              p_plan_id: order.plan_id,
              p_cf_payment_id: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : null,
              p_payment_method: String(paidPayment?.payment_group || paidPayment?.payment_method || "ONLINE"),
              p_paid_amount: paidAmount,
            });
            if (!rpcErr) {
              state.status = "PAID";
              state.isPremium = true;
              state.reconciled = true;
              state.paidAt = new Date().toISOString();
            }
          }
        }
      }
    } catch (err) {
      console.error("[payment-status] reconciliation error:", (err as Error)?.message || err);
    }

    return json(state, 200, cors);
  } catch (err: any) {
    console.error("[payment-status] Error:", err?.message || err);
    return json({ error: "internal_error" }, 500, cors);
  }
});
