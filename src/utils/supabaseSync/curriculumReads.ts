import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { Subject, Chapter, Topic, SubTopic, Question } from "../../types";
import { openLocalDatabase, idbGetAll, STORES } from "../localDatabaseEngine";
import {
  CORE_QUESTION_SELECT,
  getQuestionSelectCols,
  isAdminUser,
  isMissingColumnError,
  isStructuredColumnsUnavailable,
  mapServerSubTopicRow,
  mapSupabaseQuestionRow,
  markStructuredColumnsUnavailable,
} from "./shared";
import { syncCurriculumMetadataOnly } from "./curriculumSync";
import {
  EMPTY_SUBTOPIC_CACHE_PREFIX,
  EMPTY_TOPIC_CACHE_PREFIX,
  emptySubTopicCache,
  emptyTopicCache,
  inFlightChapterFetches,
  inFlightSubTopicFetches,
  inFlightTopicFetches,
  isNegativeCacheFresh,
  markNegativeCache,
} from "./curriculumCache";

export async function fetchSubjects(options?: { forceRefresh?: boolean }): Promise<Subject[]> {
  await openLocalDatabase();
  const admin = await isAdminUser();

  if (options?.forceRefresh && isSupabaseConfigured() && admin) {
    await syncCurriculumMetadataOnly({ force: true }).catch(() => {});
    const refreshed = await idbGetAll<Subject>(STORES.SUBJECTS);
    return refreshed.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  const localSubjects = await idbGetAll<Subject>(STORES.SUBJECTS);
  if (localSubjects.length > 0) {
    if (isSupabaseConfigured() && admin) {
      syncCurriculumMetadataOnly().catch(() => {});
    }
    return localSubjects.sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  if (!isSupabaseConfigured() || !admin) {
    return localSubjects;
  }

  try {
    await syncCurriculumMetadataOnly();
    const afterSync = await idbGetAll<Subject>(STORES.SUBJECTS);
    return afterSync.sort((a, b) => (a.order || 0) - (b.order || 0));
  } catch (err: any) {
    console.warn("[Supabase] Failed to fetch subjects:", err.message);
    return localSubjects;
  }
}

export async function fetchChapters(subjectId?: string, options?: { forceRefresh?: boolean }): Promise<Chapter[]> {
  await openLocalDatabase();
  const admin = await isAdminUser();

  if (options?.forceRefresh && isSupabaseConfigured() && admin) {
    await syncCurriculumMetadataOnly({ force: true }).catch(() => {});
    const local = await idbGetAll<Chapter>(STORES.CHAPTERS);
    const filtered = subjectId ? local.filter(c => c.subjectId === subjectId) : local;
    return filtered.sort((a, b) => (a.number || 0) - (b.number || 0));
  }

  const localChapters = await idbGetAll<Chapter>(STORES.CHAPTERS);
  const filtered = subjectId ? localChapters.filter(c => c.subjectId === subjectId) : localChapters;
  if (filtered.length > 0) {
    if (isSupabaseConfigured() && admin) {
      syncCurriculumMetadataOnly().catch(() => {});
    }
    return filtered.sort((a, b) => (a.number || 0) - (b.number || 0));
  }

  if (!isSupabaseConfigured() || !admin) return filtered;

  try {
    await syncCurriculumMetadataOnly();
    const afterSync = await idbGetAll<Chapter>(STORES.CHAPTERS);
    const afterFiltered = subjectId ? afterSync.filter(c => c.subjectId === subjectId) : afterSync;
    return afterFiltered.sort((a, b) => (a.number || 0) - (b.number || 0));
  } catch (err: any) {
    console.warn("[Supabase] Failed to fetch chapters:", err.message);
    return filtered;
  }
}

export async function fetchTopics(chapterId?: string, options?: { forceRefresh?: boolean }): Promise<Topic[]> {
  await openLocalDatabase();
  const admin = await isAdminUser();

  if (options?.forceRefresh && isSupabaseConfigured() && admin) {
    await syncCurriculumMetadataOnly({ force: true }).catch(() => {});
    const local = await idbGetAll<Topic>(STORES.TOPICS);
    const filtered = chapterId ? local.filter(t => t.chapterId === chapterId) : local;
    return filtered.sort((a, b) => (a.number || 0) - (b.number || 0));
  }

  const localTopics = await idbGetAll<Topic>(STORES.TOPICS);
  const filtered = chapterId ? localTopics.filter(t => t.chapterId === chapterId) : localTopics;
  if (filtered.length > 0) {
    if (isSupabaseConfigured() && admin) {
      syncCurriculumMetadataOnly().catch(() => {});
    }
    return filtered.sort((a, b) => (a.number || 0) - (b.number || 0));
  }

  if (!isSupabaseConfigured() || !admin) return filtered;

  try {
    await syncCurriculumMetadataOnly();
    const afterSync = await idbGetAll<Topic>(STORES.TOPICS);
    const afterFiltered = chapterId ? afterSync.filter(t => t.chapterId === chapterId) : afterSync;
    return afterFiltered.sort((a, b) => (a.number || 0) - (b.number || 0));
  } catch (err: any) {
    console.warn("[Supabase] Failed to fetch topics:", err.message);
    return filtered;
  }
}

export async function fetchSubTopicsFromSupabase(topicId?: string): Promise<SubTopic[]> {
  await openLocalDatabase();
  const { getLocalSubTopics, saveLocalSubTopics } = await import("../localDatabaseEngine");

  if (!isSupabaseConfigured()) {
    return getLocalSubTopics(topicId).catch(() => []);
  }

  try {
    let query = supabase
      .from("subtopics")
      .select("id, topic_id, chapter_id, subject_id, name, hindi_name, order_index, is_premium")
      .order("order_index", { ascending: true });
    if (topicId) {
      query = query.eq("topic_id", topicId);
    }

    const { data, error } = await (typeof (query as any).range === "function" ? (query as any).range(0, 9999) : query);
    if (error) throw error;

    const mapped: SubTopic[] = Array.isArray(data)
      ? data.map((st: any) => mapServerSubTopicRow(st, 0))
      : [];

    if (mapped.length > 0) {
      await saveLocalSubTopics(mapped).catch(() => {});
    }
    return mapped;
  } catch (err: any) {
    console.warn("[Supabase] Failed to fetch sub-topics:", err?.message || err);
    return getLocalSubTopics(topicId).catch(() => []);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// QUESTION BANK (CANONICAL MCQS)
// ─────────────────────────────────────────────────────────────────────────────


export function fetchQuestionsByTopic(
  topicId: string,
  options?: { bypassLocalCache?: boolean }
): Promise<Question[]> {
  if (!topicId) return Promise.resolve([]);
  const bypassLocalCache = options?.bypassLocalCache === true;

  // Check in-flight deduplicator (only for standard cache-first calls)
  if (!bypassLocalCache) {
    const existingInFlight = inFlightTopicFetches.get(topicId);
    if (existingInFlight) {
      return existingInFlight;
    }
  }

  const fetchPromise = (async () => {
    const { getLocalMCQsByTopic, idbPutBatch, idbDeleteBatch } = await import("../localDatabaseEngine");
    const local = bypassLocalCache ? [] : await getLocalMCQsByTopic(topicId);
    if (local.length > 0) {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        void (async () => {
          try {
            const { isR2CurriculumEnabled, fetchR2ManifestCached, fetchR2TopicQuestions } =
              await import("../r2CurriculumLoader");
            if (!isR2CurriculumEnabled()) return;
            const { getCachedTopicR2Hash, setCachedTopicR2Hash, saveQuestionsToCache, invalidateTopicCache } =
              await import("../questionBankCache");
            const manifest = await fetchR2ManifestCached().catch(() => null);
            if (!manifest?.topicHashes) return;
            const remoteHash = manifest.topicHashes[topicId];
            const localHash = await getCachedTopicR2Hash(topicId);
            if (remoteHash && localHash === remoteHash) return;
            if (!remoteHash && localHash) {
              const staleIds = local.map((q) => q.id).filter(Boolean);
              if (staleIds.length > 0) await idbDeleteBatch(STORES.MCQS, staleIds).catch(() => {});
              await invalidateTopicCache(topicId).catch(() => {});
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("disha2020_topic_cache_updated", { detail: { topicId, count: 0 } }));
              }
              return;
            }
            if (!remoteHash) return;
            const r2Rows = await fetchR2TopicQuestions(topicId).catch(() => null);
            if (Array.isArray(r2Rows)) {
              const normalized: Question[] = r2Rows.map((q: any) => mapSupabaseQuestionRow(q));
              const freshIds = new Set(normalized.map((q) => q.id));
              const deletedIds = local.filter((q) => !freshIds.has(q.id)).map((q) => q.id);
              if (deletedIds.length > 0) {
                await idbDeleteBatch(STORES.MCQS, deletedIds).catch(() => {});
              }
              if (normalized.length > 0) {
                await idbPutBatch(STORES.MCQS, normalized).catch(() => {});
              }
              await saveQuestionsToCache(normalized, { topicId, source: "sync", replace: true }).catch(() => {});
              await setCachedTopicR2Hash(topicId, remoteHash).catch(() => {});
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("disha2020_topic_cache_updated", { detail: { topicId, count: normalized.length } }));
              }
            }
          } catch {}
        })();
      }
      return local;
    }

    if (!bypassLocalCache && isNegativeCacheFresh(emptyTopicCache, EMPTY_TOPIC_CACHE_PREFIX, topicId)) {
      return [];
    }

    // Try Cloudflare R2 CDN ($0 Supabase egress) first for non-admin learners.
    // Admins continue reading Supabase directly so edits appear immediately.
    try {
      const { isUserAdmin, loadUserProfile } = await import("../userProfileStorage");
      const isAdminViewer = isUserAdmin(loadUserProfile());
      if (!isAdminViewer) {
        const { isR2CurriculumEnabled, fetchR2ManifestCached, fetchR2TopicQuestions } = await import("../r2CurriculumLoader");
        if (isR2CurriculumEnabled()) {
          const manifest = await fetchR2ManifestCached().catch(() => null);
          const remoteHash = manifest?.topicHashes?.[topicId];
          const r2Rows = await fetchR2TopicQuestions(topicId).catch(() => null);
          if (Array.isArray(r2Rows) && r2Rows.length > 0) {
            const normalized: Question[] = r2Rows.map((q: any) => mapSupabaseQuestionRow(q));
            await idbPutBatch(STORES.MCQS, normalized).catch(() => {});
            try {
              const { saveQuestionsToCache, setCachedTopicR2Hash } = await import("../questionBankCache");
              saveQuestionsToCache(normalized, { topicId, source: "sync", replace: true }).catch(() => {});
              if (remoteHash) setCachedTopicR2Hash(topicId, remoteHash).catch(() => {});
            } catch {}
            return normalized;
          }
        }
      }
    } catch {}

    if (!isSupabaseConfigured()) return local;

    try {
      // High-performance selective projection with deterministic ordering on (topic_id, id)
      const run = (cols: string) => {
        const baseQuery = supabase
          .from("questions")
          .select(cols)
          .eq("topic_id", topicId)
          .is("deleted_at", null)
          .order("id", { ascending: true });
        return typeof baseQuery.range === "function" ? baseQuery.range(0, 9999) : baseQuery;
      };

      let { data, error } = await run(getQuestionSelectCols());
      if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
        markStructuredColumnsUnavailable();
        ({ data, error } = await run(CORE_QUESTION_SELECT));
      }

      if (error) throw error;
      if (data && data.length > 0) {
        const normalized: Question[] = (data as any[]).map((q) => mapSupabaseQuestionRow(q));

        await idbPutBatch(STORES.MCQS, normalized).catch(() => {});

        // Also update localforage topic bundle
        try {
          const { saveQuestionsToCache } = await import("../questionBankCache");
          saveQuestionsToCache(normalized, { topicId, source: "sync", replace: true }).catch(() => {});
        } catch {}

        return normalized;
      }
      // Cache empty result so empty custom-topic-* IDs don't hammer Supabase
      markNegativeCache(emptyTopicCache, EMPTY_TOPIC_CACHE_PREFIX, topicId);
    } catch (err: any) {
      console.warn("[Supabase] Failed to fetch questions:", err.message);
    }

    return local;
  })().finally(() => {
    if (!bypassLocalCache) {
      inFlightTopicFetches.delete(topicId);
    }
  });

  if (!bypassLocalCache) {
    inFlightTopicFetches.set(topicId, fetchPromise);
  }
  return fetchPromise;
}

