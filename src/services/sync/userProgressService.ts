import { supabase, isSupabaseConfigured, isRealUserId } from "../../lib/supabase";
import { hasSupabaseSession } from "../../lib/supabaseGuards";

/**
 * Compact 1-row-per-user cloud progress sync (`public.user_progress`).
 *
 * Strictly enforces:
 * - Detailed attempt logs, per-MCQ timestamps, and spaced-repetition state stay local (IndexedDB/localStorage).
 * - Cloud row stores only a compact JSONB summary (strictly <= 3,500 bytes client-side; <= 4,096 B DB constraint).
 * - Never writes per MCQ attempt — batches updates with a 10-minute debounce and flushes on tab hide/pagehide.
 */

export interface CompactUserProgressSummary {
  v: 1;
  xp: number;
  st: number; // streak days
  ld: string; // last active day YYYY-MM-DD
  tot: [number, number, number]; // [attempted, correct, timeSpentSec]
  ts: Record<string, [number, number]>; // topicId -> [attempted, correct] (capped)
  bm: string[]; // latest bookmark question IDs (capped)
  wr: string[]; // latest wrong question IDs (capped)
}

const MAX_SUMMARY_BYTES = 3500;
const MAX_TOPICS = 60;
const MAX_BOOKMARKS = 80;
const MAX_WRONG_IDS = 100;
const FLUSH_DEBOUNCE_MS = 10 * 60 * 1000; // 10 min batch window (max 1 write per burst)
const LOCAL_KEY_PREFIX = "disha_compact_progress_v1_";
const SYNCED_AT_KEY_PREFIX = "disha_compact_progress_synced_at_";

let pendingFlushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingUserId: string | null = null;
let pendingSummary: CompactUserProgressSummary | null = null;
let lifecycleListenersAttached = false;

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str).byteLength;
  }
  // Safe fallback for environments without TextEncoder
  return unescape(encodeURIComponent(str)).length;
}

/**
 * Normalizes and caps a user progress summary so serialized JSONB never exceeds
 * MAX_SUMMARY_BYTES (leaving comfortable headroom below the 4,096 B Postgres CHECK).
 */
