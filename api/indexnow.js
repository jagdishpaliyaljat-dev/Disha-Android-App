import { timingSafeEqual } from "node:crypto";

const HOST = "dishapyq.online";
const SITE_URL = `https://${HOST}`;
const INDEXNOW_KEY = "dishapyq-indexnow-2026";
const KEY_LOCATION = `${SITE_URL}/${INDEXNOW_KEY}.txt`;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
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

function secretMatches(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

// Staff roles allowed to trigger IndexNow submissions (audit P2: previously
// ANY authenticated student account was authorized).
const STAFF_ROLES = new Set([
  "super_admin", "admin", "sme_teacher", "content_reviewer", "support_agent",
  "student_support", "finance_manager", "content_manager",
  "monetization_manager", "analyst", "support", "readonly_analyst",
]);

function isValidSiteUrl(raw) {
  try {
    const parsed = new URL(String(raw || "").trim());
    return parsed.protocol === "https:" && parsed.hostname === HOST;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const adminSecret = (process.env.INDEXNOW_ADMIN_SECRET || "").trim();
  const providedSecret = String(req.headers["x-indexnow-secret"] || "").trim();
  const authHeader = String(req.headers?.authorization || "").trim();
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";

  let authorized = secretMatches(providedSecret, adminSecret);
  if (!authorized && bearerToken) {
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const authRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
          headers: {
            Authorization: `Bearer ${bearerToken}`,
            apikey: supabaseAnonKey,
          },
          signal: AbortSignal.timeout(5000),
        });
        if (authRes.ok) {
          const authUser = await authRes.json().catch(() => null);
          const metaRole = String(authUser?.app_metadata?.role || "").toLowerCase();
          if (STAFF_ROLES.has(metaRole)) {
            authorized = true;
          } else if (authUser?.id) {
            // Server-side staff-role check against the caller's own profile
            // row (RLS allows reading your own profile with your JWT).
            const profRes = await fetch(
              `${supabaseUrl}/rest/v1/profiles?select=role,staff_role,staff_status&id=eq.${encodeURIComponent(authUser.id)}`,
              {
                headers: {
                  Authorization: `Bearer ${bearerToken}`,
                  apikey: supabaseAnonKey,
                },
                signal: AbortSignal.timeout(5000),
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
    return res.status(401).json({ ok: false, error: "Authentication required" });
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
    return res.status(429).json({ ok: false, error: "Too many requests" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const rawList = Array.isArray(body.urls)
      ? body.urls
      : typeof body.url === "string"
        ? [body.url]
        : [];

    const urlList = rawList
      .map((u) => String(u || "").trim())
      .filter(isValidSiteUrl)
      .slice(0, 100);

    if (urlList.length === 0) {
      return res.status(400).json({ ok: false, error: "No valid dishapyq.online URLs provided" });
    }

    const resp = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: HOST,
        key: INDEXNOW_KEY,
        keyLocation: KEY_LOCATION,
        urlList,
      }),
      signal: AbortSignal.timeout(8000),
    });

    return res.status(200).json({
      ok: resp.ok,
      status: resp.status,
      submittedCount: urlList.length,
    });
  } catch {
    return res.status(500).json({
      ok: false,
      error: "IndexNow request failed",
    });
  }
}
