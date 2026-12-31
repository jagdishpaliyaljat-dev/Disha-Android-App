/**
 * Opt-in offline Supabase fetch guard for Vitest CI runs.
 * Active only when DISHA_OFFLINE_TESTS=1 is set in the environment so tests that
 * do not mock `src/lib/supabase` never stall on live production network calls.
 * Individual tests that override `globalThis.fetch` via `vi.fn` / `vi.spyOn`
 * always take precedence.
 */
if (typeof process !== 'undefined' && process.env?.DISHA_OFFLINE_TESTS === '1') {
  const originalFetch = globalThis.fetch;
  if (typeof originalFetch === 'function' && !(originalFetch as { __dishaOfflinePatched?: boolean }).__dishaOfflinePatched) {
    const offlineFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input instanceof Request
              ? input.url
              : String(input || '');

      const isSupabaseHost =
        /\.supabase\.co(?:\/|$)/i.test(url) ||
        /^https?:\/\/(?:www\.|app\.)?dishapyq\.online\/sb(?:\/|$)/i.test(url);

      if (isSupabaseHost) {
        const isRest = /\/rest\/v1\//i.test(url);
        const accept =
          new Headers(
            init?.headers ?? (input instanceof Request ? input.headers : undefined)
          ).get('accept') || '';
        const isSingle = /application\/vnd\.pgrst\.object/i.test(accept);
        const body = isRest && !isSingle ? '[]' : '{}';
        return new Response(body, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return originalFetch(input, init);
    };

    (offlineFetch as { __dishaOfflinePatched?: boolean }).__dishaOfflinePatched = true;
    globalThis.fetch = offlineFetch;
  }
}
