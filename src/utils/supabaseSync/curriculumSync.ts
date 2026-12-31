import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { captureSentryError } from "../sentryInit";
import { Subject, Chapter, Topic, SubTopic, Question } from "../../types";
import {
  openLocalDatabase,
  idbGetAll,
  idbPut,
  idbPutBatch,
  idbDelete,
  STORES,
} from "../localDatabaseEngine";
import {
  CORE_QUESTION_SELECT,
  CurriculumSyncResult,
  getQuestionSelectCols,
  isMissingColumnError,
  isMissingSubtopicsTableError,
  isStructuredColumnsUnavailable,
  isUserDraftOrCustom,
  mapServerSubTopicRow,
  mapSupabaseQuestionRow,
  markStructuredColumnsUnavailable,
} from "./shared";
import {
  FULL_CURRICULUM_SYNC_COOLDOWN_MS,
  METADATA_SYNC_COOLDOWN_MS,
  METADATA_SYNC_KEY,
  getActiveCurriculumSyncPromise,
  getActiveMetadataSyncPromise,
  getLastCurriculumSyncResult,
  getLastMetadataSyncTime,
  getPersistedCurriculumSyncTime,
  getPersistedQuestionDeltaCursor,
  recordPersistedCurriculumSyncTime,
  recordPersistedQuestionDeltaCursor,
  setActiveCurriculumSyncPromise,
  setActiveMetadataSyncPromise,
  setLastCurriculumSyncResult,
  setLastMetadataSyncTime,
} from "./curriculumCache";

export async function fetchAllCurriculumRows(
  table: "subjects" | "chapters" | "topics" | "subtopics",
  selectColumns: string
): Promise<{ data: any[] | null; error: any }> {
  const pageSize = 1000;
  const allRows: any[] = [];
  let page = 0;

  while (true) {
    let query: any = supabase
      .from(table)
      .select(selectColumns)
      .order("order_index", { ascending: true });

    // Deterministic tie-breaker when multiple rows share order_index; guard for lightweight test mocks
    if (query && typeof query.order === "function") {
      query = query.order("id", { ascending: true });
    }

    const supportsRange = Boolean(query && typeof query.range === "function");
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const res = supportsRange ? await query.range(from, to) : await query;

    if (res?.error) {
      return { data: null, error: res.error };
    }
    if (!res || res.data === null) {
      return { data: null, error: null };
    }
    const rows = Array.isArray(res.data) ? res.data : [];
    allRows.push(...rows);

    if (!supportsRange || rows.length < pageSize || page >= 50) {
      break;
    }
    page += 1;
  }

  return { data: allRows, error: null };
}

/**
 * Fetches questions from Supabase in 1,000-row chunks to safely bypass
 * PostgREST's default max limit of 1,000 rows. Supports incremental delta sync
 * via `sinceIso` (fetches only rows updated after the cursor, including soft-deletes)
 * and retries each individual page so transient mobile errors never restart from offset=0.
 */
async function fetchQuestionsPageWithRetry(
  buildQuery: () => PromiseLike<any>,
  maxAttempts = 3
): Promise<any> {
  let lastError: any = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await buildQuery();
      if (!res?.error) return res;
      lastError = res.error;
    } catch (err) {
      lastError = err;
    }
    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  return { data: null, error: lastError };
}

export async function fetchAllServerQuestions(options?: { sinceIso?: string }): Promise<any[]> {
  try {
    const sinceIso = options?.sinceIso?.trim();
    const pageSize = 1000;

    if (sinceIso) {
      const deltaRows: any[] = [];
      let page = 0;
      while (true) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        const res = await fetchQuestionsPageWithRetry(async () => {
          const buildQuery = (cols: string) => {
            let q: any = supabase
              .from("questions")
              .select(`${cols}, deleted_at`);
            if (typeof q.gt === "function") {
              q = q.gt("updated_at", sinceIso);
            }
            return q
              .order("updated_at", { ascending: true })
              .order("id", { ascending: true })
              .range(from, to);
          };
          const primaryCols = getQuestionSelectCols();
          let r = await buildQuery(primaryCols);
          if (r?.error && !isStructuredColumnsUnavailable() && isMissingColumnError(r.error)) {
            markStructuredColumnsUnavailable();
            r = await buildQuery(CORE_QUESTION_SELECT);
          }
          return r;
        });
        if (res?.error) {
          const detail = [res.error.message, res.error.code, res.error.details].filter(Boolean).join(" | ") || "Unknown delta query error";
          throw new Error(`Failed to fetch questions delta page: ${detail}`);
        }
        const rows = Array.isArray(res?.data) ? res.data : [];
        deltaRows.push(...rows);
        if (rows.length < pageSize || page >= 20) {
          break;
        }
        page += 1;
      }
      return deltaRows;
    }

    let total: number | null = null;
    try {
      const { count, error } = await supabase
        .from("questions")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null);

      if (!error && typeof count === "number" && count > 0) {
        total = count;
      } else if (error) {
        console.warn(
          "[supabaseSyncService] Exact questions count failed; falling back to dynamic pagination:",
          [error.message, error.code, error.details, error.hint].filter(Boolean).join(" | ") || "Empty HEAD/network error"
        );
      }
    } catch (countErr) {
      console.warn("[supabaseSyncService] Exact questions count threw; falling back to dynamic pagination:", countErr);
    }

    const fetchPage = (from: number, to: number) =>
      fetchQuestionsPageWithRetry(async () => {
        const buildQuery = (cols: string) =>
          supabase
            .from("questions")
            .select(cols)
            .is("deleted_at", null)
            .order("id", { ascending: true })
            .range(from, to);
        const primaryCols = getQuestionSelectCols();
        let r = await buildQuery(primaryCols);
        if (r?.error && !isStructuredColumnsUnavailable() && isMissingColumnError(r.error)) {
          markStructuredColumnsUnavailable();
          r = await buildQuery(CORE_QUESTION_SELECT);
        }
        return r;
      });

    const allQuestions: any[] = [];
    if (total === null) {
      // Dynamic pagination fallback when HEAD count times out
      const maxFallbackPages = 100;
      for (let page = 0; page < maxFallbackPages; page++) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        const res = await fetchPage(from, to);
        if (res.error) {
          const detail = [res.error.message, res.error.code, res.error.details].filter(Boolean).join(" | ") || "Unknown query error";
          throw new Error(`Failed to fetch questions page: ${detail}`);
        }
        const rows = Array.isArray(res.data) ? res.data : [];
        allQuestions.push(...rows);
        if (rows.length < pageSize) {
          break;
        }
      }
      return allQuestions;
    }

    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const batchSize = 2;
    for (let start = 0; start < totalPages; start += batchSize) {
      const end = Math.min(start + batchSize, totalPages);
      const batchPromises: Array<PromiseLike<any>> = [];
      for (let page = start; page < end; page++) {
        const from = page * pageSize;
        const to = from + pageSize - 1;
        batchPromises.push(fetchPage(from, to));
      }

      const results = await Promise.all(batchPromises);
      for (const res of results) {
        if (res.error) {
          const detail = [res.error.message, res.error.code, res.error.details].filter(Boolean).join(" | ") || "Unknown query error";
          throw new Error(`Failed to fetch questions page: ${detail}`);
        }
        if (res.data && Array.isArray(res.data)) {
          allQuestions.push(...res.data);
        }
      }
    }
    return allQuestions;
  } catch (err) {
    console.warn("[supabaseSyncService] Error fetching paginated questions:", err);
    throw err;
  }
}

