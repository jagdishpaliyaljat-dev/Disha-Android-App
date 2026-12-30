import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

// Fixed plans. Unknown ids are rejected rather than silently mapped to the
// cheapest plan (which used to grant a 10-year "lifetime" subscription).
const PLANS: Record<string, { name: string; amount: number; days: number }> = {
  trial_weekly: { name: "1 Week Trial AutoPay Pass", amount: 1.00, days: 7 },
  weekly: { name: "1 Week Trial AutoPay Pass", amount: 1.00, days: 7 },
  monthly: { name: "1 Month Pass", amount: 10.00, days: 30 },
  quarterly: { name: "3 Months Booster Pass", amount: 29.00, days: 90 },
  half_yearly: { name: "6 Months Semester Pass", amount: 59.00, days: 180 },
  yearly: { name: "1 Year Super Pass", amount: 149.00, days: 365 },
  lifetime: { name: "Lifetime VIP Pass", amount: 249.00, days: 3650 },
};

// Plans that must be created as Cashfree SUBSCRIPTIONS (UPI AutoPay mandate),
// not as ordinary one-time orders.
const AUTOPAY_PLANS: Record<string, { trialDays: number; recurringPlanId: string }> = {
  trial_weekly: { trialDays: 7, recurringPlanId: "monthly" },
  weekly: { trialDays: 7, recurringPlanId: "monthly" },
};

// Public HTTPS origin registered/whitelisted with Cashfree. Configure with
// APP_URL (or NEXT_PUBLIC_APP_URL / SITE_URL) in Supabase Edge Function secrets.
// localhost/capacitor origins are NEVER accepted as return URLs.
const FALLBACK_RETURN_ORIGIN = "https://dishapyq.online";

function normalizeHttpsOrigin(raw: string | undefined | null): string {
  if (!raw || !raw.trim()) return "";
  try {
    const value = raw.trim();
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    if (url.protocol !== "https:") return "";
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.startsWith("::ffff:127.") || host.endsWith(".localhost") || host.startsWith("127.")) return "";
    return url.origin;
  } catch {
    return "";
  }
}

function configuredOrigins(): string[] {
  const explicit = normalizeHttpsOrigin(
    Deno.env.get("APP_URL") || Deno.env.get("NEXT_PUBLIC_APP_URL") || Deno.env.get("SITE_URL")
  );
  const fromEnv = (Deno.env.get("ALLOWED_RETURN_ORIGINS") || "")
    .split(",")
    .map((s) => normalizeHttpsOrigin(s))
    .filter(Boolean);
  return Array.from(new Set([explicit || FALLBACK_RETURN_ORIGIN, ...fromEnv]));
}

const DEFAULT_RETURN_ORIGIN = configuredOrigins()[0];

