/**
 * Pure, framework-free page/tab transition direction and per-level scroll memory helpers.
 * Keeps sibling tab slides directional, reverses on back navigation, cross-fades unrelated
 * routes, and leaves the Admin shell stationary while inner pillars cross-fade.
 */

export const BOTTOM_TAB_ORDER = ["home", "topics", "live_tests", "profile"] as const;

export type TransitionMode = "slide" | "fade" | "none";

export interface TabTransitionSpec {
  mode: TransitionMode;
  /** 1 = forward (enter from right), -1 = backward (enter from left), 0 = no lateral slide. */
  direction: -1 | 0 | 1;
}

/**
 * Computes the transition mode and slide direction between two top-level app tabs.
 * When `isBack` is true, sibling slide direction is reversed cleanly.
 */
export function getTabTransitionKind(
  fromTab: string,
  toTab: string,
  isBack: boolean = false
): TabTransitionSpec {
  if (fromTab === toTab) return { mode: "none", direction: 0 };
  if (fromTab === "admin" || toTab === "admin") return { mode: "none", direction: 0 };

  const fromIdx = (BOTTOM_TAB_ORDER as readonly string[]).indexOf(fromTab);
  const toIdx = (BOTTOM_TAB_ORDER as readonly string[]).indexOf(toTab);

  if (fromIdx !== -1 && toIdx !== -1) {
    const rawDir: -1 | 1 = toIdx > fromIdx ? 1 : -1;
    const direction: -1 | 1 = isBack ? (rawDir === 1 ? -1 : 1) : rawDir;
    return { mode: "slide", direction };
  }

  return { mode: "fade", direction: 0 };
}

/**
 * Returns +1 when drilling deeper (push), -1 when returning up a level (pop), or 0.
 */
export function getDrillLevelDirection(fromDepth: number, toDepth: number): -1 | 0 | 1 {
  if (toDepth > fromDepth) return 1;
  if (toDepth < fromDepth) return -1;
  return 0;
}

export interface ScrollMemory {
  save: (key: string, scrollY: number) => void;
  get: (key: string) => number;
  clear: () => void;
  size: () => number;
}

/**
 * Bounded per-view scroll offset store for nested list-to-detail drill-ins.
 */
export function createScrollMemory(maxEntries: number = 50): ScrollMemory {
  const store = new Map<string, number>();
  const safeMax = Math.max(1, Math.floor(maxEntries));

  return {
    save(key: string, scrollY: number) {
      if (!key) return;
      const safeY = Number.isFinite(scrollY) && scrollY >= 0 ? scrollY : 0;
      if (store.has(key)) store.delete(key);
      store.set(key, safeY);
      while (store.size > safeMax) {
        const oldestKey = store.keys().next().value;
        if (oldestKey === undefined) break;
        store.delete(oldestKey);
      }
    },
    get(key: string): number {
      return store.get(key) ?? 0;
    },
    clear() {
      store.clear();
    },
    size(): number {
      return store.size;
    },
  };
}
