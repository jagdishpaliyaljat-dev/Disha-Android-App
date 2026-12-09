import { Question } from "../../types";
import { isUserAdmin, loadUserProfile, ADMIN_EMAILS } from "../../utils/userProfileStorage";
import { upsertQuestionsToSupabase, deleteQuestionsBulkFromSupabase } from "../../utils/supabaseSyncService";
import { isSupabaseConfigured } from "../../lib/supabase";
import {
  loadUserQuestionsStore,
  saveUserQuestionsStore,
  mergeQuestionsIntoStore,
  bulkDeleteQuestions,
} from "../../utils/questionsStorage";
import { openLocalDatabase, idbPut, idbPutBatch, idbDelete, idbDeleteBatch, STORES } from "../../utils/localDatabaseEngine";

const IMPORTED_HASH_REGISTRY_KEY = "disha2020_imported_q_hashes_v1";
const LEGACY_IMPORTED_HASH_REGISTRY_KEY = "quizpro_imported_q_hashes_v1";
const IMPORT_BATCHES_STORAGE_KEY = "disha2020_import_batches_v1";
const LEGACY_IMPORT_BATCHES_STORAGE_KEY = "quizpro_import_batches_v1";

export interface CommitProgress {
  currentChunk: number;
  totalChunks: number;
  committedCount: number;
  totalCount: number;
  progressText: string;
}

export interface CommitQuestionsResult {
  success: boolean;
  committedCount: number;
  skippedCount?: number;
  failedCount: number;
  batchId?: string;
  cloudSynced?: boolean;
  cloudError?: string;
  message?: string;
  error?: string;
  errorCode?: string;
  failedQuestionIds: string[];
  skippedQuestionIds?: string[];
  batchErrors: { chunkIndex: number; error: string; affectedIds: string[] }[];
}

export interface UndoBatchResult {
  success: boolean;
  deletedCount: number;
  deletedQuestionIds: string[];
  affectedTopicIds?: string[];
  error?: string;
  errorCode?: string;
}

export function promiseWithTimeout<T>(
  promise: Promise<T>,
  ms = 30000,
  operationName = "Database operation"
): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timer = setTimeout(() => {
      const err: any = new Error(
        `Database operation timed out after ${Math.round(ms / 1000)}s [timeout]: ${operationName}`
      );
      err.code = "deadline-exceeded";
      reject(err);
    }, ms);
  });

  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    timeoutPromise,
  ]);
}

export function formatDatabaseError(err: any): { message: string; code: string } {
  const code = err?.code || err?.status || "unknown";
  const message = err?.message || "An unexpected error occurred during import.";
  return { message, code: String(code) };
}
export const formatFirestoreError = formatDatabaseError;

export function sanitizeDatabasePayload<T = any>(obj: T): T {
  return obj;
}
export const sanitizeFirestorePayload = sanitizeDatabasePayload;

/**
 * Commits a list of questions using authoritative Supabase PostgreSQL persistence
 * and synchronizes with local IndexedDB and localStorage caches.
 */
