import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

/**
 * Cashfree webhook signature verification.
 * expected = Base64(HMAC_SHA256(timestamp + RAW_BODY, secretKey))
 * The signature must be computed over the exact raw body, never a re-serialised object.
 */
async function constantTimeEqualsSha256(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) diff |= bytesA[i] ^ bytesB[i];
  return diff === 0;
}

async function verifyCashfreeSignature(
  rawBody: string,
  signature: string,
  timestamp: string,
  secret: string
): Promise<boolean> {
  if (!signature || !timestamp || !secret) return false;
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signatureBytes = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(timestamp + rawBody)
    );
    const expected = btoa(String.fromCharCode(...new Uint8Array(signatureBytes)));
    return await constantTimeEqualsSha256(expected, signature);
  } catch (err) {
    console.error("[Cashfree Webhook] Signature verification error:", err?.message || err);
    return false;
  }
}

/** Reject webhooks older than 5 minutes (replay protection). */
function isFreshTimestamp(timestamp: string): boolean {
  if (!/^\d{10,17}$/.test(timestamp)) return false;
  const value = Number(timestamp);
  // 10 digits => seconds, 13+ digits => milliseconds.
  const millis = value > 100000000000 ? value : value * 1000;
  return Math.abs(Date.now() - millis) <= 5 * 60 * 1000;
}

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
  const allowed = [DEFAULT_ORIGIN, "https://app.dishapyq.online", "https://dishapyq.online", "https://www.dishapyq.online", "https://localhost", "http://localhost", "capacitor://localhost"];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-signature, x-webhook-timestamp",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Stable fingerprint: same logical event always maps to the same key. */
async function eventFingerprint(eventType: string, orderId: string, paymentId: string, rawBody: string): Promise<string> {
  const basis = paymentId
    ? eventType + "|" + orderId + "|" + paymentId
    : eventType + "|" + orderId + "|" + (await sha256Hex(rawBody));
  return sha256Hex(basis);
}

/** Claim an event. Allows re-claim if prior attempt failed with ERROR so gateway retries succeed. */
async function claimEvent(db: any, fingerprint: string, eventType: string, orderId: string, paymentId: string, payload: unknown): Promise<{ isNew: boolean; error?: string }> {
  const { error } = await db.from("cashfree_webhook_events").insert({
    event_fingerprint: fingerprint,
    event_type: eventType || null,
    order_id: orderId || null,
    payment_id: paymentId || null,
    payload: payload as any,
    processing_status: "RECEIVED",
  });
  if (!error) return { isNew: true };
  if (String((error as any).code) === "23505") {
    const { data: existing } = await db
      .from("cashfree_webhook_events")
      .select("processing_status")
      .eq("event_fingerprint", fingerprint)
      .maybeSingle();
    if (existing?.processing_status === "ERROR") {
      await db.from("cashfree_webhook_events").update({
        processing_status: "RECEIVED",
        processing_error: null,
      }).eq("event_fingerprint", fingerprint);
      return { isNew: true };
    }
    return { isNew: false };
  }
  return { isNew: false, error: error.message };
}

async function finishEvent(db: any, fingerprint: string, status: string, error?: string | null): Promise<void> {
  if (!fingerprint) return;
  await db.from("cashfree_webhook_events").update({
    processing_status: status,
    processing_error: error ? String(error).slice(0, 2000) : null,
    processed_at: new Date().toISOString(),
  }).eq("event_fingerprint", fingerprint);
}

function baseUrlFor(cashfreeEnv: string): string {
  return cashfreeEnv === "SANDBOX" || cashfreeEnv === "TEST"
    ? "https://sandbox.cashfree.com/pg"
    : "https://api.cashfree.com/pg";
}

function orderHeaders(appId: string, secret: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-api-version": "2025-01-01",
    "x-client-id": appId,
    "x-client-secret": secret,
  };
}

function subscriptionHeaders(appId: string, secret: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-api-version": "2026-01-01",
    "x-client-id": appId,
    "x-client-secret": secret,
  };
}