export function buildCompactUserProgressSummary(input: {
  xp?: number;
  streakDays?: number;
  lastActiveDay?: string;
  attempted?: number;
  correct?: number;
  timeSpentSec?: number;
  topicStats?: Record<string, [number, number]>;
  bookmarks?: string[];
  wrongIds?: string[];
}): CompactUserProgressSummary {
  const safeInt = (n: unknown) => {
    const v = Math.floor(Number(n) || 0);
    return Number.isFinite(v) && v > 0 ? v : 0;
  };

  // Keep highest-activity topics first so capping preserves meaningful progress
  const sortedTopics = Object.entries(input.topicStats || {})
    .filter(([k, val]) => Boolean(k) && Array.isArray(val))
    .map(([k, val]): [string, [number, number]] => [k, [safeInt(val[0]), safeInt(val[1])]])
    .sort((a, b) => b[1][0] - a[1][0])
    .slice(0, MAX_TOPICS);

  const dedupeTail = (ids: string[] | undefined, cap: number): string[] => {
    if (!Array.isArray(ids)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = ids.length - 1; i >= 0 && out.length < cap; i--) {
      const id = String(ids[i] || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out.reverse();
  };

  const summary: CompactUserProgressSummary = {
    v: 1,
    xp: safeInt(input.xp),
    st: safeInt(input.streakDays),
    ld: String(input.lastActiveDay || "").slice(0, 10),
    tot: [safeInt(input.attempted), safeInt(input.correct), safeInt(input.timeSpentSec)],
    ts: Object.fromEntries(sortedTopics),
    bm: dedupeTail(input.bookmarks, MAX_BOOKMARKS),
    wr: dedupeTail(input.wrongIds, MAX_WRONG_IDS),
  };

  // Trim progressively if long IDs push the payload above MAX_SUMMARY_BYTES
  while (utf8ByteLength(JSON.stringify(summary)) > MAX_SUMMARY_BYTES) {
    if (summary.wr.length > 0) {
      summary.wr = summary.wr.slice(Math.ceil(summary.wr.length * 0.25));
      continue;
    }
    if (summary.bm.length > 0) {
      summary.bm = summary.bm.slice(Math.ceil(summary.bm.length * 0.25));
      continue;
    }
    const keys = Object.keys(summary.ts);
    if (keys.length > 0) {
      delete summary.ts[keys[keys.length - 1]];
      continue;
    }
    break;
  }

  return summary;
}

export function getCachedCompactProgress(userId: string): CompactUserProgressSummary | null {
  if (!userId || typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && parsed.v === 1 ? parsed : null;
  } catch {
    return null;
  }
}

export async function fetchCompactProgressFromCloud(userId: string): Promise<CompactUserProgressSummary | null> {
  if (!isSupabaseConfigured() || !isRealUserId(userId)) return null;
  if (!(await hasSupabaseSession())) return null;
  try {
    const { data, error } = await supabase
      .from("user_progress")
      .select("summary, updated_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data?.summary || typeof data.summary !== "object") return null;
    const summary = data.summary as CompactUserProgressSummary;
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(`${LOCAL_KEY_PREFIX}${userId}`, JSON.stringify(summary));
        if (data.updated_at) {
          localStorage.setItem(`${SYNCED_AT_KEY_PREFIX}${userId}`, String(data.updated_at));
        }
      } catch {}
    }
    return summary;
  } catch {
    return null;
  }
}

export async function flushCompactProgressNow(): Promise<boolean> {
  if (pendingFlushTimer) {
    clearTimeout(pendingFlushTimer);
    pendingFlushTimer = null;
  }
  const userId = pendingUserId;
  const summary = pendingSummary;
  if (!userId || !summary) return false;
  pendingUserId = null;
  pendingSummary = null;

  if (!isSupabaseConfigured() || !isRealUserId(userId)) return false;
  if (!(await hasSupabaseSession())) return false;

  try {
    const { error } = await supabase
      .from("user_progress")
      .upsert(
        {
          user_id: userId,
          summary,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
    if (error) {
      console.warn("[userProgressService] Compact sync notice:", error.message);
      return false;
    }
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(`${SYNCED_AT_KEY_PREFIX}${userId}`, new Date().toISOString());
      } catch {}
    }
    return true;
  } catch (err) {
    console.warn("[userProgressService] Compact sync failed:", err);
    return false;
  }
}

function attachLifecycleFlushListeners(): void {
  if (lifecycleListenersAttached || typeof window === "undefined") return;
  lifecycleListenersAttached = true;
  const flushIfPending = () => {
    if (pendingUserId && pendingSummary) {
      void flushCompactProgressNow();
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushIfPending();
  });
  window.addEventListener("pagehide", flushIfPending);
}

/**
 * Persists the compact summary locally immediately and schedules a batched
 * single-row Supabase upsert (at most once per 10 min, or immediately on background/close).
 */
export function queueCompactProgressSync(
  userId: string,
  input: Parameters<typeof buildCompactUserProgressSummary>[0]
): CompactUserProgressSummary {
  const summary = buildCompactUserProgressSummary(input);
  if (typeof localStorage !== "undefined" && userId) {
    try {
      localStorage.setItem(`${LOCAL_KEY_PREFIX}${userId}`, JSON.stringify(summary));
    } catch {}
  }
  if (!isRealUserId(userId)) return summary;

  pendingUserId = userId;
  pendingSummary = summary;
  attachLifecycleFlushListeners();

  if (!pendingFlushTimer) {
    pendingFlushTimer = setTimeout(() => {
      pendingFlushTimer = null;
      void flushCompactProgressNow();
    }, FLUSH_DEBOUNCE_MS);
  }
  return summary;
}