export const commitQuestions = async (
  questions: Question[],
  batchId: string,
  onProgress?: (progress: CommitProgress) => void,
  options?: {
    mirrorToLegacyQuestions?: boolean;
  }
): Promise<CommitQuestionsResult> => {
  console.log(`[MCQ Import] Committing ${questions?.length || 0} questions for batch "${batchId}"...`);

  if (!questions || questions.length === 0) {
    return {
      success: false,
      committedCount: 0,
      skippedCount: 0,
      failedCount: 0,
      error: "No questions provided to import.",
      errorCode: "empty-payload",
      failedQuestionIds: [],
      skippedQuestionIds: [],
      batchErrors: [],
    };
  }

  // 1. Authorization Check
  const userProfile = loadUserProfile();
  const isAdmin =
    isUserAdmin(userProfile) ||
    Boolean(userProfile?.email && ADMIN_EMAILS.includes(userProfile.email.trim().toLowerCase()));

  if (!isAdmin) {
    return {
      success: false,
      committedCount: 0,
      skippedCount: 0,
      failedCount: questions.length,
      error: "Missing or insufficient permissions. Only authorized administrators can import questions.",
      errorCode: "permission-denied",
      failedQuestionIds: questions.map((q) => q.id),
      skippedQuestionIds: [],
      batchErrors: [{ chunkIndex: 0, error: "Permission denied", affectedIds: questions.map((q) => q.id) }],
    };
  }

  // Deduplicate by ID before committing so PostgreSQL ON CONFLICT (id) never fails with 21000
  const dedupedMap = new Map<string, Question>();
  const duplicateSkippedIds: string[] = [];
  for (const q of questions) {
    if (!q || !q.id) continue;
    if (dedupedMap.has(q.id)) {
      duplicateSkippedIds.push(q.id);
    }
    dedupedMap.set(q.id, q);
  }
  const uniqueQuestions = Array.from(dedupedMap.values());

  // 2. Local writes FIRST — instant, so the loader can close right away.
  const localMarkedQuestions: Question[] = uniqueQuestions.map((q) => ({
    ...q,
    isUserAdded: true,
    syncStatus: "pending",
  }));

  try {
    mergeQuestionsIntoStore(localMarkedQuestions);
    await openLocalDatabase();
    await idbPutBatch(STORES.MCQS, localMarkedQuestions);
  } catch (localErr) {
    console.warn("[MCQ Import] Local cache update warning:", localErr);
  }

  // 3. Record batch in localStorage for undo tracking
  try {
    const batchesRaw = localStorage.getItem(IMPORT_BATCHES_STORAGE_KEY) || localStorage.getItem(LEGACY_IMPORT_BATCHES_STORAGE_KEY) || "{}";
    const batches = JSON.parse(batchesRaw);
    batches[batchId] = {
      id: batchId,
      questionIds: uniqueQuestions.map((q) => q.id),
      topicIds: Array.from(new Set(uniqueQuestions.map((q) => q.topicId).filter(Boolean))),
      count: uniqueQuestions.length,
      committedAt: new Date().toISOString(),
    };

    const batchKeys = Object.keys(batches);
    if (batchKeys.length > 20) {
      const keysToDelete = batchKeys.slice(0, batchKeys.length - 20);
      for (const k of keysToDelete) {
        delete batches[k];
      }
    }
    localStorage.setItem(IMPORT_BATCHES_STORAGE_KEY, JSON.stringify(batches));
  } catch {}

  // Report progress immediately — data is already saved locally
  if (onProgress) {
    onProgress({
      currentChunk: 1,
      totalChunks: 1,
      committedCount: uniqueQuestions.length,
      totalCount: uniqueQuestions.length,
      progressText: `${uniqueQuestions.length}/${uniqueQuestions.length} saved locally`,
    });
  }

  // Return immediately: local persistence is complete. Cloud sync happens in background.
  const result: CommitQuestionsResult = {
    success: true,
    committedCount: uniqueQuestions.length,
    skippedCount: duplicateSkippedIds.length,
    failedCount: 0,
    batchId,
    cloudSynced: false,
    cloudError: undefined,
    message: `${uniqueQuestions.length} question(s) saved locally! Cloud sync starting in background…`,
    failedQuestionIds: [],
    skippedQuestionIds: duplicateSkippedIds,
    batchErrors: [],
  };

  // 4. Cloud sync in BACKGROUND (non-blocking) — does not delay the UI at all.
  if (isSupabaseConfigured()) {
    void (async () => {
      try {
        const sbRes = await upsertQuestionsToSupabase(uniqueQuestions);
        if (sbRes.cloudSynced) {
          // Update local syncStatus now that cloud confirmed
          try {
            await idbPutBatch(
              STORES.MCQS,
              uniqueQuestions.map((q) => ({ ...q, isUserAdded: Boolean(q.isUserAdded), syncStatus: "synced" }))
            );
          } catch {}
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("disha2020_import_cloud_synced", {
              detail: { batchId, count: sbRes.count },
            }));
          }
        }
      } catch (err) {
        console.error("[MCQ Import] Background cloud sync failed:", err);
      }
    })();
  }

  return result;
};

/**
 * Undoes an imported batch by deleting its questions from Supabase and local caches.
 */
export const undoImportBatch = async (batchId: string): Promise<UndoBatchResult> => {
  if (!batchId) {
    return {
      success: false,
      deletedCount: 0,
      deletedQuestionIds: [],
      error: "No batch ID specified.",
      errorCode: "missing-batch-id",
    };
  }

  console.log(`[MCQ Import] [Undo] Undoing batch ${batchId}...`);
  const userProfile = loadUserProfile();
  const isAdmin =
    isUserAdmin(userProfile) ||
    Boolean(userProfile?.email && ADMIN_EMAILS.includes(userProfile.email.trim().toLowerCase()));

  if (!isAdmin) {
    return {
      success: false,
      deletedCount: 0,
      deletedQuestionIds: [],
      error: "Authentication & administrator permissions required to undo import.",
      errorCode: "permission-denied",
    };
  }

  try {
    let questionIds: string[] = [];
    let affectedTopicIds: string[] = [];

    // 1. Try local batch tracking
    try {
      const batchesRaw = localStorage.getItem(IMPORT_BATCHES_STORAGE_KEY) || localStorage.getItem(LEGACY_IMPORT_BATCHES_STORAGE_KEY) || "{}";
      const batches = JSON.parse(batchesRaw);
      if (batches[batchId]) {
        questionIds = batches[batchId].questionIds || [];
        affectedTopicIds = batches[batchId].topicIds || [];
      }
    } catch {}

    // 2. If questionIds found, delete from Supabase
    if (questionIds.length > 0 && isSupabaseConfigured()) {
      await deleteQuestionsBulkFromSupabase(questionIds);
    }

    // 3. Delete from local cache
    if (questionIds.length > 0) {
      const store = loadUserQuestionsStore();
      const updatedStore = bulkDeleteQuestions(store, questionIds);
      saveUserQuestionsStore(updatedStore);

      await openLocalDatabase();
      await idbDeleteBatch(STORES.MCQS, questionIds);
    }

    return {
      success: true,
      deletedCount: questionIds.length,
      deletedQuestionIds: questionIds,
      affectedTopicIds,
    };
  } catch (err: any) {
    console.error("[MCQ Import] [Undo] Error undoing batch:", err);
    return {
      success: false,
      deletedCount: 0,
      deletedQuestionIds: [],
      error: err?.message || "Failed to undo batch",
      errorCode: err?.code || "undo-failed",
    };
  }
};