function corsHeaders(origin: string | null, allowed: string[]) {
  const allowedOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function safeReturnUrl(requested: unknown, orderId: string, allowed: string[]): string {
  const fallback = `${DEFAULT_RETURN_ORIGIN}/?order_id=${encodeURIComponent(orderId)}`;
  if (typeof requested !== "string" || !requested.startsWith("https://")) return fallback;
  try {
    const url = new URL(requested);
    if (!allowed.includes(url.origin)) return fallback;
    url.searchParams.set("order_id", orderId);
    return url.toString();
  } catch {
    return fallback;
  }
}

function makeId(prefix: string): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${Date.now()}_${suffix}`;
}

/** Configured payment methods for the mandate. UPI AutoPay only by default. */
function subscriptionPaymentMethods(): string[] {
  const configured = (Deno.env.get("CASHFREE_SUBSCRIPTION_PAYMENT_METHODS") || "upi")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => ["upi", "card", "enach"].includes(s));
  return configured.length ? Array.from(new Set(configured)) : ["upi"];
}

function isoAfterDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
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
  const returnOrigins = configuredOrigins();
  // These localhost entries are for CORS responses ONLY (native WebView needs
  // capacitor://localhost). They are NOT in `returnOrigins`, so safeReturnUrl
  // can never emit a localhost return URL to Cashfree.
  const corsOrigins = Array.from(new Set([
    ...returnOrigins,
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
  ]));
  const cors = corsHeaders(req.headers.get("Origin"), corsOrigins);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (isRateLimitedIp(req, 20)) {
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

    // ---- 1. MANDATORY caller authentication (no anonymous order creation) ----
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || token === supabaseAnonKey) {
      return new Response(JSON.stringify({ error: "Please sign in before making a payment." }), {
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

    // ---- 2. Gateway credentials (strictly from Deno.env secrets) ----
    const cashfreeAppId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
    const cashfreeSecret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    let cashfreeEnv = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();

    // Check DB row for admin gateway enable toggle & environment override
    const { data: gwRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();

    if (gwRow?.value?.cashfree?.enabled === false) {
      return new Response(JSON.stringify({ error: "Cashfree payments are currently disabled by the admin." }), {
        status: 403,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (gwRow?.value?.cashfree?.environment) {
      cashfreeEnv = String(gwRow.value.cashfree.environment).toUpperCase();
    }

    if (!cashfreeAppId || !cashfreeSecret) {
      console.error("[create-cashfree-order] CASHFREE_APP_ID or CASHFREE_SECRET_KEY is missing from Supabase secrets.");
      return new Response(JSON.stringify({ error: "Payment gateway credentials are not configured on server." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Safety Guard: Prevent accidental mix of TEST/SANDBOX app ID with PRODUCTION environment or vice versa
    const isTestKey = cashfreeAppId.startsWith("TEST") || cashfreeSecret.startsWith("cfsk_ma_test");
    const isProdEnv = cashfreeEnv === "PRODUCTION";
    if (isProdEnv && isTestKey) {
      console.error("[create-cashfree-order] Configuration Mismatch: Test credentials used with CASHFREE_ENV=PRODUCTION!");
      return new Response(JSON.stringify({ error: "Gateway environment mismatch: Test credentials cannot run in PRODUCTION mode." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    if (!isProdEnv && !isTestKey && cashfreeSecret.startsWith("cfsk_ma_prod")) {
      console.error("[create-cashfree-order] Configuration Mismatch: Live credentials used with CASHFREE_ENV=SANDBOX!");
      return new Response(JSON.stringify({ error: "Gateway environment mismatch: Live credentials cannot run in SANDBOX mode." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // ---- 3. Master VIP switch & CRM kill switch (admin panel). OFF => no payment may start. ----
    const [{ data: monetizationRow }, { data: crmConfigRow }] = await Promise.all([
      supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "monetization_config")
        .maybeSingle(),
      supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "app_global_configuration_live")
        .maybeSingle(),
    ]);

    if (crmConfigRow?.value?.killSwitches?.disablePayments === true) {
      return new Response(JSON.stringify({ error: "Payments are temporarily disabled for maintenance." }), {
        status: 503,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (monetizationRow?.value?.vip_enabled !== true) {
      return new Response(JSON.stringify({ error: "VIP program is currently turned off. The app is free right now." }), {
        status: 403,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // ---- 4. Body: only planId and returnUrl are accepted. Identity comes from JWT. ----
    const body = await req.json().catch(() => ({}));
    const planId = typeof body?.planId === "string" ? body.planId.trim() : "";
    if (!/^[A-Za-z0-9_-]{2,64}$/.test(planId)) {
      return new Response(JSON.stringify({ error: "Invalid subscription plan." }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // ---- 5. Authoritative plan + price from the admin panel; never from the browser ----
    const [{ data: dbPlanRow }, { data: configRow }] = await Promise.all([
      supabaseAdmin
        .from("subscription_plans")
        .select("id, name, hindi_name, amount, duration_days, duration_type, is_active, is_archived, is_autopay")
        .eq("id", planId)
        .maybeSingle(),
      supabaseAdmin
        .from("app_settings")
        .select("value")
        .eq("key", "premium_plans_config")
        .maybeSingle(),
    ]);

    const configuredPlans: any[] = Array.isArray(configRow?.value) ? configRow.value : [];
    const configuredPlan = configuredPlans.find((p: any) => p.id === planId);
    const fallbackPlan = PLANS[planId];

    if (dbPlanRow?.is_archived === true || (!dbPlanRow && !configuredPlan && !fallbackPlan)) {
      return new Response(JSON.stringify({ error: "This plan is no longer available." }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    if ((dbPlanRow && dbPlanRow.is_active === false) || (configuredPlan && configuredPlan.enabled === false)) {
      return new Response(JSON.stringify({ error: "This plan is currently disabled." }), {
        status: 403,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const dbAmount = Number(dbPlanRow?.amount);
    const configuredAmount = Number(configuredPlan?.amount);
    const hasValidDbAmount = Number.isFinite(dbAmount) && dbAmount > 0 && dbAmount < 1000000;
    const hasValidConfiguredAmount =
      Number.isFinite(configuredAmount) && configuredAmount > 0 && configuredAmount < 1000000;
    const baseOriginalAmount = hasValidDbAmount
      ? dbAmount
      : (hasValidConfiguredAmount ? configuredAmount : (fallbackPlan?.amount || 0));

    const resolvedDays =
      dbPlanRow?.duration_type === "lifetime"
        ? 36500
        : Number(dbPlanRow?.duration_days) > 0
          ? Number(dbPlanRow.duration_days)
          : (Number(configuredPlan?.durationDays) > 0
              ? Number(configuredPlan.durationDays)
              : (fallbackPlan?.days || 30));

    const plan = {
      name: dbPlanRow?.name || dbPlanRow?.hindi_name || configuredPlan?.name || configuredPlan?.hindiName || fallbackPlan?.name || "Disha VIP Pass",
      amount: baseOriginalAmount,
      days: resolvedDays,
    };

    if (!(plan.amount > 0)) {
      return new Response(JSON.stringify({ error: "This plan has no valid price." }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // ---- 5b. Block repeat purchase if active and outside renewal window ----
    const { data: setRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "subscription_renewal_window_days")
      .maybeSingle();

    const renewalWindowDays = Number.isFinite(Number(setRow?.value)) ? Number(setRow.value) : 7;

    const { data: activeSub } = await supabaseAdmin
      .from("user_subscriptions")
      .select("id, plan_id, expires_at")
      .eq("user_id", user.id)
      .eq("status", "active")
      .gt("expires_at", new Date().toISOString())
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (activeSub && activeSub.expires_at) {
      const expTime = new Date(activeSub.expires_at).getTime();
      const diffDays = Math.ceil((expTime - Date.now()) / (1000 * 60 * 60 * 24));
      if (diffDays > renewalWindowDays) {
        const formattedDate = new Date(activeSub.expires_at).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });
        return new Response(
          JSON.stringify({
            error: `Your VIP pass is already active until ${formattedDate} (${diffDays} days left). Renewal is only available in the last ${renewalWindowDays} days of your plan.`,
            code: "ALREADY_ACTIVE",
            expiresAt: activeSub.expires_at,
            daysLeft: diffDays,
          }),
          { status: 409, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }
    }

    const baseUrl = cashfreeEnv === "SANDBOX" || cashfreeEnv === "TEST"
      ? "https://sandbox.cashfree.com/pg"
      : "https://api.cashfree.com/pg";

    // ---- Optional Coupon Validation & Discount (validated BEFORE pending order reuse) ----
    let couponCode: string | null = null;
    let discountAmount: number = 0;
    const requestedCoupon = typeof body?.couponCode === "string" ? body.couponCode.trim().toUpperCase() : "";

    if (requestedCoupon) {
      const { data: couponRes, error: couponErr } = await supabaseAdmin.rpc("validate_and_apply_coupon", {
        p_code: requestedCoupon,
        p_plan_id: planId,
        p_amount: plan.amount,
        p_user_id: user.id,
      });

      if (couponErr || couponRes?.valid !== true) {
        return new Response(
          JSON.stringify({ error: couponRes?.error || "यह कूपन कोड अमान्य है या इस प्लान पर लागू नहीं है।" }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      couponCode = couponRes.code;
      discountAmount = Number(couponRes.discount_amount) || 0;
      const parsedFinal = Number(couponRes.final_amount);
      if (couponRes.final_amount !== undefined && couponRes.final_amount !== null && Number.isFinite(parsedFinal) && parsedFinal >= 0) {
        plan.amount = parsedFinal;
      }
    }

    const isAutoPayPlan =
      dbPlanRow?.is_autopay !== undefined && dbPlanRow?.is_autopay !== null
        ? Boolean(dbPlanRow.is_autopay)
        : (configuredPlan?.isAutoPay === true || Object.prototype.hasOwnProperty.call(AUTOPAY_PLANS, planId));

    // ---- 5c. Prevent duplicate pending orders (matching coupon, amount & AutoPay mode) ----
    if (!couponCode) {
      const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
      const { data: recentPending } = await supabaseAdmin
        .from("orders")
        .select("order_id, payment_session_id, status, amount, is_autopay, cf_subscription_id, recurring_amount, created_at")
        .eq("user_id", user.id)
        .eq("plan_id", planId)
        .eq("status", "PENDING")
        .is("coupon_code", null)
        .eq("is_autopay", isAutoPayPlan)
        .gt("created_at", oneMinuteAgo)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (recentPending && recentPending.payment_session_id && Number(recentPending.amount) === plan.amount) {
        return new Response(
          JSON.stringify({
            success: true,
            isAutoPay: Boolean(recentPending.is_autopay),
            orderId: recentPending.order_id,
            subscriptionId: recentPending.is_autopay ? recentPending.order_id : undefined,
            subscriptionSessionId: recentPending.is_autopay ? recentPending.payment_session_id : undefined,
            paymentSessionId: recentPending.payment_session_id,
            amount: Number(recentPending.amount),
            recurringAmount: recentPending.recurring_amount ? Number(recentPending.recurring_amount) : undefined,
            planId,
            planName: plan.name,
            environment: cashfreeEnv,
            appId: cashfreeAppId,
          }),
          { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }
    }

    // ======================================================================
    // 100% DISCOUNT COUPON (₹0 PAYABLE) SERVER-SIDE ACTIVATION BRANCH (MUST RUN BEFORE AUTOPAY)
    // ======================================================================
    if (plan.amount === 0 && couponCode) {
      const freeOrderId = makeId("DPYQ");
      const { error: freeDbErr } = await supabaseAdmin.from("orders").insert({
        order_id: freeOrderId,
        user_id: user.id,
        amount: 0,
        currency: "INR",
        plan_id: planId,
        status: "PENDING",
        payment_session_id: "COUPON_100_FREE",
        coupon_code: couponCode,
        discount_amount: discountAmount,
      });
      if (freeDbErr) {
        return new Response(JSON.stringify({ error: "Could not record your coupon order." }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const { error: actErr } = await supabaseAdmin.rpc("activate_user_subscription", {
        p_user_id: user.id,
        p_order_id: freeOrderId,
        p_plan_id: planId,
        p_cf_payment_id: `COUPON_${couponCode}`,
        p_payment_method: "coupon_100",
        p_paid_amount: 0,
      });
      if (actErr) {
        return new Response(JSON.stringify({ error: "Coupon activation failed." }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const { data: cRow } = await supabaseAdmin
        .from("coupons")
        .select("id, times_used")
        .eq("code", couponCode)
        .maybeSingle();
      if (cRow) {
        await supabaseAdmin.from("coupon_usages").insert({
          coupon_id: cRow.id,
          coupon_code: couponCode,
          user_id: user.id,
          order_id: freeOrderId,
          discount_applied: discountAmount,
        });
        await supabaseAdmin
          .from("coupons")
          .update({ times_used: (cRow.times_used || 0) + 1, updated_at: new Date().toISOString() })
          .eq("id", cRow.id);
      }
      return new Response(
        JSON.stringify({
          success: true,
          orderId: freeOrderId,
          freeActivation: true,
          isPremium: true,
          planId,
          amount: 0,
          currency: "INR",
        }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
      );
    }

    const customerEmail = user.email || `student_${user.id.slice(0, 8)}@disha-pyq.app`;
    const customerName = user.user_metadata?.full_name || user.user_metadata?.name || "Student Aspirant";
    const customerPhone = user.phone || "9999999999";
    const customer = {
      customer_id: user.id.substring(0, 50),
      customer_email: customerEmail,
      customer_phone: customerPhone,
      customer_name: customerName,
    };

    // ======================================================================
    // AUTOPAY BRANCH: create a Cashfree SUBSCRIPTION (UPI mandate), not an order
    // ======================================================================
    if (isAutoPayPlan && plan.amount > 0) {
      const autopay = {
        trialDays: plan.days,
        recurringPlanId: configuredPlan?.recurringPlanId || AUTOPAY_PLANS[planId]?.recurringPlanId || "monthly",
      };
      const recurringPlan = configuredPlans.find((p: any) => p.id === autopay.recurringPlanId);
      let recurringAmount = Number(recurringPlan?.amount) > 0
        ? Number(recurringPlan.amount)
        : (PLANS[autopay.recurringPlanId]?.amount || plan.amount);
      if (!(Number(recurringPlan?.amount) > 0)) {
        const { data: recDbPlan } = await supabaseAdmin
          .from("subscription_plans")
          .select("amount")
          .eq("id", autopay.recurringPlanId)
          .maybeSingle();
        if (Number(recDbPlan?.amount) > 0) {
          recurringAmount = Number(recDbPlan.amount);
        }
      }

      const subscriptionId = makeId("DTSUB");          // merchant-generated id
      const orderId = subscriptionId;                 // 1:1 with the mandate order
      const returnUrl = new URL(safeReturnUrl(body?.returnUrl, orderId, returnOrigins));
      returnUrl.searchParams.set("subscription_id", subscriptionId);
      returnUrl.searchParams.set("autopay", "1");

      const subscriptionPayload = {
        subscription_id: subscriptionId,
        customer_details: customer,
        plan_details: {
          plan_name: "Disha PYQ VIP Monthly AutoPay",
          plan_type: "PERIODIC",
          plan_amount: recurringAmount,
          plan_max_amount: recurringAmount,
          plan_max_cycles: 24,
          plan_intervals: 1,
          plan_interval_type: "MONTH",
          plan_currency: "INR",
          plan_note: `Disha PYQ ${plan.name} -> monthly recurring`,
        },
        authorization_details: {
          // ₹1 is charged immediately as the 7-day trial fee and is NOT refunded.
          authorization_amount: plan.amount,
          authorization_amount_refund: false,
          payment_methods: subscriptionPaymentMethods(),
        },
        // Trial ends here; the first ₹49 debit is scheduled after 7 days.
        subscription_first_charge_time: isoAfterDays(autopay.trialDays),
        subscription_expiry_time: isoAfterDays(365),
        subscription_meta: {
          return_url: returnUrl.toString(),
          notification_channel: ["EMAIL"],
        },
        subscription_note: `Disha PYQ ${plan.name}`,
        subscription_tags: {
          plan_id: planId,
          user_id: user.id.substring(0, 50),
          order_id: orderId,
        },
      };

      const cfResponse = await fetch(`${baseUrl}/subscriptions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-version": "2026-01-01",
          "x-client-id": cashfreeAppId,
          "x-client-secret": cashfreeSecret,
          "x-idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify(subscriptionPayload),
        signal: AbortSignal.timeout(15000),
      });
      const cfData = await cfResponse.json().catch(() => ({}));

      if (!cfResponse.ok || !cfData.subscription_session_id || !cfData.cf_subscription_id) {
        const cfMsg = String(cfData?.message || cfData?.code || "");
        console.error("[create-cashfree-order] Cashfree rejected subscription:",
          cfResponse.status, cfMsg, JSON.stringify(cfData));

        // If Cashfree Subscriptions/AutoPay is not yet activated on this merchant
        // profile ("Profile is inactive"), fall back to a standard one-time PG
        // order for the trial amount so students can still pay & unlock the trial.
        const isProfileInactive =
          cfResponse.status === 403
            ? /inactive|not\s*enabled|not\s*active/i.test(cfMsg)
            : /profile\s*is\s*inactive|subscription.*not\s*(enabled|active)|merchant.*not\s*enabled/i.test(cfMsg);

        if (!isProfileInactive) {
          return new Response(JSON.stringify({ error: "Could not start AutoPay. Please try again." }), {
            status: 502,
            headers: { ...cors, "Content-Type": "application/json" },
          });
        }
        console.warn("[create-cashfree-order] Falling back to one-time PG order for plan:", planId);
      } else {

      const firstChargeAt = cfData.subscription_first_charge_time
        ? new Date(cfData.subscription_first_charge_time).toISOString()
        : isoAfterDays(autopay.trialDays);

      // Persist BEFORE handing the session to the browser.
      const { error: orderErr } = await supabaseAdmin.from("orders").insert({
        order_id: orderId,
        user_id: user.id,
        amount: plan.amount,                 // ₹1 trial authorisation charge
        currency: "INR",
        plan_id: planId,
        status: "PENDING",
        payment_session_id: cfData.subscription_session_id,
        is_autopay: true,
        cf_subscription_id: String(cfData.cf_subscription_id),
        recurring_amount: recurringAmount,
        next_charge_at: firstChargeAt,
        subscription_status: cfData.subscription_status || "INITIALIZED",
      });

      if (orderErr) {
        console.error("[create-cashfree-order] Failed to persist subscription order:", orderErr.message);
        return new Response(JSON.stringify({ error: "Could not record your AutoPay. Please try again." }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }

      const { error: subErr } = await supabaseAdmin.from("cashfree_subscriptions").insert({
        subscription_id: subscriptionId,
        cf_subscription_id: String(cfData.cf_subscription_id),
        user_id: user.id,
        order_id: orderId,
        plan_id: planId,
        recurring_amount: recurringAmount,
        trial_days: autopay.trialDays,
        status: cfData.subscription_status || "INITIALIZED",
        authorization_status: cfData.authorization_details?.authorization_status || "INITIALIZED",
        next_charge_at: firstChargeAt,
      });

      if (subErr) {
        console.error("[create-cashfree-order] Failed to persist subscription state:", subErr.message);
        await supabaseAdmin.from("orders").delete().eq("order_id", orderId).eq("status", "PENDING");
        return new Response(JSON.stringify({ error: "Could not record your AutoPay. Please try again." }), {
          status: 500,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          isAutoPay: true,
          orderId,
          subscriptionId,
          subscriptionSessionId: cfData.subscription_session_id,
          // Alias so generic checkout launchers keep working.
          paymentSessionId: cfData.subscription_session_id,
          amount: plan.amount,
          recurringAmount,
          trialDays: autopay.trialDays,
          planId,
          planName: plan.name,
          environment: cashfreeEnv,
          appId: cashfreeAppId,
        }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
      );
      }
    }

    // ======================================================================
    // NORMAL ONE-TIME ORDER BRANCH
    // ======================================================================
    const orderId = makeId("DPYQ");

    const orderPayload = {
      order_id: orderId,
      order_amount: plan.amount,
      order_currency: "INR",
      customer_details: customer,
      order_meta: {
        return_url: safeReturnUrl(body?.returnUrl, orderId, returnOrigins),
        notify_url: `${supabaseUrl}/functions/v1/cashfree-webhook`,
      },
      order_note: `Disha PYQ - ${plan.name}`,
      order_tags: { plan_id: planId, user_id: user.id },
    };

    const cfResponse = await fetch(`${baseUrl}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": "2025-01-01",
        "x-client-id": cashfreeAppId,
        "x-client-secret": cashfreeSecret,
      },
      body: JSON.stringify(orderPayload),
      signal: AbortSignal.timeout(15000),
    });
    const cfData = await cfResponse.json().catch(() => ({}));

    if (!cfResponse.ok || !cfData.payment_session_id) {
      console.error("[create-cashfree-order] Cashfree rejected order:", cfResponse.status, cfData?.message || cfData?.code);
      return new Response(JSON.stringify({ error: "Could not start payment. Please try again." }), {
        status: 502,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const { error: dbError } = await supabaseAdmin.from("orders").insert({
      order_id: orderId,
      user_id: user.id,
      amount: plan.amount,
      currency: "INR",
      plan_id: planId,
      status: "PENDING",
      payment_session_id: cfData.payment_session_id,
      coupon_code: couponCode,
      discount_amount: discountAmount,
    });

    if (dbError) {
      console.error("[create-cashfree-order] Failed to persist order:", dbError.message);
      return new Response(JSON.stringify({ error: "Could not record your order. Please try again." }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Note: For paid Cashfree orders, coupon_usages & coupons.times_used are recorded atomically
    // inside activate_user_subscription() once payment is confirmed PAID (prevents burning coupons on abandoned checkouts).

    return new Response(
      JSON.stringify({
        success: true,
        isAutoPay: false,
        orderId,
        paymentSessionId: cfData.payment_session_id,
        amount: plan.amount,
        originalAmount: baseOriginalAmount,
        discountAmount,
        couponCode,
        currency: "INR",
        planId,
        planName: plan.name,
        environment: cashfreeEnv,
        // Public app id only (no secret) — needed by native Capacitor SDK
        appId: cashfreeAppId,
        customerName: customer.customer_name,
        customerEmail: customer.customer_email,
        customerPhone: customer.customer_phone,
      }),
      { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
    );
  } catch (err: any) {
    console.error("[create-cashfree-order] Exception:", err?.message || err);
    return new Response(JSON.stringify({ error: "Internal server error." }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
