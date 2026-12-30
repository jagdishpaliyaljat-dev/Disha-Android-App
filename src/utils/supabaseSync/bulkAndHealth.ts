import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { Subject, Chapter, Topic, SubTopic, Question } from "../../types";
import {
  openLocalDatabase,
  idbGet,
  idbGetPendingBySyncStatus,
  STORES,
  type StoreName,
} from "../localDatabaseEngine";
import {
  saveSubjectToSupabase,
  saveChapterToSupabase,
  saveTopicToSupabase,
  saveSubTopicToSupabase,
} from "./curriculumWrites";
import {
  upsertQuestionsToSupabase,
  deleteQuestionsBulkFromSupabase,
} from "./questionWrites";

export async function getSupabaseTableCounts(): Promise<{
  subjects: number;
  chapters: number;
  topics: number;
  questions: number;
  profiles: number;
  attempts: number;
  bookmarks: number;
}> {
  const result = {
    subjects: 0,
    chapters: 0,
    topics: 0,
    questions: 0,
    profiles: 0,
    attempts: 0,
    bookmarks: 0,
  };

  if (!isSupabaseConfigured()) return result;

  try {
    const [sub, chap, top, q, prof, att, bm] = await Promise.all([
      supabase.from("subjects").select("id", { count: "exact", head: true }),
      supabase.from("chapters").select("id", { count: "exact", head: true }),
      supabase.from("topics").select("id", { count: "exact", head: true }),
      supabase.from("questions").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("attempts").select("id", { count: "exact", head: true }),
      supabase.from("bookmarks").select("id", { count: "exact", head: true }),
    ]);

    result.subjects = sub.count || 0;
    result.chapters = chap.count || 0;
    result.topics = top.count || 0;
    result.questions = q.count || 0;
    result.profiles = prof.count || 0;
    result.attempts = att.count || 0;
    result.bookmarks = bm.count || 0;
  } catch (e) {
    console.warn("[Supabase] Error fetching table counts:", e);
  }

  return result;
}

