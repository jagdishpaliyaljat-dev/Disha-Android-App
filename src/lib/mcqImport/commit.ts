import { Question } from "../../types";
import { isUserAdmin, loadUserProfile, ADMIN_EMAILS } from "../../utils/userProfileStorage";
import { upsertQuestionsToSupabase, deleteQuestionsBulkFromSupabase } from "../../utils/supabaseSyncService";
import { isSupabaseConfigured } from "../../lib/supabase";
import {
  loadUserQuestionsStore,
  saveUserQuestionsStore,
  mergeQuestionsIntoStore,
  bulkDeleteQuestions,
  getCombinedSubjects,
  getCombinedChapters,
} from "../../utils/questionsStorage";
import { openLocalDatabase, idbPutBatch, idbGetPendingBySyncStatus, idbDeleteBatch, STORES } from "../../utils/localDatabaseEngine";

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
 * Hierarchy snapshot used to guarantee that an imported question's
 * subject/chapter/topic IDs are mutually consistent with the registered
 * curriculum. This is the guard that prevents the 2026-12-12 incident where
 * Science-tagged questions pointed at topics belonging to other subjects.
 */
export interface HierarchySnapshot {
  chapterSubjectId: Map<string, string | undefined>;
  topicParent: Map<string, { chapterId?: string; subjectId?: string }>;
}

export function buildHierarchyFromStore(): HierarchySnapshot {
  const chapterSubjectId = new Map<string, string | undefined>();
  const topicParent = new Map<string, { chapterId?: string; subjectId?: string }>();
  try {
    const store = loadUserQuestionsStore();
    const chapters = getCombinedChapters(store);
    for (const ch of chapters) {
      if (ch?.id) chapterSubjectId.set(ch.id, ch.subjectId || undefined);
      for (const t of ch?.topics || []) {
        if (t?.id) topicParent.set(t.id, { chapterId: t.chapterId || ch.id, subjectId: t.subjectId || ch.subjectId || undefined });
      }
    }
    for (const t of store.customTopics || []) {
      if (t?.id && !topicParent.has(t.id)) {
        topicParent.set(t.id, { chapterId: t.chapterId, subjectId: (t as any).subjectId });
      }
    }
    // Transport sanity: getCombinedSubjects must be callable with the same store.
    void getCombinedSubjects(store);
  } catch {}
  return { chapterSubjectId, topicParent };
}

export interface HierarchyViolation {
  questionId: string;
  reason: string;
}

const usableFk = (v?: string | null): string | undefined => {
  const t = typeof v === "string" ? v.trim() : "";
  return !t || t === "gen" ? undefined : t;
};

/**
 * Pure consistency check. A question is rejected only when its referenced
 * topic/chapter IS registered and disagrees with the question's own FKs —
 * unknown (brand-new/local) parents are allowed through so first-time
 * curriculum creation keeps working, while cross-subject attachments are
 * blocked deterministically.
 */
