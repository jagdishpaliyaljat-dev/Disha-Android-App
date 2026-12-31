import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Retrieve public Supabase credentials safely using static property access
// (avoids dynamic import.meta.env[key] bundling unrelated env variables).
const DEFAULT_SUPABASE_URL = 'https://eaidivceejkdqsshlraj.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_HSl8o7bm-TQMIFbEnbp7TA_TfBfiv_0';

export const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) ||
  DEFAULT_SUPABASE_URL;

export const SUPABASE_ANON_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY) ||
  DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    SUPABASE_URL.startsWith('http') &&
    SUPABASE_ANON_KEY.length > 10
  );
};

// Global fetch wrapper with fast ISP-block failover to Vercel Supabase proxy (/sb/*),
// method-aware timeouts (4s direct probe when unswitched, 12s reads, 20s auth, 30s data writes).
const SUPABASE_READ_TIMEOUT_MS = 12000;
const SUPABASE_AUTH_TIMEOUT_MS = 20000;
const SUPABASE_WRITE_TIMEOUT_MS = 30000;
const DIRECT_PROBE_TIMEOUT_MS = 4000;
const PROXY_PREF_STORAGE_KEY = 'disha_prefer_sb_proxy';
const PROXY_PREF_TTL_MS = 30 * 60 * 1000;

