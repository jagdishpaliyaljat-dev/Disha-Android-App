/**
 * Race a promise against a timeout. Resolves to `null` on timeout instead of
 * rejecting, so callers can fall back to local/cached data and settle their
 * loading state instead of spinning forever on a hung network request.
 * The underlying request keeps running in the background (its result is
 * ignored); this only bounds how long the UI waits for it.
 */
export async function withTimeout<T>(
  promise: PromiseLike<T>,
  ms: number
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([Promise.resolve(promise), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const ADMIN_FETCH_TIMEOUT_MS = 10_000;
