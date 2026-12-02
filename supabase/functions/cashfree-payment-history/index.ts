import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

/** Paginated, ownership-scoped payment history for the signed-in student. */
const DEFAULT_ORIGIN = Deno.env.get("APP_URL") || "https://dishapyq.online";

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [DEFAULT_ORIGIN, "https://dishapyq.online", "https://www.dishapyq.online", "https://localhost", "http://localhost", "capacitor://localhost"];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405, cors);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceKey) return json({ error: "server_not_configured" }, 500, cors);

    const header = req.headers.get("Authorization") || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) return json({ error: "unauthorized" }, 401, cors);

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: auth, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !auth.user) return json({ error: "unauthorized" }, 401, cors);

    const url = new URL(req.url);
    const rawLimit = Number(url.searchParams.get("limit") || 20);
    const rawOffset = Number(url.searchParams.get("offset") || 0);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 20;
    const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;
    const statusFilter = (url.searchParams.get("status") || "").trim().toUpperCase();

    let query = admin
      .from("payment_transactions")
      .select("id, order_id, cf_payment_id, amount, currency, status, payment_method, verified_at, created_at, orders!inner(user_id, plan_id, status)", { count: "exact" })
      .eq("orders.user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (statusFilter) query = query.eq("status", statusFilter);

    const { data, error, count } = await query;
    if (error) return json({ error: "history_lookup_failed" }, 500, cors);

    return json({
      success: true,
      data: (data || []).map((txn: any) => ({
        transactionId: txn.id,
        orderId: txn.order_id,
        paymentId: txn.cf_payment_id,
        amount: txn.amount,
        currency: txn.currency,
        status: txn.status,
        paymentMethod: txn.payment_method,
        planId: txn.orders?.plan_id || null,
        verifiedAt: txn.verified_at,
        createdAt: txn.created_at,
      })),
      pagination: { limit, offset, total: count || 0 },
    }, 200, cors);
  } catch (err: any) {
    console.error("[cashfree-payment-history] Error:", err?.message || err);
    return json({ error: "internal_error" }, 500, cors);
  }
});
