const HOST = "dishapyq.online";
const SITE_URL = `https://${HOST}`;
const INDEXNOW_KEY = "dishapyq-indexnow-2026";
const KEY_LOCATION = `${SITE_URL}/${INDEXNOW_KEY}.txt`;

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
const ipHits = new Map();

function isRateLimited(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    ipHits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_MAX_REQUESTS;
}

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

  let authorized = Boolean(adminSecret && providedSecret && providedSecret === adminSecret);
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
          authorized = true;
        }
      } catch {
        // Reject below
      }
    }
  }
  if (!authorized) {
    return res.status(401).json({ ok: false, error: "Authentication required" });
  }

  const clientIp = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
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