/**
 * Performs authoritative bidirectional synchronization between Supabase PostgreSQL
 * and local IndexedDB cache:
 * 1. Fetches authoritative records from Supabase (using incremental delta sync for non-forced syncs when cached).
 * 2. Prunes any stale server-originated records from local IndexedDB if they were deleted on the server.
 * 3. Preserves unsynced local drafts (isUserAdded === true && syncStatus === 'pending') and QA fixtures.
 * 4. Updates cache version metadata in IndexedDB.
 */

/**
 * Lightweight sync for curriculum metadata only (subjects, chapters, topics, subtopics).
 * NEVER downloads the full 15k+ questions table — safe to trigger from modals and Realtime events.
 */
export async function syncCurriculumMetadataOnly(options?: { force?: boolean }): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const now = Date.now();
  if (!options?.force && getLastMetadataSyncTime() > 0 && now - getLastMetadataSyncTime() < METADATA_SYNC_COOLDOWN_MS) {
    return;
  }
  if (!options?.force && typeof localStorage !== "undefined") {
    try {
      const saved = Number(localStorage.getItem(METADATA_SYNC_KEY) || 0);
      if (Number.isFinite(saved) && saved > 0 && now - saved < METADATA_SYNC_COOLDOWN_MS) {
        setLastMetadataSyncTime(saved);
        return;
      }
    } catch {}
  }
  const _activeMeta = getActiveMetadataSyncPromise();
  if (_activeMeta) return _activeMeta;

  const _metaPromise = (async () => {
    await openLocalDatabase();
    try {
      const [subsRes, chapsRes, topsRes, subTopsRes] = await Promise.all([
        fetchAllCurriculumRows("subjects", "id, name, hindi_name, description, icon, color, order_index, is_premium"),
        fetchAllCurriculumRows("chapters", "id, subject_id, name, hindi_name, order_index, is_premium"),
        fetchAllCurriculumRows("topics", "id, chapter_id, subject_id, name, hindi_name, order_index, is_premium"),
        fetchAllCurriculumRows("subtopics", "id, topic_id, chapter_id, subject_id, name, hindi_name, order_index, is_premium"),
      ]);
      if (subsRes.error || chapsRes.error || topsRes.error) return;
      if (!Array.isArray(subsRes.data) || !Array.isArray(chapsRes.data) || !Array.isArray(topsRes.data)) return;

      const { loadUserQuestionsStore } = await import("../questionsStorage");
      const currentStore = loadUserQuestionsStore({ skipBackgroundHydration: true });
      const deletedSubSet = new Set(currentStore.deletedSubjectIds || []);
      const deletedChapSet = new Set(currentStore.deletedChapterIds || []);
      const deletedTopSet = new Set(currentStore.deletedTopicIds || []);
      const deletedSubTopSet = new Set(currentStore.deletedSubTopicIds || []);

      const [localSubs, localChaps, localTops, localSubTops] = await Promise.all([
        idbGetAll<Subject>(STORES.SUBJECTS).catch(() => [] as Subject[]),
        idbGetAll<Chapter>(STORES.CHAPTERS).catch(() => [] as Chapter[]),
        idbGetAll<Topic>(STORES.TOPICS).catch(() => [] as Topic[]),
        idbGetAll<SubTopic>(STORES.SUBTOPICS).catch(() => [] as SubTopic[]),
      ]);
      const subCountMap = new Map<string, number>();
      const chapCountMap = new Map<string, number>();
      const topCountMap = new Map<string, number>();
      const stCountMap = new Map<string, number>();
      for (const s of localSubs) subCountMap.set(s.id, Math.max(subCountMap.get(s.id) || 0, s.questionCount || 0));
      for (const s of currentStore.customSubjects || []) if (s?.id) subCountMap.set(s.id, Math.max(subCountMap.get(s.id) || 0, s.questionCount || 0));
      for (const c of localChaps) chapCountMap.set(c.id, Math.max(chapCountMap.get(c.id) || 0, c.questionCount || 0));
      for (const c of currentStore.customChapters || []) if (c?.id) chapCountMap.set(c.id, Math.max(chapCountMap.get(c.id) || 0, c.questionCount || 0));
      for (const t of localTops) topCountMap.set(t.id, Math.max(topCountMap.get(t.id) || 0, t.questionCount || 0));
      for (const t of currentStore.customTopics || []) if (t?.id) topCountMap.set(t.id, Math.max(topCountMap.get(t.id) || 0, t.questionCount || 0));
      for (const st of localSubTops) stCountMap.set(st.id, Math.max(stCountMap.get(st.id) || 0, st.questionCount || 0));
      for (const st of currentStore.customSubTopics || []) if (st?.id) stCountMap.set(st.id, Math.max(stCountMap.get(st.id) || 0, st.questionCount || 0));

      const subjectsToBatch: Subject[] = subsRes.data
        .filter((s: any) => s?.id && !deletedSubSet.has(s.id))
        .map((s: any) => ({
          id: s.id,
          name: s.name,
          hindiName: s.hindi_name,
          description: s.description || "",
          icon: s.icon || "book",
          color: s.color || "#8B1E3F",
          order: s.order_index || 0,
          questionCount: subCountMap.get(s.id) || 0,
          isUserAdded: false,
          isPremium: s.is_premium === true,
        }));
      const chaptersToBatch: Chapter[] = chapsRes.data
        .filter((c: any) => c?.id && !deletedChapSet.has(c.id))
        .map((c: any) => ({
          id: c.id,
          subjectId: c.subject_id,
          title: c.name,
          hindiTitle: c.hindi_name || c.name,
          number: c.order_index || 0,
          questionCount: chapCountMap.get(c.id) || 0,
          topics: [],
          isUserAdded: false,
          isPremium: c.is_premium === true,
        }));
      const topicsToBatch: Topic[] = topsRes.data
        .filter((t: any) => t?.id && !deletedTopSet.has(t.id))
        .map((t: any) => ({
          id: t.id,
          chapterId: t.chapter_id,
          subjectId: t.subject_id,
          title: t.name,
          hindiTitle: t.hindi_name || t.name,
          number: t.order_index || 0,
          questionCount: topCountMap.get(t.id) || 0,
          questions: [],
          isUserAdded: false,
          isPremium: t.is_premium === true,
        }));

      if (subjectsToBatch.length > 0) await idbPutBatch(STORES.SUBJECTS, subjectsToBatch);
      if (chaptersToBatch.length > 0) await idbPutBatch(STORES.CHAPTERS, chaptersToBatch);
      if (topicsToBatch.length > 0) await idbPutBatch(STORES.TOPICS, topicsToBatch);

      if (!subTopsRes?.error && Array.isArray(subTopsRes?.data)) {
        const subTopicsToBatch: SubTopic[] = subTopsRes.data
          .filter((st: any) => st?.id && !deletedSubTopSet.has(st.id))
          .map((st: any) => mapServerSubTopicRow(st, stCountMap.get(st.id) || 0));
        if (subTopicsToBatch.length > 0) await idbPutBatch(STORES.SUBTOPICS, subTopicsToBatch);
      }

      setLastMetadataSyncTime(Date.now());
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(METADATA_SYNC_KEY, String(getLastMetadataSyncTime()));
        }
      } catch {}
    } catch (err) {
      console.warn("[Supabase] syncCurriculumMetadataOnly notice:", err);
    }
  })().finally(() => {
    setActiveMetadataSyncPromise(null);
  });

  setActiveMetadataSyncPromise(_metaPromise);
  return _metaPromise;
}

