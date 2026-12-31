import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

/**
 * Server-only recovery job. Authorised with a shared secret header so it can
 * be invoked by a scheduler without any student credentials.
 */
const API_VERSION = "2025-01-01";
const DEFAULT_ORIGIN = Deno.env.get("APP_URL") || "https://dishapyq.online";

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = [DEFAULT_ORIGIN, "https://app.dishapyq.online", "https://dishapyq.online", "https://www.dishapyq.online", "https://localhost", "http://localhost", "capacitor://localhost"];
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-reconcile-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function cashfreeBase(env: string): string {
  return env === "SANDBOX" || env === "TEST"
    ? "https://sandbox.cashfree.com/pg"
    : "https://api.cashfree.com/pg";
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405, cors);

  try {
    const secret = Deno.env.get("RECONCILE_SECRET") || "";
    const provided = req.headers.get("x-reconcile-secret") || "";
    if (!secret || !constantTimeEquals(provided, secret)) {
      return json({ error: "unauthorized" }, 401, cors);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const appId = (Deno.env.get("CASHFREE_APP_ID") || "").trim();
    const cfSecret = (Deno.env.get("CASHFREE_SECRET_KEY") || "").trim();
    if (!supabaseUrl || !serviceKey || !appId || !cfSecret) {
      return json({ error: "server_not_configured" }, 500, cors);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    let env = (Deno.env.get("CASHFREE_ENV") || "PRODUCTION").toUpperCase();
    const { data: gwCfg } = await admin
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();
    const dbEnv = String(gwCfg?.value?.cashfree?.environment || "").toUpperCase();
    if (dbEnv === "SANDBOX" || dbEnv === "TEST" || dbEnv === "PRODUCTION") env = dbEnv;

    const headers = {
      "x-client-id": appId,
      "x-client-secret": cfSecret,
      "x-api-version": API_VERSION,
    };

    const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const minAge = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data: orders, error } = await admin
      .from("orders")
      .select("order_id, user_id, plan_id, amount, currency, status, cf_order_status, is_autopay, created_at")
      .in("status", ["PENDING", "PENDING_VERIFICATION", "ACTIVE"])
      .eq("is_autopay", false)
      .gte("created_at", minAge)
      .lt("created_at", cutoff)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return json({ error: "order_lookup_failed" }, 500, cors);

    const result = { scanned: orders?.length || 0, paid: 0, failed: 0, active: 0, errors: 0 };

    for (const order of orders || []) {
      try {
        const res = await fetch(`${cashfreeBase(env)}/orders/${encodeURIComponent(order.order_id)}`, {
          headers,
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) {
          result.errors++;
          continue;
        }
        const gw = await res.json().catch(() => ({}));
        const gwStatus = String(gw.order_status || order.status).toUpperCase();
        await admin.from("orders").update({
          cf_order_status: gwStatus,
          updated_at: new Date().toISOString(),
        }).eq("order_id", order.order_id);

        if (gwStatus === "PAID") {
          let paidPayment: any = null;
          try {
            const pRes = await fetch(`${cashfreeBase(env)}/orders/${encodeURIComponent(order.order_id)}/payments`, {
              headers,
              signal: AbortSignal.timeout(10_000),
            });
            if (pRes.ok) {
              const pList = await pRes.json().catch(() => []);
              if (Array.isArray(pList)) {
                paidPayment = pList.find(
                  (p: any) => String(p.payment_status).toUpperCase() === "SUCCESS"
                );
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
              p_user_id: order.user_id,
              p_order_id: order.order_id,
              p_plan_id: order.plan_id,
              p_cf_payment_id: paidPayment?.cf_payment_id ? String(paidPayment.cf_payment_id) : null,
              p_payment_method: String(paidPayment?.payment_group || paidPayment?.payment_method || "ONLINE"),
              p_paid_amount: paidAmount,
            });
            if (!rpcErr) result.paid++;
            else {
              result.errors++;
              await safeAudit(admin, order, "RECONCILE_ACTIVATION_ERROR", gwStatus, rpcErr.message);
            }
          } else {
            result.errors++;
            await safeAudit(admin, order, "RECONCILE_MISMATCH", gwStatus, "Amount or currency mismatch");
          }
        } else if (["FAILED", "EXPIRED", "CANCELLED"].includes(gwStatus)) {
          const { error: updErr } = await admin.from("orders").update({
            status: gwStatus,
            updated_at: new Date().toISOString(),
          }).eq("order_id", order.order_id).in("status", ["PENDING", "PENDING_VERIFICATION", "ACTIVE"]);
          if (!updErr) result.failed++;
          else result.errors++;
        } else {
          result.active++;
        }
      } catch (err) {
        result.errors++;
        await safeAudit(admin, order, "RECONCILE_ERROR", null, (err as Error)?.message || String(err));
      }
    }

    return json({ success: true, ...result }, 200, cors);
  } catch (err: any) {
    console.error("[cashfree-reconcile] Error:", err?.message || err);
    return json({ error: "internal_error" }, 500, cors);
  }
});

function json(body: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

async function safeAudit(admin: any, order: any, eventType: string, newStatus: string | null, error: string) {
  try {
    await admin.from("payment_audit_logs").insert({
      event_type: eventType,
      order_id: order.order_id,
      user_id: order.user_id,
      previous_status: order.status,
      new_status: newStatus,
      source: "RECONCILIATION",
      details: { error, amount: order.amount },
    });
  } catch {}
}