function readInitialProxyPref(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(PROXY_PREF_STORAGE_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || Date.now() - ts > PROXY_PREF_TTL_MS) {
      window.localStorage.removeItem(PROXY_PREF_STORAGE_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

let preferSupabaseProxy = readInitialProxyPref();

/**
 * True only for real Supabase auth user ids (UUIDs). The local guest profile
 * uses the sentinel id "guest" — queries scoped to it (user_subscriptions,
 * profiles, subscription RPC) always fail (400 invalid UUID / 401), so
 * callers must treat it as "no user" and skip server sync entirely.
 */
const SUPABASE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRealUserId(id: unknown): id is string {
  return typeof id === "string" && id !== "guest" && SUPABASE_UUID_RE.test(id);
}

// In-memory circuit breaker: after repeated direct-path timeouts in this
// session (common on ISPs that throttle supabase.co), stop paying the 4s
// probe on every request and go straight to the /sb proxy.
let directTimeoutStreak = 0;
function noteDirectOutcome(timedOut: boolean): void {
  if (timedOut) {
    directTimeoutStreak += 1;
    if (directTimeoutStreak >= 2 && !SB_PROXY_DISABLED_REF()) {
      setPreferSupabaseProxy(true);
    }
  } else {
    directTimeoutStreak = 0;
  }
}
function SB_PROXY_DISABLED_REF(): boolean {
  return SB_PROXY_DISABLED;
}

// Test/CI kill-switch: with DISHA_DISABLE_SB_PROXY=1 the client never
// rewrites to the /sb Vercel proxy and never uses the 4s direct-probe
// timeout — requests go direct with the full timeout. In CI the proxy
// failover turned transient direct failures into sticky proxy routing
// (522 timeouts under parallel test load). Unset in production builds.
const SB_PROXY_DISABLED = (() => {
  try {
    return typeof process !== 'undefined' && (process as any)?.env?.DISHA_DISABLE_SB_PROXY === '1';
  } catch {
    return false;
  }
})();

function setPreferSupabaseProxy(next: boolean): void {
  preferSupabaseProxy = next;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (next) {
      window.localStorage.setItem(PROXY_PREF_STORAGE_KEY, String(Date.now()));
    } else {
      window.localStorage.removeItem(PROXY_PREF_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in private/non-browser contexts
  }
}

function isValidProxyResponse(res: Response): boolean {
  if (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503 || res.status === 504) {
    return false;
  }
  const contentType = (res.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    return false;
  }
  return true;
}

function getSupabaseProxyBase(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (
      origin === 'https://dishapyq.online' ||
      origin === 'https://www.dishapyq.online' ||
      origin === 'https://app.dishapyq.online'
    ) {
      return `${origin}/sb`;
    }
  }
  return 'https://dishapyq.online/sb';
}

function rewriteToProxyUrl(input: RequestInfo | URL): RequestInfo | URL | null {
  if (SB_PROXY_DISABLED) return null;
  const urlStr = typeof input === 'string' ? input : (input instanceof Request ? input.url : String(input || ''));
  if (!urlStr.startsWith(SUPABASE_URL)) return null;
  const suffix = urlStr.slice(SUPABASE_URL.length);
  const proxiedUrl = `${getSupabaseProxyBase()}${suffix}`;
  if (input instanceof Request) {
    return new Request(proxiedUrl, input.clone());
  }
  return proxiedUrl;
}

async function doTimedFetch(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init?.signal;
  let onExternalAbort: (() => void) | null = null;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort((externalSignal as any).reason || new Error('Request aborted'));
    } else {
      onExternalAbort = () =>
        controller.abort((externalSignal as any).reason || new Error('Request aborted'));
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(
    () => controller.abort(new Error(`Supabase request timed out after ${timeoutMs / 1000}s`)),
    timeoutMs
  );
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const READ_ONLY_RPC_NAMES = [
  'crm_search_students',
  'crm_get_student_360',
  'get_admin_live_velocity_metrics',
  'get_admin_user_funnel',
  'get_feature_adoption',
  'get_top_active_users',
  'get_admin_dashboard_summary',
];

function isReadOnlyRpcUrl(urlStr: string): boolean {
  if (!urlStr.includes('/rest/v1/rpc/')) return false;
  return READ_ONLY_RPC_NAMES.some((fn) => urlStr.includes(`/rest/v1/rpc/${fn}`));
}

const fetchWithTimeout: typeof fetch = async (input, init) => {
  if (typeof AbortController === 'undefined') {
    return fetch(input, init);
  }

  const urlStr = typeof input === 'string' ? input : (input instanceof Request ? input.url : String(input || ''));
  const isAuthRequest = urlStr.includes('/auth/v1/');
  const method = String(init?.method || 'GET').toUpperCase();
  const isReadMethod = method === 'GET' || method === 'HEAD' || isReadOnlyRpcUrl(urlStr);
  const isIdempotentUpsert = method === 'POST' && urlStr.includes('on_conflict=');
  const canFastProbeDirect = isReadMethod || method === 'PUT' || isIdempotentUpsert;
  const fullTimeoutMs = isReadMethod
    ? SUPABASE_READ_TIMEOUT_MS
    : isAuthRequest
    ? SUPABASE_AUTH_TIMEOUT_MS
    : SUPABASE_WRITE_TIMEOUT_MS;

  const proxiedInput = rewriteToProxyUrl(input);
  let lastError: any = null;

  // Once direct supabase.co failed on this network, route straight through proxy with 0ms delay
  if (preferSupabaseProxy && proxiedInput) {
    try {
      const proxyRes = await doTimedFetch(proxiedInput, init, fullTimeoutMs);
      if (isValidProxyResponse(proxyRes)) {
        return proxyRes;
      }
      lastError = new Error(`Supabase proxy returned HTTP ${proxyRes.status}`);
      setPreferSupabaseProxy(false);
    } catch (proxyErr: any) {
      lastError = proxyErr;
      setPreferSupabaseProxy(false);
      // Fall through to direct attempt if proxy itself failed
    }
  }

  // Auth requests (login/reset) get the FULL timeout on the direct attempt:
  // the 4s probe aborted slow-but-working direct connections and surfaced
  // misleading "timed out after 4s" errors even when the proxy retry was
  // also in flight. Reads keep the short probe so ISP-blocked networks fail
  // over to the proxy quickly.
  const directTimeoutMs = proxiedInput && canFastProbeDirect && !isAuthRequest
    ? DIRECT_PROBE_TIMEOUT_MS
    : fullTimeoutMs;

  const isNonIdempotentPushFn =
    urlStr.includes('/functions/v1/send-fcm-push') ||
    urlStr.includes('/functions/v1/smart-notification-dispatcher');

  try {
    const res = await doTimedFetch(input, init, directTimeoutMs);
    noteDirectOutcome(false);
    return res;
  } catch (err: any) {
    const externalAborted = Boolean(init?.signal?.aborted);
    const timedOut = !externalAborted && /timed?\s*out/i.test(String(err?.message || ""));
    if (timedOut) noteDirectOutcome(true);
    // Never retry non-idempotent push broadcasts after a timeout — the first
    // server invocation may still be sending, which duplicates every student's push.
    if (!externalAborted && proxiedInput && !(timedOut && isNonIdempotentPushFn)) {
      try {
        const proxyRes = await doTimedFetch(proxiedInput, init, fullTimeoutMs);
        if (isValidProxyResponse(proxyRes)) {
          setPreferSupabaseProxy(true);
          return proxyRes;
        }
        lastError = new Error(`Supabase proxy returned HTTP ${proxyRes.status}`);
      } catch (proxyErr: any) {
        lastError = proxyErr;
      }
    }
    // Prefer the proxy failure context when a proxy attempt was made;
    // otherwise surface the direct error.
    throw lastError || err;
  }
};

export const supabaseFetch: typeof fetch = fetchWithTimeout;

// Safe fallback client to prevent client-side crashes if credentials are not yet entered
const createSafeClient = (): SupabaseClient => {
  if (isSupabaseConfigured()) {
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        fetch: fetchWithTimeout,
      },
    });
  }

  // Graceful proxy client when unconfigured
  const emptyPromise = () => Promise.resolve({ data: null, error: null });
  const emptyAuthSessionPromise = () => Promise.resolve({ data: { user: null, session: null }, error: null });
  const handler: ProxyHandler<any> = {
    get: (_target, prop) => {
      if (prop === 'auth') {
        return {
          getUser: () => Promise.resolve({ data: { user: null }, error: null }),
          getSession: () => Promise.resolve({ data: { session: null }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
          signInWithOAuth: emptyPromise,
          signInWithPassword: emptyAuthSessionPromise,
          signUp: emptyAuthSessionPromise,
          resetPasswordForEmail: emptyPromise,
          updateUser: () => Promise.resolve({ data: { user: null }, error: null }),
          signOut: emptyPromise,
        };
      }
      if (prop === 'from') {
        return () => {
          const chainable = {
            select: () => chainable,
            insert: emptyPromise,
            update: emptyPromise,
            delete: emptyPromise,
            eq: () => chainable,
            neq: () => chainable,
            order: () => chainable,
            limit: () => chainable,
            then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve),
          };
          return chainable;
        };
      }
      if (prop === 'channel') {
        return () => {
          const mockChannel: any = {
            on: () => mockChannel,
            subscribe: (cb?: any) => {
              if (cb) setTimeout(() => cb('SUBSCRIBED'), 0);
              return mockChannel;
            },
            unsubscribe: () => Promise.resolve('ok'),
            send: () => Promise.resolve('ok'),
            track: () => Promise.resolve('ok'),
            untrack: () => Promise.resolve('ok'),
          };
          return mockChannel;
        };
      }
      return () => emptyPromise();
    },
  };

  return new Proxy({}, handler) as unknown as SupabaseClient;
};

export const supabase = createSafeClient();
