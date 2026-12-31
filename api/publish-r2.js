/**
 * Admin-only endpoint to trigger immediate Cloudflare R2 CDN publish
 * (GitHub Actions repository_dispatch: event_type = "publish-r2").
 *
 * Security:
 * - POST only
 * - Requires authenticated Supabase JWT with a staff/admin role
 *   (app_metadata.role OR profiles.role / profiles.staff_role), OR
 *   optional server-to-server x-r2-publish-secret matching R2_PUBLISH_SECRET.
 * - Rate limited per IP to prevent accidental workflow spam.
 * - Uses server-side GITHUB_DISPATCH_TOKEN (never exposed to clients).
 */

const GITHUB_REPO = "jagdishpaliyaljat-dev/Disha-Android-App";
const DISPATCH_EVENT = "publish-r2";
const DEFAULT_SUPABASE_URL = "https://eaidivceejkdqsshlraj.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY = "sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0";

const ALLOWED_ORIGINS = new Set([
  "https://app.dishapyq.online",
  "https://dishapyq.online",
  "https://www.dishapyq.online",
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
]);

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 4;
const MAX_RATE_ENTRIES = 5000;
const ipHits = new Map();
let lastSweepAt = 0;

function isRateLimited(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    if (ipHits.size >= MAX_RATE_ENTRIES) {
      if (now - lastSweepAt >= Math.floor(RATE_WINDOW_MS / 4)) {
        lastSweepAt = now;
        for (const [k, v] of ipHits.entries()) {
          if (now - v.start > RATE_WINDOW_MS) ipHits.delete(k);
        }
      }
      if (ipHits.size >= MAX_RATE_ENTRIES) {
        const oldestKey = ipHits.keys().next().value;
        if (oldestKey !== undefined) ipHits.delete(oldestKey);
      }
    }
    ipHits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX_REQUESTS;
}

function safeEqual(a, b) {
  if (!a || !b) return false;
  const s1 = String(a);
  const s2 = String(b);
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

const STAFF_ROLES = new Set([
  "super_admin",
  "admin",
  "monetization_manager",
  "sme_teacher",
  "content_reviewer",
  "content_manager",
]);

export default async function handler(req, res) {
  const origin = String(req.headers?.origin || "").trim();
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const adminSecret = (process.env.R2_PUBLISH_SECRET || "").trim();
  const providedSecret = String(req.headers?.["x-r2-publish-secret"] || "").trim();
  const authHeader = String(req.headers?.authorization || "").trim();
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  let authorized = safeEqual(providedSecret, adminSecret);
  let triggeredBy = providedSecret ? "secret" : "";

  if (!authorized && bearerToken) {
    const supabaseUrl = (
      process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      DEFAULT_SUPABASE_URL
    )
      .trim()
      .replace(/\/+$/, "");
    const supabaseAnonKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      DEFAULT_SUPABASE_ANON_KEY
    ).trim();

    if (supabaseUrl && supabaseAnonKey) {
      try {
        const authRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
            apikey: supabaseAnonKey,
          },
          signal: AbortSignal.timeout(6000),
        });
        if (authRes.ok) {
          const authUser = await authRes.json().catch(() => null);
          triggeredBy = String(authUser?.email || authUser?.id || "admin");
          const metaRole = String(authUser?.app_metadata?.role || "").toLowerCase();
          if (STAFF_ROLES.has(metaRole)) {
            authorized = true;
          } else if (authUser?.id) {
            const profRes = await fetch(
              `${supabaseUrl}/rest/v1/profiles?select=role,staff_role,staff_status&id=eq.${encodeURIComponent(
                authUser.id
              )}`,
              {
                headers: {
                  Authorization: `Bearer ${bearerToken}`,
                  apikey: supabaseAnonKey,
                },
                signal: AbortSignal.timeout(6000),
              }
            );
            if (profRes.ok) {
              const rows = await profRes.json().catch(() => []);
              const row = Array.isArray(rows) ? rows[0] : null;
              const role = String(row?.role || "").toLowerCase();
              const staffRole = String(row?.staff_role || "").toLowerCase();
              const staffStatus = String(row?.staff_status || "active").toLowerCase();
              authorized =
                staffStatus !== "suspended" &&
                (STAFF_ROLES.has(role) || STAFF_ROLES.has(staffRole));
            }
          }
        }
      } catch {
        // Reject below
      }
    }
  }

  if (!authorized) {
    return res.status(401).json({ ok: false, error: "Admin authentication required" });
  }

  const clientIp = (() => {
    const headers = req.headers || {};
    const cfIp = String(headers["cf-connecting-ip"] || "").trim();
    if (cfIp) return cfIp;
    const realIp = String(headers["x-real-ip"] || "").trim();
    if (realIp) return realIp;
    const xff = String(headers["x-forwarded-for"] || "");
    if (xff) {
      const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1];
    }
    return String(req.socket?.remoteAddress || "unknown").trim() || "unknown";
  })();
  if (isRateLimited(clientIp)) {
    return res
      .status(429)
      .json({ ok: false, error: "Please wait a minute before triggering R2 publish again." });
  }

  const githubToken = (process.env.GITHUB_DISPATCH_TOKEN || "").trim();
  if (!githubToken) {
    return res.status(503).json({
      ok: false,
      code: "MISSING_GITHUB_DISPATCH_TOKEN",
      error:
        "GITHUB_DISPATCH_TOKEN is not configured in Cloudflare Pages environment variables yet.",
    });
  }

  try {
    const body =
      typeof req.body === "string"
        ? JSON.parse(req.body || "{}")
        : req.body || {};

    const ghRes = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/dispatches`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${githubToken}`,
          "User-Agent": "dishapyq-admin-r2-publisher",
          "X-GitHub-Api-Version": "2022-11-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          event_type: DISPATCH_EVENT,
          client_payload: {
            triggered_by: triggeredBy || "admin",
            force: Boolean(body?.force),
            config_only: Boolean(body?.configOnly),
            requested_at: new Date().toISOString(),
          },
        }),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (ghRes.status === 204 || ghRes.ok) {
      return res.status(200).json({
        ok: true,
        status: "dispatched",
        message: "R2 publish started! Verified questions will go live on CDN in 2–5 minutes.",
      });
    }

    return res.status(502).json({
      ok: false,
      error: `GitHub dispatch failed (HTTP ${ghRes.status})`,
    });
  } catch {
    return res.status(500).json({
      ok: false,
      error: "Failed to dispatch R2 publish workflow",
    });
  }
}