export function fetchQuestionsBySubTopic(
  subtopicId: string,
  options?: { bypassLocalCache?: boolean }
): Promise<Question[]> {
  if (!subtopicId) return Promise.resolve([]);
  const bypassLocalCache = options?.bypassLocalCache === true;

  if (!bypassLocalCache) {
    const existingInFlight = inFlightSubTopicFetches.get(subtopicId);
    if (existingInFlight) {
      return existingInFlight;
    }
  }

  const fetchPromise = (async () => {
    const { getLocalMCQsBySubTopic, idbPutBatch } = await import("../localDatabaseEngine");
    const local = bypassLocalCache ? [] : await getLocalMCQsBySubTopic(subtopicId);
    if (local.length > 0) return local;

    if (!bypassLocalCache && isNegativeCacheFresh(emptySubTopicCache, EMPTY_SUBTOPIC_CACHE_PREFIX, subtopicId)) {
      return [];
    }

    // Try Cloudflare R2 CDN ($0 Supabase egress) first for non-admin learners.
    try {
      const { isUserAdmin, loadUserProfile } = await import("../userProfileStorage");
      const isAdminViewer = isUserAdmin(loadUserProfile());
      if (!isAdminViewer) {
        const { isR2CurriculumEnabled, fetchR2QuestionsBySubTopic } = await import("../r2CurriculumLoader");
        if (isR2CurriculumEnabled()) {
          const r2Rows = await fetchR2QuestionsBySubTopic(subtopicId).catch(() => null);
          if (Array.isArray(r2Rows) && r2Rows.length > 0) {
            const normalized: Question[] = r2Rows.map((q: any) =>
              mapSupabaseQuestionRow(q, { subtopicId: q.subtopic_id || subtopicId })
            );
            await idbPutBatch(STORES.MCQS, normalized).catch(() => {});
            return normalized;
          }
        }
      }
    } catch {}

    if (!isSupabaseConfigured()) return local;

    try {
      const run = (cols: string) => {
        const baseQuery = supabase
          .from("questions")
          .select(cols)
          .eq("subtopic_id", subtopicId)
          .is("deleted_at", null)
          .order("id", { ascending: true });
        return typeof baseQuery.range === "function" ? baseQuery.range(0, 9999) : baseQuery;
      };

      let { data, error } = await run(getQuestionSelectCols());
      if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
        markStructuredColumnsUnavailable();
        ({ data, error } = await run(CORE_QUESTION_SELECT));
      }

      if (error) throw error;
      if (data && data.length > 0) {
        const normalized: Question[] = (data as any[]).map((q) =>
          mapSupabaseQuestionRow(q, { subtopicId: q.subtopic_id || subtopicId })
        );

        await idbPutBatch(STORES.MCQS, normalized).catch(() => {});

        return normalized;
      }
      markNegativeCache(emptySubTopicCache, EMPTY_SUBTOPIC_CACHE_PREFIX, subtopicId);
    } catch (err: any) {
      console.warn("[Supabase] Failed to fetch sub-topic questions:", err?.message || err);
    }

    return local;
  })().finally(() => {
    if (!bypassLocalCache) {
      inFlightSubTopicFetches.delete(subtopicId);
    }
  });

  if (!bypassLocalCache) {
    inFlightSubTopicFetches.set(subtopicId, fetchPromise);
  }
  return fetchPromise;
}

