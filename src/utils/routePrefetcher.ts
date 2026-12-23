/**
 * Route & Component Idle Prefetcher for DISHA 20-20
 * Preloads heavy component chunks into browser/Vite cache during idle CPU time.
 * Never blocks the main thread or user interactions.
 */

let prefetchScheduled = false;

function shouldSkipPrefetch(): boolean {
  if (typeof document !== "undefined" && document.documentElement.classList.contains("disha-low-end")) {
    return true;
  }
  if (typeof navigator !== "undefined") {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData) return true;
    if (conn?.effectiveType === "slow-2g" || conn?.effectiveType === "2g") return true;
  }
  return false;
}

export function prefetchCoreRoutes(): void {
  if (prefetchScheduled || typeof window === "undefined") return;
  if (shouldSkipPrefetch()) return;
  prefetchScheduled = true;

  const runPrefetch = () => {
    if (shouldSkipPrefetch()) return;
    // Stagger core tab imports gently during idle time to avoid Android WebView JS parse lag
    const tasks: Array<() => Promise<unknown>> = [
      () => import("../components/TopicsTab"),
      () => import("../components/LiveTestsTab"),
      () => import("../components/PYQVaultTab"),
      () => import("../components/ProfileTab"),
    ];

    let current = 0;
    const executeNext = () => {
      if (current >= tasks.length || shouldSkipPrefetch()) return;
      const fn = tasks[current++];
      fn()
        .catch(() => {
          // Non-blocking catch: failure to prefetch does not affect runtime
        })
        .finally(() => {
          if (typeof window !== "undefined") {
            window.setTimeout(executeNext, 400);
          }
        });
    };

    executeNext();
  };

  // Schedule during browser idle time or fallback after initial hydration settles
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number }).requestIdleCallback;
  if (typeof ric === "function") {
    ric(runPrefetch, { timeout: 3000 });
  } else {
    setTimeout(runPrefetch, 2000);
  }
}