export async function checkSupabaseHealth(): Promise<{
  healthy: boolean;
  latencyMs: number;
  details: Record<string, any>;
}> {
  const start = performance.now();
  if (!isSupabaseConfigured()) {
    return {
      healthy: false,
      latencyMs: 0,
      details: { error: "Supabase not configured in environment" }
    };
  }

  try {
    const { count, error } = await supabase.from("subjects").select("id", { count: "exact", head: true });
    const latencyMs = Math.round(performance.now() - start);

    if (error) {
      return {
        healthy: false,
        latencyMs,
        details: { error: error.message, code: error.code }
      };
    }

    return {
      healthy: true,
      latencyMs,
      details: {
        subjectsCount: count || 0,
        status: "connected",
        endpoint: "PostgreSQL via PostgREST",
      }
    };
  } catch (err: any) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      healthy: false,
      latencyMs,
      details: { error: err.message || "Unknown error" }
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ONE-CLICK BULK CLOUD SYNC FOR ADMIN PANEL (LOCAL PENDING -> SUPABASE)
// ─────────────────────────────────────────────────────────────────────────────

interface PendingLocalSyncData {
  store: any;
  subjects: Subject[];
  chapters: Chapter[];
  topics: Topic[];
  subTopics: SubTopic[];
  questions: Question[];
  deletedQuestionIds: string[];
  totalPending: number;
}

const isPendingRecord = (item: { syncStatus?: string; isUserAdded?: boolean } | null | undefined): boolean => {
  if (!item) return false;
  if (item.syncStatus === "synced") return false;
  return item.syncStatus === "pending" || item.isUserAdded === true;
};

async function findSyncedIdsAmongCandidates(
  storeName: StoreName,
  candidates: any[],
  editedMap: Record<string, any> | undefined,
  deletedSet: Set<string>,
  idbAvailable: boolean
): Promise<Set<string>> {
  const syncedIds = new Set<string>();
  if (!idbAvailable || candidates.length === 0) return syncedIds;

  const idsToCheck = Array.from(
    new Set(
      candidates
        .filter((item: any) => item?.id && !deletedSet.has(item.id) && !editedMap?.[item.id] && item.syncStatus !== "pending")
        .map((item: any) => String(item.id))
    )
  );
  if (idsToCheck.length === 0) return syncedIds;

  // Bounded batch lookups avoid deserializing 16,000+ unrelated MCQs on Android WebView
  const BATCH_SIZE = 25;
  for (let i = 0; i < idsToCheck.length; i += BATCH_SIZE) {
    const slice = idsToCheck.slice(i, i + BATCH_SIZE);
    const rows = await Promise.all(
      slice.map((id) => idbGet<any>(storeName, id).catch(() => null))
    );
    rows.forEach((row) => {
      if (row?.id && row.syncStatus === "synced") {
        syncedIds.add(String(row.id));
      }
    });
  }
  return syncedIds;
}

async function collectPendingLocalSyncData(storeInput?: any): Promise<PendingLocalSyncData> {
  const { loadUserQuestionsStore } = await import("../questionsStorage");
  const store = storeInput || loadUserQuestionsStore();

  let idbAvailable = false;
  let idbSubjects: Subject[] = [];
  let idbChapters: Chapter[] = [];
  let idbTopics: Topic[] = [];
  let idbSubTopics: SubTopic[] = [];
  let idbMcqs: Question[] = [];
  try {
    const db = await openLocalDatabase();
    idbAvailable = Boolean(db);
    if (idbAvailable) {
      [idbSubjects, idbChapters, idbTopics, idbSubTopics, idbMcqs] = await Promise.all([
        idbGetPendingBySyncStatus<Subject>(STORES.SUBJECTS).catch(() => []),
        idbGetPendingBySyncStatus<Chapter>(STORES.CHAPTERS).catch(() => []),
        idbGetPendingBySyncStatus<Topic>(STORES.TOPICS).catch(() => []),
        idbGetPendingBySyncStatus<SubTopic>(STORES.SUBTOPICS).catch(() => []),
        idbGetPendingBySyncStatus<Question>(STORES.MCQS).catch(() => []),
      ]);
    }
  } catch {
    // IndexedDB unavailable in Node/test runtimes
  }

  const deletedSubSet = new Set<string>(store.deletedSubjectIds || []);
  const deletedChapSet = new Set<string>(store.deletedChapterIds || []);
  const deletedTopicSet = new Set<string>(store.deletedTopicIds || []);
  const deletedSubTopicSet = new Set<string>(store.deletedSubTopicIds || []);
  const deletedQIds = Array.from(new Set<string>(store.deletedQuestionIds || [])).filter(Boolean);
  const deletedQSet = new Set<string>(deletedQIds);

  const [
    syncedIdbSubIds,
    syncedIdbChapIds,
    syncedIdbTopicIds,
    syncedIdbSubTopicIds,
    syncedIdbMcqIds,
  ] = await Promise.all([
    findSyncedIdsAmongCandidates(STORES.SUBJECTS, store.customSubjects || [], store.editedSubjects, deletedSubSet, idbAvailable),
    findSyncedIdsAmongCandidates(STORES.CHAPTERS, store.customChapters || [], store.editedChapters, deletedChapSet, idbAvailable),
    findSyncedIdsAmongCandidates(STORES.TOPICS, store.customTopics || [], store.editedTopics, deletedTopicSet, idbAvailable),
    findSyncedIdsAmongCandidates(STORES.SUBTOPICS, store.customSubTopics || [], store.editedSubTopics, deletedSubTopicSet, idbAvailable),
    findSyncedIdsAmongCandidates(
      STORES.MCQS,
      [...(store.customQuestions || []), ...(store.cloudCacheQuestions || []).filter(isPendingRecord)],
      store.editedQuestions,
      deletedQSet,
      idbAvailable
    ),
  ]);

  const subMap = new Map<string, Subject>();
  [
    ...(store.customSubjects || []),
    ...Object.values(store.editedSubjects || {}),
    ...idbSubjects.filter(isPendingRecord),
  ].forEach((s: any) => {
    if (!s?.id || deletedSubSet.has(s.id)) return;
    const isEdited = Boolean(store.editedSubjects?.[s.id]);
    if (syncedIdbSubIds.has(s.id) && !isEdited && s.syncStatus !== "pending") return;
    if (isPendingRecord(s) || isEdited) {
      subMap.set(s.id, s);
    }
  });

  const chapMap = new Map<string, Chapter>();
  [
    ...(store.customChapters || []),
    ...Object.values(store.editedChapters || {}),
    ...idbChapters.filter(isPendingRecord),
  ].forEach((c: any) => {
    if (!c?.id || deletedChapSet.has(c.id)) return;
    const isEdited = Boolean(store.editedChapters?.[c.id]);
    if (syncedIdbChapIds.has(c.id) && !isEdited && c.syncStatus !== "pending") return;
    if (isPendingRecord(c) || isEdited) {
      chapMap.set(c.id, c);
    }
  });

  const topicMap = new Map<string, Topic>();
  [
    ...(store.customTopics || []),
    ...Object.values(store.editedTopics || {}),
    ...idbTopics.filter(isPendingRecord),
  ].forEach((t: any) => {
    if (!t?.id || deletedTopicSet.has(t.id)) return;
    const isEdited = Boolean(store.editedTopics?.[t.id]);
    if (syncedIdbTopicIds.has(t.id) && !isEdited && t.syncStatus !== "pending") return;
    if (isPendingRecord(t) || isEdited) {
      topicMap.set(t.id, t);
    }
  });

  const subTopicMap = new Map<string, SubTopic>();
  [
    ...(store.customSubTopics || []),
    ...Object.values(store.editedSubTopics || {}),
    ...idbSubTopics.filter(isPendingRecord),
  ].forEach((st: any) => {
    if (!st?.id || deletedSubTopicSet.has(st.id)) return;
    const isEdited = Boolean(store.editedSubTopics?.[st.id]);
    if (syncedIdbSubTopicIds.has(st.id) && !isEdited && st.syncStatus !== "pending") return;
    if (isPendingRecord(st) || isEdited) {
      subTopicMap.set(st.id, st);
    }
  });

  const qMap = new Map<string, Question>();
  [
    ...(store.customQuestions || []),
    ...(store.cloudCacheQuestions || []).filter(isPendingRecord),
    ...Object.values(store.editedQuestions || {}),
    ...idbMcqs.filter(isPendingRecord),
  ].forEach((q: any) => {
    if (!q?.id || deletedQSet.has(q.id)) return;
    const isEdited = Boolean(store.editedQuestions?.[q.id]);
    if (syncedIdbMcqIds.has(q.id) && !isEdited && q.syncStatus !== "pending") return;
    qMap.set(q.id, q);
  });

  const subjects = Array.from(subMap.values());
  const chapters = Array.from(chapMap.values());
  const topics = Array.from(topicMap.values());
  const subTopics = Array.from(subTopicMap.values());
  const questions = Array.from(qMap.values());

  return {
    store,
    subjects,
    chapters,
    topics,
    subTopics,
    questions,
    deletedQuestionIds: deletedQIds,
    totalPending: subjects.length + chapters.length + topics.length + subTopics.length + questions.length + deletedQIds.length,
  };
}

let inFlightPendingCountPromise: Promise<number> | null = null;
let inFlightPendingCountStoreRef: any = undefined;
let lastPendingCountCache: { value: number; at: number; storeRef: any } | null = null;

export function invalidatePendingCloudSyncCountCache(): void {
  lastPendingCountCache = null;
}

export async function getPendingCloudSyncCount(
  storeInput?: any,
  options?: { cacheTtlMs?: number; force?: boolean }
): Promise<number> {
  const ttl = options?.cacheTtlMs ?? 0;
  const force = options?.force ?? false;
  if (
    !force &&
    ttl > 0 &&
    lastPendingCountCache &&
    lastPendingCountCache.storeRef === storeInput &&
    Date.now() - lastPendingCountCache.at < ttl
  ) {
    return lastPendingCountCache.value;
  }

  if (inFlightPendingCountPromise && inFlightPendingCountStoreRef === storeInput) {
    return inFlightPendingCountPromise;
  }

  const run: Promise<number> = (async () => {
    try {
      const pending = await collectPendingLocalSyncData(storeInput);
      lastPendingCountCache = { value: pending.totalPending, at: Date.now(), storeRef: storeInput };
      return pending.totalPending;
    } catch {
      return 0;
    }
  })();

  inFlightPendingCountPromise = run;
  inFlightPendingCountStoreRef = storeInput;
  run.finally(() => {
    if (inFlightPendingCountPromise === run) {
      inFlightPendingCountPromise = null;
      inFlightPendingCountStoreRef = undefined;
    }
  });
  return run;
}

let activeBulkSyncPromise: Promise<{ success: boolean; totalImported: number; errorDetails: string[]; updatedStore?: any }> | null = null;

async function runInBatches<T>(items: T[], batchSize: number, fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += batchSize) {
    await Promise.all(items.slice(i, i + batchSize).map((item) => fn(item)));
  }
}

