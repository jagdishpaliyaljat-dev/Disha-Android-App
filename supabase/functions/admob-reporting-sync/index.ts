import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { checkDistributedRateLimit } from "../_shared/rateLimit.ts";

const FALLBACK_ADMIN_EMAILS = [
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
];

function getCorsHeaders(req: Request) {
  const defaultOrigin = Deno.env.get("APP_URL") || "https://dishapyq.online";
  const allowed = [
    defaultOrigin,
    "https://dishapyq.online",
    "https://www.dishapyq.online",
    "https://app.dishapyq.online",
    "https://localhost",
    "http://localhost",
    "capacitor://localhost",
  ];
  const origin = req.headers.get("origin");
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function mapAdMobFormat(rawFormat: string): string {
  const upper = String(rawFormat || "").toUpperCase();
  if (upper.includes("BANNER")) return "banner";
  if (upper.includes("INTERSTITIAL")) return "interstitial";
  if (upper.includes("REWARDED")) return "rewarded";
  if (upper.includes("APP_OPEN")) return "app_open";
  if (upper.includes("NATIVE")) return "native";
  return "banner";
}



// Distributed IP rate limit backed by Postgres check_rate_limit RPC
// with safe in-memory fallback on transient DB errors.
const rateLimitHits = new Map<string, { start: number; count: number }>();
async function isRateLimitedIp(req: Request, limitPerMinute: number): Promise<boolean> {
  const ip =
    (req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()) ||
    req.headers.get("cf-connecting-ip") ||
    "unknown";
  const url = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const admin = url && serviceKey ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  const res = await checkDistributedRateLimit(admin, {
    key: `fn:admob-reporting-sync:ip:${ip}`,
    limit: limitPerMinute,
    windowMs: 60_000,
    fallbackMap: rateLimitHits,
  });
  return !res.allowed;
}
Deno.serve(async (req: Request) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
  if (await isRateLimitedIp(req, 30)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again shortly." }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json", "Retry-After": "60" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ success: false, error: "Server configuration incomplete" }),
        { status: 500, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    const authHeader = req.headers.get("Authorization") || "";
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !user) {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized" }),
        { status: 401, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);

    // Check admin role or allowlisted admin email on public.profiles
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role, staff_role, staff_status")
      .eq("id", user.id)
      .maybeSingle();

    const userEmail = (user.email || "").toLowerCase();
    const isAdminEmail = FALLBACK_ADMIN_EMAILS.includes(userEmail);
    const isSuspended = String(profile?.staff_status || "").toLowerCase() === "suspended";
    const role = String(profile?.staff_role || profile?.role || "").toLowerCase();
    const isAuthorized =
      !isSuspended &&
      (isAdminEmail || ["admin", "super_admin", "monetization_manager"].includes(role));

    if (!isAuthorized) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Forbidden: AdMob reporting sync requires Admin or Monetization Manager privileges.",
        }),
        { status: 403, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body?.action || "sync_google_admob_api";

    // ACTION 1: Official Google AdMob Network Report API Sync
    if (action === "sync_google_admob_api") {
      const pubId = Deno.env.get("ADMOB_PUBLISHER_ID");
      const clientId = Deno.env.get("ADMOB_CLIENT_ID");
      const clientSecret = Deno.env.get("ADMOB_CLIENT_SECRET");
      const refreshToken = Deno.env.get("ADMOB_REFRESH_TOKEN");

      if (!pubId || !clientId || !clientSecret || !refreshToken) {
        return new Response(
          JSON.stringify({
            success: false,
            code: "ADMOB_CREDENTIALS_NOT_CONFIGURED",
            error:
              "Official AdMob API credentials (ADMOB_PUBLISHER_ID, ADMOB_CLIENT_ID, ADMOB_CLIENT_SECRET, ADMOB_REFRESH_TOKEN) are not set in Supabase Secrets. Use CSV Report Import instead.",
          }),
          { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      // Exchange refresh token for access token server-side
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
      });
      const tokenJson = await tokenRes.json();
      if (!tokenRes.ok || !tokenJson.access_token) {
        return new Response(
          JSON.stringify({
            success: false,
            error: tokenJson.error_description || "Google OAuth token exchange failed",
          }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      const rawDays = body?.days !== undefined && body?.days !== null ? Number(body.days) : 7;
      if (!Number.isFinite(rawDays) || rawDays < 1 || rawDays > 365) {
        return new Response(
          JSON.stringify({ success: false, error: "days must be a finite number between 1 and 365" }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }
      const days = Math.min(30, Math.max(1, Math.floor(rawDays)));
      const endDate = new Date();
      const startDate = new Date(Date.now() - days * 86400000);

      const reportRes = await fetch(
        `https://admob.googleapis.com/v1/accounts/${pubId}/networkReport:generate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${tokenJson.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reportSpec: {
              dateRange: {
                startDate: {
                  year: startDate.getUTCFullYear(),
                  month: startDate.getUTCMonth() + 1,
                  day: startDate.getUTCDate(),
                },
                endDate: {
                  year: endDate.getUTCFullYear(),
                  month: endDate.getUTCMonth() + 1,
                  day: endDate.getUTCDate(),
                },
              },
              dimensions: ["DATE", "FORMAT", "AD_UNIT"],
              metrics: [
                "IMPRESSIONS",
                "CLICKS",
                "ESTIMATED_EARNINGS",
                "MATCH_RATE",
                "SHOW_RATE",
              ],
            },
          }),
        }
      );

      const reportLines = await reportRes.json();
      if (!reportRes.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            error: reportLines?.error?.message || "AdMob Reporting API returned an error",
          }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      const rawForex = body?.usdToInrRate !== undefined && body?.usdToInrRate !== null ? Number(body.usdToInrRate) : 86.0;
      if (!Number.isFinite(rawForex) || rawForex <= 0 || rawForex > 500) {
        return new Response(
          JSON.stringify({ success: false, error: "usdToInrRate must be a finite positive number <= 500" }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }
      const forexRate = rawForex;
      const rowsToUpsert: any[] = [];

      for (const entry of Array.isArray(reportLines) ? reportLines : []) {
        if (!entry.row) continue;
        const dims = entry.row.dimensionValues || {};
        const mets = entry.row.metricValues || {};

        const rawDate = String(dims.DATE?.value || "");
        if (rawDate.length !== 8) continue;
        const isoDate = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;

        const adFormat = mapAdMobFormat(dims.FORMAT?.value || "");
        const adUnitId = String(dims.AD_UNIT?.value || "default");
        const impressions = Number(mets.IMPRESSIONS?.integerValue || 0);
        const clicks = Number(mets.CLICKS?.integerValue || 0);
        const earningsMicros = Number(mets.ESTIMATED_EARNINGS?.microsValue || 0);
        const usd = earningsMicros / 1_000_000;
        const inr = usd * forexRate;
        const matchRate = Number(mets.MATCH_RATE?.doubleValue || 0) * 100;
        const showRate = Number(mets.SHOW_RATE?.doubleValue || 0) * 100;

        rowsToUpsert.push({
          metric_date: isoDate,
          ad_format: adFormat,
          ad_unit_id: adUnitId,
          screen_id: "all",
          impressions,
          clicks,
          estimated_revenue_usd: Number(usd.toFixed(4)),
          estimated_revenue_inr: Number(inr.toFixed(2)),
          match_rate: Number(matchRate.toFixed(2)),
          show_rate: Number(showRate.toFixed(2)),
          data_source: "admob_api",
        });
      }

      if (rowsToUpsert.length > 0) {
        const { error: upsertErr } = await supabaseAdmin
          .from("admob_daily_metrics")
          .upsert(rowsToUpsert, { onConflict: "metric_date,ad_format,screen_id,ad_unit_id" });
        if (upsertErr) throw upsertErr;
      }

      return new Response(
        JSON.stringify({ success: true, importedCount: rowsToUpsert.length }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    // ACTION 2: Import Official AdMob Console CSV Report Rows
    if (action === "import_admob_csv") {
      const rows = Array.isArray(body?.rows) ? body.rows.slice(0, 1000) : [];
      if (rows.length === 0) {
        return new Response(
          JSON.stringify({ success: false, error: "No valid metric rows supplied" }),
          { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      const toFiniteNum = (v: unknown, fallback = 0) => {
        const n = Number(v);
        return Number.isFinite(n) ? n : fallback;
      };

      const cleaned = rows
        .filter((r: any) => r?.metricDate && /^\d{4}-\d{2}-\d{2}$/.test(r.metricDate))
        .map((r: any) => {
          const usd = Math.max(0, toFiniteNum(r.estimatedRevenueUsd, 0));
          const inr = Math.max(0, toFiniteNum(r.estimatedRevenueInr, usd * 86.0));
          return {
            metric_date: r.metricDate,
            ad_format: mapAdMobFormat(r.adFormat || "banner"),
            ad_unit_id: String(r.adUnitId || "default").slice(0, 120),
            screen_id: String(r.screenId || "all").slice(0, 64),
            impressions: Math.max(0, Math.round(toFiniteNum(r.impressions, 0))),
            clicks: Math.max(0, Math.round(toFiniteNum(r.clicks, 0))),
            estimated_revenue_usd: usd,
            estimated_revenue_inr: inr,
            match_rate: Math.min(100, Math.max(0, toFiniteNum(r.matchRate, 0))),
            show_rate: Math.min(100, Math.max(0, toFiniteNum(r.showRate, 0))),
            data_source: "admob_csv",
          };
        });

      if (cleaned.length > 0) {
        const { error: upErr } = await supabaseAdmin
          .from("admob_daily_metrics")
          .upsert(cleaned, { onConflict: "metric_date,ad_format,screen_id,ad_unit_id" });
        if (upErr) throw upErr;

        await supabaseAdmin.from("admin_audit_logs").insert({
          actor_id: user.id,
          actor_email: user.email || null,
          module: "admob",
          action: "IMPORT_METRICS",
          target_type: "admob_reporting",
          target_id: "csv_import",
          details: { row_count: cleaned.length },
        });
      }

      return new Response(
        JSON.stringify({ success: true, importedCount: cleaned.length }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: false, error: "Unsupported action" }),
      { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[admob-reporting-sync] Error:", err?.message || err);
    return new Response(
      JSON.stringify({ success: false, error: "Internal server error" }),
      { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
    );
  }
});
