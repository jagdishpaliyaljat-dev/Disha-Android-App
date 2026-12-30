import { supabase } from "../lib/supabase";
import { Attempt, UserProfile } from "../types";
import { loadUserProfile } from "./userProfileStorage";
import { loadProgressFromStorage, saveProgressToStorage } from "./storage";

const GUEST_ATTEMPTS_KEY = "disha2020_guest_attempts_v1";
const LEGACY_GUEST_ATTEMPTS_KEY = "quizpro_guest_attempts_v1";
const GUEST_PROGRESS_KEY = "disha2020_guest_progress_v1";
const LEGACY_GUEST_PROGRESS_KEY = "quizpro_guest_progress_v1";
const GUEST_FIRST_SEEN_KEY = "disha2020_guest_first_seen_at_v1";

/**
 * Returns the persistent ISO timestamp of when this device first used Guest mode.
 */
export function getOrCreateGuestFirstSeenAt(): string {
  try {
    if (typeof localStorage !== "undefined") {
      const existing = localStorage.getItem(GUEST_FIRST_SEEN_KEY);
      if (existing && Number.isFinite(Date.parse(existing))) {
        return existing;
      }
      const nowIso = new Date().toISOString();
      localStorage.setItem(GUEST_FIRST_SEEN_KEY, nowIso);
      return nowIso;
    }
  } catch {}
  return new Date().toISOString();
}

/**
 * Check if the current active session is a Guest / Unregistered user
 */
export function isGuestSession(profile?: UserProfile | null): boolean {
  const currentProfile = profile || loadUserProfile();
  
  if (!currentProfile || !currentProfile.email || currentProfile.id === "student_default" || currentProfile.id === "guest") {
    return true;
  }

  return false;
}

/**
 * Creates a default Guest user profile for immediate offline or exploratory usage
 */
export function createGuestUserProfile(): UserProfile {
  return {
    id: "guest",
    name: "अतिथि छात्र (Guest)",
    email: "",
    photoURL: "",
    role: "student",
    createdAt: getOrCreateGuestFirstSeenAt(),
    targetExam: "REET / RAS / CET राजस्थान प्रतियोगी परीक्षाएं",
    dailyGoalQuestions: 30,
    streakDays: 1,
  };
}

/**
 * Save Guest Attempt strictly into Local Storage (0 Cloud Writes)
 */
export function saveGuestAttemptLocally(attempt: Attempt): void {
  try {
    const raw = localStorage.getItem(GUEST_ATTEMPTS_KEY) || localStorage.getItem(LEGACY_GUEST_ATTEMPTS_KEY);
    const list: Attempt[] = raw ? JSON.parse(raw) : [];
    
    const attemptId = attempt.attemptId || attempt.id || `att_${Date.now()}`;
    const normalized = { ...attempt, attemptId, id: attemptId, isGuest: true };
    
    const existingIndex = list.findIndex(a => (a.attemptId || a.id) === attemptId);
    if (existingIndex >= 0) {
      list[existingIndex] = normalized;
    } else {
      list.unshift(normalized);
    }

    const trimmed = list.slice(0, 100);
    localStorage.setItem(GUEST_ATTEMPTS_KEY, JSON.stringify(trimmed));
  } catch (err) {
    console.error("Failed to save guest attempt locally:", err);
  }
}

/**
 * Get all Guest Attempts stored locally
 */
