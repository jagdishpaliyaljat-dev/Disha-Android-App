const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://eaidivceejkdqsshlraj.supabase.co';

const ALLOWED_ORIGINS = new Set([
  'https://dishapyq.online',
  'https://www.dishapyq.online',
  'https://app.dishapyq.online',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://localhost:3000',
  'capacitor://localhost',
]);

const FORWARD_REQ_HEADERS = [
  'authorization',
  'apikey',
  'content-type',
  'accept',
  'prefer',
  'range',
  'accept-profile',
  'content-profile',
  'x-client-info',
  'x-supabase-api-version',
  'x-upsert',
];

// Audit P1-3: this proxy previously forwarded ANY method to ANY sub-path
// under the Supabase URL with no throttle. Restrict it to the API surfaces
// the app's failover actually uses (PostgREST, Auth, Storage, Realtime-http
// and the known Edge Functions), and rate-limit per IP (in-memory per
// instance — defence in depth; RLS on the upstream still applies).
const ALLOWED_PROXY_PREFIXES = ['rest/v1/', 'auth/v1/', 'storage/v1/', 'realtime/v1/'];
const ALLOWED_FUNCTION_NAMES = new Set([
  'admin-crm-config', 'admin-manage-orders', 'admob-reporting-sync', 'ai-gateway',
  'cashfree-activate-premium', 'cashfree-reconcile', 'cashfree-subscription',
  'cashfree-webhook', 'claim-rewarded-ad', 'create-cashfree-order', 'delete-account', 'entitlement-guard',
  'phone-email-login', 'send-fcm-push', 'smart-notification-dispatcher', 'verify-cashfree-order',
]);

function isAllowedProxyPath(subPath) {
  if (ALLOWED_PROXY_PREFIXES.some((p) => subPath.startsWith(p))) return true;
  const fnMatch = /^functions\/v1\/([a-z0-9-]+)(?:\/|$)/i.exec(subPath);
  return Boolean(fnMatch && ALLOWED_FUNCTION_NAMES.has(fnMatch[1].toLowerCase()));
}

function hasUnsafePathSequence(raw) {
  if (!raw || raw.includes('\0') || raw.includes('\\')) return true;
  let current = raw;
  for (let i = 0; i < 3; i++) {
    if (current.includes('..') || current.includes('\\') || current.includes('\0')) return true;
    let decoded;
    try {
      decoded = decodeURIComponent(current);
    } catch {
      return true;
    }
    if (decoded === current) break;
    current = decoded;
  }
  return current.includes('..') || current.includes('\\') || current.includes('\0');
}

const RATE_WINDOW_MS = 60_000;
const RATE_GLOBAL_MAX = 900; // generous: this proxy carries normal app traffic on ISP-blocked networks
const RATE_AUTH_MAX = 60; // credential endpoints get a tighter bucket
const MAX_RATE_ENTRIES = 10000;
const ipHits = new Map();
let lastSweepAt = 0;

