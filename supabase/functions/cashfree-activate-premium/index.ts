import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

/**
 * Atomic Premium activation. Never trusts a client payment claim: the order
 * and its payment are re-fetched from Cashfree before the RPC runs.
 */
const API_VERSION = "2025-01-01";
const DEFAULT_ORIGIN = Deno.env.get("APP_URL") || "https://dishapyq.online";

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

function json(body: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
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
Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (isRateLimitedIp(req, 30)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const appId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
    const secret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    if (!supabaseUrl || !serviceKey || !appId || !secret) {
      return json({ error: "gateway_not_configured" }, 500, cors);
    }

    const header = req.headers.get("Authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return json({ error: "unauthorized" }, 401, cors);

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: auth, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !auth.user) return json({ error: "unauthorized" }, 401, cors);

    let body: any = {};
    try { body = await req.json(); } catch { return json({ error: "invalid_body" }, 400, cors); }
    const orderId = String(body.order_id || body.orderId || "").trim();
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) return json({ error: "invalid_order_id" }, 400, cors);

    const { data: order } = await admin
      .from("orders")
      .select("order_id, user_id, plan_id, amount, currency, status, refund_status")
      .eq("order_id", orderId)
      .maybeSingle();
    if (!order || order.user_id !== auth.user.id) return json({ error: "order_not_found" }, 404, cors);

    if (String(order.refund_status || "").toUpperCase() === "REFUNDED") {
      return json({ success: false, isPremium: false, status: "REFUNDED", orderId }, 200, cors);
    }
    if (order.status === "PAID") {
      const { data: existingSub } = await admin
        .from("user_subscriptions")
        .select("status, expires_at, plan_id")
        .eq("order_id", orderId)
        .maybeSingle();
      const active = existingSub?.status === "active" && (!existingSub.expires_at || new Date(existingSub.expires_at) > new Date());
      return json({ success: true, already_active: true, isPremium: active, orderId }, 200, cors);
    }

    let env = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();
    const { data: gwCfg } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();
    const dbEnv = String(gwCfg?.value?.cashfree?.environment || "").toUpperCase();
    if (dbEnv === "SANDBOX" || dbEnv === "TEST" || dbEnv === "PRODUCTION") env = dbEnv;

    const base = env === "SANDBOX" || env === "TEST"
      ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
    const cfHeaders = {
      "x-client-id": appId,
      "x-client-secret": secret,
      "x-api-version": API_VERSION,
    };

    const res = await fetch(`${base}/orders/${encodeURIComponent(orderId)}`, {
      headers: cfHeaders,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return json({ error: "gateway_lookup_failed", gatewayStatus: res.status }, 502, cors);
    const gw = await res.json().catch(() => ({}));
    if (String(gw.order_status) !== "PAID") {
      return json({ success: false, isPremium: false, status: String(gw.order_status || "PENDING"), orderId }, 200, cors);
    }

    let paidPayment: any = null;
    try {
      const payRes = await fetch(`${base}/orders/${encodeURIComponent(orderId)}/payments`, {
        headers: cfHeaders,
        signal: AbortSignal.timeout(15000),
      });
      if (payRes.ok) {
        const payList = await payRes.json().catch(() => []);
        if (Array.isArray(payList)) {
          paidPayment = payList.find(
            (p: any) =>
              String(p.payment_status).toUpperCase() === "SUCCESS" &&
              Number.isFinite(Number(p.payment_amount)) &&
              String(p.payment_currency || gw.order_currency || "INR").toUpperCase() === String(order.currency || "INR").toUpperCase()
          );
        }
      }
    } catch {}

    const paidAmount = Number(paidPayment?.payment_amount ?? gw.order_amount);
    const expectedAmount = Number(order.amount);
    const maxTol = expectedAmount <= 1 ? 0 : 1;
    const gwCurrency = String(gw.order_currency || order.currency || "INR").toUpperCase();
    if (
      !Number.isFinite(paidAmount) ||
      !Number.isFinite(expectedAmount) ||
      Math.abs(paidAmount - expectedAmount) > maxTol ||
      gwCurrency !== String(order.currency || "INR").toUpperCase()
    ) {
      return json({ error: "payment_mismatch", orderId }, 409, cors);
    }

    const { error: rpcErr } = await admin.rpc("activate_user_subscription", {
      p_user_id: auth.user.id,
      p_order_id: orderId,
      p_plan_id: order.plan_id,
      p_cf_payment_id: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : null,
      p_payment_method: String(paidPayment?.payment_group || paidPayment?.payment_method || "ONLINE"),
      p_paid_amount: paidAmount,
    });
    if (rpcErr) {
      console.error("[cashfree-activate-premium] RPC error:", rpcErr.message);
      return json({ error: "activation_failed" }, 500, cors);
    }

    const { data: subscription } = await admin
      .from("user_subscriptions")
      .select("status, expires_at, plan_id")
      .eq("order_id", orderId)
      .maybeSingle();

    return json({
      success: true,
      orderId,
      isPremium: subscription?.status === "active",
      subscription: subscription
        ? { status: subscription.status, expiresAt: subscription.expires_at, planId: subscription.plan_id }
        : null,
    }, 200, cors);
  } catch (err: any) {
    console.error("[cashfree-activate-premium] Error:", err?.message || err);
    return json({ error: "internal_error" }, 500, cors);
  }
});