export function getGuestAttemptsLocally(): Attempt[] {
  try {
    const raw = localStorage.getItem(GUEST_ATTEMPTS_KEY) || localStorage.getItem(LEGACY_GUEST_ATTEMPTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Save Guest Progress (question stats) locally
 */
export function saveGuestProgressLocally(questionId: string, progress: any): void {
  try {
    const raw = localStorage.getItem(GUEST_PROGRESS_KEY) || localStorage.getItem(LEGACY_GUEST_PROGRESS_KEY);
    const store: Record<string, any> = raw ? JSON.parse(raw) : {};
    store[questionId] = { ...progress, updatedAt: new Date().toISOString() };
    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(store));
  } catch (err) {
    console.error("Failed to save guest progress locally:", err);
  }
}

/**
 * Get Guest Progress stored locally
 */
export function getGuestProgressLocally(): Record<string, any> {
  try {
    const raw = localStorage.getItem(GUEST_PROGRESS_KEY) || localStorage.getItem(LEGACY_GUEST_PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * MIGRATION ENGINE:
 * When a guest registers or signs in with an account, seamlessly transfer
 * all local guest attempts to Supabase.
 */
export async function migrateGuestDataToCloudOnAuth(userId: string): Promise<{
  migratedAttempts: number;
  migratedProgress: number;
}> {
  if (!userId || userId === "student_default" || userId === "guest") {
    return { migratedAttempts: 0, migratedProgress: 0 };
  }

  const localAttempts = getGuestAttemptsLocally();
  const localProgress = getGuestProgressLocally();

  let migratedAttempts = 0;
  let migratedProgress = 0;

  if (localAttempts.length > 0) {
    try {
      // Migrate EVERY local attempt (previously sliced to 50, then the rest
      // was deleted locally — silent data loss). Insert in batches and only
      // clear the local keys when ALL batches succeeded.
      const rows = localAttempts.map((att: any) => ({
        user_id: userId,
        topic_id: att.topicId ?? att.topic_id ?? null,
        subject_id: att.subjectId ?? att.subject_id ?? null,
        score: Math.max(0, Math.round(typeof att.score === "number" ? att.score : (att.isCorrect ? 1 : 0))),
        total_questions: Math.max(0, Math.round(Number(att.totalQuestions ?? 1) || 0)),
        mode: att.mode && ["practice", "test", "pyq", "live", "full_exam"].includes(String(att.mode))
          ? String(att.mode)
          : null,
        answers: null,
        time_spent_seconds: Math.max(0, Math.round(Number(att.timeSpentSeconds || att.time_spent || 0) || 0)),
        created_at: att.timestamp || att.attemptedAt || new Date().toISOString(),
      }));

      const BATCH_SIZE = 100;
      let allInserted = true;
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const chunk = rows.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from("attempts").insert(chunk);
        if (error) {
          allInserted = false;
          console.warn("Guest attempt batch insert failed:", error.message);
          break;
        }
        migratedAttempts += chunk.length;
      }

      if (allInserted) {
        localStorage.removeItem(GUEST_ATTEMPTS_KEY);
        localStorage.removeItem(LEGACY_GUEST_ATTEMPTS_KEY);
      }
      // On partial failure the local keys are kept so a later login retries
      // the remainder. (Already-inserted rows may duplicate on retry — the
      // attempts table has no guest-idempotency key; losing data is worse
      // than a rare duplicate on flaky networks.)
    } catch (e) {
      console.warn("Failed to migrate guest attempts to Supabase:", e);
    }
  }

  const progressKeys = Object.keys(localProgress);
  if (progressKeys.length > 0) {
    try {
      // Merge guest progress into the main progress store (the store the app
      // actually reads via ProgressContext). Previously this block only
      // DELETED the guest keys and counted them as "migrated" without ever
      // writing the data anywhere — silent data loss (audit P0-3).
      // Newer updatedAt wins per question.
      const mainStore = loadProgressFromStorage() as Record<string, any>;
      let applied = 0;
      for (const qid of progressKeys) {
        const guestEntry = localProgress[qid] || {};
        const existing = mainStore[qid];
        const guestTs = typeof guestEntry.updatedAt === "string" ? guestEntry.updatedAt : "";
        const existingTs = existing && typeof existing.updatedAt === "string" ? existing.updatedAt : "";
        if (!existing || guestTs >= existingTs) {
          mainStore[qid] = { ...(existing || {}), ...guestEntry };
          applied += 1;
        }
      }
      const saved = saveProgressToStorage(mainStore as any);
      if (saved) {
        migratedProgress = applied;
        // Only now that the data is persisted in the main store is it safe to
        // clear the guest copies.
        localStorage.removeItem(GUEST_PROGRESS_KEY);
        localStorage.removeItem(LEGACY_GUEST_PROGRESS_KEY);
      }
    } catch (e) {
      console.warn("Failed to migrate guest progress into main store:", e);
      // Keys intentionally kept — a later login will retry the merge.
    }
  }

  return { migratedAttempts, migratedProgress };
}
