const ALLOWED_ORIGINS = new Set([
  'https://dishapyq.online',
  'https://www.dishapyq.online',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://localhost:3000',
  'capacitor://localhost',
]);

const ALLOWED_GEMINI_MODELS = new Set([
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-2.0-flash',
  'gemini-2.5-flash',
]);

const RATE_WINDOW_MS = 60_000;
// Audit P1-6: previously ONLY a 25/min per-IP limit existed, so any single
// student could burn the server Gemini/OpenRouter quota up to the IP limit
// from rotating IPs, while many students behind one hostel NAT IP shared
// (and exhausted) the same 25/min bucket. Now: a generous per-IP backstop
// (120/min) plus an authoritative PER-USER quota (30/min) keyed by the
// verified Supabase user id. Both maps are per-instance (cold-start reset)
// — defence in depth, matching the ai-gateway pattern.
const RATE_MAX_REQUESTS = 120;
const USER_RATE_MAX_REQUESTS = 30;
const ipHits = new Map();
const userHits = new Map();

const MAX_RATE_ENTRIES = 5000;
const lastSweepByMap = new WeakMap();

function checkBucket(map, key, maxRequests) {
  const now = Date.now();
  const entry = map.get(key);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    if (map.size >= MAX_RATE_ENTRIES) {
      const lastSweep = lastSweepByMap.get(map) || 0;
      if (now - lastSweep >= Math.floor(RATE_WINDOW_MS / 4)) {
        lastSweepByMap.set(map, now);
        for (const [k, v] of map.entries()) {
          if (now - v.start > RATE_WINDOW_MS) map.delete(k);
        }
      }
      if (map.size >= MAX_RATE_ENTRIES) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) map.delete(oldestKey);
      }
    }
    map.set(key, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > maxRequests;
}

function isRateLimited(ip) {
  return checkBucket(ipHits, ip, RATE_MAX_REQUESTS);
}

function isUserRateLimited(userKey) {
  return checkBucket(userHits, userKey, USER_RATE_MAX_REQUESTS);
}

export default async function handler(req, res) {
  const origin = String(req.headers?.origin || '').trim();
  const isAllowedOrigin = ALLOWED_ORIGINS.has(origin) || /^https:\/\/disha-pyq(-[a-z0-9-]+)?-zdpaliyal-9598s-projects\.vercel\.app$/.test(origin);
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

  if (String(process.env.ENABLE_LEGACY_AI_PROXY || '').trim().toLowerCase() !== 'true') {
    return res.status(410).json({
      code: 'LEGACY_AI_PROXY_DISABLED',
      error: 'Legacy AI proxy is disabled. Use Supabase ai-gateway instead.',
    });
  }

  const authHeader = String(req.headers?.authorization || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!bearerToken) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(503).json({ error: 'Authentication verifier not configured' });
  }
  let verifiedUserId = '';
  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        apikey: supabaseAnonKey,
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!authRes.ok) {
      return res.status(401).json({ error: 'Invalid or expired session token' });
    }
    const authUser = await authRes.json().catch(() => null);
    verifiedUserId = typeof authUser?.id === 'string' ? authUser.id : '';
  } catch {
    return res.status(401).json({ error: 'Unable to verify session token' });
  }

  const clientIp = (() => {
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
  })();
  if (isRateLimited(clientIp)) {
    return res.status(429).json({ error: 'Too many AI requests. Please wait a minute and retry.' });
  }

  // Per-user quota (audit P1-6): keyed by the VERIFIED user id from the
  // auth check above (fallback: token tail, still per-session unique).
  const userRateKey = verifiedUserId || `tok:${bearerToken.slice(-12)}`;
  if (isUserRateLimited(userRateKey)) {
    res.setHeader('Retry-After', '60');
    return res.status(429).json({ error: 'AI request limit reached for your account. Please wait a minute and retry.' });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const openRouterKey = (process.env.OPENROUTER_API_KEY || '').trim();

  if (!geminiKey && !openRouterKey) {
    return res.status(503).json({
      code: 'SERVER_AI_NOT_CONFIGURED',
      error: 'Server AI proxy is not configured. Please add a personal API key in Settings.',
    });
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  } catch {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt.trim() : '';
  const requestedModel = typeof body.model === 'string' ? body.model.trim() : 'gemini-flash-lite-latest';
  const temperature = typeof body.temperature === 'number' && Number.isFinite(body.temperature)
    ? Math.min(1.5, Math.max(0, body.temperature))
    : 0.2;
  const jsonMode = Boolean(body.jsonMode);

  if (!prompt || prompt.length > 16000) {
    return res.status(400).json({ error: 'Prompt must be between 1 and 16000 characters' });
  }
  if (systemPrompt.length > 8000) {
    return res.status(400).json({ error: 'System prompt exceeds allowed length' });
  }

  if (geminiKey) {
    const primaryModel = ALLOWED_GEMINI_MODELS.has(requestedModel)
      ? requestedModel
      : 'gemini-flash-lite-latest';
    const modelsToTry = Array.from(new Set([primaryModel, 'gemini-flash-lite-latest', 'gemini-flash-latest']));

    const payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: 8192,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
      ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
    };

    for (const modelName of modelsToTry) {
      try {
        const upstream = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiKey,
            },
            body: JSON.stringify(payload),
          }
        );

        if (upstream.status === 404) {
          continue;
        }

        const data = await upstream.json().catch(() => null);
        if (!upstream.ok) {
          if (upstream.status === 429) {
            return res.status(429).json({ error: 'AI quota temporarily exceeded. Please try again shortly.' });
          }
          continue;
        }

        const text = (data?.candidates?.[0]?.content?.parts || [])
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('');
        if (text.trim()) {
          return res.status(200).json({ text, model: modelName, provider: 'gemini' });
        }
      } catch {
        // Try fallback model
      }
    }
  }

  if (openRouterKey) {
    try {
      const messages = [];
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      messages.push({ role: 'user', content: prompt });

      const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openRouterKey}`,
          'HTTP-Referer': 'https://dishapyq.online',
          'X-Title': 'Disha PYQ',
        },
        body: JSON.stringify({
          model: 'deepseek/deepseek-chat',
          messages,
          temperature,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      });

      if (upstream.ok) {
        const data = await upstream.json().catch(() => null);
        const text = data?.choices?.[0]?.message?.content || '';
        if (text.trim()) {
          return res.status(200).json({ text, model: 'deepseek/deepseek-chat', provider: 'openrouter' });
        }
      }
    } catch {
      // Handled below
    }
  }

  return res.status(502).json({ error: 'AI service temporarily unavailable. Please try again.' });
}
