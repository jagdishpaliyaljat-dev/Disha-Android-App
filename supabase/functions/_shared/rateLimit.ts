export interface RateLimitEntry {
  start: number;
  count: number;
}

export interface DistributedRateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
  fallbackMap: Map<string, RateLimitEntry>;
  maxFallbackEntries?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  source: "distributed" | "memory_fallback";
}

interface RpcClientLike {
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => Promise<{ data: unknown; error: unknown }>;
}

/**
 * In-memory fixed-window fallback used when the Postgres RPC is unavailable.
 */
export function checkInMemoryRateLimit(
  map: Map<string, RateLimitEntry>,
  key: string,
  limit: number,
  windowMs: number,
  maxEntries = 5000,
  now = Date.now()
): boolean {
  const entry = map.get(key);
  if (!entry || now - entry.start >= windowMs) {
    if (map.size >= maxEntries) {
      const oldestKey = map.keys().next().value;
      if (oldestKey !== undefined) map.delete(oldestKey);
    }
    map.set(key, { start: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

/**
 * Distributed fixed-window rate limiter backed by public.check_rate_limit RPC.
 * Falls back safely to an in-memory Map on transient database errors so
 * legitimate users are not blocked during outages.
 */
export async function checkDistributedRateLimit(
  supabaseAdmin: RpcClientLike | null | undefined,
  opts: DistributedRateLimitOptions
): Promise<RateLimitResult> {
  const windowSeconds = Math.max(1, Math.ceil(opts.windowMs / 1000));

  if (supabaseAdmin && typeof supabaseAdmin.rpc === "function") {
    try {
      const { data, error } = await supabaseAdmin.rpc("check_rate_limit", {
        p_bucket_key: opts.key,
        p_max_hits: opts.limit,
        p_window_seconds: windowSeconds,
      });

      if (!error && data && typeof data === "object") {
        const rec = data as { allowed?: unknown; count?: unknown };
        if (typeof rec.allowed === "boolean") {
          return {
            allowed: rec.allowed,
            count: typeof rec.count === "number" ? rec.count : 1,
            source: "distributed",
          };
        }
      }
      if (error) {
        console.warn("[rateLimit] check_rate_limit RPC failed, using memory fallback:", error);
      }
    } catch (err) {
      console.warn("[rateLimit] check_rate_limit RPC threw, using memory fallback:", err);
    }
  }

  const allowed = checkInMemoryRateLimit(
    opts.fallbackMap,
    opts.key,
    opts.limit,
    opts.windowMs,
    opts.maxFallbackEntries ?? 5000
  );
  const count = opts.fallbackMap.get(opts.key)?.count ?? 1;
  return { allowed, count, source: "memory_fallback" };
}