/**
 * Loads curriculum hierarchy metadata (subjects, chapters, topics, subtopics)
 * from local IndexedDB after running the cooldown-guarded metadata-only sync.
 * Never downloads the full 15k+ questions table from Supabase.
 */
export async function fetchCurriculumMetadataFromCacheOrCloud(options?: { force?: boolean }): Promise<{
  subjects: Subject[];
  chapters: Chapter[];
  topics: Topic[];
  subTopics: SubTopic[];
}> {
  await openLocalDatabase();
  if (isSupabaseConfigured()) {
    try {
      await syncCurriculumMetadataOnly(options);
    } catch (err) {
      console.warn("[Supabase] fetchCurriculumMetadataFromCacheOrCloud notice:", err);
    }
  }
  const [subjects, chapters, topics, subTopics] = await Promise.all([
    idbGetAll<Subject>(STORES.SUBJECTS).catch(() => [] as Subject[]),
    idbGetAll<Chapter>(STORES.CHAPTERS).catch(() => [] as Chapter[]),
    idbGetAll<Topic>(STORES.TOPICS).catch(() => [] as Topic[]),
    idbGetAll<SubTopic>(STORES.SUBTOPICS).catch(() => [] as SubTopic[]),
  ]);
  return { subjects, chapters, topics, subTopics };
}

