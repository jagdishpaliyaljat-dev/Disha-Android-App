const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://eaidivceejkdqsshlraj.supabase.co';
const ALLOWED_FUNCTIONS = new Set([
  'create-cashfree-order',
  'verify-cashfree-order',
  'cashfree-subscription',
]);

const ALLOWED_ORIGINS = new Set([
  'https://app.dishapyq.online',
  'https://dishapyq.online',
  'https://www.dishapyq.online',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://localhost:3000',
  'capacitor://localhost',
]);

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;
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

function getClientIp(req) {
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
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://app.dishapyq.online';
  res.setHeader('Access-Control-Allow-Origin', allowOrigin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type');

  if (req.method === 'OPTIONS') {
    return res.status(200).send('ok');
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const clientIp = getClientIp(req);
  if (isRateLimited(clientIp)) {
    return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  }

  const fnName = String(req.query?.fn || '').trim();
  if (!ALLOWED_FUNCTIONS.has(fnName)) {
    return res.status(400).json({ error: 'Unsupported payment function' });
  }

  try {
    const targetUrl = `${SUPABASE_URL}/functions/v1/${fnName}`;
    const headers = {
      'Content-Type': 'application/json',
    };
    if (req.headers.authorization) headers.Authorization = req.headers.authorization;
    if (req.headers.apikey) headers.apikey = req.headers.apikey;

    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}),
      signal: AbortSignal.timeout(15000),
    });

    const text = await upstream.text();
    res.status(upstream.status);
    try {
      return res.json(JSON.parse(text));
    } catch {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send(text);
    }
  } catch {
    return res.status(502).json({
      error: 'Payment proxy failed to reach upstream service',
    });
  }
}
