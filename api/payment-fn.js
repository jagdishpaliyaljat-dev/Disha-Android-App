function getSupabaseUrl() {
  return (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    'https://eaidivceejkdqsshlraj.supabase.co'
  ).replace(/\/+$/, '');
}

const ALLOWED_FUNCTIONS = new Set([
  'create-cashfree-order',
  'verify-cashfree-order',
  'cashfree-subscription',
]);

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

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 40;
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

export default async function handler(req, res) {
  const origin = String(req.headers?.origin || '').trim();
  const isAllowedOrigin =
    ALLOWED_ORIGINS.has(origin) ||
    /^https:\/\/disha-pyq(-[a-z0-9-]+)?-zdpaliyal-9598s-projects\.vercel\.app$/.test(origin) ||
    /^https:\/\/disha[a-z0-9-]*\.pages\.dev$/i.test(origin);
  const allowOrigin = isAllowedOrigin ? origin : 'https://dishapyq.online';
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

  const clientIp = (
    String(req.headers['cf-connecting-ip'] || '').trim() ||
    String(req.headers['x-real-ip'] || '').trim() ||
    String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown')
  ).split(',')[0].trim();
  if (isRateLimited(clientIp)) {
    return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  }

  const fnName = String(req.query?.fn || '').trim();
  if (!ALLOWED_FUNCTIONS.has(fnName)) {
    return res.status(400).json({ error: 'Unsupported payment function' });
  }

  try {
    const targetUrl = `${getSupabaseUrl()}/functions/v1/${fnName}`;
    const headers = {
      'Content-Type': 'application/json',
    };
    if (req.headers.authorization) headers.Authorization = req.headers.authorization;
    if (req.headers.apikey) headers.apikey = req.headers.apikey;

    const upstream = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}),
      signal: AbortSignal.timeout(20000),
    });

    const text = await upstream.text();
    res.status(upstream.status);
    try {
      return res.json(JSON.parse(text));
    } catch {
      return res.send(text);
    }
  } catch {
    return res.status(502).json({
      error: 'Payment proxy failed to reach upstream service',
    });
  }
}
