import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

// Public HTTPS origin for CORS. Configure via APP_URL in Supabase secrets.
const DEFAULT_ORIGIN = (() => {
  const raw = Deno.env.get("APP_URL") || Deno.env.get("NEXT_PUBLIC_APP_URL") || Deno.env.get("SITE_URL") || "";
  try {
    if (raw) {
      const value = raw.trim();
      const url = new URL(value.includes("://") ? value : `https://${value}`);
      const host = url.hostname.toLowerCase();
      if (url.protocol === "https:" && host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && !host.endsWith(".localhost")) {
        return url.origin;
      }
    }
  } catch {}
  return "https://dishapyq.online";
})();

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [
    DEFAULT_ORIGIN,
    ...(Deno.env.get("ALLOWED_RETURN_ORIGINS") || "").split(",").map((s) => s.trim()).filter(Boolean),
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
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // ---- 1. MANDATORY caller authentication ----
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || token === supabaseAnonKey) {
      return new Response(JSON.stringify({ error: "Please sign in to verify a payment." }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Session expired. Please sign in again." }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const { orderId } = await req.json().catch(() => ({}));
    if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) {
      return new Response(JSON.stringify({ error: "Invalid order reference." }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // ---- 2. Trusted local order record (also enforces ownership) ----
    const { data: localOrder, error: orderErr } = await supabaseAdmin
      .from("orders")
      .select("order_id, user_id, plan_id, amount, currency, status, is_autopay, refund_status")
      .eq("order_id", orderId)
      .maybeSingle();

    if (orderErr || !localOrder) {
      console.warn("[verify-cashfree-order] Unknown order referenced");
      return new Response(JSON.stringify({ error: "Order not found." }), {
        status: 404,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (localOrder.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "This order belongs to another account." }), {
        status: 403,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const terminalStatuses = new Set(["FAILED", "CANCELLED", "REFUNDED", "REJECTED"]);
    const currentStatus = String(localOrder.status || "").toUpperCase();
    if (terminalStatuses.has(currentStatus) || String(localOrder.refund_status || "").toUpperCase() === "REFUNDED") {
      return new Response(JSON.stringify({
        success: false,
        status: currentStatus || "REFUNDED",
        isPremium: false,
        orderId,
      }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    // ---- 3. Gateway credentials & environment ----
    const cashfreeAppId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
    const cashfreeSecret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    let cashfreeEnv = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();

    const { data: gwCfgRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();
    const dbEnv = String(gwCfgRow?.value?.cashfree?.environment || "").toUpperCase();
    if (dbEnv === "SANDBOX" || dbEnv === "TEST" || dbEnv === "PRODUCTION") {
      cashfreeEnv = dbEnv;
    }

    if (!cashfreeAppId || !cashfreeSecret) {
      console.error("[verify-cashfree-order] CASHFREE_APP_ID or CASHFREE_SECRET_KEY is missing from Supabase secrets.");
      return new Response(JSON.stringify({ error: "Payment gateway credentials are not configured on server." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Safety Guard: Prevent accidental mix of TEST/SANDBOX app ID with PRODUCTION environment
    const isTestKey = cashfreeAppId.startsWith("TEST") || cashfreeSecret.startsWith("cfsk_ma_test");
    const isProdEnv = cashfreeEnv === "PRODUCTION";
    if (isProdEnv && isTestKey) {
      return new Response(JSON.stringify({ error: "Gateway environment mismatch: Test credentials in PRODUCTION mode." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    if (!isProdEnv && !isTestKey && cashfreeSecret.startsWith("cfsk_ma_prod")) {
      return new Response(JSON.stringify({ error: "Gateway environment mismatch: Live credentials in SANDBOX mode." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const baseUrl = cashfreeEnv === "SANDBOX" || cashfreeEnv === "TEST"
      ? "https://sandbox.cashfree.com/pg"
      : "https://api.cashfree.com/pg";

    // Route AutoPay subscription orders through Subscriptions API
    if (localOrder.is_autopay) {
      const { data: subRow } = await supabaseAdmin
        .from("cashfree_subscriptions")
        .select("subscription_id, plan_id, status")
        .eq("order_id", orderId)
        .maybeSingle();
      if (!subRow?.subscription_id) {
        return new Response(JSON.stringify({ success: false, isPremium: false, status: currentStatus || "PENDING", orderId }), {
          status: 200,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const cfSubRes = await fetch(`${baseUrl}/subscriptions/${encodeURIComponent(subRow.subscription_id)}`, {
        method: "GET",
        headers: {
          "x-api-version": "2026-01-01",
          "x-client-id": cashfreeAppId,
          "x-client-secret": cashfreeSecret,
        },
        signal: AbortSignal.timeout(15000),
      });
      const cfSub = await cfSubRes.json().catch(() => ({}));
      const authStatus = String(cfSub.authorization_details?.authorization_status || "").toUpperCase();
      const authSuccess = ["SUCCESS", "ACTIVE", "AUTHORIZED", "AUTHORISED"].includes(authStatus);
      const authAmt = Number(cfSub.authorization_details?.authorization_amount);
      const expectedAmt = Number(localOrder.amount);
      const tol = expectedAmt <= 1 ? 0 : 1;
      if (!cfSubRes.ok || !authSuccess || !Number.isFinite(authAmt) || Math.abs(authAmt - expectedAmt) > tol) {
        return new Response(JSON.stringify({ success: false, isPremium: false, status: authStatus || "PENDING", orderId }), {
          status: 200,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      if (["PENDING", "PENDING_VERIFICATION", "ACTIVE"].includes(currentStatus)) {
        const { error: subActErr } = await supabaseAdmin.rpc("activate_user_subscription", {
          p_user_id: localOrder.user_id,
          p_order_id: orderId,
          p_plan_id: localOrder.plan_id,
          p_cf_payment_id: cfSub.authorization_details?.payment_id ? String(cfSub.authorization_details.payment_id) : null,
          p_payment_method: String(cfSub.authorization_details?.payment_group || "UPI_AUTOPAY"),
          p_paid_amount: authAmt,
        });
        if (subActErr) {
          return new Response(JSON.stringify({ error: "Payment verified but activation failed." }), {
            status: 500,
            headers: { ...cors, "Content-Type": "application/json" },
          });
        }
      }
      const { data: activeSub } = await supabaseAdmin
        .from("user_subscriptions")
        .select("status, starts_at, expires_at, plan_id")
        .eq("order_id", orderId)
        .maybeSingle();
      return new Response(JSON.stringify({
        success: true,
        status: "PAID",
        isPremium: activeSub?.status === "active",
        orderId,
        subscriptionId: subRow.subscription_id,
        planId: localOrder.plan_id,
        expiresAt: activeSub?.expires_at || null,
      }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    // ---- 4. Ask Cashfree itself; never trust a client-supplied status ----
    const cfHeaders = {
      "x-api-version": "2025-01-01",
      "x-client-id": cashfreeAppId,
      "x-client-secret": cashfreeSecret,
    };
    const cfResponse = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
      method: "GET",
      headers: cfHeaders,
      signal: AbortSignal.timeout(15000),
    });
    const cfOrder = await cfResponse.json().catch(() => ({}));

    if (!cfResponse.ok) {
      console.error("[verify-cashfree-order] Cashfree fetch failed:", cfResponse.status, cfOrder?.message || cfOrder?.code);
      return new Response(JSON.stringify({ error: "Could not verify payment with the gateway." }), {
        status: 502,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (cfOrder.order_status !== "PAID") {
      return new Response(JSON.stringify({
        success: false,
        status: cfOrder.order_status || "UNKNOWN",
        isPremium: false,
        orderId,
      }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
    }

    // ---- 5. Fetch verified payment details & reconcile amount + currency ----
    let paidPayment: any = null;
    try {
      const payRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
        method: "GET",
        headers: cfHeaders,
        signal: AbortSignal.timeout(15000),
      });
      if (payRes.ok) {
        const payList = await payRes.json().catch(() => []);
        if (Array.isArray(payList)) {
          paidPayment = payList.find((p: any) => String(p.payment_status).toUpperCase() === "SUCCESS");
        }
      }
    } catch {}

    const paidAmount = Number(paidPayment?.payment_amount ?? cfOrder.order_amount);
    const expectedOrderAmount = Number(localOrder.amount);
    const maxTolerance = expectedOrderAmount <= 1 ? 0 : 1;
    const expectedCurrency = String(localOrder.currency || "INR").toUpperCase();
    const paidCurrency = String(cfOrder.order_currency || expectedCurrency).toUpperCase();
    if (
      !Number.isFinite(paidAmount) ||
      !Number.isFinite(expectedOrderAmount) ||
      Math.abs(paidAmount - expectedOrderAmount) > maxTolerance ||
      paidCurrency !== expectedCurrency
    ) {
      console.error("[verify-cashfree-order] Amount mismatch for order:", orderId);
      return new Response(JSON.stringify({ error: "Payment amount does not match this order." }), {
        status: 409,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // ---- 6. Activate. RPC error is fatal: never claim success on failure. ----
    const { data: activationResult, error: rpcError } = await supabaseAdmin.rpc("activate_user_subscription", {
      p_user_id: localOrder.user_id,
      p_order_id: orderId,
      p_plan_id: localOrder.plan_id,
      p_cf_payment_id: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : null,
      p_payment_method: String(paidPayment?.payment_group || paidPayment?.payment_method || "ONLINE"),
      p_paid_amount: paidAmount,
    });

    if (rpcError) {
      console.error("[verify-cashfree-order] Activation failed:", rpcError.message);
      return new Response(JSON.stringify({ error: "Payment verified but activation is pending. Please contact support." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const { data: subscription } = await supabaseAdmin
      .from("user_subscriptions")
      .select("status, starts_at, expires_at, plan_id")
      .eq("order_id", orderId)
      .maybeSingle();

    const isSubActive =
      subscription?.status === "active" &&
      (!subscription.expires_at || new Date(subscription.expires_at) > new Date());

    return new Response(JSON.stringify({
      success: true,
      status: "PAID",
      isPremium: Boolean(isSubActive),
      orderId,
      planId: localOrder.plan_id,
      expiresAt: subscription?.expires_at || activationResult?.expires_at || null,
      subscription: subscription
        ? {
            status: subscription.status,
            startsAt: subscription.starts_at,
            expiresAt: subscription.expires_at,
            planId: subscription.plan_id,
          }
        : null,
      activation: activationResult,
    }), { status: 200, headers: { ...cors, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[verify-cashfree-order] Exception:", err?.message || err);
    return new Response(JSON.stringify({ error: "Internal server error." }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
