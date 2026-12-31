import { Question } from "../../types";
import type { CurriculumSyncResult } from "./shared";

let activeCurriculumSyncPromise: Promise<CurriculumSyncResult> | null = null;
let lastCurriculumSyncTime = 0;
let lastCurriculumSyncResult: CurriculumSyncResult | null = null;

// In-flight request deduplication maps (prevents duplicate simultaneous queries to Supabase)
export const inFlightTopicFetches = new Map<string, Promise<Question[]>>();
export const inFlightSubTopicFetches = new Map<string, Promise<Question[]>>();
export const inFlightChapterFetches = new Map<string, Promise<Question[]>>();


export const FULL_CURRICULUM_SYNC_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hour persistent cooldown for non-forced syncs
export const FULL_CURRICULUM_SYNC_KEY = "disha_last_full_curriculum_sync_ts";
export const METADATA_SYNC_COOLDOWN_MS = 10 * 60 * 1000; // 10 min cooldown for lightweight metadata-only syncs
export const METADATA_SYNC_KEY = "disha_last_metadata_sync_ts";
export const QUESTION_DELTA_CURSOR_KEY = "disha_questions_delta_cursor_iso";
let activeMetadataSyncPromise: Promise<void> | null = null;
let lastMetadataSyncTime = 0;

export function getPersistedCurriculumSyncTime(): number {
  if (lastCurriculumSyncTime > 0) return lastCurriculumSyncTime;
  try {
    if (typeof localStorage !== "undefined") {
      const saved = Number(localStorage.getItem(FULL_CURRICULUM_SYNC_KEY) || 0);
      if (Number.isFinite(saved) && saved > 0) {
        lastCurriculumSyncTime = saved;
        return saved;
      }
    }
  } catch {}
  return 0;
}

export function recordPersistedCurriculumSyncTime(ts: number): void {
  lastCurriculumSyncTime = ts;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(FULL_CURRICULUM_SYNC_KEY, String(ts));
    }
  } catch {}
}

export function getPersistedQuestionDeltaCursor(): string | null {
  try {
    if (typeof localStorage !== "undefined") {
      const val = localStorage.getItem(QUESTION_DELTA_CURSOR_KEY);
      if (val && !Number.isNaN(Date.parse(val))) return val;
    }
  } catch {}
  return null;
}

export function recordPersistedQuestionDeltaCursor(rows: any[], fallbackIso?: string): void {
  let maxMs = 0;
  let maxIso = "";
  for (const r of rows) {
    const candidate = r?.updated_at || r?.created_at;
    if (!candidate) continue;
    const ms = Date.parse(candidate);
    if (Number.isFinite(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = String(candidate);
    }
  }
  const isoToSave = maxIso || fallbackIso;
  if (!isoToSave) return;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(QUESTION_DELTA_CURSOR_KEY, isoToSave);
    }
  } catch {}
}


export const EMPTY_TOPIC_CACHE_TTL_MS = 20 * 60_000;
export const EMPTY_TOPIC_CACHE_PREFIX = "disha_empty_topic_ts_v1_";
export const EMPTY_SUBTOPIC_CACHE_PREFIX = "disha_empty_subtopic_ts_v1_";
export const emptyTopicCache = new Map<string, number>();
export const emptySubTopicCache = new Map<string, number>();

export function isNegativeCacheFresh(mem: Map<string, number>, prefix: string, id: string): boolean {
  const now = Date.now();
  let ts = mem.get(id) || 0;
  if (!ts && typeof localStorage !== "undefined") {
    try {
      ts = Number(localStorage.getItem(`${prefix}${id}`) || 0) || 0;
      if (ts > 0) mem.set(id, ts);
    } catch {}
  }
  if (ts > 0 && now - ts < EMPTY_TOPIC_CACHE_TTL_MS) return true;
  if (ts > 0) {
    mem.delete(id);
    if (typeof localStorage !== "undefined") {
      try { localStorage.removeItem(`${prefix}${id}`); } catch {}
    }
  }
  return false;
}

export function markNegativeCache(mem: Map<string, number>, prefix: string, id: string): void {
  const now = Date.now();
  mem.set(id, now);
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(`${prefix}${id}`, String(now)); } catch {}
  }
}

export function clearEmptyTopicCache(topicId?: string): void {
  if (topicId) {
    emptyTopicCache.delete(topicId);
    emptySubTopicCache.delete(topicId);
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.removeItem(`${EMPTY_TOPIC_CACHE_PREFIX}${topicId}`);
        localStorage.removeItem(`${EMPTY_SUBTOPIC_CACHE_PREFIX}${topicId}`);
      } catch {}
    }
    return;
  }
  emptyTopicCache.clear();
  emptySubTopicCache.clear();
  if (typeof localStorage !== "undefined") {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (
          k &&
          (k.startsWith(EMPTY_TOPIC_CACHE_PREFIX) || k.startsWith(EMPTY_SUBTOPIC_CACHE_PREFIX))
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
  }
}


export function getActiveCurriculumSyncPromise(): Promise<CurriculumSyncResult> | null {
  return activeCurriculumSyncPromise;
}
export function setActiveCurriculumSyncPromise(p: Promise<CurriculumSyncResult> | null): void {
  activeCurriculumSyncPromise = p;
}
export function getLastCurriculumSyncTime(): number {
  return lastCurriculumSyncTime;
}
export function setLastCurriculumSyncTime(ts: number): void {
  lastCurriculumSyncTime = ts;
}
export function getLastCurriculumSyncResult(): CurriculumSyncResult | null {
  return lastCurriculumSyncResult;
}
export function setLastCurriculumSyncResult(res: CurriculumSyncResult | null): void {
  lastCurriculumSyncResult = res;
}
export function getActiveMetadataSyncPromise(): Promise<void> | null {
  return activeMetadataSyncPromise;
}
export function setActiveMetadataSyncPromise(p: Promise<void> | null): void {
  activeMetadataSyncPromise = p;
}
export function getLastMetadataSyncTime(): number {
  return lastMetadataSyncTime;
}
export function setLastMetadataSyncTime(ts: number): void {
  lastMetadataSyncTime = ts;
}