type Db = ReturnType<typeof createClient>;

/** Extract subscription identifiers from v2023/v2025/v2026 webhook shapes. */
function subscriptionIds(payload: any) {
  const d = payload?.data || {};
  const details = d.subscription_details || {};
  const subscriptionId = String(
    d.subscription_id || details.subscription_id || payload.subscription_id || ""
  );
  const cfSubscriptionId = String(
    d.cf_subscription_id || details.cf_subscription_id || ""
  );
  const cfPaymentId = String(
    d.cf_payment_id || d.payment?.cf_payment_id || d.payment_id || ""
  );
  return { subscriptionId, cfSubscriptionId, cfPaymentId, data: d, details };
}

const AUTH_SUCCESS = ["SUCCESS", "ACTIVE", "AUTHORIZED", "AUTHORISED"];
const CANCEL_STATUSES = ["CANCELLED", "CUSTOMER_CANCELLED", "EXPIRED", "COMPLETED", "CARD_EXPIRED", "LINK_EXPIRED"];

/** Handle SUBSCRIPTION_* events. Returns null when the event is not a subscription event. */
async function handleSubscriptionEvent(
  payload: any,
  eventType: string,
  supabaseAdmin: Db,
  cashfreeAppId: string,
  cashfreeSecret: string,
  cashfreeEnv: string,
  cors: Record<string, string>
): Promise<Response | null> {
  const { subscriptionId, cfSubscriptionId, cfPaymentId, data, details } = subscriptionIds(payload);
  if (!subscriptionId || !/^[A-Za-z0-9_.-]{4,120}$/.test(subscriptionId)) {
    return json({ error: "Invalid subscription reference" }, 400, cors);
  }

  console.log("[Cashfree Webhook] subscription event:", eventType, "subscription:", subscriptionId);

  // Trust ONLY the stored subscription; never payload userId/planId/amount.
  const { data: dbSub, error: subErr } = await supabaseAdmin
    .from("cashfree_subscriptions")
    .select("subscription_id, cf_subscription_id, user_id, order_id, plan_id, recurring_amount, status")
    .eq("subscription_id", subscriptionId)
    .maybeSingle();

  if (subErr || !dbSub?.user_id) {
    console.error("[Cashfree Webhook] No stored subscription for:", subscriptionId);
    // Non-2xx so Cashfree retries in case this event beat our DB write.
    return json({ error: "Subscription not found" }, 500, cors);
  }

  // Authoritative re-fetch from Cashfree before any state change.
  const cfResponse = await fetch(
    `${baseUrlFor(cashfreeEnv)}/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      method: "GET",
      headers: subscriptionHeaders(cashfreeAppId, cashfreeSecret),
      signal: AbortSignal.timeout(10_000),
    }
  );
  const cfSub = await cfResponse.json().catch(() => ({}));

  if (!cfResponse.ok) {
    console.error("[Cashfree Webhook] Gateway could not confirm subscription:", subscriptionId, cfResponse.status);
    return json({ error: "Subscription not confirmed by gateway" }, 409, cors);
  }

  // Bind the gateway record to the DB record (prevents cross-account mix-ups).
  const gatewayCfId = String(cfSub.cf_subscription_id || "");
  if (
    cfSubscriptionId && dbSub.cf_subscription_id &&
    cfSubscriptionId !== dbSub.cf_subscription_id
  ) {
    return json({ error: "Subscription reference mismatch" }, 409, cors);
  }
  if (gatewayCfId && dbSub.cf_subscription_id && gatewayCfId !== String(dbSub.cf_subscription_id)) {
    return json({ error: "Gateway subscription mismatch" }, 409, cors);
  }

  const status = String(
    cfSub.subscription_status || details.subscription_status || data.subscription_status || ""
  ).toUpperCase();
  const authStatus = String(
    cfSub.authorization_details?.authorization_status ||
    data.authorization_details?.authorization_status ||
    data.authorizationStatus || ""
  ).toUpperCase();
  const rawAuthAmt =
    cfSub.authorization_details?.authorization_amount ??
    data.authorization_details?.authorization_amount;
  const authAmount = rawAuthAmt !== undefined && rawAuthAmt !== null ? Number(rawAuthAmt) : NaN;
  const nextChargeAt = cfSub.next_schedule_date || cfSub.subscription_first_charge_time || null;

  // ---- Mandate authorised: activate the 7-day trial via the hardened RPC ----
  const isAuthEvent = eventType === "SUBSCRIPTION_AUTH_STATUS";
  const isStatusEvent = eventType === "SUBSCRIPTION_STATUS_CHANGED" || eventType === "SUBSCRIPTION_STATUS_CHANGE";

  if (isAuthEvent || isStatusEvent) {
    if (!AUTH_SUCCESS.includes(authStatus) && status !== "ACTIVE") {
      // Record the status but do not grant access.
      await supabaseAdmin.rpc("mark_cashfree_subscription", {
        p_subscription_id: subscriptionId,
        p_status: status || "INITIALIZED",
        p_authorization_status: authStatus || null,
        p_next_charge_at: nextChargeAt,
      });
      return json({ status: "pending" }, 200, cors);
    }

    const { data: dbSubOrder } = await supabaseAdmin
      .from("orders")
      .select("amount")
      .eq("order_id", dbSub.order_id)
      .maybeSingle();
    const expectedAuthAmount = Number(dbSubOrder?.amount ?? dbSub.recurring_amount);
    const authTolerance = expectedAuthAmount <= 1 ? 0 : 1;
    if (!Number.isFinite(authAmount) || !Number.isFinite(expectedAuthAmount) || Math.abs(authAmount - expectedAuthAmount) > authTolerance) {
      console.error("[Cashfree Webhook] Unexpected authorisation amount:", authAmount, "expected:", expectedAuthAmount);
      return json({ error: "Authorisation amount mismatch" }, 409, cors);
    }

    const { error: rpcErr } = await supabaseAdmin.rpc("activate_user_subscription", {
      p_user_id: dbSub.user_id,
      p_order_id: dbSub.order_id,
      p_plan_id: dbSub.plan_id,
      p_cf_payment_id: cfPaymentId || String(cfSub.authorization_details?.payment_id || "") || null,
      p_payment_method: String(cfSub.authorization_details?.payment_group || data.payment_type || "UPI_AUTOPAY"),
      p_paid_amount: authAmount,
    });

    if (rpcErr) {
      console.error("[Cashfree Webhook] Trial activation failed:", subscriptionId, rpcErr.message);
      return json({ error: "Trial activation failed" }, 500, cors);
    }

    await supabaseAdmin.rpc("mark_cashfree_subscription", {
      p_subscription_id: subscriptionId,
      p_status: "ACTIVE",
      p_authorization_status: authStatus || "ACTIVE",
      p_next_charge_at: nextChargeAt,
    });

    console.log("[Cashfree Webhook] Activated AutoPay trial:", subscriptionId);
    return json({ status: "ok", activated: "trial" }, 200, cors);
  }

  // ---- Recurring charge success: extend VIP idempotently ----
  if (eventType === "SUBSCRIPTION_PAYMENT_SUCCESS") {
    let paidAmount = Number(
      data.payment_amount ?? data.amount ?? data.payment?.payment_amount ??
      data.order?.order_amount ?? data.payment_details?.amount ?? 0
    );

    // When the gateway gives us an order id, re-verify the PAID amount there.
    const cfOrderId = String(data.cf_order_id || data.order_id || "").trim();
    if (cfOrderId.length > 0) {
      const orderResponse = await fetch(
        `${baseUrlFor(cashfreeEnv)}/orders/${encodeURIComponent(cfOrderId)}`,
        {
          method: "GET",
          headers: orderHeaders(cashfreeAppId, cashfreeSecret),
          signal: AbortSignal.timeout(10_000),
        }
      );
      const cfOrder = await orderResponse.json().catch(() => ({}));
      if (!orderResponse.ok || cfOrder.order_status !== "PAID") {
        console.error("[Cashfree Webhook] Recurring payment not confirmed:", cfOrderId);
        return json({ error: "Payment not confirmed by gateway" }, 409, cors);
      }
      const cfCurrency = String(cfOrder.order_currency || "INR").toUpperCase();
      if (cfCurrency !== "INR") {
        console.error("[Cashfree Webhook] Recurring currency mismatch:", cfOrderId, cfCurrency);
        return json({ error: "Currency mismatch" }, 409, cors);
      }
      paidAmount = Number(cfOrder.order_amount);
    }

    if (!Number.isFinite(paidAmount) || paidAmount < Number(dbSub.recurring_amount) - 1) {
      console.error("[Cashfree Webhook] Renewal amount mismatch:", subscriptionId, paidAmount);
      return json({ error: "Amount mismatch" }, 409, cors);
    }
    if (status && !["ACTIVE", "ON_HOLD"].includes(status)) {
      return json({ error: "Subscription is not active" }, 409, cors);
    }
    if (!cfPaymentId) {
      return json({ error: "Missing payment reference" }, 400, cors);
    }

    const { error: renewErr } = await supabaseAdmin.rpc("activate_cashfree_subscription_renewal", {
      p_subscription_id: subscriptionId,
      p_cf_payment_id: cfPaymentId,
      p_paid_amount: paidAmount,
      p_next_charge_at: nextChargeAt,
    });

    if (renewErr) {
      console.error("[Cashfree Webhook] Renewal activation failed:", subscriptionId, renewErr.message);
      return json({ error: "Renewal activation failed" }, 500, cors);
    }

    console.log("[Cashfree Webhook] Renewed AutoPay:", subscriptionId, "payment:", cfPaymentId);
    return json({ status: "ok", activated: "renewal" }, 200, cors);
  }

  // ---- Cancellation / pause / other lifecycle events: record only ----
  if (isStatusEvent || CANCEL_STATUSES.includes(status)) {
    await supabaseAdmin.rpc("mark_cashfree_subscription", {
      p_subscription_id: subscriptionId,
      p_status: status || "UNKNOWN",
      p_authorization_status: authStatus || null,
      p_next_charge_at: nextChargeAt,
    });
  }

  return json({ status: "ignored" }, 200, cors);
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405, cors);
  }

  let webhookFingerprint = "";
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // ---- 1. Secret & Environment ----
    const cashfreeSecret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    const cashfreeAppId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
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

    if (!cashfreeSecret || !cashfreeAppId) {
      console.error("[Cashfree Webhook] CASHFREE_SECRET_KEY or CASHFREE_APP_ID not configured in Supabase secrets");
      return json({ error: "Webhook credentials not configured" }, 500, cors);
    }

    // ---- 2. Signature + freshness BEFORE any state change ----
    const rawBody = await req.text();
    const webhookSignature = req.headers.get("x-webhook-signature") || "";
    const webhookTimestamp = req.headers.get("x-webhook-timestamp") || "";

    if (!(await verifyCashfreeSignature(rawBody, webhookSignature, webhookTimestamp, cashfreeSecret))) {
      console.warn("[Cashfree Webhook] Rejected: invalid signature");
      return json({ error: "Invalid webhook signature" }, 401, cors);
    }
    if (!isFreshTimestamp(webhookTimestamp)) {
      console.warn("[Cashfree Webhook] Rejected: stale timestamp");
      return json({ error: "Stale webhook timestamp" }, 401, cors);
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return json({ error: "Invalid JSON" }, 400, cors);
    }

    const eventType = String(payload.type || payload.event || "").toUpperCase();
    console.log("[Cashfree Webhook] event:", eventType);

    // ---- Idempotency ledger: claim this logical event before any state change ----
    const subInfo = subscriptionIds(payload);
    const evtOrderId = String(
      payload.data?.order?.order_id || payload.orderId || payload.order_id || subInfo.subscriptionId || ""
    );
    const evtRefundId = eventType.includes("REFUND")
      ? String(
          payload.data?.refund?.cf_refund_id ||
          payload.data?.refund?.refund_id ||
          payload.refund?.cf_refund_id ||
          payload.refund?.refund_id ||
          payload.data?.cf_refund_id ||
          ""
        )
      : "";
    const evtRefundStatus = evtRefundId
      ? String(payload.data?.refund?.refund_status || payload.data?.refund_status || payload.refund?.refund_status || "").toUpperCase()
      : "";
    const evtPaymentId = evtRefundId
      ? `refund:${evtRefundId}${evtRefundStatus ? `:${evtRefundStatus}` : ""}`
      : payload.data?.payment?.cf_payment_id != null
      ? String(payload.data.payment.cf_payment_id)
      : String(payload.paymentId || subInfo.cfPaymentId || "");
    webhookFingerprint = await eventFingerprint(eventType, evtOrderId, evtPaymentId, rawBody);
    const claim = await claimEvent(supabaseAdmin, webhookFingerprint, eventType, evtOrderId, evtPaymentId, payload);
    if (claim.error) {
      console.error("[Cashfree Webhook] event ledger failed:", claim.error);
      return json({ error: "Event ledger unavailable" }, 500, cors);
    }
    if (!claim.isNew) {
      console.log("[Cashfree Webhook] duplicate event skipped:", webhookFingerprint.slice(0, 16));
      return json({ status: "duplicate" }, 200, cors);
    }

    // Every processing return is routed through done() so the ledger is finalised.
    const done = async (body: unknown, status: number, c: Record<string, string>): Promise<Response> => {
      const failed = status >= 500 || status === 409;
      await finishEvent(supabaseAdmin, webhookFingerprint, failed ? "ERROR" : "PROCESSED", failed ? "HTTP " + status : null);
      return json(body, status, c);
    };
    const doneResponse = async (response: Response): Promise<Response> => {
      const failed = response.status >= 500 || response.status === 409;
      await finishEvent(supabaseAdmin, webhookFingerprint, failed ? "ERROR" : "PROCESSED", failed ? "HTTP " + response.status : null);
      return response;
    };

    // ---- 3. Subscription lifecycle events ----
    if (eventType.startsWith("SUBSCRIPTION_")) {
      const response = await handleSubscriptionEvent(
        payload, eventType, supabaseAdmin, cashfreeAppId, cashfreeSecret, cashfreeEnv, cors
      );
      if (response) return await doneResponse(response);
    }

    // ---- 3b. Refund events ----
    if (eventType.includes("REFUND")) {
      const refundData = payload.data?.refund || payload.refund || {};
      const cfRefundIdRaw = String(refundData.cf_refund_id || payload.data?.cf_refund_id || "").trim();
      const merchantRefundIdRaw = String(refundData.refund_id || "").trim();
      const refundId = cfRefundIdRaw || merchantRefundIdRaw;
      const rfdOrderId = String(payload.data?.order?.order_id || payload.orderId || payload.order_id || "").trim();
      let refundStatus = String(refundData.refund_status || payload.data?.refund_status || "").toUpperCase();
      let verifiedRefundAmt = Number(refundData.refund_amount ?? payload.data?.refund_amount ?? NaN);

      const safeOrderId = /^[A-Za-z0-9_-]{4,80}$/.test(rfdOrderId);
      const safeRefundId = /^[A-Za-z0-9_-]{3,80}$/.test(refundId);

      if (safeOrderId && safeRefundId) {
        // Authoritatively re-verify refund status & amount from Cashfree Refunds API
        const cfRefundRes = await fetch(
          `${baseUrlFor(cashfreeEnv)}/orders/${encodeURIComponent(rfdOrderId)}/refunds`,
          {
            method: "GET",
            headers: orderHeaders(cashfreeAppId, cashfreeSecret),
            signal: AbortSignal.timeout(10_000),
          }
        );
        if (!cfRefundRes.ok) {
          console.error("[Cashfree Webhook] Refund verification API failed:", rfdOrderId, cfRefundRes.status);
          return await done({ error: "Refund not confirmed by gateway" }, cfRefundRes.status >= 500 ? 500 : 409, cors);
        }
        const cfRefundList = await cfRefundRes.json().catch(() => null);
        const matchRefund = Array.isArray(cfRefundList)
          ? cfRefundList.find((r: any) =>
              (cfRefundIdRaw && String(r?.cf_refund_id || "") === cfRefundIdRaw) ||
              (merchantRefundIdRaw && String(r?.refund_id || "") === merchantRefundIdRaw) ||
              String(r?.cf_refund_id || "") === refundId ||
              String(r?.refund_id || "") === refundId
            )
          : null;
        if (!matchRefund) {
          console.error("[Cashfree Webhook] Refund not found at gateway:", rfdOrderId, refundId);
          return await done({ error: "Refund not found at gateway" }, 409, cors);
        }

        refundStatus = String(matchRefund.refund_status || "").toUpperCase();
        verifiedRefundAmt = Number(matchRefund.refund_amount);
        const normalizedStatus =
          refundStatus === "SUCCESS" ? "SUCCESS" :
          refundStatus === "FAILED" || refundStatus === "CANCELLED" ? refundStatus : "PENDING";
        const resolvedMerchantRefundId = String(matchRefund.refund_id || merchantRefundIdRaw || refundId);
        const resolvedCfRefundId = String(matchRefund.cf_refund_id || cfRefundIdRaw || refundId);

        const orFilters: string[] = [];
        if (/^[A-Za-z0-9_-]{3,80}$/.test(resolvedCfRefundId)) orFilters.push(`cf_refund_id.eq.${resolvedCfRefundId}`);
        if (/^[A-Za-z0-9_-]{3,80}$/.test(resolvedMerchantRefundId)) orFilters.push(`refund_id.eq.${resolvedMerchantRefundId}`);

        const { data: refundedOrder } = await supabaseAdmin
          .from("orders")
          .select("user_id, amount, refunded_amount, currency")
          .eq("order_id", rfdOrderId)
          .maybeSingle();

        const { data: existingRefund } = orFilters.length > 0
          ? await supabaseAdmin
              .from("payment_refunds")
              .select("id")
              .or(orFilters.join(","))
              .limit(1)
              .maybeSingle()
          : { data: null };

        if (existingRefund?.id) {
          await supabaseAdmin
            .from("payment_refunds")
            .update({
              status: normalizedStatus,
              cf_refund_id: resolvedCfRefundId,
              gateway_response: matchRefund,
              processed_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingRefund.id);
        } else if (refundedOrder?.user_id && Number.isFinite(verifiedRefundAmt) && verifiedRefundAmt > 0) {
          await supabaseAdmin
            .from("payment_refunds")
            .insert({
              refund_id: resolvedMerchantRefundId,
              cf_refund_id: resolvedCfRefundId,
              order_id: rfdOrderId,
              user_id: refundedOrder.user_id,
              amount: verifiedRefundAmt,
              currency: String(refundedOrder.currency || "INR").toUpperCase(),
              reason: String(matchRefund.refund_note || "Gateway webhook refund").slice(0, 240),
              status: normalizedStatus,
              created_by: "WEBHOOK",
              gateway_response: matchRefund,
              processed_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
        }

        if (normalizedStatus === "SUCCESS" && Number.isFinite(verifiedRefundAmt) && verifiedRefundAmt > 0) {
          // Reconcile total refunded idempotently from payment_refunds ledger (prevents double-count)
          const { data: successRefundRows } = await supabaseAdmin
            .from("payment_refunds")
            .select("amount")
            .eq("order_id", rfdOrderId)
            .eq("status", "SUCCESS");
          const ledgerSum = (successRefundRows || []).reduce((acc: number, row: any) => {
            const amt = Number(row?.amount || 0);
            return acc + (Number.isFinite(amt) && amt > 0 ? amt : 0);
          }, 0);
          const totalRefunded = ledgerSum > 0 ? ledgerSum : verifiedRefundAmt;
          const orderTotal = Number(refundedOrder?.amount || 0);
          const isFullRefund = orderTotal > 0 && totalRefunded >= orderTotal;

          await supabaseAdmin
            .from("orders")
            .update({
              refunded_amount: Math.max(Number(refundedOrder?.refunded_amount || 0), totalRefunded),
              refund_status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
              updated_at: new Date().toISOString(),
            })
            .eq("order_id", rfdOrderId);

          if (isFullRefund) {
            await supabaseAdmin
              .from("user_subscriptions")
              .update({ status: "refunded", updated_at: new Date().toISOString() })
              .eq("order_id", rfdOrderId);

            if (refundedOrder?.user_id) {
              const { data: remainingActive } = await supabaseAdmin
                .from("user_subscriptions")
                .select("plan_id, expires_at")
                .eq("user_id", refundedOrder.user_id)
                .eq("status", "active")
                .gt("expires_at", new Date().toISOString())
                .order("expires_at", { ascending: false })
                .limit(1)
                .maybeSingle();

              await supabaseAdmin
                .from("profiles")
                .update(
                  remainingActive
                    ? {
                        is_premium: true,
                        premium_plan: remainingActive.plan_id,
                        premium_plan_id: remainingActive.plan_id,
                        premium_until: remainingActive.expires_at,
                        vip_expiry: remainingActive.expires_at,
                        updated_at: new Date().toISOString(),
                      }
                    : {
                        is_premium: false,
                        premium_plan: "free",
                        premium_plan_id: "free",
                        premium_until: null,
                        vip_expiry: null,
                        updated_at: new Date().toISOString(),
                      }
                )
                .eq("id", refundedOrder.user_id);
            }
          }
        }

        await supabaseAdmin.from("payment_audit_logs").insert({
          event_type: "WEBHOOK_REFUND_" + normalizedStatus,
          order_id: rfdOrderId,
          source: "WEBHOOK",
          details: {
            refund_id: resolvedMerchantRefundId,
            cf_refund_id: resolvedCfRefundId,
            status: normalizedStatus,
            amount: Number.isFinite(verifiedRefundAmt) ? verifiedRefundAmt : null,
          },
        });
      } else {
        console.warn("[Cashfree Webhook] Ignored malformed refund event identifiers");
      }
      return await done({ status: "refund_processed", refundId: safeRefundId ? refundId : null, orderId: safeOrderId ? rfdOrderId : null }, 200, cors);
    }

    // ---- 4. Ordinary one-time payment events ----
    const orderId = payload.data?.order?.order_id || payload.orderId || payload.order_id;
    const isSuccess = [
      "PAYMENT_SUCCESS_WEBHOOK", "PAYMENT.SUCCESS", "PAYMENT_SUCCESS",
      "ORDER.PAID", "ORDER_PAID",
    ].includes(eventType)
      || String(payload.data?.payment?.payment_status || payload.txStatus || "").toUpperCase() === "SUCCESS"
      || String(payload.data?.order?.order_status || "").toUpperCase() === "PAID";

    const isFailed = [
      "PAYMENT_FAILED_WEBHOOK", "PAYMENT.FAILED", "PAYMENT_FAILED",
      "ORDER.FAILED", "ORDER_FAILED"
    ].includes(eventType) || String(payload.data?.payment?.payment_status || "").toUpperCase() === "FAILED";

    const isUserDropped = [
      "PAYMENT_USER_DROPPED_WEBHOOK", "PAYMENT.USER_DROPPED", "PAYMENT_USER_DROPPED"
    ].includes(eventType) || String(payload.data?.payment?.payment_status || "").toUpperCase() === "USER_DROPPED";

    if (isFailed || isUserDropped) {
      if (typeof orderId === "string" && /^[A-Za-z0-9_-]{4,80}$/.test(orderId)) {
        await supabaseAdmin
          .from("orders")
          .update({
            status: isUserDropped ? "USER_DROPPED" : "FAILED",
            updated_at: new Date().toISOString(),
          })
          .eq("order_id", orderId)
          .in("status", ["PENDING", "PENDING_VERIFICATION"]);
      }
      return await done({ status: isUserDropped ? "user_dropped" : "failed", orderId }, 200, cors);
    }

    if (!isSuccess) {
      return await done({ status: "ignored" }, 200, cors);
    }

    if (typeof orderId !== "string" || !/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) {
      return await done({ error: "Invalid order reference" }, 400, cors);
    }

    // Trust ONLY the stored order; never payload userId/planId.
    const { data: dbOrder, error: orderErr } = await supabaseAdmin
      .from("orders")
      .select("order_id, user_id, plan_id, amount, currency")
      .eq("order_id", orderId)
      .maybeSingle();

    if (orderErr || !dbOrder?.user_id) {
      console.error("[Cashfree Webhook] No stored order for:", orderId);
      return await done({ error: "Order not found" }, 500, cors);
    }

    const cfResponse = await fetch(`${baseUrlFor(cashfreeEnv)}/orders/${encodeURIComponent(orderId)}`, {
      method: "GET",
      headers: orderHeaders(cashfreeAppId, cashfreeSecret),
      signal: AbortSignal.timeout(10_000),
    });
    const cfOrder = await cfResponse.json().catch(() => ({}));

    if (!cfResponse.ok || cfOrder.order_status !== "PAID") {
      console.error("[Cashfree Webhook] Gateway does not confirm PAID status for:", orderId);
      return await done({ error: "Payment not confirmed by gateway" }, 409, cors);
    }

    const paidAmount = Number(cfOrder.order_amount);
    const expectedOrderAmt = Number(dbOrder.amount);
    const maxTol = expectedOrderAmt <= 1 ? 0 : 1;
    const expectedCurr = String(dbOrder.currency || "INR").toUpperCase();
    const cfCurr = String(cfOrder.order_currency || expectedCurr).toUpperCase();
    if (!Number.isFinite(paidAmount) || !Number.isFinite(expectedOrderAmt) || Math.abs(paidAmount - expectedOrderAmt) > maxTol || cfCurr !== expectedCurr) {
      console.error("[Cashfree Webhook] Amount/currency mismatch for:", orderId);
      return await done({ error: "Amount mismatch" }, 409, cors);
    }

    const { error: rpcErr } = await supabaseAdmin.rpc("activate_user_subscription", {
      p_user_id: dbOrder.user_id,
      p_order_id: orderId,
      p_plan_id: dbOrder.plan_id,
      p_cf_payment_id: payload.data?.payment?.cf_payment_id
        ? String(payload.data.payment.cf_payment_id)
        : null,
      p_payment_method: payload.data?.payment?.payment_group || "ONLINE",
      p_paid_amount: paidAmount,
    });

    if (rpcErr) {
      console.error("[Cashfree Webhook] Activation failed for:", orderId, rpcErr.message);
      return await done({ error: "Activation failed" }, 500, cors);
    }

    console.log("[Cashfree Webhook] Activated order:", orderId);
    return await done({ status: "ok" }, 200, cors);
  } catch (err: any) {
    console.error("[Cashfree Webhook] Error:", err?.message || err);
    if (webhookFingerprint) {
      try { await finishEvent(createClient(Deno.env.get("SUPABASE_URL") || "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""), webhookFingerprint, "ERROR", err?.message || String(err)); } catch {}
    }
    return json({ error: "Internal server error" }, 500, cors);
  }
});