export async function syncCurriculumAuthoritative(options?: { force?: boolean }): Promise<CurriculumSyncResult> {
  const emptyResult: CurriculumSyncResult = {
    subjectsCount: 0,
    chaptersCount: 0,
    topicsCount: 0,
    subTopicsCount: 0,
    prunedSubjects: 0,
    prunedChapters: 0,
    prunedTopics: 0,
    prunedSubTopics: 0,
    preservedDrafts: 0,
    syncedAt: new Date().toISOString()
  };

  if (!isSupabaseConfigured()) {
    return emptyResult;
  }

  const now = Date.now();
  const prevSyncTs = getPersistedCurriculumSyncTime();
  if (!options?.force && prevSyncTs > 0 && (now - prevSyncTs < FULL_CURRICULUM_SYNC_COOLDOWN_MS)) {
    return getLastCurriculumSyncResult() || emptyResult;
  }

  // Always coalesce concurrent calls (even if force=true) so App startup &
  // questionsStorage hydration never trigger duplicate 25+ MB downloads.
  const _active = getActiveCurriculumSyncPromise();
  if (_active) {
    return _active;
  }

  const _syncPromise = (async () => {
    const result: CurriculumSyncResult = {
      subjectsCount: 0,
      chaptersCount: 0,
      topicsCount: 0,
      subTopicsCount: 0,
      prunedSubjects: 0,
      prunedChapters: 0,
      prunedTopics: 0,
      prunedSubTopics: 0,
      preservedDrafts: 0,
      syncedAt: new Date().toISOString()
    };

    await openLocalDatabase();

    try {
      const localMCQsBefore = !options?.force ? await idbGetAll<any>(STORES.MCQS).catch(() => [] as any[]) : [];
      const deltaCursor = !options?.force && localMCQsBefore.length >= 1000 ? getPersistedQuestionDeltaCursor() : null;
      const isDeltaSync = Boolean(deltaCursor);

      const [subsRes, chapsRes, topsRes, subTopsRes, serverQuestions] = await Promise.all([
        fetchAllCurriculumRows("subjects", "id, name, hindi_name, description, icon, color, order_index, is_premium"),
        fetchAllCurriculumRows("chapters", "id, subject_id, name, hindi_name, order_index, is_premium"),
        fetchAllCurriculumRows("topics", "id, chapter_id, subject_id, name, hindi_name, order_index, is_premium"),
        fetchAllCurriculumRows("subtopics", "id, topic_id, chapter_id, subject_id, name, hindi_name, order_index, is_premium"),
        fetchAllServerQuestions(isDeltaSync ? { sinceIso: deltaCursor! } : undefined),
      ]);

      if (subsRes.error) throw new Error(`Failed to fetch subjects: ${subsRes.error.message}`);
      if (chapsRes.error) throw new Error(`Failed to fetch chapters: ${chapsRes.error.message}`);
      if (topsRes.error) throw new Error(`Failed to fetch topics: ${topsRes.error.message}`);

      let serverSubTopics: any[] = [];
      let subtopicsTableMissing = false;
      if (subTopsRes?.error) {
        if (isMissingSubtopicsTableError(subTopsRes.error)) {
          subtopicsTableMissing = true;
          console.warn("[Supabase] subtopics table missing/unavailable during sync, preserving cached sub-topics:", subTopsRes.error.message);
        } else {
          throw new Error(`Failed to fetch subtopics: ${subTopsRes.error.message}`);
        }
      } else if (subTopsRes && subTopsRes.data === null) {
        throw new Error("Incomplete or malformed subtopics response from server. Sync aborted for safety.");
      } else {
        serverSubTopics = Array.isArray(subTopsRes?.data) ? subTopsRes.data : [];
      }

      if (!Array.isArray(subsRes.data) || !Array.isArray(chapsRes.data) || !Array.isArray(topsRes.data)) {
        throw new Error("Incomplete or malformed curriculum response from server. Sync aborted for safety.");
      }

      const serverSubjects = subsRes.data || [];
      const serverChapters = chapsRes.data || [];
      const serverTopics = topsRes.data || [];

      const subTopicQuestionCounts: Record<string, number> = {};
      const topicQuestionCounts: Record<string, number> = {};
      const chapterQuestionCounts: Record<string, number> = {};
      const subjectQuestionCounts: Record<string, number> = {};

      const { loadUserQuestionsStore } = await import("../questionsStorage");
      const currentQuestionsStore = loadUserQuestionsStore({ skipBackgroundHydration: true });
      const deletedQSet = new Set(currentQuestionsStore.deletedQuestionIds || []);
      const deletedSubSet = new Set(currentQuestionsStore.deletedSubjectIds || []);
      const deletedChapSet = new Set(currentQuestionsStore.deletedChapterIds || []);
      const deletedTopSet = new Set(currentQuestionsStore.deletedTopicIds || []);
      const deletedSubTopSet = new Set(currentQuestionsStore.deletedSubTopicIds || []);

      const mcqsToBatch: any[] = [];
      const softDeletedIds = new Set<string>();
      const deltaUpsertList: any[] = [];
      for (const q of serverQuestions) {
        if (!q || !q.id) continue;
        if (q.deleted_at) {
          softDeletedIds.add(q.id);
          continue;
        }
        if (deletedQSet.has(q.id)) {
          continue; // Respect local question deletions
        }
        const effectiveSubtopicId = q.subtopic_id && !deletedSubTopSet.has(q.subtopic_id) ? q.subtopic_id : undefined;
        const normalizedItem = mapSupabaseQuestionRow(q, {
          subtopicId: effectiveSubtopicId,
          updatedAt: q.updated_at || q.created_at,
        });
        if (isDeltaSync) {
          deltaUpsertList.push(normalizedItem);
        } else {
          if (effectiveSubtopicId) subTopicQuestionCounts[effectiveSubtopicId] = (subTopicQuestionCounts[effectiveSubtopicId] || 0) + 1;
          if (q.topic_id) topicQuestionCounts[q.topic_id] = (topicQuestionCounts[q.topic_id] || 0) + 1;
          if (q.chapter_id) chapterQuestionCounts[q.chapter_id] = (chapterQuestionCounts[q.chapter_id] || 0) + 1;
          if (q.subject_id) subjectQuestionCounts[q.subject_id] = (subjectQuestionCounts[q.subject_id] || 0) + 1;
          mcqsToBatch.push(normalizedItem);
        }
      }

      const serverQuestionIds = new Set(serverQuestions.map((q: any) => q.id));
      const pendingLocalMcqsMap = new Map<string, Question>();

      if (isDeltaSync) {
        // Merge delta changes into existing local MCQs without re-downloading untouched rows
        const mergedMap = new Map<string, any>();
        for (const q of localMCQsBefore) {
          if (!q || !q.id) continue;
          if (isUserDraftOrCustom(q) || q.syncStatus === "pending") {
            if (!serverQuestionIds.has(q.id) && !deletedQSet.has(q.id)) {
              pendingLocalMcqsMap.set(q.id, q);
            }
            continue;
          }
          if (softDeletedIds.has(q.id) || deletedQSet.has(q.id)) {
            await idbDelete(STORES.MCQS, q.id);
            continue;
          }
          mergedMap.set(q.id, q);
        }
        for (const q of deltaUpsertList) {
          mergedMap.set(q.id, q);
        }
        if (deltaUpsertList.length > 0) {
          await idbPutBatch(STORES.MCQS, deltaUpsertList.map((q) => ({ ...q, syncStatus: "synced" })));
        }
        for (const q of mergedMap.values()) {
          const stId = (q.subtopicId || q.subtopic_id) && !deletedSubTopSet.has(q.subtopicId || q.subtopic_id)
            ? (q.subtopicId || q.subtopic_id)
            : undefined;
          const tId = q.topicId || q.topic_id;
          const cId = q.chapterId || q.chapter_id;
          const sId = q.subjectId || q.subject_id;
          if (stId) subTopicQuestionCounts[stId] = (subTopicQuestionCounts[stId] || 0) + 1;
          if (tId) topicQuestionCounts[tId] = (topicQuestionCounts[tId] || 0) + 1;
          if (cId) chapterQuestionCounts[cId] = (chapterQuestionCounts[cId] || 0) + 1;
          if (sId) subjectQuestionCounts[sId] = (subjectQuestionCounts[sId] || 0) + 1;
          mcqsToBatch.push(q);
        }
        recordPersistedQuestionDeltaCursor(serverQuestions);
      } else {
        // Authoritative Reconcile MCQs: Prune any stale server-originated local MCQs not present on server or marked as mock
        const localMCQs = await idbGetAll<any>(STORES.MCQS);
        for (const q of localMCQs) {
          if (!q || !q.id) continue;
          if (isUserDraftOrCustom(q) || q.syncStatus === "pending") {
            if (!serverQuestionIds.has(q.id) && !deletedQSet.has(q.id)) {
              pendingLocalMcqsMap.set(q.id, q);
            }
            continue; // Preserve user custom / pending questions
          }
          if (!serverQuestionIds.has(q.id) || deletedQSet.has(q.id) || (typeof q.id === "string" && (q.id.startsWith("q_pilot_") || q.id.startsWith("usr-q-topic_c60f80e6") || q.id.startsWith("usr-q-topic_7eef8754")))) {
            await idbDelete(STORES.MCQS, q.id);
          }
        }

        if (mcqsToBatch.length > 0) {
          await idbPutBatch(STORES.MCQS, mcqsToBatch.map((q) => ({ ...q, syncStatus: "synced" })));
        }
        recordPersistedQuestionDeltaCursor(serverQuestions, result.syncedAt);
      }

      const serverSubjIds = new Set(serverSubjects.map(s => s.id));
      const serverChapIds = new Set(serverChapters.map(c => c.id));
      const serverTopIds = new Set(serverTopics.map(t => t.id));

      // 1. Reconcile Subjects
      const localSubjects = await idbGetAll<Subject>(STORES.SUBJECTS);
      for (const s of localSubjects) {
        if (isUserDraftOrCustom(s)) {
          result.preservedDrafts++;
          continue; // NEVER delete user-added subjects!
        }
        if (!serverSubjIds.has(s.id) || deletedSubSet.has(s.id)) {
          await idbDelete(STORES.SUBJECTS, s.id);
          result.prunedSubjects++;
        }
      }
      const existingSubCountMap = new Map<string, number>();
      for (const s of localSubjects) existingSubCountMap.set(s.id, Math.max(existingSubCountMap.get(s.id) || 0, s.questionCount || 0));
      for (const s of currentQuestionsStore.customSubjects || []) if (s?.id) existingSubCountMap.set(s.id, Math.max(existingSubCountMap.get(s.id) || 0, s.questionCount || 0));

      const subjectsToBatch: Subject[] = [];
      for (const s of serverSubjects) {
        if (deletedSubSet.has(s.id)) continue; // Respect local deletion
        const computed = subjectQuestionCounts[s.id] || 0;
        subjectsToBatch.push({
          id: s.id,
          name: s.name,
          hindiName: s.hindi_name,
          description: s.description || "",
          icon: s.icon || "book",
          color: s.color || "#8B1E3F",
          order: s.order_index || 0,
          questionCount: computed > 0 ? computed : (existingSubCountMap.get(s.id) || 0),
          isUserAdded: false,
          isPremium: s.is_premium === true,
        });
        result.subjectsCount++;
      }
      if (subjectsToBatch.length > 0) {
        await idbPutBatch(STORES.SUBJECTS, subjectsToBatch);
      }

      // 2. Reconcile Chapters
      const localChapters = await idbGetAll<Chapter>(STORES.CHAPTERS);
      for (const c of localChapters) {
        if (isUserDraftOrCustom(c)) {
          result.preservedDrafts++;
          continue; // NEVER delete user-added chapters!
        }
        if (!serverChapIds.has(c.id) || deletedChapSet.has(c.id)) {
          await idbDelete(STORES.CHAPTERS, c.id);
          result.prunedChapters++;
        }
      }
      const existingChapCountMap = new Map<string, number>();
      for (const c of localChapters) existingChapCountMap.set(c.id, Math.max(existingChapCountMap.get(c.id) || 0, c.questionCount || 0));
      for (const c of currentQuestionsStore.customChapters || []) if (c?.id) existingChapCountMap.set(c.id, Math.max(existingChapCountMap.get(c.id) || 0, c.questionCount || 0));

      const chaptersToBatch: Chapter[] = [];
      for (const c of serverChapters) {
        if (deletedChapSet.has(c.id)) continue; // Respect local deletion
        const computed = chapterQuestionCounts[c.id] || 0;
        chaptersToBatch.push({
          id: c.id,
          subjectId: c.subject_id,
          title: c.name,
          hindiTitle: c.hindi_name || c.name,
          number: c.order_index || 0,
          questionCount: computed > 0 ? computed : (existingChapCountMap.get(c.id) || 0),
          topics: [],
          isUserAdded: false,
          isPremium: c.is_premium === true,
        });
        result.chaptersCount++;
      }
      if (chaptersToBatch.length > 0) {
        await idbPutBatch(STORES.CHAPTERS, chaptersToBatch);
      }

      // 3. Reconcile Topics
      const localTopics = await idbGetAll<Topic>(STORES.TOPICS);
      for (const t of localTopics) {
        if (isUserDraftOrCustom(t)) {
          result.preservedDrafts++;
          continue; // NEVER delete user-added topics!
        }
        const tName = (t as any).name || t.title;
        if (!serverTopIds.has(t.id) || deletedTopSet.has(t.id) || tName === "X") {
          await idbDelete(STORES.TOPICS, t.id);
          result.prunedTopics++;
        }
      }
      const existingTopCountMap = new Map<string, number>();
      for (const t of localTopics) existingTopCountMap.set(t.id, Math.max(existingTopCountMap.get(t.id) || 0, t.questionCount || 0));
      for (const t of currentQuestionsStore.customTopics || []) if (t?.id) existingTopCountMap.set(t.id, Math.max(existingTopCountMap.get(t.id) || 0, t.questionCount || 0));

      const topicsToBatch: Topic[] = [];
      for (const t of serverTopics) {
        if (deletedTopSet.has(t.id)) continue; // Respect local deletion
        const computed = topicQuestionCounts[t.id] || 0;
        topicsToBatch.push({
          id: t.id,
          chapterId: t.chapter_id,
          subjectId: t.subject_id,
          title: t.name,
          hindiTitle: t.hindi_name || t.name,
          number: t.order_index || 0,
          questionCount: computed > 0 ? computed : (existingTopCountMap.get(t.id) || 0),
          questions: [],
          isUserAdded: false,
          isPremium: t.is_premium === true,
        });
        result.topicsCount++;
      }
      if (topicsToBatch.length > 0) {
        await idbPutBatch(STORES.TOPICS, topicsToBatch);
      }

      // 3b. Reconcile Sub-Topics (skip pruning when subtopics table is missing/unavailable)
      const subTopicsToBatch: SubTopic[] = [];
      if (!subtopicsTableMissing) {
        const serverSubTopIds = new Set(serverSubTopics.map((st: any) => st.id));
        const localSubTopics = await idbGetAll<SubTopic>(STORES.SUBTOPICS);
        for (const st of localSubTopics) {
          if (isUserDraftOrCustom(st)) {
            result.preservedDrafts++;
            continue; // NEVER delete user-added sub-topics!
          }
          if (!serverSubTopIds.has(st.id) || deletedSubTopSet.has(st.id)) {
            await idbDelete(STORES.SUBTOPICS, st.id);
            result.prunedSubTopics++;
          }
        }
        const existingStCountMap = new Map<string, number>();
        for (const st of localSubTopics) existingStCountMap.set(st.id, Math.max(existingStCountMap.get(st.id) || 0, st.questionCount || 0));
        for (const st of currentQuestionsStore.customSubTopics || []) if (st?.id) existingStCountMap.set(st.id, Math.max(existingStCountMap.get(st.id) || 0, st.questionCount || 0));

        for (const st of serverSubTopics) {
          if (deletedSubTopSet.has(st.id)) continue; // Respect local deletion
          const computed = subTopicQuestionCounts[st.id] || 0;
          subTopicsToBatch.push(mapServerSubTopicRow(st, computed > 0 ? computed : (existingStCountMap.get(st.id) || 0)));
          result.subTopicsCount++;
        }
        if (subTopicsToBatch.length > 0) {
          await idbPutBatch(STORES.SUBTOPICS, subTopicsToBatch);
        }
      }

      // 4. Update cache metadata in IndexedDB
      await idbPut(STORES.CURRICULUM_METADATA, {
        key: "curriculum_cache_sync",
        syncedAt: result.syncedAt,
        serverSubjectsCount: result.subjectsCount,
        serverChaptersCount: result.chaptersCount,
        serverTopicsCount: result.topicsCount,
        serverSubTopicsCount: result.subTopicsCount,
        version: 1
      });

      // 5. Update in-memory curriculum cache and persistent store immediately
      try {
        const { saveCachedCurriculum } = await import("../indexedDbCache");
        const { saveUserQuestionsStore } = await import("../questionsStorage");
        const existingCustomSubs = (currentQuestionsStore.customSubjects || []).filter(
          (s) => (s.isUserAdded || s.syncStatus === "pending") && !subjectsToBatch.some((sb) => sb.id === s.id)
        );
        const existingCustomChaps = (currentQuestionsStore.customChapters || []).filter(
          (c) => (c.isUserAdded || c.syncStatus === "pending") && !chaptersToBatch.some((cb) => cb.id === c.id)
        );
        const existingCustomTops = (currentQuestionsStore.customTopics || []).filter(
          (t) => (t.isUserAdded || t.syncStatus === "pending") && !topicsToBatch.some((tb) => tb.id === t.id)
        );
        const existingCustomSubTops = (currentQuestionsStore.customSubTopics || []).filter(
          (st) =>
            st &&
            st.id &&
            !deletedSubTopSet.has(st.id) &&
            (subtopicsTableMissing || ((st.isUserAdded || st.syncStatus === "pending") && !subTopicsToBatch.some((sb) => sb.id === st.id)))
        );
        const mergedSubTopicsForCache = subtopicsTableMissing
          ? existingCustomSubTops
          : [...subTopicsToBatch, ...existingCustomSubTops];

        // Preserve unsynced local questions from customQuestions, pending cloudCacheQuestions, and STORES.MCQS
        const preservedCustomMap = new Map<string, Question>(pendingLocalMcqsMap);
        for (const q of currentQuestionsStore.customQuestions || []) {
          if (q && q.id && !deletedQSet.has(q.id) && !serverQuestionIds.has(q.id)) {
            preservedCustomMap.set(q.id, q);
          }
        }
        for (const q of currentQuestionsStore.cloudCacheQuestions || []) {
          if (q && q.id && !deletedQSet.has(q.id) && !serverQuestionIds.has(q.id) && (q.syncStatus === "pending" || q.isUserAdded === true)) {
            preservedCustomMap.set(q.id, { ...q, isUserAdded: true, syncStatus: q.syncStatus || "pending" });
          }
        }
        const nextCustomQuestions = Array.from(preservedCustomMap.values());

        await saveCachedCurriculum(subjectsToBatch, chaptersToBatch, topicsToBatch, mcqsToBatch, nextCustomQuestions, mergedSubTopicsForCache).catch(() => {});

        const nextStore = {
          ...currentQuestionsStore,
          customSubjects: [...subjectsToBatch, ...existingCustomSubs],
          customChapters: [...chaptersToBatch, ...existingCustomChaps],
          customTopics: [...topicsToBatch, ...existingCustomTops],
          customSubTopics: mergedSubTopicsForCache,
          customQuestions: nextCustomQuestions,
          cloudCacheQuestions: mcqsToBatch,
        };
        saveUserQuestionsStore(nextStore);
      } catch (cacheErr) {
        console.warn("[SupabaseSync] Immediate cache update note:", cacheErr);
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha2020_curriculum_synced", { detail: result }));
        window.dispatchEvent(new CustomEvent("quizpro_curriculum_synced", { detail: result }));
      }

      recordPersistedCurriculumSyncTime(Date.now());
      setLastCurriculumSyncResult(result);
      return result;
    } catch (err: any) {
      const msg = String(err?.message || err || "");
      const isOfflineOrNetworkBlip =
        (typeof navigator !== "undefined" && navigator.onLine === false) ||
        /Failed to fetch|NetworkError|Load failed|Network request failed|Empty HEAD\/network error|timed?\s*out|AbortError/i.test(msg);
      console.warn("[Supabase] syncCurriculumAuthoritative warning:", msg);
      if (!isOfflineOrNetworkBlip) {
        captureSentryError(err, { flow: "curriculum_sync" });
      }
      return result;
    }
  })().finally(() => {
    setActiveCurriculumSyncPromise(null);
  });

  setActiveCurriculumSyncPromise(_syncPromise);
  return _syncPromise;
}