export function validateHierarchyConsistency(questions: Question[], hierarchy: HierarchySnapshot): HierarchyViolation[] {
  const violations: HierarchyViolation[] = [];
  for (const q of questions) {
    if (!q?.id) continue;
    const subjectId = usableFk(q.subjectId);
    const chapterId = usableFk(q.chapterId);
    const topicId = usableFk(q.topicId);

    if (chapterId && subjectId) {
      const expectedSubject = hierarchy.chapterSubjectId.get(chapterId);
      if (expectedSubject && expectedSubject !== subjectId) {
        violations.push({
          questionId: q.id,
          reason: `Chapter '${chapterId}' belongs to subject '${expectedSubject}', not '${subjectId}'.`,
        });
        continue;
      }
    }

    if (topicId) {
      const parent = hierarchy.topicParent.get(topicId);
      if (parent) {
        if (parent.subjectId && subjectId && parent.subjectId !== subjectId) {
          violations.push({
            questionId: q.id,
            reason: `Topic '${topicId}' belongs to subject '${parent.subjectId}', not '${subjectId}'.`,
          });
          continue;
        }
        if (parent.chapterId && chapterId && parent.chapterId !== chapterId) {
          violations.push({
            questionId: q.id,
            reason: `Topic '${topicId}' belongs to chapter '${parent.chapterId}', not '${chapterId}'.`,
          });
          continue;
        }
      }
    }
  }
  return violations;
}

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
    /**
     * When true, waits for the Supabase sync and reports hard database errors
     * (constraint / permission failures) as success:false. Default false:
     * local-first instant commit with background sync.
     */
    requireCloudSync?: boolean;
  }
): Promise<CommitQuestionsResult> => {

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

  // 1b. Hierarchy consistency gate — block cross-subject/chapter attachments
  // before anything is written locally or remotely (2026-12-12 incident fix).
  const hierarchyViolations = validateHierarchyConsistency(uniqueQuestions, buildHierarchyFromStore());
  if (hierarchyViolations.length > 0) {
    const first = hierarchyViolations[0];
    return {
      success: false,
      committedCount: 0,
      skippedCount: duplicateSkippedIds.length,
      failedCount: hierarchyViolations.length,
      error: `Import blocked: ${hierarchyViolations.length} question(s) have subject/chapter/topic mismatches. First: ${first.questionId} — ${first.reason} Fix the subject/chapter/topic selection and try again.`,
      errorCode: "hierarchy-mismatch",
      failedQuestionIds: hierarchyViolations.map((v) => v.questionId),
      skippedQuestionIds: duplicateSkippedIds,
      batchErrors: hierarchyViolations.map((v) => ({ chunkIndex: 0, error: v.reason, affectedIds: [v.questionId] })),
    };
  }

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

  // 4. Cloud sync — background by default (never blocks the UI); strict when requested.
  if (isSupabaseConfigured()) {
    const syncToCloud = async (): Promise<void> => {
      const sbRes = await upsertQuestionsToSupabase(uniqueQuestions, { skipInitialLocalWrite: true });
      if (!sbRes.cloudSynced) {
        const syncErr: any = new Error(
          (sbRes as any).cloudErrorMessage || sbRes.message || "Cloud sync failed."
        );
        syncErr.code = (sbRes as any).cloudErrorCode || "cloud-sync-failed";
        throw syncErr;
      }
      // Upsert confirmed atomically by PostgreSQL; mark synced in local store
      try {
        mergeQuestionsIntoStore(
          uniqueQuestions.map((q) => ({ ...q, syncStatus: "synced" }))
        );
        const { recordCloudSyncSuccess } = await import("../../utils/syncStorage");
        recordCloudSyncSuccess();
      } catch {}
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha2020_import_cloud_synced", {
          detail: { batchId, count: sbRes.count, questionIds: uniqueQuestions.map((q) => q.id) },
        }));
      }
    };

    const syncTask = syncToCloud();

    if (options?.requireCloudSync === false) {
      // Instant local-first mode: local persistence is already complete; sync in background.
      syncTask.catch((err: any) => {
        const formatted = formatDatabaseError(err);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("disha2020_import_cloud_failed", {
            detail: {
              batchId,
              error: formatted.message,
              errorCode: formatted.code,
              questionIds: uniqueQuestions.map((q) => q.id),
            },
          }));
        }
      });
      return result;
    }

    {
      // Strict callers/tests: wait for the cloud and surface hard database failures.
      try {
        await syncTask;
        result.cloudSynced = true;
        result.message = `${uniqueQuestions.length} question(s) saved and synced to cloud!`;
      } catch (err: any) {
        const formatted = formatDatabaseError(err);
        const code = String(formatted.code);
        const isPermissionRejection =
          code === "42501" ||
          /sign in with admin|permission|violates row-level security|policy|jwt/i.test(formatted.message);
        const hardConstraintCodes = new Set(["23503", "23514", "23502", "22P02", "21000", "400", "409", "413"]);
        const isHardConstraintError =
          code === "verify-mismatch" ||
          hardConstraintCodes.has(code) ||
          /foreign key constraint|check constraint|cannot affect row a second time|invalid input syntax/i.test(formatted.message);

        if (isPermissionRejection || isHardConstraintError) {
          result.success = false;
          result.failedCount = uniqueQuestions.length;
          result.error = isPermissionRejection
            ? `${formatted.message} — Please sign in with admin account and retry.`
            : formatted.message;
          result.errorCode = isPermissionRejection ? "permission-denied" : code;
          result.cloudError = formatted.message;
          result.failedQuestionIds = uniqueQuestions.map((q) => q.id);
          result.batchErrors = [{
            chunkIndex: 0,
            error: formatted.message,
            affectedIds: uniqueQuestions.map((q) => q.id),
          }];
        } else {
          // Transient/offline failure: local copy is safe, keep success and warn.
          result.cloudError = formatted.message;
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("disha2020_import_cloud_failed", {
              detail: {
                batchId,
                error: formatted.message,
                errorCode: formatted.code,
                questionIds: uniqueQuestions.map((q) => q.id),
              },
            }));
          }
          result.message = `${uniqueQuestions.length} question(s) saved locally (cloud sync pending: ${formatted.message}).`;
        }
      }
    }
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

    // 2. If batch isn't tracked (expired from 20-batch cap or different tab/device), return explicit error instead of fake success
    if (questionIds.length === 0) {
      return {
        success: false,
        deletedCount: 0,
        deletedQuestionIds: [],
        error: `Import batch "${batchId}" was not found in local history (it may have expired or been imported on another device/tab).`,
        errorCode: "batch-not-found",
      };
    }

    // 3. Delete from Supabase
    if (isSupabaseConfigured()) {
      await deleteQuestionsBulkFromSupabase(questionIds);
    }

    // 4. Delete from local cache
    const store = loadUserQuestionsStore();
    const updatedStore = bulkDeleteQuestions(store, questionIds);
    saveUserQuestionsStore(updatedStore);

    await openLocalDatabase();
    await idbDeleteBatch(STORES.MCQS, questionIds);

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

