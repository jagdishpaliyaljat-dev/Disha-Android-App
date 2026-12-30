import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit } from "../_shared/rateLimit.ts";

// Admin allow-list is managed from the admin panel via app_settings.key =
// 'admin_emails'. The hardcoded list below is only a bootstrap fallback used
// when that setting has never been written (old projects / fresh installs).
const FALLBACK_ADMIN_EMAILS = [
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
];

async function configuredAdminEmails(supabaseAdmin: any): Promise<Set<string>> {
  const emails = new Set(FALLBACK_ADMIN_EMAILS.map((e) => e.toLowerCase()));
  try {
    const { data } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", "admin_emails")
      .maybeSingle();
    const raw: unknown = Array.isArray(data?.value)
      ? data.value
      : Array.isArray((data?.value as any)?.emails)
        ? (data.value as any).emails
        : [];
    for (const item of raw as unknown[]) {
      const email = String(item || "").trim().toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) emails.add(email);
    }
  } catch (err: any) {
    console.warn("[admin-manage-orders] Could not load admin_emails setting:", err?.message || err);
  }
  return emails;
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
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}



// Per-instance IP rate limit (E2E audit P1-3). In-memory map resets on cold
// start — a defence-in-depth throttle against order/push spam, not a
// distributed quota. Sibling of the admin-crm-config pattern.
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
    key: `fn:admin-manage-orders:ip:${ip}`,
    limit: limitPerMinute,
    windowMs: 60_000,
    fallbackMap: rateLimitHits,
  });
  return !res.allowed;
}
Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (await isRateLimitedIp(req, 120)) {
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

    // ---- MANDATORY admin authentication (signed JWT only) ----
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token || token === supabaseAnonKey) {
      return new Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const authClient = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Session expired" }), {
        status: 401,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const adminEmails = await configuredAdminEmails(supabaseAdmin);
    const { data: callerProfile } = await supabaseAdmin
      .from("profiles")
      .select("role, staff_role, staff_status")
      .eq("id", user.id)
      .maybeSingle();

    const isSuspendedStaff = String(callerProfile?.staff_status || "").toLowerCase() === "suspended";
    const staffRole = String(callerProfile?.staff_role || "").toLowerCase();
    const isAdmin =
      !isSuspendedStaff &&
      (user.app_metadata?.role === "admin" ||
        user.app_metadata?.role === "super_admin" ||
        ["admin", "super_admin", "finance_manager", "monetization_manager"].includes(staffRole) ||
        String(callerProfile?.role || "").toLowerCase() === "admin" ||
        adminEmails.has(String(user.email || "").toLowerCase()));

    if (!isAdmin) {
      console.warn("[admin-manage-orders] Rejected non-admin caller:", user.email);
      return new Response(JSON.stringify({ error: "Administrator access required" }), {
        status: 403,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    const isSuperOrAdmin =
      user.app_metadata?.role === "admin" ||
      user.app_metadata?.role === "super_admin" ||
      ["admin", "super_admin"].includes(staffRole) ||
      ["admin", "super_admin"].includes(String(callerProfile?.role || "").toLowerCase()) ||
      adminEmails.has(String(user.email || "").toLowerCase());
    const canManageFinance = isSuperOrAdmin || staffRole === "finance_manager";
    const canManageMonetization = isSuperOrAdmin || staffRole === "monetization_manager";

    const json = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), {
        status,
        headers: { ...cors, "Content-Type": "application/json" },
      });

    const ADMIN_ONLY_ACTIONS = new Set([
      "grant_vip", "revoke_vip", "extend_subscription", "cancel_subscription",
      "delete_coupon", "delete_campaign", "test_gateway",
    ]);
    const FINANCE_ACTIONS = new Set([
      "list", "list_subscriptions", "list_refunds", "initiate_refund", "sync_refund_status",
      "batch_reconcile", "reconcile_order", "approve", "reject", "list_invoices",
      "list_webhook_events", "list_audit_logs",
    ]);
    const MONETIZATION_ACTIONS = new Set([
      "list_coupons", "create_coupon", "update_coupon", "list_campaigns",
      "create_campaign", "update_campaign", "list_referrals", "update_referral_reward",
      "list_abandoned_checkouts", "send_recovery_alert", "list_business_alerts",
      "acknowledge_alert", "queue_renewal_reminder",
    ]);
    if (ADMIN_ONLY_ACTIONS.has(action) && !isSuperOrAdmin) {
      return json({ error: "Admin or Super Admin role required for this action" }, 403);
    }
    if (FINANCE_ACTIONS.has(action) && !canManageFinance) {
      return json({ error: "Finance Manager or Admin role required for this action" }, 403);
    }
    if (MONETIZATION_ACTIONS.has(action) && !canManageMonetization) {
      return json({ error: "Monetization Manager or Admin role required for this action" }, 403);
    }

    // ---- Gateway credentials & environment ----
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
    const baseUrl = cashfreeEnv === "SANDBOX" || cashfreeEnv === "TEST"
      ? "https://sandbox.cashfree.com/pg"
      : "https://api.cashfree.com/pg";

    // ---- 1. LIST ORDERS (filterable, searchable, rich columns) ----
    if (action === "list") {
      const filter = String(body?.status || "all").toLowerCase();
      const requestedLimit = Number(body?.limit);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 500) : 100;
      const search = String(body?.search || "").trim().toLowerCase();
      // Scan a wider window when a text filter is active so older matching orders aren't clipped pre-filter
      const fetchLimit = search ? Math.max(limit, 1000) : limit;

      let query = supabaseAdmin
        .from("orders")
        .select("order_id, user_id, user_email, user_name, amount, plan_id, payment_method, status, utr_number, admin_notes, cf_payment_id, created_at, paid_at, coupon_code, discount_amount, refund_status, refunded_amount, invoice_number")
        .order("created_at", { ascending: false })
        .limit(fetchLimit);

      if (filter === "pending") {
        query = query.in("status", ["PENDING", "PENDING_VERIFICATION"]);
      } else if (filter === "paid") {
        query = query.eq("status", "PAID");
      } else if (filter === "failed") {
        query = query.in("status", ["FAILED", "REJECTED"]);
      } else if (filter === "refunded") {
        query = query.in("refund_status", ["REFUNDED", "PARTIALLY_REFUNDED"]);
      }

      const { data, error } = await query;
      if (error) {
        console.error("[admin-manage-orders] List failed:", error.message);
        return json({ error: "Could not load orders" }, 500);
      }

      let orders = data || [];

      // Fill missing student identity from profiles
      const missingIds = Array.from(new Set(
        orders.filter((o: any) => !o.user_email || !o.user_name).map((o: any) => o.user_id)
      ));
      if (missingIds.length > 0) {
        const { data: profiles } = await supabaseAdmin
          .from("profiles")
          .select("id, email, display_name")
          .in("id", missingIds);
        const map = new Map((profiles || []).map((p: any) => [p.id, p]));
        for (const order of orders as any[]) {
          const p: any = map.get(order.user_id);
          if (p) {
            order.user_email = order.user_email || p.email || null;
            order.user_name = order.user_name || p.display_name || null;
          }
        }
      }

      if (search) {
        orders = orders.filter((o: any) =>
          String(o.order_id || "").toLowerCase().includes(search) ||
          String(o.user_email || "").toLowerCase().includes(search) ||
          String(o.user_name || "").toLowerCase().includes(search) ||
          String(o.utr_number || "").toLowerCase().includes(search) ||
          String(o.cf_payment_id || "").toLowerCase().includes(search) ||
          String(o.coupon_code || "").toLowerCase().includes(search)
        );
      }

      return json({ success: true, orders: orders.slice(0, limit) });
    }

    // ---- 2. MONETIZATION ANALYTICS (Real-time verified metrics) ----
    if (action === "stats" || action === "monetization_analytics") {
      const { data: ordersData, error: ordersErr } = await supabaseAdmin
        .from("orders")
        .select("order_id, user_id, amount, plan_id, payment_method, status, created_at, paid_at, refund_status, refunded_amount")
        .order("created_at", { ascending: false })
        .limit(10000);

      if (ordersErr) {
        console.error("[admin-manage-orders] monetization_analytics query failed:", ordersErr.message);
        return json({ error: "Could not compute analytics" }, 500);
      }

      const orders = ordersData || [];
      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;

      let grossRevenue = 0;
      let netRevenue = 0;
      let revenueToday = 0;
      let revenue7d = 0;
      let revenue30d = 0;
      let paidOrdersCount = 0;
      let pendingOrdersCount = 0;
      let failedOrdersCount = 0;
      let refundedOrdersCount = 0;
      let totalRefundedAmount = 0;

      const planBreakdown: Record<string, { count: number; revenue: number }> = {};
      const methodBreakdown: Record<string, { count: number; revenue: number }> = {};
      const dailyTrendMap: Record<string, { date: string; gross: number; orders: number }> = {};

      // Seed 14 days for trend
      for (let i = 13; i >= 0; i--) {
        const d = new Date(now - i * dayMs).toISOString().split("T")[0];
        dailyTrendMap[d] = { date: d, gross: 0, orders: 0 };
      }

      for (const o of orders) {
        const amt = Number(o.amount) || 0;
        const refAmt = Number(o.refunded_amount) || 0;
        const paidTime = o.paid_at ? new Date(o.paid_at).getTime() : new Date(o.created_at).getTime();
        const dateStr = new Date(paidTime).toISOString().split("T")[0];

        if (o.status === "PAID") {
          paidOrdersCount++;
          grossRevenue += amt;
          totalRefundedAmount += refAmt;

          if (now - paidTime <= dayMs) {
            revenueToday += amt;
          }
          if (now - paidTime <= 7 * dayMs) {
            revenue7d += amt;
          }
          if (now - paidTime <= 30 * dayMs) {
            revenue30d += amt;
          }

          if (dailyTrendMap[dateStr]) {
            dailyTrendMap[dateStr].gross += amt;
            dailyTrendMap[dateStr].orders += 1;
          }

          // Plan breakdown
          const pId = o.plan_id || "unknown";
          if (!planBreakdown[pId]) planBreakdown[pId] = { count: 0, revenue: 0 };
          planBreakdown[pId].count += 1;
          planBreakdown[pId].revenue += amt;

          // Method breakdown
          const method = o.payment_method || "ONLINE";
          if (!methodBreakdown[method]) methodBreakdown[method] = { count: 0, revenue: 0 };
          methodBreakdown[method].count += 1;
          methodBreakdown[method].revenue += amt;
        } else if (o.status === "PENDING" || o.status === "PENDING_VERIFICATION") {
          pendingOrdersCount++;
        } else if (o.status === "FAILED" || o.status === "REJECTED") {
          failedOrdersCount++;
        }

        if (o.refund_status === "REFUNDED" || o.refund_status === "PARTIALLY_REFUNDED") {
          refundedOrdersCount++;
        }
      }

      netRevenue = Math.max(0, grossRevenue - totalRefundedAmount);
      const aov = paidOrdersCount > 0 ? Math.round((grossRevenue / paidOrdersCount) * 100) / 100 : 0;
      const mrr = Math.round(revenue30d * 100) / 100;
      const arr = Math.round(mrr * 12 * 100) / 100;

      // Active subscriptions count
      const { count: activeSubsCount } = await supabaseAdmin
        .from("user_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString());

      // Abandoned checkouts count
      const { count: abandonedCount } = await supabaseAdmin
        .from("abandoned_checkouts")
        .select("id", { count: "exact", head: true })
        .eq("recovery_status", "UNRECOVERED");

      const analytics = {
        totalOrders: orders.length,
        paidOrders: paidOrdersCount,
        pendingOrders: pendingOrdersCount,
        failedOrders: failedOrdersCount,
        refundedOrders: refundedOrdersCount,
        activeSubscriptions: activeSubsCount || 0,
        abandonedCheckouts: abandonedCount || 0,
        grossRevenue: Math.round(grossRevenue * 100) / 100,
        netRevenue: Math.round(netRevenue * 100) / 100,
        totalRefundedAmount: Math.round(totalRefundedAmount * 100) / 100,
        revenueToday: Math.round(revenueToday * 100) / 100,
        revenue7d: Math.round(revenue7d * 100) / 100,
        revenue30d: mrr,
        mrr,
        arr,
        aov,
        conversionRate: orders.length > 0 ? Math.round((paidOrdersCount / orders.length) * 1000) / 10 : 0,
        planBreakdown,
        methodBreakdown,
        dailyTrend: Object.values(dailyTrendMap),
      };

      return json({ success: true, stats: analytics, analytics });
    }

    // ---- 3. SUBSCRIPTIONS (List, Extend, Cancel) ----
    if (action === "list_subscriptions") {
      const filter = String(body?.status || "all").toLowerCase();
      const requestedLimit = Number(body?.limit);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 200) : 100;
      const search = String(body?.search || "").trim().toLowerCase();

      let query = supabaseAdmin
        .from("user_subscriptions")
        .select("id, user_id, plan_id, order_id, status, starts_at, expires_at, created_at, updated_at")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (filter === "active") {
        query = query.eq("status", "active").gt("expires_at", new Date().toISOString());
      } else if (filter === "expired") {
        query = query.or(`status.eq.expired,expires_at.lte.${new Date().toISOString()}`);
      } else if (filter === "cancelled") {
        query = query.eq("status", "cancelled");
      }

      const { data, error } = await query;
      if (error) return json({ error: "Could not load subscriptions" }, 500);

      const subs = data || [];
      const userIds = Array.from(new Set(subs.map((s: any) => s.user_id)));
      let profileMap = new Map<string, any>();
      if (userIds.length > 0) {
        const { data: profiles } = await supabaseAdmin
          .from("profiles")
          .select("id, email, display_name, phone, is_premium")
          .in("id", userIds);
        profileMap = new Map((profiles || []).map((p: any) => [p.id, p]));
      }

      let enriched = subs.map((s: any) => {
        const p = profileMap.get(s.user_id);
        const isCurrentlyActive = s.status === "active" && (!s.expires_at || new Date(s.expires_at) > new Date());
        return {
          ...s,
          user_email: p?.email || null,
          user_name: p?.display_name || null,
          user_phone: p?.phone || null,
          is_active: isCurrentlyActive,
        };
      });

      if (search) {
        enriched = enriched.filter((s: any) =>
          String(s.user_email || "").toLowerCase().includes(search) ||
          String(s.user_name || "").toLowerCase().includes(search) ||
          String(s.user_id || "").toLowerCase().includes(search) ||
          String(s.plan_id || "").toLowerCase().includes(search)
        );
      }

      return json({ success: true, subscriptions: enriched });
    }

    if (action === "extend_subscription") {
      const userId = String(body?.userId || "").trim();
      const rawDays = Number(body?.days);
      const reason = String(body?.reason || "Admin granted extension");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) || !Number.isFinite(rawDays) || rawDays < 1 || rawDays > 3650) {
        return json({ error: "Invalid user UUID or days (1..3650) for subscription extension" }, 400);
      }
      const days = Math.trunc(rawDays);

      const { data: res, error } = await supabaseAdmin.rpc("extend_user_subscription", {
        p_user_id: userId,
        p_days: days,
        p_reason: reason,
        p_admin_email: user.email || "admin",
      });
      if (error) {
        console.error("[admin-manage-orders] extend_subscription failed:", error.message);
        return json({ error: "Failed to extend subscription" }, 500);
      }
      return json({ success: true, ...res });
    }

    if (action === "cancel_subscription") {
      const userId = String(body?.userId || "").trim();
      const reason = String(body?.reason || "Admin cancelled subscription");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ error: "Valid user UUID is required" }, 400);
      }

      const { data: res, error } = await supabaseAdmin.rpc("cancel_user_subscription", {
        p_user_id: userId,
        p_reason: reason,
        p_admin_email: user.email || "admin",
      });
      if (error) {
        console.error("[admin-manage-orders] cancel_subscription failed:", error.message);
        return json({ error: "Failed to cancel subscription" }, 500);
      }
      return json({ success: true, ...res });
    }

    // ---- 4. REFUNDS (List, Initiate, Sync with Cashfree) ----
    if (action === "list_refunds") {
      const { data, error } = await supabaseAdmin
        .from("payment_refunds")
        .select("id, refund_id, order_id, user_id, amount, currency, reason, status, cf_refund_id, cf_order_id, created_by, processed_at, created_at")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        console.error("[admin-manage-orders] list_refunds failed:", error.message);
        return json({ error: "Could not load refunds" }, 500);
      }
      return json({ success: true, refunds: data || [] });
    }

    if (action === "initiate_refund") {
      const orderId = String(body?.orderId || "").trim();
      const amount = Number(body?.amount);
      const reason = String(body?.reason || "Customer requested refund").trim();

      if (!/^[A-Za-z0-9_.-]{4,120}$/.test(orderId) || !Number.isFinite(amount) || amount <= 0) {
        return json({ error: "Invalid refund order or amount" }, 400);
      }

      const { data: order, error: orderErr } = await supabaseAdmin
        .from("orders")
        .select("order_id, user_id, amount, status, cf_payment_id, refunded_amount")
        .eq("order_id", orderId)
        .maybeSingle();

      if (orderErr || !order) return json({ error: "Order not found" }, 404);
      if (order.status !== "PAID") return json({ error: "Only PAID orders can be refunded" }, 400);

      const alreadyRefunded = Number(order.refunded_amount || 0);
      const remainingRefundable = Number(order.amount || 0) - alreadyRefunded;
      if (!Number.isFinite(remainingRefundable) || amount > remainingRefundable + 0.01) {
        return json({ error: "Refund amount exceeds remaining refundable balance" }, 400);
      }

      let cfRefundId: string | null = null;
      let cfRefundRef: string | null = null;

      // If it's a Cashfree order, call Cashfree PG Refunds API and abort if gateway fails
      if (order.cf_payment_id) {
        if (!cashfreeAppId || !cashfreeSecret) {
          return json({ error: "Gateway credentials missing for Cashfree refund" }, 500);
        }
        try {
          cfRefundRef = `RFD_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
          const cfRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}/refunds`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-version": "2025-01-01",
              "x-client-id": cashfreeAppId,
              "x-client-secret": cashfreeSecret,
            },
            body: JSON.stringify({
              refund_amount: amount,
              refund_id: cfRefundRef,
              refund_note: reason,
              refund_speed: "STANDARD",
            }),
            signal: AbortSignal.timeout(15000),
          });
          const cfData = await cfRes.json().catch(() => ({}));
          if (!cfRes.ok || !cfData.cf_refund_id) {
            console.error("[admin-manage-orders] Cashfree refund API failed:", cfRes.status, cfData?.code || cfData?.message);
            return json({ error: "Cashfree refund API rejected or failed. No local refund recorded." }, 502);
          }
          cfRefundId = String(cfData.cf_refund_id);
        } catch (e: any) {
          console.error("[admin-manage-orders] Cashfree refund fetch error:", e?.message);
          return json({ error: "Could not reach Cashfree Refunds API." }, 502);
        }
      }

      const { data: refundResult, error: rpcErr } = await supabaseAdmin.rpc("initiate_order_refund", {
        p_order_id: orderId,
        p_amount: amount,
        p_reason: reason,
        p_admin_email: user.email || "admin",
        p_cf_refund_id: cfRefundId,
      });

      if (rpcErr) {
        console.error(
          "[admin-manage-orders] CRITICAL: initiate_order_refund DB RPC failed after gateway call:",
          { orderId, cfRefundId, cfRefundRef, error: rpcErr.message }
        );
        return json({ error: "Refund recording failed — please reconcile manually with gateway refund ID" }, 500);
      }

      if (cfRefundRef && cfRefundId) {
        await supabaseAdmin
          .from("payment_refunds")
          .update({ refund_id: cfRefundRef, status: "PENDING" })
          .eq("cf_refund_id", cfRefundId);
      }
      return json({ success: true, ...refundResult, refund_id: cfRefundRef || (refundResult as any)?.refund_id, cf_refund_id: cfRefundId });
    }

    if (action === "sync_refund_status") {
      const refundId = String(body?.refundId || "").trim();
      const orderId = String(body?.orderId || "").trim();
      if (!orderId || !refundId) return json({ error: "orderId and refundId are required" }, 400);

      if (!cashfreeAppId || !cashfreeSecret) {
        return json({ error: "Gateway credentials missing" }, 500);
      }

      const cfRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}/refunds/${encodeURIComponent(refundId)}`, {
        headers: {
          "x-api-version": "2025-01-01",
          "x-client-id": cashfreeAppId,
          "x-client-secret": cashfreeSecret,
        },
        signal: AbortSignal.timeout(15000),
      });
      const cfData = await cfRes.json().catch(() => ({}));
      if (!cfRes.ok) {
        console.error("[admin-manage-orders] sync_refund_status Cashfree failed:", cfRes.status, cfData?.message || cfData?.code);
        return json({ error: "Gateway lookup failed" }, 502);
      }

      const cfStatus = String(cfData.refund_status || "").toUpperCase();
      if (cfStatus) {
        await supabaseAdmin
          .from("payment_refunds")
          .update({
            status: cfStatus === "SUCCESS" ? "SUCCESS" : cfStatus === "FAILED" ? "FAILED" : "PENDING",
            gateway_response: cfData,
            updated_at: new Date().toISOString(),
          })
          .eq("refund_id", refundId);
      }

      return json({ success: true, status: cfStatus });
    }

    // ---- 5. BATCH RECONCILIATION ----
    if (action === "batch_reconcile") {
      if (!cashfreeAppId || !cashfreeSecret) {
        return json({ error: "Gateway credentials not configured" }, 500);
      }

      const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: pendingOrders, error: findErr } = await supabaseAdmin
        .from("orders")
        .select("order_id, user_id, plan_id, amount, currency, status, is_autopay, created_at")
        .in("status", ["PENDING", "PENDING_VERIFICATION"])
        .eq("is_autopay", false)
        .lt("created_at", cutoff)
        .order("created_at", { ascending: true })
        .limit(50);

      if (findErr) return json({ error: "Could not scan pending orders" }, 500);

      const orders = pendingOrders || [];
      const summary = { scanned: orders.length, activated: 0, pending: 0, failed: 0, errors: 0 };
      const cfHeaders = {
        "x-api-version": "2025-01-01",
        "x-client-id": cashfreeAppId,
        "x-client-secret": cashfreeSecret,
      };

      for (const order of orders) {
        try {
          const res = await fetch(`${baseUrl}/orders/${encodeURIComponent(order.order_id)}`, {
            headers: cfHeaders,
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) {
            summary.errors++;
            continue;
          }
          const gw = await res.json().catch(() => ({}));
          const gwStatus = String(gw.order_status || "").toUpperCase();

          if (gwStatus === "PAID") {
            let paidPayment: any = null;
            try {
              const pRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(order.order_id)}/payments`, {
                headers: cfHeaders,
                signal: AbortSignal.timeout(15000),
              });
              if (pRes.ok) {
                const pList = await pRes.json().catch(() => []);
                if (Array.isArray(pList)) {
                  paidPayment = pList.find((p: any) => String(p.payment_status).toUpperCase() === "SUCCESS");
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
              const { error: rpcErr } = await supabaseAdmin.rpc("activate_user_subscription", {
                p_user_id: order.user_id,
                p_order_id: order.order_id,
                p_plan_id: order.plan_id,
                p_cf_payment_id: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : null,
                p_payment_method: String(paidPayment?.payment_group || paidPayment?.payment_method || "BATCH_RECONCILE"),
                p_paid_amount: paidAmount,
              });
              if (!rpcErr) summary.activated++;
              else summary.errors++;
            } else {
              summary.errors++;
            }
          } else if (gwStatus === "EXPIRED" || gwStatus === "CANCELLED" || gwStatus === "FAILED") {
            await supabaseAdmin
              .from("orders")
              .update({ status: "FAILED", updated_at: new Date().toISOString() })
              .eq("order_id", order.order_id)
              .in("status", ["PENDING", "PENDING_VERIFICATION", "ACTIVE"]);
            summary.failed++;
          } else {
            summary.pending++;
          }
        } catch {
          summary.errors++;
        }
      }

      return json({ success: true, summary });
    }

    // ---- 6. COUPON MANAGEMENT ----
    if (action === "list_coupons") {
      const { data, error } = await supabaseAdmin
        .from("coupons")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) {
        console.error("[admin-manage-orders] list_coupons failed:", error.message);
        return json({ error: "Could not load coupons" }, 500);
      }
      return json({ success: true, coupons: data || [] });
    }

    if (action === "create_coupon") {
      const c = body?.coupon || {};
      const code = String(c.code || "").trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,24}$/.test(code)) return json({ error: "Invalid coupon code format (3-24 uppercase letters/numbers)" }, 400);

      const discountType = c.discount_type === "FLAT" ? "FLAT" : "PERCENTAGE";
      const discountValue = Number(c.discount_value);
      if (!Number.isFinite(discountValue) || discountValue <= 0) return json({ error: "Invalid discount value" }, 400);
      if (discountType === "PERCENTAGE" && discountValue > 100) return json({ error: "Percentage discount cannot exceed 100" }, 400);

      const minOrderAmt = c.min_order_amount !== undefined && c.min_order_amount !== null && c.min_order_amount !== "" ? Number(c.min_order_amount) : 0;
      const maxDiscAmt = c.max_discount_amount !== undefined && c.max_discount_amount !== null && c.max_discount_amount !== "" ? Number(c.max_discount_amount) : null;
      const usageLim = c.usage_limit !== undefined && c.usage_limit !== null && c.usage_limit !== "" ? Number(c.usage_limit) : null;
      const userLim = c.user_limit !== undefined && c.user_limit !== null && c.user_limit !== "" ? Number(c.user_limit) : 1;
      if (!Number.isFinite(minOrderAmt) || minOrderAmt < 0) return json({ error: "Invalid min_order_amount" }, 400);
      if (maxDiscAmt !== null && (!Number.isFinite(maxDiscAmt) || maxDiscAmt <= 0)) return json({ error: "Invalid max_discount_amount" }, 400);
      if (usageLim !== null && (!Number.isFinite(usageLim) || usageLim < 1)) return json({ error: "Invalid usage_limit" }, 400);
      if (!Number.isFinite(userLim) || userLim < 1) return json({ error: "Invalid user_limit" }, 400);

      let validFromIso = new Date().toISOString();
      if (c.valid_from) {
        const vf = new Date(c.valid_from);
        if (Number.isNaN(vf.getTime())) return json({ error: "Invalid valid_from date" }, 400);
        validFromIso = vf.toISOString();
      }
      let validUntilIso: string | null = null;
      if (c.valid_until) {
        const vu = new Date(c.valid_until);
        if (Number.isNaN(vu.getTime())) return json({ error: "Invalid valid_until date" }, 400);
        validUntilIso = vu.toISOString();
      }

      const { data, error } = await supabaseAdmin
        .from("coupons")
        .insert({
          code,
          description: String(c.description || ""),
          discount_type: discountType,
          discount_value: discountValue,
          min_order_amount: minOrderAmt,
          max_discount_amount: maxDiscAmt,
          valid_from: validFromIso,
          valid_until: validUntilIso,
          usage_limit: usageLim ? Math.floor(usageLim) : null,
          user_limit: Math.floor(userLim),
          applicable_plans: Array.isArray(c.applicable_plans) ? c.applicable_plans : ["*"],
          is_active: c.is_active !== false,
          created_by: user.email || "admin",
        })
        .select()
        .single();

      if (error) {
        console.error("[admin-manage-orders] create_coupon failed:", error.message);
        return json({ error: "Failed to create coupon" }, 500);
      }
      return json({ success: true, coupon: data });
    }

    if (action === "update_coupon") {
      const id = String(body?.id || "").trim();
      const rawUpdates = body?.updates && typeof body.updates === "object" ? body.updates : {};
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return json({ error: "Valid coupon UUID is required" }, 400);
      }

      const sanitizedUpdates: Record<string, any> = {};
      if (rawUpdates.code !== undefined) {
        const cleanCode = String(rawUpdates.code || "").trim().toUpperCase();
        if (!/^[A-Z0-9_-]{3,24}$/.test(cleanCode)) {
          return json({ error: "Invalid coupon code format (3-24 uppercase letters/numbers)" }, 400);
        }
        sanitizedUpdates.code = cleanCode;
      }
      if (rawUpdates.discount_type !== undefined) {
        if (rawUpdates.discount_type !== "FLAT" && rawUpdates.discount_type !== "PERCENTAGE") {
          return json({ error: "discount_type must be FLAT or PERCENTAGE" }, 400);
        }
        sanitizedUpdates.discount_type = rawUpdates.discount_type;
      }
      if (rawUpdates.discount_value !== undefined) {
        const dv = Number(rawUpdates.discount_value);
        if (!Number.isFinite(dv) || dv <= 0) {
          return json({ error: "discount_value must be a positive number" }, 400);
        }
        let effectiveDiscountType = sanitizedUpdates.discount_type || rawUpdates.discount_type;
        if (!effectiveDiscountType) {
          const { data: existingCoupon } = await supabaseAdmin
            .from("coupons")
            .select("discount_type")
            .eq("id", id)
            .maybeSingle();
          effectiveDiscountType = existingCoupon?.discount_type;
        }
        if (effectiveDiscountType === "PERCENTAGE" && dv > 100) {
          return json({ error: "Percentage discount cannot exceed 100" }, 400);
        }
        sanitizedUpdates.discount_value = dv;
      }
      if (rawUpdates.min_order_amount !== undefined) {
        const minAmt = Number(rawUpdates.min_order_amount);
        if (!Number.isFinite(minAmt) || minAmt < 0) return json({ error: "Invalid min_order_amount" }, 400);
        sanitizedUpdates.min_order_amount = minAmt;
      }
      if (rawUpdates.max_discount_amount !== undefined) {
        if (rawUpdates.max_discount_amount === null || rawUpdates.max_discount_amount === "") {
          sanitizedUpdates.max_discount_amount = null;
        } else {
          const maxAmt = Number(rawUpdates.max_discount_amount);
          if (!Number.isFinite(maxAmt) || maxAmt <= 0) return json({ error: "Invalid max_discount_amount" }, 400);
          sanitizedUpdates.max_discount_amount = maxAmt;
        }
      }
      if (rawUpdates.usage_limit !== undefined) {
        if (rawUpdates.usage_limit === null || rawUpdates.usage_limit === "") {
          sanitizedUpdates.usage_limit = null;
        } else {
          const ul = Math.trunc(Number(rawUpdates.usage_limit));
          if (!Number.isFinite(ul) || ul <= 0) return json({ error: "Invalid usage_limit" }, 400);
          sanitizedUpdates.usage_limit = ul;
        }
      }
      if (rawUpdates.user_limit !== undefined) {
        const usrLim = Math.trunc(Number(rawUpdates.user_limit));
        if (!Number.isFinite(usrLim) || usrLim <= 0) return json({ error: "Invalid user_limit" }, 400);
        sanitizedUpdates.user_limit = usrLim;
      }
      if (rawUpdates.valid_from !== undefined) {
        const vf = new Date(rawUpdates.valid_from);
        if (Number.isNaN(vf.getTime())) return json({ error: "Invalid valid_from date" }, 400);
        sanitizedUpdates.valid_from = vf.toISOString();
      }
      if (rawUpdates.valid_until !== undefined) {
        if (rawUpdates.valid_until === null || rawUpdates.valid_until === "") {
          sanitizedUpdates.valid_until = null;
        } else {
          const vu = new Date(rawUpdates.valid_until);
          if (Number.isNaN(vu.getTime())) return json({ error: "Invalid valid_until date" }, 400);
          sanitizedUpdates.valid_until = vu.toISOString();
        }
      }
      if (rawUpdates.is_active !== undefined) sanitizedUpdates.is_active = Boolean(rawUpdates.is_active);
      if (rawUpdates.applicable_plans !== undefined) {
        if (!Array.isArray(rawUpdates.applicable_plans)) return json({ error: "applicable_plans must be an array" }, 400);
        sanitizedUpdates.applicable_plans = rawUpdates.applicable_plans.map((p: any) => String(p));
      }
      if (rawUpdates.description !== undefined) sanitizedUpdates.description = String(rawUpdates.description || "");

      const { data, error } = await supabaseAdmin
        .from("coupons")
        .update({
          ...sanitizedUpdates,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .select()
        .single();

      if (error) {
        console.error("[admin-manage-orders] update_coupon failed:", error.message);
        return json({ error: "Failed to update coupon" }, 500);
      }
      return json({ success: true, coupon: data });
    }

    if (action === "delete_coupon") {
      const id = String(body?.id || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return json({ error: "Valid coupon UUID is required" }, 400);
      }

      const { error } = await supabaseAdmin.from("coupons").delete().eq("id", id);
      if (error) {
        console.error("[admin-manage-orders] delete_coupon failed:", error.message);
        return json({ error: "Failed to delete coupon" }, 500);
      }
      return json({ success: true, id });
    }

    // ---- 7. REFERRALS & AFFILIATES ----
    if (action === "list_referrals") {
      const { data, error } = await supabaseAdmin
        .from("referrals")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) return json({ error: "Could not load referrals" }, 500);
      return json({ success: true, referrals: data || [] });
    }

    if (action === "update_referral_reward") {
      const referralId = String(body?.referralId || "").trim();
      const status = String(body?.status || "").toUpperCase();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(referralId) || !["GRANTED", "REJECTED"].includes(status)) {
        return json({ error: "Invalid referral UUID or status" }, 400);
      }

      const { data, error } = await supabaseAdmin
        .from("referrals")
        .update({
          reward_status: status,
          converted_at: status === "GRANTED" ? new Date().toISOString() : null,
        })
        .eq("id", referralId)
        .select()
        .single();

      if (error) {
        console.error("[admin-manage-orders] update_referral_reward failed:", error.message);
        return json({ error: "Failed to update referral reward" }, 500);
      }
      return json({ success: true, referral: data });
    }

    // ---- 8. ABANDONED CHECKOUTS ----
    if (action === "list_abandoned_checkouts") {
      const { data, error } = await supabaseAdmin
        .from("abandoned_checkouts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) return json({ error: "Could not load abandoned checkouts" }, 500);
      return json({ success: true, checkouts: data || [] });
    }

    if (action === "send_recovery_alert") {
      const checkoutId = String(body?.checkoutId || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(checkoutId)) {
        return json({ error: "Valid checkout UUID is required" }, 400);
      }

      const { data, error } = await supabaseAdmin
        .from("abandoned_checkouts")
        .update({
          recovery_status: "NOTIFICATION_SENT",
          updated_at: new Date().toISOString(),
        })
        .eq("id", checkoutId)
        .select()
        .single();

      if (error) {
        console.error("[admin-manage-orders] send_recovery_alert failed:", error.message);
        return json({ error: "Failed to send recovery alert" }, 500);
      }
      return json({ success: true, checkout: data });
    }

    // ---- 9. INVOICES ----
    if (action === "list_invoices") {
      const { data: paidOrders, error } = await supabaseAdmin
        .from("orders")
        .select("order_id, user_id, user_email, user_name, amount, plan_id, payment_method, cf_payment_id, created_at, paid_at, invoice_number, coupon_code, discount_amount")
        .eq("status", "PAID")
        .order("paid_at", { ascending: false })
        .limit(200);

      if (error) return json({ error: "Could not load invoices" }, 500);

      const invoices = (paidOrders || []).map((o: any, idx: number) => {
        const invNum = o.invoice_number || `INV-${new Date(o.paid_at || o.created_at).getFullYear()}-${String(idx + 1).padStart(5, "0")}`;
        const gross = Number(o.amount) || 0;
        const discount = Number(o.discount_amount) || 0;
        const net = Math.max(0, gross);
        return {
          invoice_number: invNum,
          order_id: o.order_id,
          user_id: o.user_id,
          student_name: o.user_name || "Aspirant",
          student_email: o.user_email || "student@disha-pyq.app",
          plan_id: o.plan_id,
          amount: gross,
          discount,
          net_amount: net,
          currency: "INR",
          payment_method: o.payment_method || "ONLINE",
          cf_payment_id: o.cf_payment_id,
          date: o.paid_at || o.created_at,
        };
      });

      return json({ success: true, invoices });
    }

    // ---- 10. WEBHOOK EVENT LEDGER ----
    if (action === "list_webhook_events") {
      const requestedLimit = Number(body?.limit);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 200) : 50;
      let query = supabaseAdmin
        .from("cashfree_webhook_events")
        .select("id, event_fingerprint, event_type, order_id, payment_id, processing_status, processing_error, received_at, processed_at")
        .order("received_at", { ascending: false })
        .limit(limit);
      const statusFilter = String(body?.processingStatus || "").trim();
      const orderFilter = String(body?.orderId || "").trim();
      if (statusFilter) query = query.eq("processing_status", statusFilter.toUpperCase());
      if (orderFilter) query = query.eq("order_id", orderFilter);
      const { data, error } = await query;
      if (error) return json({ error: "Could not load webhook events" }, 500);
      return json({ success: true, events: data || [] });
    }

    // ---- 11. PAYMENT AUDIT LOG ----
    if (action === "list_audit_logs") {
      const requestedLimit = Number(body?.limit);
      const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 200) : 50;
      let query = supabaseAdmin
        .from("payment_audit_logs")
        .select("id, event_type, order_id, user_id, previous_status, new_status, source, details, created_at")
        .order("created_at", { ascending: false })
        .limit(limit);
      for (const [key, column] of [
        ["eventType", "event_type"], ["orderId", "order_id"],
        ["userId", "user_id"], ["source", "source"],
      ] as const) {
        const value = String((body as any)?.[key] || "").trim();
        if (value) query = query.eq(column, value);
      }
      const { data, error } = await query;
      if (error) return json({ error: "Could not load audit logs" }, 500);
      return json({ success: true, logs: data || [] });
    }

    // ---- 12. MANUAL SINGLE ORDER RECONCILIATION ----
    if (action === "reconcile_order") {
      const targetOrderId = String(body?.orderId || "").trim();
      if (!/^[A-Za-z0-9_-]{4,80}$/.test(targetOrderId)) {
        return json({ error: "Invalid order reference" }, 400);
      }
      const { data: target, error: findErr } = await supabaseAdmin
        .from("orders")
        .select("order_id, user_id, plan_id, amount, currency, status")
        .eq("order_id", targetOrderId)
        .maybeSingle();
      if (findErr || !target) return json({ error: "Order not found" }, 404);
      if (target.status === "PAID") return json({ success: true, already_paid: true, orderId: targetOrderId });

      const cfHeaders = {
        "x-api-version": "2025-01-01",
        "x-client-id": cashfreeAppId,
        "x-client-secret": cashfreeSecret,
      };
      const gwRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(targetOrderId)}`, {
        method: "GET",
        headers: cfHeaders,
        signal: AbortSignal.timeout(15000),
      });
      if (!gwRes.ok) return json({ error: "Gateway lookup failed", gatewayStatus: gwRes.status }, 502);
      const gw = await gwRes.json().catch(() => ({}));
      const gwStatus = String(gw.order_status || "").toUpperCase();

      const writeAudit = async (eventType: string, newStatus: string | null, details: unknown) => {
        await supabaseAdmin.from("payment_audit_logs").insert({
          event_type: eventType,
          order_id: targetOrderId,
          user_id: target.user_id,
          previous_status: target.status,
          new_status: newStatus,
          source: "ADMIN",
          details: { ...(details as object), reconciled_by: user.email || user.id },
        });
      };

      if (gwStatus !== "PAID") {
        await writeAudit("ADMIN_RECONCILE_NOT_PAID", gwStatus || null, { gateway_status: gwStatus });
        return json({ success: false, status: gwStatus || "PENDING", orderId: targetOrderId }, 200);
      }

      let paid: any = null;
      try {
        const payRes = await fetch(`${baseUrl}/orders/${encodeURIComponent(targetOrderId)}/payments`, {
          method: "GET",
          headers: cfHeaders,
          signal: AbortSignal.timeout(15000),
        });
        if (payRes.ok) {
          const payList = await payRes.json().catch(() => []);
          if (Array.isArray(payList)) {
            paid = payList.find(
              (p: any) =>
                String(p.payment_status).toUpperCase() === "SUCCESS" &&
                Number(p.payment_amount) >= Number(target.amount) &&
                String(p.payment_currency || target.currency || "INR").toUpperCase() === String(target.currency || "INR").toUpperCase()
            );
          }
        }
      } catch {}

      const gwAmt = Number(paid?.payment_amount ?? gw.order_amount);
      const expectedAmt = Number(target.amount);
      const tol = expectedAmt <= 1 ? 0 : 1;
      const gwCurr = String(gw.order_currency || target.currency || "INR").toUpperCase();
      if (!Number.isFinite(gwAmt) || !Number.isFinite(expectedAmt) || Math.abs(gwAmt - expectedAmt) > tol || gwCurr !== String(target.currency || "INR").toUpperCase()) {
        await writeAudit("ADMIN_RECONCILE_PAYMENT_MISMATCH", "PAID", { gateway_status: gwStatus });
        return json({ error: "Gateway payment does not match the stored order" }, 409);
      }

      const { error: rpcErr } = await supabaseAdmin.rpc("activate_user_subscription", {
        p_user_id: target.user_id,
        p_order_id: targetOrderId,
        p_plan_id: target.plan_id,
        p_cf_payment_id: paid?.cf_payment_id ? String(paid.cf_payment_id) : null,
        p_payment_method: String(paid?.payment_group || paid?.payment_method || "ADMIN_RECONCILE"),
        p_paid_amount: gwAmt,
      });
      if (rpcErr) {
        await writeAudit("ADMIN_RECONCILE_ACTIVATION_ERROR", "PAID", { error: rpcErr.message });
        return json({ error: "Activation failed" }, 500);
      }
      await writeAudit("ADMIN_RECONCILE_ACTIVATED", "PAID", { cf_payment_id: paid?.cf_payment_id || null });
      return json({ success: true, orderId: targetOrderId, status: "PAID", isPremium: true });
    }

    // ---- 13. TEST GATEWAY CREDENTIALS ----
    if (action === "test_gateway") {
      if (!cashfreeAppId || !cashfreeSecret) {
        return json({ success: false, error: "Cashfree App ID / Secret Key is not configured." }, 400);
      }
      const probeId = `DSH_CRED_CHECK_${Date.now()}`;
      const response = await fetch(`${baseUrl}/orders/${encodeURIComponent(probeId)}`, {
        method: "GET",
        headers: {
          "x-api-version": "2025-01-01",
          "x-client-id": cashfreeAppId,
          "x-client-secret": cashfreeSecret,
        },
        signal: AbortSignal.timeout(15000),
      });
      const payload = await response.json().catch(() => ({}));
      const credentialsAccepted =
        response.ok ||
        response.status === 404 ||
        payload?.code === "order_not_found" ||
        payload?.type === "invalid_request_error";

      if (!credentialsAccepted) {
        return json({
          success: false,
          error: payload?.message || `Cashfree rejected the credentials (HTTP ${response.status}).`,
          environment: cashfreeEnv,
        }, 200);
      }
      return json({ success: true, environment: cashfreeEnv });
    }

    // ---- 14. MANUAL VIP GRANT / REVOKE ----
    if (action === "grant_vip" || action === "revoke_vip") {
      const userId = String(body?.userId || "").trim();
      const email = String(body?.email || "").trim().toLowerCase();
      const planId = String(body?.planId || "monthly").trim();
      const requestedDays = Number(body?.days);
      const days = Number.isFinite(requestedDays) ? Math.min(Math.max(requestedDays, 1), 36500) : 30;

      let targetId = userId;
      if (!targetId && email) {
        const { data: profile } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .ilike("email", email)
          .maybeSingle();
        targetId = profile?.id || "";
      }
      if (!targetId) {
        return json({ success: false, error: "Student not found. Enter a valid user ID or email." }, 404);
      }

      if (action === "revoke_vip") {
        const { error: revokeErr } = await supabaseAdmin
          .from("profiles")
          .update({
            is_premium: false,
            premium_plan: "free",
            premium_plan_id: "free",
            premium_until: null,
            vip_expiry: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", targetId);
        if (revokeErr) {
          console.error("[admin-manage-orders] Revoke failed:", revokeErr.message);
          return json({ success: false, error: "Could not revoke VIP access." }, 500);
        }
        await supabaseAdmin
          .from("user_subscriptions")
          .update({ status: "expired", updated_at: new Date().toISOString() })
          .eq("user_id", targetId)
          .eq("status", "active");
        await supabaseAdmin.from("subscription_audit_logs").insert({
          target_user_id: targetId,
          action: "REVOKE",
          plan_id: "free",
          performed_by: user.id,
          performed_by_email: user.email || "admin",
          notes: "[admin-manage-orders] revoke_vip",
        });
        return json({ success: true, userId: targetId, isPremium: false });
      }

      const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      const { error: grantErr } = await supabaseAdmin
        .from("profiles")
        .update({
          is_premium: true,
          premium_plan: planId,
          premium_plan_id: planId,
          premium_until: expiresAt,
          vip_expiry: expiresAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", targetId);
      if (grantErr) {
        console.error("[admin-manage-orders] Grant failed:", grantErr.message);
        return json({ success: false, error: "Could not grant VIP access." }, 500);
      }

      await supabaseAdmin
        .from("user_subscriptions")
        .update({ status: "superseded", updated_at: new Date().toISOString() })
        .eq("user_id", targetId)
        .eq("status", "active");

      await supabaseAdmin.from("user_subscriptions").insert({
        user_id: targetId,
        plan_id: planId,
        order_id: null,
        status: "active",
        starts_at: new Date().toISOString(),
        expires_at: expiresAt,
      });

      await supabaseAdmin.from("subscription_audit_logs").insert({
        target_user_id: targetId,
        action: "GRANT",
        plan_id: planId,
        duration_days: days,
        performed_by: user.id,
        performed_by_email: user.email || "admin",
        notes: "[admin-manage-orders] grant_vip",
      });

      return json({ success: true, userId: targetId, isPremium: true, planId, expiresAt });
    }

    // ---- 15. UPI MANUAL ORDER APPROVE / REJECT ----
    if (action === "approve" || action === "reject") {
      const orderId = String(body?.orderId || "");
      if (!/^[A-Za-z0-9_-]{4,80}$/.test(orderId)) {
        return json({ error: "Invalid order reference" }, 400);
      }

      const { data: order, error: findErr } = await supabaseAdmin
        .from("orders")
        .select("order_id, user_id, plan_id, amount, status")
        .eq("order_id", orderId)
        .maybeSingle();

      if (findErr || !order) return json({ error: "Order not found" }, 404);

      if (!["PENDING", "PENDING_VERIFICATION"].includes(order.status)) {
        return json({ error: "Order is no longer pending" }, 409);
      }

      if (action === "approve") {
        const { error: rpcErr } = await supabaseAdmin.rpc("activate_user_subscription", {
          p_user_id: order.user_id,
          p_order_id: order.order_id,
          p_plan_id: order.plan_id,
          p_cf_payment_id: null,
          p_payment_method: "UPI_QR_MANUAL",
          p_paid_amount: Number(order.amount),
        });

        if (rpcErr) {
          console.error("[admin-manage-orders] Activation failed:", rpcErr.message);
          return json({ error: "Activation failed" }, 500);
        }
      } else {
        const { error: rejectErr } = await supabaseAdmin
          .from("orders")
          .update({ status: "REJECTED", updated_at: new Date().toISOString() })
          .eq("order_id", orderId)
          .in("status", ["PENDING", "PENDING_VERIFICATION"]);

        if (rejectErr) {
          console.error("[admin-manage-orders] Reject failed:", rejectErr.message);
          return json({ error: "Could not reject order" }, 500);
        }
      }

      return json({ success: true });
    }

    // ---- 15. ADVANCED CAMPAIGN INTELLIGENCE ----
    if (action === "list_campaigns") {
      const { data, error } = await supabaseAdmin
        .from("monetization_campaigns")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.warn("[admin-manage-orders] list_campaigns error:", error.message);
        return json({ success: true, campaigns: [] });
      }
      return json({ success: true, campaigns: data || [] });
    }

    if (action === "create_campaign") {
      const camp = body?.campaign || {};
      if (!camp.name) return json({ error: "Campaign name is required" }, 400);

      const { data, error } = await supabaseAdmin
        .from("monetization_campaigns")
        .insert({
          name: String(camp.name).trim(),
          description: camp.description || null,
          exam_target: camp.examTarget || camp.exam_target || "ALL",
          coupon_code: camp.couponCode || camp.coupon_code || null,
          discount_type: camp.discountType || camp.discount_type || "PERCENTAGE",
          discount_value: Number(camp.discountValue || camp.discount_value || 10),
          applicable_plans: camp.applicablePlans || camp.applicable_plans || ["*"],
          banner_title: camp.bannerTitle || camp.banner_title || null,
          banner_subtitle: camp.bannerSubtitle || camp.banner_subtitle || null,
          badge_text: camp.badgeText || camp.badge_text || "SPECIAL OFFER",
          starts_at: camp.startsAt || camp.starts_at || new Date().toISOString(),
          ends_at: camp.endsAt || camp.ends_at || null,
          is_active: camp.isActive !== undefined ? Boolean(camp.isActive) : true,
          created_by: user.email || "ADMIN",
        })
        .select()
        .single();

      if (error) {
        console.error("[admin-manage-orders] create_campaign failed:", error.message);
        return json({ error: "Failed to create campaign" }, 500);
      }
      return json({ success: true, campaign: data });
    }

    if (action === "update_campaign") {
      const id = String(body?.id || "").trim();
      const updates = body?.updates || {};
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return json({ error: "Valid campaign UUID is required" }, 400);
      }

      const payload: Record<string, any> = { updated_at: new Date().toISOString() };
      if (updates.name !== undefined) payload.name = String(updates.name).trim();
      if (updates.description !== undefined) payload.description = updates.description;
      if (updates.exam_target !== undefined || updates.examTarget !== undefined) payload.exam_target = updates.exam_target || updates.examTarget;
      if (updates.coupon_code !== undefined || updates.couponCode !== undefined) payload.coupon_code = updates.coupon_code || updates.couponCode;
      if (updates.discount_type !== undefined || updates.discountType !== undefined) payload.discount_type = updates.discount_type || updates.discountType;
      if (updates.discount_value !== undefined || updates.discountValue !== undefined) payload.discount_value = Number(updates.discount_value || updates.discountValue);
      if (updates.is_active !== undefined || updates.isActive !== undefined) payload.is_active = Boolean(updates.is_active ?? updates.isActive);
      if (updates.ends_at !== undefined || updates.endsAt !== undefined) payload.ends_at = updates.ends_at || updates.endsAt;

      const { data, error } = await supabaseAdmin
        .from("monetization_campaigns")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) {
        console.error("[admin-manage-orders] update_campaign failed:", error.message);
        return json({ error: "Failed to update campaign" }, 500);
      }
      return json({ success: true, campaign: data });
    }

    if (action === "delete_campaign") {
      const id = String(body?.id || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return json({ error: "Valid campaign UUID is required" }, 400);
      }

      const { error } = await supabaseAdmin.from("monetization_campaigns").delete().eq("id", id);
      if (error) {
        console.error("[admin-manage-orders] delete_campaign failed:", error.message);
        return json({ error: "Failed to delete campaign" }, 500);
      }
      return json({ success: true, id });
    }

    // ---- 16. BUSINESS ALERTS & RENEWAL REMINDERS ----
    if (action === "list_business_alerts") {
      const { data, error } = await supabaseAdmin
        .from("monetization_alerts")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        console.warn("[admin-manage-orders] list_business_alerts error:", error.message);
        return json({ success: true, alerts: [] });
      }
      return json({ success: true, alerts: data || [] });
    }

    if (action === "acknowledge_alert") {
      const alertId = String(body?.alertId || "").trim();
      const statusAction = String(body?.statusAction || "ACKNOWLEDGE").toUpperCase();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(alertId)) {
        return json({ error: "Valid alert UUID is required" }, 400);
      }

      const { data, error } = await supabaseAdmin.rpc("acknowledge_business_alert", {
        p_alert_id: alertId,
        p_admin_email: user.email || "admin",
        p_action: statusAction,
      });

      if (error) {
        // Direct update fallback
        await supabaseAdmin
          .from("monetization_alerts")
          .update({
            status: statusAction === "RESOLVE" ? "RESOLVED" : "ACKNOWLEDGED",
            resolved_at: statusAction === "RESOLVE" ? new Date().toISOString() : null,
            resolved_by: user.email || "admin",
          })
          .eq("id", alertId);
      }
      return json({ success: true, alertId });
    }

    if (action === "queue_renewal_reminder") {
      const userId = String(body?.userId || "").trim();
      const planId = String(body?.planId || "monthly").trim();
      const daysRemaining = Number(body?.daysRemaining || 3);
      const reminderType = String(body?.reminderType || "EXPIRES_IN_3D");
      const couponCode = String(body?.couponCode || "RENEW20");

      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ error: "Valid user UUID is required" }, 400);
      }

      const { data, error } = await supabaseAdmin.rpc("queue_renewal_reminder", {
        p_user_id: userId,
        p_plan_id: planId,
        p_days_remaining: daysRemaining,
        p_reminder_type: reminderType,
        p_coupon_code: couponCode,
      });

      if (error) {
        console.warn("[admin-manage-orders] queue_renewal_reminder error:", error.message);
        return json({ error: "Failed to queue renewal reminder" }, 500);
      }
      return json({ success: true, result: data });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (err: any) {
    console.error("[admin-manage-orders] Exception:", err?.message || err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders(req.headers.get("Origin")), "Content-Type": "application/json" },
    });
  }
});