export function fetchQuestionsByChapter(chapterId: string): Promise<Question[]> {
  if (!chapterId) return Promise.resolve([]);

  // Check in-flight deduplicator
  const existingInFlight = inFlightChapterFetches.get(chapterId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async () => {
    const { getLocalMCQsByChapter, idbPutBatch } = await import("../localDatabaseEngine");
    const local = await getLocalMCQsByChapter(chapterId);
    if (local.length > 0) return local;

    if (!isSupabaseConfigured()) return local;

    try {
      // Single round-trip indexed query on (chapter_id, id) - eliminates N+1 topic query loop
      const run = (cols: string) => {
        const baseQuery = supabase
          .from("questions")
          .select(cols)
          .eq("chapter_id", chapterId)
          .is("deleted_at", null)
          .order("id", { ascending: true });
        return typeof baseQuery.range === "function" ? baseQuery.range(0, 9999) : baseQuery;
      };

      let { data, error } = await run(getQuestionSelectCols());
      if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
        markStructuredColumnsUnavailable();
        ({ data, error } = await run(CORE_QUESTION_SELECT));
      }

      if (error) throw error;
      if (data && data.length > 0) {
        const normalized: Question[] = (data as any[]).map((q) => mapSupabaseQuestionRow(q));

        await idbPutBatch(STORES.MCQS, normalized).catch(() => {});
        return normalized;
      }
    } catch (err: any) {
      console.warn("[Supabase] Failed to fetch chapter questions:", err.message);
    }

    return local;
  })().finally(() => {
    inFlightChapterFetches.delete(chapterId);
  });

  inFlightChapterFetches.set(chapterId, fetchPromise);
  return fetchPromise;
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN OPERATIONS (WRITE / MUTATIONS)
// ─────────────────────────────────────────────────────────────────────────────