/**
 * Flushes locally-pending imported questions (syncStatus === "pending") to
 * Supabase. Previously pending rows were preserved in caches forever but
 * never retried, so an offline/failed import could stay invisible to
 * students indefinitely. Safe to call repeatedly: upserts are idempotent by
 * id, and concurrent calls are coalesced.
 */
let pendingFlushInFlight: Promise<{ attempted: number; synced: number; failed: number }> | null = null;

export function flushPendingQuestionSync(): Promise<{ attempted: number; synced: number; failed: number }> {
  if (pendingFlushInFlight) return pendingFlushInFlight;
  pendingFlushInFlight = (async () => {
    const empty = { attempted: 0, synced: 0, failed: 0 };
    try {
      const userProfile = loadUserProfile();
      const isAdmin =
        isUserAdmin(userProfile) ||
        Boolean(userProfile?.email && ADMIN_EMAILS.includes(userProfile.email.trim().toLowerCase()));
      if (!isAdmin || !isSupabaseConfigured()) return empty;

      await openLocalDatabase();
      const pendingRows = await idbGetPendingBySyncStatus<Question>(STORES.MCQS);
      const pending = (pendingRows || []).filter((q) => q && q.id && q.syncStatus === "pending");
      if (pending.length === 0) return empty;

      const res = await upsertQuestionsToSupabase(pending, { skipInitialLocalWrite: true });
      const syncedIdSet = new Set<string>(
        res.cloudSynced
          ? pending.map((q) => q.id)
          : Array.isArray((res as any).syncedIds)
          ? (res as any).syncedIds
          : []
      );
      const syncedRows = pending.filter((q) => syncedIdSet.has(q.id));
      const failedCount = pending.length - syncedRows.length;

      if (syncedRows.length > 0) {
        await idbPutBatch(
          STORES.MCQS,
          syncedRows.map((q) => ({ ...q, isUserAdded: Boolean(q.isUserAdded), syncStatus: "synced" as const }))
        );
        try {
          mergeQuestionsIntoStore(
            syncedRows.map((q) => ({ ...q, syncStatus: "synced" as const }))
          );
          const { recordCloudSyncSuccess } = await import("../../utils/syncStorage");
          recordCloudSyncSuccess();
        } catch {}
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("disha2020_import_cloud_synced", {
            detail: {
              batchId: "pending-flush",
              count: syncedRows.length,
              questionIds: syncedRows.map((q) => q.id),
            },
          }));
          window.dispatchEvent(new CustomEvent("disha_cloud_sync_completed", {
            detail: { synced: syncedRows.length, failed: failedCount },
          }));
        }
      }

      if (failedCount > 0) {
        console.warn("[MCQ Import] Pending flush partial/failed:", failedCount, (res as any).cloudErrorMessage || res.message);
        if (syncedRows.length === 0 && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("disha2020_import_cloud_failed", {
            detail: {
              batchId: "pending-flush",
              error: (res as any).cloudErrorMessage || res.message,
              questionIds: pending.map((q) => q.id),
            },
          }));
        }
      }

      return { attempted: pending.length, synced: syncedRows.length, failed: failedCount };
    } catch (err) {
      console.warn("[MCQ Import] Pending flush error:", err);
      return { attempted: 0, synced: 0, failed: 0 };
    } finally {
      pendingFlushInFlight = null;
    }
  })();
  return pendingFlushInFlight;
}
