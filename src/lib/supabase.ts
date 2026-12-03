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

// Global fetch wrapper with 15s timeout so slow/stalled sockets never hang Admin/App pages for minutes
const SUPABASE_FETCH_TIMEOUT_MS = 15000;
const fetchWithTimeout: typeof fetch = async (input, init) => {
  if (typeof AbortController === 'undefined') {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const externalSignal = init?.signal;
  let onExternalAbort: (() => void) | null = null;
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      onExternalAbort = () => controller.abort();
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal && onExternalAbort) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
};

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
  const handler: ProxyHandler<any> = {
    get: (_target, prop) => {
      if (prop === 'auth') {
        return {
          getUser: () => Promise.resolve({ data: { user: null }, error: null }),
          getSession: () => Promise.resolve({ data: { session: null }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
          signInWithOAuth: emptyPromise,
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