export async function executeSupabaseBulkSync(
  storeInput?: any,
  onProgress?: (state: any) => void
): Promise<{ success: boolean; totalImported: number; errorDetails: string[]; updatedStore?: any }> {
  if (activeBulkSyncPromise) {
    return activeBulkSyncPromise;
  }

  const runSync = async (): Promise<{ success: boolean; totalImported: number; errorDetails: string[]; updatedStore?: any }> => {
  try {
    const { saveUserQuestionsStore } = await import("../questionsStorage");
    const pending = await collectPendingLocalSyncData(storeInput);
    const { store, subjects, chapters, topics, subTopics, questions: uniqueQuestions, deletedQuestionIds, totalPending: totalOps } = pending;

    if (totalOps === 0) {
      onProgress?.({
        status: "success",
        totalRecords: 0,
        validRecords: 0,
        invalidRecords: 0,
        existingRecords: 0,
        uploadedRecords: 0,
        updatedRecords: 0,
        skippedRecords: 0,
        failedRecords: 0,
        currentBatch: 1,
        totalBatches: 1,
        progressPercentage: 100,
        currentStatusMessage: "All local data is already synced with Supabase!",
        errorDetails: []
      });
      return {
        success: true,
        totalImported: 0,
        errorDetails: [],
        updatedStore: store
      };
    }

    onProgress?.({
      status: "validating",
      totalRecords: totalOps,
      validRecords: totalOps,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: 0,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: 0,
      currentBatch: 0,
      totalBatches: 4,
      progressPercentage: 15,
      currentStatusMessage: `Found ${totalOps} pending local item(s). Connecting to Supabase...`,
      errorDetails: []
    });

    const syncErrors: string[] = [];
    const syncedSubjectIds = new Set<string>();
    const syncedChapterIds = new Set<string>();
    const syncedTopicIds = new Set<string>();
    const syncedSubTopicIds = new Set<string>();
    let questionsSyncedOk = false;
    let deletesSyncedOk = false;

    onProgress?.({
      status: "syncing",
      totalRecords: totalOps,
      validRecords: totalOps,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: 0,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: 0,
      currentBatch: 1,
      totalBatches: 4,
      progressPercentage: 30,
      currentStatusMessage: subjects.length > 0 ? `Syncing ${subjects.length} pending subject(s)...` : "Checking chapters & topics...",
      errorDetails: []
    });

    await runInBatches(subjects, 2, async (s) => {
      const sRes = await saveSubjectToSupabase(s);
      if (sRes.success && sRes.cloudSynced) {
        syncedSubjectIds.add(s.id);
      } else {
        syncErrors.push(`Subject "${s.name}": ${sRes.message}`);
      }
    });

    onProgress?.({
      status: "syncing",
      totalRecords: totalOps,
      validRecords: totalOps,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: syncedSubjectIds.size,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: syncErrors.length,
      currentBatch: 2,
      totalBatches: 4,
      progressPercentage: 55,
      currentStatusMessage: `Syncing ${chapters.length} chapter(s) & ${topics.length} topic(s)...`,
      errorDetails: [...syncErrors]
    });

    await runInBatches(chapters, 2, async (c) => {
      let cRes = await saveChapterToSupabase(c);
      if (!cRes.cloudSynced && /timed?\s*out|network/i.test(cRes.message || "")) {
        cRes = await saveChapterToSupabase(c);
      }
      if (cRes.success && cRes.cloudSynced) {
        syncedChapterIds.add(c.id);
      } else {
        syncErrors.push(`Chapter "${c.title}": ${cRes.message}`);
      }
    });
    await runInBatches(topics, 2, async (t) => {
      let tRes = await saveTopicToSupabase(t);
      if (!tRes.cloudSynced && /timed?\s*out|network/i.test(tRes.message || "")) {
        tRes = await saveTopicToSupabase(t);
      }
      if (tRes.success && tRes.cloudSynced) {
        syncedTopicIds.add(t.id);
      } else {
        syncErrors.push(`Topic "${t.title}": ${tRes.message}`);
      }
    });
    await runInBatches(subTopics, 2, async (st) => {
      let stRes = await saveSubTopicToSupabase(st);
      if (!stRes.cloudSynced && /timed?\s*out|network/i.test(stRes.message || "")) {
        stRes = await saveSubTopicToSupabase(st);
      }
      if (stRes.success && stRes.cloudSynced) {
        syncedSubTopicIds.add(st.id);
      } else {
        syncErrors.push(`Sub-Topic "${st.title}": ${stRes.message}`);
      }
    });

    onProgress?.({
      status: "syncing",
      totalRecords: totalOps,
      validRecords: totalOps,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: syncedSubjectIds.size + syncedChapterIds.size + syncedTopicIds.size + syncedSubTopicIds.size,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: syncErrors.length,
      currentBatch: 3,
      totalBatches: 4,
      progressPercentage: 78,
      currentStatusMessage: uniqueQuestions.length > 0 ? `Pushing ${uniqueQuestions.length} pending MCQ(s) to Supabase...` : "Finalizing cloud sync...",
      errorDetails: [...syncErrors]
    });

    if (uniqueQuestions.length > 0) {
      const qRes = await upsertQuestionsToSupabase(uniqueQuestions);
      if (qRes.success && qRes.cloudSynced) {
        questionsSyncedOk = true;
      } else {
        syncErrors.push(qRes.cloudErrorMessage || qRes.message);
      }
    } else {
      questionsSyncedOk = true;
    }

    if (deletedQuestionIds.length > 0) {
      const delRes = await deleteQuestionsBulkFromSupabase(deletedQuestionIds);
      if (delRes.success && delRes.cloudSynced) {
        deletesSyncedOk = true;
      } else {
        syncErrors.push(delRes.message || "Failed to sync deleted questions");
      }
    } else {
      deletesSyncedOk = true;
    }

    // Reconcile successfully synced items in localStorage store so they are no longer stuck as pending
    const syncedQIds = questionsSyncedOk ? new Set(uniqueQuestions.map((q) => q.id)) : new Set<string>();
    const cacheMap = new Map<string, Question>();
    (store.cloudCacheQuestions || []).forEach((q: Question) => {
      if (q?.id) cacheMap.set(q.id, q);
    });
    if (questionsSyncedOk) {
      uniqueQuestions.forEach((q) => {
        if (q?.id) cacheMap.set(q.id, { ...q, isUserAdded: false, syncStatus: "synced" });
      });
    }

    const remainingEditedQuestions: Record<string, Question> = { ...(store.editedQuestions || {}) };
    if (questionsSyncedOk) {
      syncedQIds.forEach((id) => {
        delete remainingEditedQuestions[id];
      });
    }

    const remainingEditedSubjects: Record<string, Subject> = { ...(store.editedSubjects || {}) };
    syncedSubjectIds.forEach((id) => {
      delete remainingEditedSubjects[id];
    });
    const remainingEditedChapters: Record<string, Chapter> = { ...(store.editedChapters || {}) };
    syncedChapterIds.forEach((id) => {
      delete remainingEditedChapters[id];
    });
    const remainingEditedTopics: Record<string, Topic> = { ...(store.editedTopics || {}) };
    syncedTopicIds.forEach((id) => {
      delete remainingEditedTopics[id];
    });
    const remainingEditedSubTopics: Record<string, SubTopic> = { ...(store.editedSubTopics || {}) };
    syncedSubTopicIds.forEach((id) => {
      delete remainingEditedSubTopics[id];
    });

    const updatedStore = {
      ...store,
      customSubjects: (store.customSubjects || []).map((s: Subject) =>
        syncedSubjectIds.has(s.id)
          ? { ...s, ...(store.editedSubjects?.[s.id] || {}), isUserAdded: false, syncStatus: "synced" as const }
          : s
      ),
      customChapters: (store.customChapters || []).map((c: Chapter) =>
        syncedChapterIds.has(c.id)
          ? { ...c, ...(store.editedChapters?.[c.id] || {}), isUserAdded: false, syncStatus: "synced" as const }
          : c
      ),
      customTopics: (store.customTopics || []).map((t: Topic) =>
        syncedTopicIds.has(t.id)
          ? { ...t, ...(store.editedTopics?.[t.id] || {}), isUserAdded: false, syncStatus: "synced" as const }
          : t
      ),
      customSubTopics: (store.customSubTopics || []).map((st: SubTopic) =>
        syncedSubTopicIds.has(st.id)
          ? { ...st, ...(store.editedSubTopics?.[st.id] || {}), isUserAdded: false, syncStatus: "synced" as const }
          : st
      ),
      editedSubjects: remainingEditedSubjects,
      editedChapters: remainingEditedChapters,
      editedTopics: remainingEditedTopics,
      editedSubTopics: remainingEditedSubTopics,
      customQuestions: questionsSyncedOk
        ? (store.customQuestions || []).filter((q: Question) => !syncedQIds.has(q.id))
        : (store.customQuestions || []),
      editedQuestions: remainingEditedQuestions,
      cloudCacheQuestions: Array.from(cacheMap.values()),
      deletedQuestionIds: deletesSyncedOk ? [] : (store.deletedQuestionIds || []),
    };

    try {
      saveUserQuestionsStore(updatedStore, { skipQuestionBankCacheMirror: true });
      if (syncErrors.length === 0) {
        const { recordCloudSyncSuccess } = await import("../syncStorage");
        recordCloudSyncSuccess();
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha_cloud_sync_completed", { detail: { updatedStore } }));
      }
    } catch {}

    const uploadedCount =
      syncedSubjectIds.size +
      syncedChapterIds.size +
      syncedTopicIds.size +
      syncedSubTopicIds.size +
      (questionsSyncedOk ? uniqueQuestions.length : 0) +
      (deletesSyncedOk ? deletedQuestionIds.length : 0);

    if (syncErrors.length > 0) {
      onProgress?.({
        status: uploadedCount > 0 ? "partial_success" : "error",
        totalRecords: totalOps,
        validRecords: totalOps,
        invalidRecords: 0,
        existingRecords: 0,
        uploadedRecords: uploadedCount,
        updatedRecords: 0,
        skippedRecords: 0,
        failedRecords: syncErrors.length,
        currentBatch: 4,
        totalBatches: 4,
        progressPercentage: 100,
        currentStatusMessage: `Sync completed with ${syncErrors.length} cloud error(s).`,
        errorDetails: syncErrors
      });
      return {
        success: false,
        totalImported: uploadedCount,
        errorDetails: syncErrors,
        updatedStore
      };
    }

    onProgress?.({
      status: "success",
      totalRecords: totalOps,
      validRecords: totalOps,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: totalOps,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: 0,
      currentBatch: 4,
      totalBatches: 4,
      progressPercentage: 100,
      currentStatusMessage: "All pending data successfully pushed to Supabase!",
      errorDetails: []
    });

    return {
      success: true,
      totalImported: totalOps,
      errorDetails: [],
      updatedStore
    };
  } catch (err: any) {
    console.error("[SupabaseBulkSync] Error:", err);
    onProgress?.({
      status: "error",
      totalRecords: 0,
      validRecords: 0,
      invalidRecords: 0,
      existingRecords: 0,
      uploadedRecords: 0,
      updatedRecords: 0,
      skippedRecords: 0,
      failedRecords: 1,
      currentBatch: 0,
      totalBatches: 0,
      progressPercentage: 0,
      currentStatusMessage: err?.message || "Sync failed",
      errorDetails: [err?.message || "Sync error"]
    });
    return {
      success: false,
      totalImported: 0,
      errorDetails: [err?.message || "Sync error"]
    };
  }
  };

  activeBulkSyncPromise = runSync().finally(() => {
    activeBulkSyncPromise = null;
  });
  return activeBulkSyncPromise;
}