/**
 * Atomically retrieves complete authoritative curriculum (subjects, chapters, topics, questions)
 * ensuring synchronous alignment across Supabase, IndexedDB, and the app questions store.
 */
export async function fetchFullAuthoritativeCurriculum(options?: { force?: boolean }): Promise<{
  subjects: Subject[];
  chapters: Chapter[];
  topics: Topic[];
  subTopics: SubTopic[];
  questions: Question[];
}> {
  await openLocalDatabase();

  if (isSupabaseConfigured()) {
    try {
      await syncCurriculumAuthoritative(options);
    } catch (syncErr) {
      console.warn("[supabaseSyncService] Curriculum sync note:", syncErr);
    }
  }

  const [subs, chaps, tops, subTops, rawMcqs] = await Promise.all([
    idbGetAll<Subject>(STORES.SUBJECTS).catch(() => [] as Subject[]),
    idbGetAll<Chapter>(STORES.CHAPTERS).catch(() => [] as Chapter[]),
    idbGetAll<Topic>(STORES.TOPICS).catch(() => [] as Topic[]),
    idbGetAll<SubTopic>(STORES.SUBTOPICS).catch(() => [] as SubTopic[]),
    idbGetAll<Question>(STORES.MCQS).catch(() => [] as Question[]),
  ]);

  const normalizedQuestions: Question[] = (rawMcqs || []).map((q: any) => {
    const resolvedSubtopicId = q.subtopicId || q.subtopic_id;
    return {
      ...q,
      text: q.text || q.question || "",
      options: Array.isArray(q.options) ? q.options : [],
      correctIndex: typeof q.correctIndex === "number" ? q.correctIndex : (typeof q.correct_answer === "number" ? q.correct_answer : 0),
      explanation: q.explanation || "",
      subjectId: q.subjectId || q.subject_id,
      chapterId: q.chapterId || q.chapter_id,
      topicId: q.topicId || q.topic_id,
      ...(resolvedSubtopicId ? { subtopicId: resolvedSubtopicId } : {}),
      difficulty: q.difficulty || q.level || "medium",
    };
  });

  // Direct network fallback if IndexedDB is blocked or private mode:
  // Load lightweight curriculum metadata from Cloudflare R2 ($0 egress) first,
  // and NEVER trigger a 25+ MB full-table `questions` download from Supabase.
  if ((!subs || subs.length === 0) && isSupabaseConfigured()) {
    try {
      let sRows: any[] | null = null;
      let cRows: any[] | null = null;
      let tRows: any[] | null = null;
      let stRows: any[] | null = null;

      try {
        const { isR2CurriculumEnabled, fetchR2ManifestCached, fetchR2Curriculum, resolveR2CurriculumCounts } = await import("../r2CurriculumLoader");
        if (isR2CurriculumEnabled()) {
          const manifest = await fetchR2ManifestCached().catch(() => null);
          const rawR2Data = await fetchR2Curriculum(manifest?.curriculumHash).catch(() => null);
          const r2Data = rawR2Data ? resolveR2CurriculumCounts(rawR2Data, manifest) : null;
          if (r2Data && Array.isArray(r2Data.subjects) && r2Data.subjects.length > 0) {
            sRows = r2Data.subjects;
            cRows = Array.isArray(r2Data.chapters) ? r2Data.chapters : [];
            tRows = Array.isArray(r2Data.topics) ? r2Data.topics : [];
            stRows = Array.isArray(r2Data.subtopics) ? r2Data.subtopics : [];
          }
        }
      } catch {}

      let serverQuestions: any[] = [];
      let sRes: { data: any[] | null; error?: any } = { data: sRows };
      let cRes: { data: any[] | null; error?: any } = { data: cRows };
      let tRes: { data: any[] | null; error?: any } = { data: tRows };
      let stRes: { data: any[] | null; error?: any } = { data: stRows };

      if (!sRows || sRows.length === 0) {
        [sRes, cRes, tRes, stRes] = await Promise.all([
          fetchAllCurriculumRows("subjects", "id,name,hindi_name,description,icon,color,order_index"),
          fetchAllCurriculumRows("chapters", "id,subject_id,name,hindi_name,order_index"),
          fetchAllCurriculumRows("topics", "id,chapter_id,subject_id,name,hindi_name,order_index"),
          fetchAllCurriculumRows("subtopics", "id,topic_id,chapter_id,subject_id,name,hindi_name,order_index,is_premium"),
        ]);
      }
      if (sRes.data && sRes.data.length > 0) {
        const directSubs: Subject[] = (sRes.data || []).map(s => ({
          id: s.id,
          name: s.name,
          hindiName: s.hindi_name,
          description: s.description || "",
          icon: s.icon || "book",
          color: s.color || "#8B1E3F",
          order: s.order_index || 0,
          questionCount: typeof s.questionCount === "number" ? s.questionCount : (typeof s.question_count === "number" ? s.question_count : 0),
          isUserAdded: false,
        }));
        const directChaps: Chapter[] = (cRes.data || []).map(c => ({
          id: c.id,
          subjectId: c.subject_id,
          title: c.name,
          hindiTitle: c.hindi_name || c.name,
          number: c.order_index || 0,
          questionCount: typeof c.questionCount === "number" ? c.questionCount : (typeof c.question_count === "number" ? c.question_count : 0),
          topics: [],
          isUserAdded: false,
        }));
        const directTops: Topic[] = (tRes.data || []).map(t => ({
          id: t.id,
          chapterId: t.chapter_id,
          subjectId: t.subject_id,
          title: t.name,
          hindiTitle: t.hindi_name || t.name,
          number: t.order_index || 0,
          questionCount: typeof t.questionCount === "number" ? t.questionCount : (typeof t.question_count === "number" ? t.question_count : 0),
          questions: [],
          isUserAdded: false,
        }));
        const directSubTops: SubTopic[] = (!stRes?.error && Array.isArray(stRes?.data))
          ? stRes.data.map((st: any) => mapServerSubTopicRow(st, typeof st.questionCount === "number" ? st.questionCount : (typeof st.question_count === "number" ? st.question_count : 0)))
          : [];
        const directQs: Question[] = (serverQuestions || []).map((q) =>
          mapSupabaseQuestionRow(q, { updatedAt: q.created_at })
        );
        return {
          subjects: directSubs,
          chapters: directChaps,
          topics: directTops,
          subTopics: directSubTops,
          questions: directQs,
        };
      }
    } catch (e) {
      console.warn("[supabaseSyncService] Direct fetch fallback error:", e);
    }
  }

  return {
    subjects: (subs || []).sort((a, b) => (a.order || 0) - (b.order || 0)),
    chapters: (chaps || []).sort((a, b) => (a.number || 0) - (b.number || 0)),
    topics: (tops || []).sort((a, b) => (a.number || 0) - (b.number || 0)),
    subTopics: (subTops || []).sort((a, b) => (a.number || 0) - (b.number || 0)),
    questions: normalizedQuestions,
  };
}