function isRateLimited(ip, bucket, maxRequests) {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = ipHits.get(key);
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
    ipHits.set(key, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > maxRequests;
}

function clientIp(req) {
  const headers = req.headers || {};
  const cfIp = String(headers['cf-connecting-ip'] || '').trim();
  if (cfIp) return cfIp;
  const realIp = String(headers['x-real-ip'] || '').trim();
  if (realIp) return realIp;
  const xff = String(headers['x-forwarded-for'] || '');
  if (xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return String(req.socket?.remoteAddress || 'unknown').trim() || 'unknown';
}

export default async function handler(req, res) {
  const origin = String(req.headers?.origin || '').trim();
  const isAllowedOrigin = ALLOWED_ORIGINS.has(origin) || /^https:\/\/disha-pyq(-[a-z0-9-]+)?-zdpaliyal-9598s-projects\.vercel\.app$/.test(origin);
  const allowOrigin = isAllowedOrigin ? origin : 'https://dishapyq.online';
  res.setHeader('Access-Control-Allow-Origin', allowOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'authorization, x-client-info, apikey, content-type, prefer, range, accept, accept-profile, content-profile, x-supabase-api-version'
  );
  res.setHeader('Access-Control-Expose-Headers', 'content-range, x-total-count');

  if (req.method === 'OPTIONS') {
    return res.status(200).send('ok');
  }

  const ip = clientIp(req);
  if (isRateLimited(ip, 'global', RATE_GLOBAL_MAX)) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  }

  try {
    const rawPath = req.query?.__sbpath;
    const subPath = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath || '').replace(/^\/+/, '');
    if (!subPath || hasUnsafePathSequence(subPath)) {
      return res.status(400).json({ error: 'Invalid Supabase proxy path' });
    }
    if (!isAllowedProxyPath(subPath)) {
      return res.status(403).json({ error: 'Proxy path not allowed' });
    }
    if (subPath.startsWith('auth/v1/') && isRateLimited(ip, 'auth', RATE_AUTH_MAX)) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }

    // The Vercel rewrite (/sb/:path* -> /api/sb?__sbpath=:path*) delivers
    // TWO params carrying the captured path: `__sbpath` (from the
    // destination query) AND `path` (Vercel also exposes the wildcard by
    // name). Forwarding `path=rest/v1/broadcast_notifications` makes
    // PostgREST fail with PGRST100 "failed to parse filter (...)".
    // So: drop `path` when it just echoes subPath, drop `__sbpath`, and
    // drop any param name containing '/' (legit PostgREST param names —
    // select, order, limit, eq filters, ... — never contain one).
    // Fall back to parsing req.url when req.query carries nothing usable.
    const params = new URLSearchParams();
    const appendParam = (k, v) => {
      if (!k || k === '__sbpath') return;
      let key = String(k);
      try {
        key = decodeURIComponent(key);
      } catch {
        // Keep the raw key if it is not valid percent-encoding.
      }
      if (key === 'path' && String(v) === subPath) return;
      if (key.includes('/') || key.toLowerCase().includes('%2f') || key === subPath) return;
      params.append(key, String(v));
    };

    const queryEntries = Object.entries(req.query || {});
    if (queryEntries.length > 0) {
      for (const [k, v] of queryEntries) {
        if (Array.isArray(v)) {
          for (const item of v) appendParam(k, item);
        } else if (v !== undefined) {
          appendParam(k, v);
        }
      }
    } else if (typeof req.url === 'string' && req.url.includes('?')) {
      const urlParams = new URLSearchParams(req.url.slice(req.url.indexOf('?') + 1));
      for (const [k, v] of urlParams.entries()) {
        appendParam(k, v);
      }
    }
    const qs = params.toString();
    const targetUrl = `${SUPABASE_URL}/${subPath}${qs ? `?${qs}` : ''}`;

    const headers = {};
    for (const h of FORWARD_REQ_HEADERS) {
      if (req.headers[h] !== undefined) {
        headers[h] = String(req.headers[h]);
      }
    }

    const method = String(req.method || 'GET').toUpperCase();
    const fetchOpts = {
      method,
      headers,
      ...(typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? { signal: AbortSignal.timeout(20000) }
        : {}),
    };
    if (method !== 'GET' && method !== 'HEAD' && req.body !== undefined && req.body !== null) {
      fetchOpts.body =
        typeof req.body === 'string' ||
        Buffer.isBuffer(req.body) ||
        ArrayBuffer.isView(req.body) ||
        req.body instanceof ArrayBuffer
          ? req.body
          : JSON.stringify(req.body);
    }

    const upstream = await fetch(targetUrl, fetchOpts);
    res.status(upstream.status);

    const contentType = upstream.headers.get('content-type');
    const contentRange = upstream.headers.get('content-range');
    if (contentType) res.setHeader('Content-Type', contentType);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    // Edge-cache ONLY anonymous GET reads on public catalog tables to cut
    // repeat Supabase egress during ISP-blocked proxy failover. Never cache
    // authenticated requests or user-specific tables.
    const isAnonGet =
      method === 'GET' &&
      upstream.status >= 200 &&
      upstream.status < 300 &&
      !req.headers?.authorization;
    const PUBLIC_CATALOG_REST_PREFIXES = [
      'rest/v1/subjects',
      'rest/v1/chapters',
      'rest/v1/topics',
      'rest/v1/subtopics',
      'rest/v1/app_settings',
      'rest/v1/app_system_configs',
      'rest/v1/broadcast_notifications',
      'rest/v1/banners',
      'rest/v1/articles',
      'rest/v1/pyq_papers',
      'rest/v1/pyq_folders',
      'rest/v1/subscription_plans',
      'rest/v1/feature_access',
    ];
    if (isAnonGet && PUBLIC_CATALOG_REST_PREFIXES.some((p) => subPath === p || subPath.startsWith(`${p}?`))) {
      res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=60, stale-while-revalidate=120');
    } else if (method === 'GET' || method === 'HEAD') {
      res.setHeader('Cache-Control', 'no-store');
    }

    if (method === 'HEAD') {
      return res.end();
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  } catch {
    return res.status(502).json({
      error: 'Supabase proxy failed to reach upstream',
    });
  }
}
