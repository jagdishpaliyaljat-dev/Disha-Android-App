const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://eaidivceejkdqsshlraj.supabase.co';

const ALLOWED_ORIGINS = new Set([
  'https://dishapyq.online',
  'https://www.dishapyq.online',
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

export default async function handler(req, res) {
  const origin = String(req.headers?.origin || '').trim();
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://dishapyq.online';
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

  try {
    // TEMP DEBUG (remove after diagnosing /sb rewrite shape): echoes the
    // raw request shape so we can see what Vercel's rewrite actually
    // delivers to this function. No headers/secrets are echoed.
    if (req.query?.__debug_sb === 'echo-req-shape') {
      return res.status(200).json({
        url: req.url || null,
        query: req.query || null,
        method: req.method || null,
      });
    }

    const rawPath = req.query?.__sbpath;
    const subPath = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath || '').replace(/^\/+/, '');
    if (!subPath || subPath.includes('..')) {
      return res.status(400).json({ error: 'Invalid Supabase proxy path' });
    }

    // The Vercel rewrite (/sb/:path* -> /api/sb?__sbpath=:path*) leaks the
    // captured path itself as an extra bare query key (e.g.
    // "rest/v1/broadcast_notifications" -> ""). Forwarding it makes
    // PostgREST fail with PGRST100 "failed to parse filter (...)".
    // Legit PostgREST param names (select, order, limit, eq filters, ...)
    // never contain '/', so drop any such key. Fall back to parsing
    // req.url when req.query carries nothing usable.
    const params = new URLSearchParams();
    const appendParam = (k, v) => {
      if (!k || k === '__sbpath') return;
      let key = String(k);
      try {
        key = decodeURIComponent(key);
      } catch {
        // Keep the raw key if it is not valid percent-encoding.
      }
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
        typeof req.body === 'string' || Buffer.isBuffer(req.body)
          ? req.body
          : JSON.stringify(req.body);
    }

    const upstream = await fetch(targetUrl, fetchOpts);
    res.status(upstream.status);

    const contentType = upstream.headers.get('content-type');
    const contentRange = upstream.headers.get('content-range');
    if (contentType) res.setHeader('Content-Type', contentType);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (method === 'HEAD') {
      return res.end();
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    return res.send(buf);
  } catch (err) {
    return res.status(502).json({
      error: 'Supabase proxy failed to reach upstream',
      detail: err?.message || 'Unknown error',
    });
  }
}
