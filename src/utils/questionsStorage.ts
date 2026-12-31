import { Chapter, Question, Subject, SubTopic, Topic, UserQuestionsStore } from "../types";
import { CHAPTERS_DATA } from "../data/questions";
import { recordLocalChange } from "./syncStorage";
import { 
  sanitizeUserQuestionsStore, 
  isTestOrMockSubject, 
  isTestOrMockChapter, 
  isTestOrMockTopic, 
  isTestOrMockQuestion, 
  isTestOrMockId 
} from "./cleanSlate";
import { 
  getCachedQuestionBundle, 
  saveCachedQuestionBundle, 
  saveCachedCurriculum, 
  getCachedCurriculum 
} from "./indexedDbCache";
import { safeGetLocalStorageItem, safeSetLocalStorageItem } from "./safeStorage";
import { resolveCanonicalForeignKeys } from "./dataIntegrityEngine";
import {
  getSubjectDisplayName,
  getSubjectSecondaryName,
  getChapterDisplayName,
  getChapterSecondaryTitle,
  getTopicDisplayName,
  getTopicSecondaryTitle,
  getSubTopicDisplayName,
  getSubTopicSecondaryTitle,
} from "./curriculumUtils";

export {
  getSubjectDisplayName,
  getSubjectSecondaryName,
  getChapterDisplayName,
  getChapterSecondaryTitle,
  getTopicDisplayName,
  getTopicSecondaryTitle,
  getSubTopicDisplayName,
  getSubTopicSecondaryTitle,
};

const USER_QUESTIONS_KEY = "economic_survey_user_questions_v2";

export const DEFAULT_SUBJECTS: Subject[] = [];

export const CURRENT_AFFAIRS_SUBJECT: Subject = {
  id: "sub_current_affairs",
  slug: "current-affairs",
  name: "Current Affairs",
  hindiName: "करेंट अफेयर्स",
  description: "दैनिक करेंट अफेयर्स, समसामयिकी, प्रमुख योजनाएँ व अभ्यास प्रश्न",
  icon: "newspaper",
  color: "#D97706",
  order: 99,
  isUserAdded: false,
};

// Base display count for chapters as defined in syllabus (Emptied for clean slate)
export const BASE_CHAPTER_COUNTS: Record<string, number> = {};

export const BASE_TOTAL_QUESTIONS = 0;

let isMemoryStoreHydrated = false;
let isIdbHydrationPending = false;
let hasAttemptedIdbHydration = false;
let storeSaveGeneration = 0;

let inMemoryQuestionsStore: UserQuestionsStore = {
  customSubjects: [],
  editedSubjects: {},
  deletedSubjectIds: [],
  customQuestions: [],
  editedQuestions: {},
  deletedQuestionIds: [],
  customChapters: [],
  customTopics: [],
  customSubTopics: [],
  editedSubTopics: {},
  deletedSubTopicIds: [],
  cloudCacheQuestions: [],
  syncedTopicIds: [],
  recycleBinQuestions: [],
  archivedQuestions: [],
  archivedQuestionIds: [],
};

export function dispatchStoreUpdated(detail: any): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha2020_store_updated", { detail }));
    window.dispatchEvent(new CustomEvent("quizpro_store_updated", { detail }));
  }
}

const REMOTE_SNAPSHOT_URL = "https://app.dishapyq.online/api/snapshots/v1/content.json";
const REMOTE_SNAPSHOT_ETAG_KEY = "disha_remote_snapshot_etag_v1";
const REMOTE_SNAPSHOT_CHECK_KEY = "disha_remote_snapshot_checked_at_v1";
const REMOTE_SNAPSHOT_COOLDOWN_MS = 12 * 60 * 60 * 1000;

function buildLiveSubtopicByIdMap(
  questions: Question[] | undefined,
  deletedSubTopicSet: Set<string>
): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(questions)) return map;
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (q && q.id && q.subtopicId && !deletedSubTopicSet.has(q.subtopicId)) {
      map.set(q.id, q.subtopicId);
    }
  }
  return map;
}

function applyLiveSubtopicPreservation(
  questions: Question[],
  liveSubtopicById: Map<string, string>,
  deletedSubTopicSet: Set<string>
): Question[] {
  return questions.map((q) => {
    if (!q) return q;
    const rawSubtopicId = q.subtopicId ?? (q as any).subtopic_id;
    const validRaw =
      rawSubtopicId && !deletedSubTopicSet.has(rawSubtopicId) ? rawSubtopicId : undefined;
    const resolvedSubtopicId = validRaw || (q.id ? liveSubtopicById.get(q.id) : undefined);
    if (resolvedSubtopicId) {
      return q.subtopicId === resolvedSubtopicId ? q : { ...q, subtopicId: resolvedSubtopicId };
    }
    if ("subtopicId" in q || "subtopic_id" in (q as any)) {
      const copy: any = { ...q };
      delete copy.subtopicId;
      delete copy.subtopic_id;
      return copy as Question;
    }
    return q;
  });
}

function computeSnapshotStoreUpdate(
  snap: any,
  current: UserQuestionsStore,
  mergeExistingQuestions: boolean = false,
  minMcqsCount: number = 1000
): UserQuestionsStore | null {
  if (!snap || !Array.isArray(snap.mcqs) || snap.mcqs.length < minMcqsCount) return null;

  const deletedSet = new Set(current.deletedQuestionIds || []);
  const deletedSubTopicSet = new Set(current.deletedSubTopicIds || []);
  const unwrappedMcqs = snap.mcqs
    .map((raw: any) => {
      const d = raw && raw.data && typeof raw.data === "object" ? raw.data : raw;
      const qId = (raw && raw.id) || (d && d.id);
      if (!d || !qId) return null;
      const rawSubtopicId = d.subtopicId ?? d.subtopic_id;
      const normalized: any = {
        ...d,
        id: qId,
        text: d.text || d.question || "",
        options: Array.isArray(d.options) ? d.options : [],
        correctIndex:
          typeof d.correctIndex === "number"
            ? d.correctIndex
            : parseInt(d.correctIndex, 10) || 0,
        explanation: d.explanation || "",
        topicId: d.topicId || d.topic || "",
        chapterId: d.chapterId || "",
        subjectId: d.subjectId || "",
      };
      if (rawSubtopicId && !deletedSubTopicSet.has(rawSubtopicId)) {
        normalized.subtopicId = rawSubtopicId;
      } else {
        delete normalized.subtopicId;
        delete normalized.subtopic_id;
      }
      return normalized;
    })
    .filter((q: any) => q && q.id && !deletedSet.has(q.id));

  const liveSubtopicById = buildLiveSubtopicByIdMap(current.cloudCacheQuestions, deletedSubTopicSet);

  let mergedPool = unwrappedMcqs;
  if (mergeExistingQuestions && Array.isArray(current.cloudCacheQuestions) && current.cloudCacheQuestions.length > 0) {
    const cloudById = new Map(
      current.cloudCacheQuestions
        .filter((q) => q && q.id && !deletedSet.has(q.id))
        .map((q) => [q.id, q])
    );
    const snapIds = new Set<string>();
    // Prefer live Supabase/local edited question (and live subtopicId) over older snapshot copy on ID match
    const mergedFromSnap = unwrappedMcqs.map((q: any) => {
      snapIds.add(q.id);
      const live = cloudById.get(q.id);
      if (!live) return q;
      const liveSub =
        live.subtopicId && !deletedSubTopicSet.has(live.subtopicId) ? live.subtopicId : undefined;
      const snapSub =
        q.subtopicId && !deletedSubTopicSet.has(q.subtopicId) ? q.subtopicId : undefined;
      const preservedSubtopicId = liveSub || snapSub;
      if (preservedSubtopicId) {
        return live.subtopicId === preservedSubtopicId
          ? live
          : { ...live, subtopicId: preservedSubtopicId };
      }
      if ("subtopicId" in live) {
        const copy: Question = { ...live };
        delete copy.subtopicId;
        return copy;
      }
      return live;
    });
    const extraFromCloud = applyLiveSubtopicPreservation(
      Array.from(cloudById.values()).filter((q) => !snapIds.has(q.id)),
      liveSubtopicById,
      deletedSubTopicSet
    );
    mergedPool = [...mergedFromSnap, ...extraFromCloud];
  } else {
    mergedPool = applyLiveSubtopicPreservation(unwrappedMcqs, liveSubtopicById, deletedSubTopicSet);
  }

  const { reconciledQuestions } = resolveCanonicalForeignKeys(
    mergedPool,
    snap.subjects || current.customSubjects,
    snap.chapters || current.customChapters,
    snap.topics || current.customTopics
  );

  const rawSnapSubTopics: SubTopic[] | null = Array.isArray(snap.subtopics)
    ? snap.subtopics
    : Array.isArray(snap.subTopics)
    ? snap.subTopics
    : null;
  const currentSubTopics = Array.isArray(current.customSubTopics) ? current.customSubTopics : [];
  const nextSubTopics =
    rawSnapSubTopics && rawSnapSubTopics.length > 0
      ? [
          ...rawSnapSubTopics.filter((s) => s && s.id && !deletedSubTopicSet.has(s.id)),
          ...currentSubTopics.filter(
            (s) =>
              s &&
              s.id &&
              !deletedSubTopicSet.has(s.id) &&
              (s.isUserAdded || s.syncStatus === "pending") &&
              !rawSnapSubTopics.some((ss) => ss && ss.id === s.id)
          ),
        ]
      : currentSubTopics;

  return {
    ...current,
    customSubjects: snap.subjects || current.customSubjects,
    customChapters: snap.chapters || current.customChapters,
    customTopics: snap.topics || current.customTopics,
    customSubTopics: nextSubTopics,
    cloudCacheQuestions: reconciledQuestions,
  };
}

export function applySnapshotPayloadForTest(
  snap: any,
  current: UserQuestionsStore,
  mergeExistingQuestions: boolean = true
): UserQuestionsStore {
  return computeSnapshotStoreUpdate(snap, current, mergeExistingQuestions, 0) || current;
}

function applySnapshotPayload(
  snap: any,
  current: UserQuestionsStore,
  mergeExistingQuestions: boolean = false
): number {
  const nextStore = computeSnapshotStoreUpdate(snap, current, mergeExistingQuestions, 1000);
  if (!nextStore) return 0;
  inMemoryQuestionsStore = nextStore;
  isMemoryStoreHydrated = true;
  dispatchStoreUpdated(inMemoryQuestionsStore);
  return (nextStore.cloudCacheQuestions || []).length;
}

let isRemoteSnapshotSyncRunning = false;

/**
 * Background hybrid sync: pulls updated bulk question snapshots from Vercel CDN
 * using ETag / If-None-Match + 12h cooldown so native Play Store apps receive
 * bulk question updates without Play Store re-uploads or Supabase egress spikes.
 */
export async function syncRemoteVercelSnapshotIfUpdated(force: boolean = false): Promise<boolean> {
  if (isRemoteSnapshotSyncRunning) return false;
  if (typeof window === "undefined" || typeof fetch === "undefined") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  if (typeof process !== "undefined" && process.env?.NODE_ENV === "test") return false;

  try {
    const lastChecked = Number(safeGetLocalStorageItem(REMOTE_SNAPSHOT_CHECK_KEY) || "0");
    if (!force && lastChecked > 0 && Date.now() - lastChecked < REMOTE_SNAPSHOT_COOLDOWN_MS) {
      return false;
    }

    isRemoteSnapshotSyncRunning = true;
    const savedEtag = safeGetLocalStorageItem(REMOTE_SNAPSHOT_ETAG_KEY) || "";
    const headers: Record<string, string> = {};
    if (savedEtag && !force) {
      headers["If-None-Match"] = savedEtag;
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(new Error("Snapshot check timed out")), 8000) : null;
    const resp = await fetch(REMOTE_SNAPSHOT_URL, {
      headers,
      signal: controller ? controller.signal : undefined,
    });
    if (timeoutId) clearTimeout(timeoutId);

    safeSetLocalStorageItem(REMOTE_SNAPSHOT_CHECK_KEY, String(Date.now()));
    if (resp.status === 304 || !resp.ok) return false;

    const newEtag = resp.headers?.get?.("etag") || "";
    const snap = await resp.json();
    const count = applySnapshotPayload(snap, inMemoryQuestionsStore, true);
    if (count > 0 && newEtag) {
      safeSetLocalStorageItem(REMOTE_SNAPSHOT_ETAG_KEY, newEtag);
      return true;
    }
  } catch {
    // Non-blocking background sync; keep existing local/Supabase cache intact
  } finally {
    isRemoteSnapshotSyncRunning = false;
  }
  return false;
}

/**
 * Restores full curriculum and question bank from IndexedDB if localStorage was empty or exceeded 5MB quota.
 * Never silently reports restoration success when IndexedDB is empty or corrupted.
 */
export async function hydrateUserQuestionsStoreFromIndexedDB(): Promise<UserQuestionsStore & { __restoredFromIdb?: boolean; __restoredQuestionCount?: number }> {
  const hydrationStartGeneration = storeSaveGeneration;
  let restored = false;
  let restoredCount = 0;
  let localHydrationDirty = false;
  try {
    const cached = await getCachedCurriculum();
    if (storeSaveGeneration !== hydrationStartGeneration) {
      return Object.assign({}, inMemoryQuestionsStore, {
        __restoredFromIdb: restored,
        __restoredQuestionCount: restoredCount,
      });
    }
    if (
      cached &&
      typeof cached === "object" &&
      (Array.isArray(cached.subjects) || Array.isArray(cached.chapters) || Array.isArray(cached.topics) || Array.isArray(cached.subTopics) || Array.isArray(cached.questions)) &&
      ((cached.subjects?.length || 0) > 0 || (cached.chapters?.length || 0) > 0 || (cached.topics?.length || 0) > 0 || (cached.subTopics?.length || 0) > 0 || (cached.questions?.length || 0) > 0)
    ) {
      const current = inMemoryQuestionsStore;
      const deletedSet = new Set(current.deletedQuestionIds || []);
      const deletedSubTopicSet = new Set(current.deletedSubTopicIds || []);
      const nextSubs = Array.isArray(cached.subjects) && cached.subjects.length ? cached.subjects : (current.customSubjects || []);
      const nextChs = Array.isArray(cached.chapters) && cached.chapters.length ? cached.chapters : (current.customChapters || []);
      const nextTops = Array.isArray(cached.topics) && cached.topics.length ? cached.topics : (current.customTopics || []);
      const currentSubTopics = Array.isArray(current.customSubTopics) ? current.customSubTopics : [];
      const cachedSubTopics = Array.isArray(cached.subTopics) ? cached.subTopics : [];
      const pendingOrUserSubTopicsById = new Map<string, SubTopic>();
      currentSubTopics.forEach((s) => {
        if (s && s.id && (s.isUserAdded || s.syncStatus === "pending")) {
          pendingOrUserSubTopicsById.set(s.id, s);
        }
      });
      const cachedIds = new Set<string>();
      const nextSubTops = (
        cachedSubTopics.length > 0
          ? [
              ...cachedSubTopics.map((cs) => {
                if (cs && cs.id) {
                  cachedIds.add(cs.id);
                  if (pendingOrUserSubTopicsById.has(cs.id)) {
                    return pendingOrUserSubTopicsById.get(cs.id)!;
                  }
                }
                return cs;
              }),
              ...currentSubTopics.filter(
                (s) =>
                  s &&
                  s.id &&
                  (s.isUserAdded || s.syncStatus === "pending") &&
                  !cachedIds.has(s.id)
              ),
            ]
          : currentSubTopics
      ).filter((st) => st && st.id && !deletedSubTopicSet.has(st.id));

      const liveSubtopicById = buildLiveSubtopicByIdMap(current.cloudCacheQuestions, deletedSubTopicSet);

      const rawNextQs = (Array.isArray(cached.questions) && cached.questions.length > (current.cloudCacheQuestions?.length || 0))
        ? applyLiveSubtopicPreservation(cached.questions, liveSubtopicById, deletedSubTopicSet)
        : applyLiveSubtopicPreservation(current.cloudCacheQuestions || [], liveSubtopicById, deletedSubTopicSet);
      const rawNextCustomQs = (Array.isArray(cached.customQuestions) && cached.customQuestions.length > (current.customQuestions?.length || 0))
        ? cached.customQuestions
        : (current.customQuestions || []);

      const nextQs = rawNextQs.filter(q => q && q.id && !deletedSet.has(q.id));
      const nextCustomQs = rawNextCustomQs.filter(q => q && q.id && !deletedSet.has(q.id));

      const { reconciledQuestions } = resolveCanonicalForeignKeys(nextQs, nextSubs, nextChs, nextTops);

      if (storeSaveGeneration !== hydrationStartGeneration) {
        return Object.assign({}, inMemoryQuestionsStore, {
          __restoredFromIdb: restored,
          __restoredQuestionCount: restoredCount,
        });
      }
      inMemoryQuestionsStore = {
        ...current,
        customSubjects: nextSubs,
        customChapters: nextChs,
        customTopics: nextTops,
        customSubTopics: nextSubTops,
        cloudCacheQuestions: reconciledQuestions.filter(q => !deletedSet.has(q.id)),
        customQuestions: nextCustomQs,
      };
      isMemoryStoreHydrated = true;
      restored = reconciledQuestions.length > 0;
      restoredCount = reconciledQuestions.length;

      if (restored) {
        localHydrationDirty = true;
      }
    }

    // Check legacy disha2020-db-v5 snapshot database at most once if curriculum is incomplete (< 5000 questions)
    const legacyV5Empty = safeGetLocalStorageItem("disha_legacy_v5_empty_v1") === "1";
    if (restoredCount < 5000 && !legacyV5Empty) {
      try {
        const { getAllRecords, SNAPSHOT_STORES } = await import("../services/snapshot/indexedDbV5");
        const v5Mcqs = await getAllRecords(SNAPSHOT_STORES.MCQS);
        const v5Subs = await getAllRecords(SNAPSHOT_STORES.SUBJECTS);
        const v5Chs = await getAllRecords(SNAPSHOT_STORES.CHAPTERS);
        const v5Tops = await getAllRecords(SNAPSHOT_STORES.TOPICS);

        if (!Array.isArray(v5Mcqs) || v5Mcqs.length < 500) {
          safeSetLocalStorageItem("disha_legacy_v5_empty_v1", "1");
        } else if (Array.isArray(v5Mcqs) && v5Mcqs.length >= 500) {
          if (storeSaveGeneration !== hydrationStartGeneration) {
            return Object.assign({}, inMemoryQuestionsStore, {
              __restoredFromIdb: restored,
              __restoredQuestionCount: restoredCount,
            });
          }
          const current = inMemoryQuestionsStore;
          const deletedSet = new Set(current.deletedQuestionIds || []);
          const deletedSubTopicSet = new Set(current.deletedSubTopicIds || []);
          const liveSubtopicById = buildLiveSubtopicByIdMap(current.cloudCacheQuestions, deletedSubTopicSet);
          const normalizedV5Mcqs = v5Mcqs.map((raw: any) => {
            const d = (raw && raw.data && typeof raw.data === "object") ? raw.data : raw;
            const qId = (raw && raw.id) || (d && d.id);
            if (!d || !qId) return null;
            const rawSubtopicId = d.subtopicId ?? d.subtopic_id;
            return {
              ...d,
              id: qId,
              text: d.text || d.question || "",
              options: Array.isArray(d.options) ? d.options : [],
              correctIndex: typeof d.correctIndex === "number" ? d.correctIndex : (parseInt(d.correctIndex, 10) || 0),
              explanation: d.explanation || "",
              topicId: d.topicId || d.topic || "",
              chapterId: d.chapterId || "",
              subjectId: d.subjectId || "",
              ...(rawSubtopicId && !deletedSubTopicSet.has(rawSubtopicId) ? { subtopicId: rawSubtopicId } : {}),
            };
          }).filter((q: any) => q && q.id && !deletedSet.has(q.id));

          const preservedV5Mcqs = applyLiveSubtopicPreservation(
            normalizedV5Mcqs,
            liveSubtopicById,
            deletedSubTopicSet
          );

          const { reconciledQuestions } = resolveCanonicalForeignKeys(
            preservedV5Mcqs,
            v5Subs.length ? v5Subs : (current.customSubjects || []),
            v5Chs.length ? v5Chs : (current.customChapters || []),
            v5Tops.length ? v5Tops : (current.customTopics || [])
          );

          if (storeSaveGeneration !== hydrationStartGeneration) {
            return Object.assign({}, inMemoryQuestionsStore, {
              __restoredFromIdb: restored,
              __restoredQuestionCount: restoredCount,
            });
          }
          inMemoryQuestionsStore = {
            ...current,
            customSubjects: v5Subs.length ? v5Subs : current.customSubjects,
            customChapters: v5Chs.length ? v5Chs : current.customChapters,
            customTopics: v5Tops.length ? v5Tops : current.customTopics,
            cloudCacheQuestions: reconciledQuestions,
          };
          isMemoryStoreHydrated = true;
          restored = true;
          restoredCount = reconciledQuestions.length;

          localHydrationDirty = true;
        }
      } catch (v5Err) {
        console.warn("[QuestionsStorage] quizpro-db-v5 read notice:", v5Err);
      }
    }

    if (localHydrationDirty && storeSaveGeneration === hydrationStartGeneration) {
      dispatchStoreUpdated(inMemoryQuestionsStore);
    }

    // Hydrate curriculum hierarchy from Cloudflare R2 CDN (primary student source, zero Supabase reads).
    // Always check lightweight manifest.json so existing users with >=5000 cached questions
    // still receive newly published subjects, chapters, topics, subtopics, and updated counts.
    // NOTE: Do NOT abort R2 curriculum hydration on unrelated question storeSaveGeneration bumps;
    // always merge into the latest `inMemoryQuestionsStore`.
    try {
      const { fetchR2Curriculum, fetchR2Manifest, resolveR2CurriculumCounts } = await import("./r2CurriculumLoader");
      const r2Manifest = await fetchR2Manifest();
      const storedCurriculumHash = safeGetLocalStorageItem("disha2020_r2_curriculum_hash_v1");
      const manifestHashChanged = Boolean(
        r2Manifest?.curriculumHash && r2Manifest.curriculumHash !== storedCurriculumHash
      );
      if (manifestHashChanged) {
        import("./supabaseSync/curriculumCache")
          .then(({ clearEmptyTopicCache }) => clearEmptyTopicCache())
          .catch(() => {});
      }
      if (r2Manifest?.topicHashes) {
        import("./questionBankCache")
          .then(({ syncTopicCachesWithManifest }) => syncTopicCachesWithManifest(r2Manifest.topicHashes))
          .catch(() => {});
      }
      const manifestTopicCounts = r2Manifest?.topicCounts || {};
      const hasManifestCounts = Object.keys(manifestTopicCounts).length > 0;
      const currentChaptersForCheck = inMemoryQuestionsStore.customChapters || [];
      const currentTopicsForCheck = inMemoryQuestionsStore.customTopics || [];
      const currentSubTopicsForCheck = inMemoryQuestionsStore.customSubTopics || [];
      const hasMissingTopicCounts =
        hasManifestCounts &&
        currentTopicsForCheck.length > 0 &&
        currentTopicsForCheck.some(
          (t) =>
            t?.id &&
            typeof manifestTopicCounts[t.id] === "number" &&
            manifestTopicCounts[t.id] > 0 &&
            (!t.questionCount || t.questionCount <= 0)
        );
      const hasMissingSubTopicCounts =
        currentSubTopicsForCheck.length > 0 &&
        (currentSubTopicsForCheck.some((st) => st?.id && typeof st.questionCount !== "number") ||
          currentSubTopicsForCheck.every((st) => !st?.questionCount || st.questionCount <= 0));
      const needsCurriculumFetch =
        (inMemoryQuestionsStore.customSubjects?.length || 0) === 0 ||
        currentChaptersForCheck.length === 0 ||
        currentTopicsForCheck.length === 0 ||
        !r2Manifest?.curriculumHash ||
        manifestHashChanged ||
        hasMissingSubTopicCounts;

      const r2Raw = needsCurriculumFetch
        ? await fetchR2Curriculum(r2Manifest?.curriculumHash)
        : null;
      const r2 = r2Raw ? resolveR2CurriculumCounts(r2Raw, r2Manifest) : null;

      // Fast zero-request heal: if curriculumHash matched (no full refetch)
      // but local cache/sync wiped topic/chapter/subject questionCount to 0/undefined,
      // apply r2Manifest.topicCounts directly and persist so Coming Soon never flashes.
      if (!r2 && hasMissingTopicCounts) {
        const latest = inMemoryQuestionsStore;
        const patchedTopics = (latest.customTopics || []).map((t) => {
          const mc = t?.id ? manifestTopicCounts[t.id] : undefined;
          if (typeof mc === "number" && mc > 0 && (!t.questionCount || t.questionCount < mc)) {
            return { ...t, questionCount: mc };
          }
          return t;
        });
        const chSum = new Map<string, number>();
        const subSum = new Map<string, number>();
        const chToSub = new Map<string, string>();
        for (const c of latest.customChapters || []) {
          if (c?.id && c?.subjectId) chToSub.set(c.id, c.subjectId);
        }
        for (const t of patchedTopics) {
          const cnt = typeof t.questionCount === "number" ? t.questionCount : 0;
          if (cnt <= 0) continue;
          if (t.chapterId) chSum.set(t.chapterId, (chSum.get(t.chapterId) || 0) + cnt);
          const sid = t.subjectId || (t.chapterId ? chToSub.get(t.chapterId) : undefined);
          if (sid) subSum.set(sid, (subSum.get(sid) || 0) + cnt);
        }
        const patchedChapters = (latest.customChapters || []).map((c) => {
          const sum = chSum.get(c.id);
          return typeof sum === "number" && sum > 0 && (!c.questionCount || c.questionCount < sum)
            ? { ...c, questionCount: sum }
            : c;
        });
        const patchedSubjects = (latest.customSubjects || []).map((s) => {
          const sum = subSum.get(s.id);
          return typeof sum === "number" && sum > 0 && (!s.questionCount || s.questionCount < sum)
            ? { ...s, questionCount: sum }
            : s;
        });
        inMemoryQuestionsStore = {
          ...latest,
          customSubjects: patchedSubjects,
          customChapters: patchedChapters,
          customTopics: patchedTopics,
        };
        isMemoryStoreHydrated = true;
        const { saveCachedCurriculum } = await import("./indexedDbCache");
        await saveCachedCurriculum(
          patchedSubjects,
          patchedChapters,
          patchedTopics,
          undefined,
          undefined,
          inMemoryQuestionsStore.customSubTopics || []
        ).catch(() => {});
        dispatchStoreUpdated(inMemoryQuestionsStore);
      }

      if (r2 && Array.isArray(r2.subjects) && r2.subjects.length > 0) {
        const current = inMemoryQuestionsStore;
        const deletedSubTopSet = new Set(current.deletedSubTopicIds || []);
        const r2Subjects: Subject[] = (r2.subjects || []).map((s: any) => ({
          id: s.id,
          name: s.name,
          hindiName: s.hindi_name || s.name,
          description: s.description || "",
          icon: s.icon || "book",
          color: s.color || "#8B1E3F",
          order: s.order_index || 0,
          questionCount: typeof s.questionCount === "number" ? s.questionCount : undefined,
          isUserAdded: false,
          isPremium: s.is_premium === true,
        }));
        const r2Chapters: Chapter[] = (r2.chapters || []).map((c: any) => ({
          id: c.id,
          subjectId: c.subject_id,
          title: c.name,
          hindiTitle: c.hindi_name || c.name,
          number: c.order_index || 0,
          topics: [],
          questionCount: typeof c.questionCount === "number" ? c.questionCount : undefined,
          isUserAdded: false,
          isPremium: c.is_premium === true,
        }));
        const r2Topics: Topic[] = (r2.topics || []).map((t: any) => ({
          id: t.id,
          chapterId: t.chapter_id,
          subjectId: t.subject_id,
          title: t.name,
          hindiTitle: t.hindi_name || t.name,
          number: t.order_index || 0,
          questions: [],
          questionCount: typeof t.questionCount === "number" ? t.questionCount : undefined,
          isUserAdded: false,
          isPremium: t.is_premium === true,
        }));
        const r2SubTopics: SubTopic[] = (r2.subtopics || [])
          .filter((st: any) => st && st.id && !deletedSubTopSet.has(st.id))
          .map((st: any) => ({
            id: st.id,
            topicId: st.topic_id,
            chapterId: st.chapter_id,
            subjectId: st.subject_id,
            title: st.name,
            hindiTitle: st.hindi_name || st.name,
            number: st.order_index || 0,
            questions: [],
            questionCount: typeof st.questionCount === "number" ? st.questionCount : undefined,
            isUserAdded: false,
            syncStatus: "synced" as const,
            isPremium: st.is_premium === true,
          }));

        const mergeById = <T extends { id: string; isUserAdded?: boolean; syncStatus?: string }>(
          server: T[],
          local: T[] | undefined,
          deletedSet: Set<string>
        ): T[] => {
          const serverIds = new Set(server.map((s) => s.id));
          const userAdded = (local || []).filter(
            (item) =>
              item &&
              item.id &&
              !deletedSet.has(item.id) &&
              (item.isUserAdded || item.syncStatus === "pending") &&
              !serverIds.has(item.id)
          );
          return [...server, ...userAdded];
        };

        const mergedSubjects = mergeById(r2Subjects, current.customSubjects, new Set(current.deletedSubjectIds || []));
        const mergedChapters = mergeById(r2Chapters, current.customChapters, new Set(current.deletedChapterIds || []));
        const mergedTopics = mergeById(r2Topics, current.customTopics, new Set(current.deletedTopicIds || []));
        const mergedSubTopics = mergeById(r2SubTopics, current.customSubTopics, deletedSubTopSet);

        inMemoryQuestionsStore = {
          ...current,
          customSubjects: mergedSubjects,
          customChapters: mergedChapters,
          customTopics: mergedTopics,
          customSubTopics: mergedSubTopics,
        };
        isMemoryStoreHydrated = true;
        restored = true;
        restoredCount = Math.max(
          restoredCount,
          (inMemoryQuestionsStore.cloudCacheQuestions || []).length + inMemoryQuestionsStore.customQuestions.length
        );

        // Persist slim curriculum to localStorage & full tree to IndexedDB FIRST;
        // only record curriculumHash AFTER persistence completes so failed writes retry next boot.
        const { saveCachedCurriculum } = await import("./indexedDbCache");
        let persistedOk = false;
        try {
          await saveCachedCurriculum(
            mergedSubjects,
            mergedChapters,
            mergedTopics,
            undefined,
            undefined,
            mergedSubTopics
          );
          persistedOk = true;
        } catch {}
        if (persistedOk && r2Manifest?.curriculumHash) {
          try {
            safeSetLocalStorageItem("disha2020_r2_curriculum_hash_v1", r2Manifest.curriculumHash);
          } catch {}
        }

        dispatchStoreUpdated(inMemoryQuestionsStore);
      }
    } catch (r2Err) {
      console.warn("[QuestionsStorage] R2 curriculum hydration notice:", r2Err);
    }

    // Fallback: lightweight curriculum metadata ONLY from Supabase when R2/local cache
    // has no subjects, chapters, or topics. Allowed for BOTH admins and students (only
    // ~100KB metadata, NEVER pulls the 16k+ questions table) with a 5-min cooldown.
    if (
      (inMemoryQuestionsStore.customSubjects?.length || 0) === 0 ||
      (inMemoryQuestionsStore.customChapters?.length || 0) === 0 ||
      (inMemoryQuestionsStore.customTopics?.length || 0) === 0
    ) {
      try {
        const { isSupabaseConfigured } = await import("../lib/supabase");
        const lastFallbackTs = Number(safeGetLocalStorageItem("disha_sb_meta_fallback_ts_v1") || "0");
        const isFirstEmptyLoad = (inMemoryQuestionsStore.customSubjects?.length || 0) === 0;
        const cooldownPassed = !lastFallbackTs || Date.now() - lastFallbackTs > 5 * 60_000;
        if (isSupabaseConfigured() && (isFirstEmptyLoad || cooldownPassed)) {
          safeSetLocalStorageItem("disha_sb_meta_fallback_ts_v1", String(Date.now()));
          const { fetchCurriculumMetadataFromCacheOrCloud } = await import("./supabaseSyncService");
          const curriculumRes: any = await fetchCurriculumMetadataFromCacheOrCloud();
          const { subjects: sbSubjects, chapters: sbChapters, topics: sbTopics } = curriculumRes;
          const sbSubTopics: SubTopic[] = Array.isArray(curriculumRes?.subTopics) ? curriculumRes.subTopics : [];
          if (sbSubjects && sbSubjects.length > 0) {
            const latest = inMemoryQuestionsStore;
            const currentSubs = latest.customSubjects || [];
            const currentChaps = latest.customChapters || [];
            const currentTops = latest.customTopics || [];
            const currentSubTops = latest.customSubTopics || [];
            const deletedSubTopSet = new Set(latest.deletedSubTopicIds || []);

            const userSubs = currentSubs.filter(s => (s.isUserAdded || s.syncStatus === "pending") && !sbSubjects.some((sb: { id?: string }) => sb.id === s.id));
            const userChaps = currentChaps.filter(c => (c.isUserAdded || c.syncStatus === "pending") && !sbChapters.some((cb: { id?: string }) => cb.id === c.id));
            const userTops = currentTops.filter(t => (t.isUserAdded || t.syncStatus === "pending") && !sbTopics.some((tb: { id?: string }) => tb.id === t.id));
            const userSubTops = currentSubTops.filter(
              (st) =>
                st &&
                st.id &&
                !deletedSubTopSet.has(st.id) &&
                (st.isUserAdded || st.syncStatus === "pending") &&
                !sbSubTopics.some((sb) => sb && sb.id === st.id)
            );
            const mergedSubTopics =
              sbSubTopics.length > 0
                ? [...sbSubTopics.filter((st) => st && st.id && !deletedSubTopSet.has(st.id)), ...userSubTops]
                : currentSubTops.filter((st) => st && st.id && !deletedSubTopSet.has(st.id));

            const mergedSubs = [...sbSubjects, ...userSubs];
            const mergedChaps = [...sbChapters, ...userChaps];
            const mergedTops = [...sbTopics, ...userTops];

            inMemoryQuestionsStore = {
              ...latest,
              customSubjects: mergedSubs,
              customChapters: mergedChaps,
              customTopics: mergedTops,
              customSubTopics: mergedSubTopics,
            };
            isMemoryStoreHydrated = true;
            restored = true;
            restoredCount = (inMemoryQuestionsStore.cloudCacheQuestions || []).length + inMemoryQuestionsStore.customQuestions.length;
            const { saveCachedCurriculum } = await import("./indexedDbCache");
            await saveCachedCurriculum(mergedSubs, mergedChaps, mergedTops, undefined, undefined, mergedSubTopics).catch(() => {});
            dispatchStoreUpdated(inMemoryQuestionsStore);
          }
        }
      } catch (sbErr) {
        console.warn("[QuestionsStorage] Supabase hydration error:", sbErr);
      }
    }

    // Direct Snapshot v1 fallback ONLY if subjects are still empty after R2 + Supabase metadata
    if ((inMemoryQuestionsStore.customSubjects?.length || 0) === 0 && typeof window !== "undefined" && typeof fetch !== "undefined") {
      try {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(new Error("Snapshot fallback timed out")), 5000) : null;
        const snapResp = await fetch("/api/snapshots/v1/content.json", {
          signal: controller ? controller.signal : undefined,
        });
        if (timeoutId) clearTimeout(timeoutId);
        if (snapResp.ok) {
          if (storeSaveGeneration !== hydrationStartGeneration) {
            return Object.assign({}, inMemoryQuestionsStore, {
              __restoredFromIdb: restored,
              __restoredQuestionCount: restoredCount,
            });
          }
          const snap = await snapResp.json();
          const count = applySnapshotPayload(snap, inMemoryQuestionsStore, false);
          if (count > 0) {
            restored = true;
            restoredCount = count;
          }
        }
      } catch (fetchErr) {
        console.warn("[QuestionsStorage] Snapshot fetch notice:", fetchErr);
      }
    }

    // Trigger non-blocking Vercel CDN snapshot ETag check in background for Play Store & Web hybrid sync
    void syncRemoteVercelSnapshotIfUpdated(false);
  } catch (err) {
    console.warn("[QuestionsStorage] IndexedDB restoration failed or corrupted:", err);
  }
  return Object.assign({}, inMemoryQuestionsStore, {
    __restoredFromIdb: restored,
    __restoredQuestionCount: restoredCount,
  });
}

let lastR2RecheckAt = 0;

/**
 * Triggers a lightweight, cooldown-guarded R2 curriculum recheck (used on app resume,
 * reconnect, or manual Retry button in empty state). Safe for students (zero Postgres
 * reads unless R2 is completely unreachable and curriculum is still empty).
 */
export async function recheckR2CurriculumIfStale(options?: { force?: boolean }): Promise<boolean> {
  const force = options?.force === true;
  const now = Date.now();
  if (isIdbHydrationPending) return false;
  if (!force && lastR2RecheckAt > 0 && now - lastR2RecheckAt < 60_000) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;

  lastR2RecheckAt = now;
  isIdbHydrationPending = true;
  try {
    if (force) {
      const { clearR2CurriculumCache } = await import("./r2CurriculumLoader");
      clearR2CurriculumCache();
      const { clearEmptyTopicCache } = await import("./supabaseSync/curriculumCache");
      clearEmptyTopicCache();
    }
    const res = await hydrateUserQuestionsStoreFromIndexedDB();
    return Boolean((res.customSubjects?.length || 0) > 0);
  } catch {
    return false;
  } finally {
    isIdbHydrationPending = false;
  }
}

// Load user custom questions store from localStorage (with automatic IndexedDB fallback)
export function loadUserQuestionsStore(options?: { skipBackgroundHydration?: boolean }): UserQuestionsStore {
  const skipBg = options?.skipBackgroundHydration === true;
  if (isMemoryStoreHydrated) {
    const missingCurriculum =
      (inMemoryQuestionsStore.customSubjects?.length || 0) === 0 ||
      (inMemoryQuestionsStore.customChapters?.length || 0) === 0 ||
      (inMemoryQuestionsStore.customTopics?.length || 0) === 0;
    const missingQuestions = (inMemoryQuestionsStore.cloudCacheQuestions?.length || 0) === 0;
    const canRetryNow = !lastR2RecheckAt || Date.now() - lastR2RecheckAt > 30_000;
    if (!skipBg && (missingCurriculum || missingQuestions) && !isIdbHydrationPending && canRetryNow) {
      lastR2RecheckAt = Date.now();
      isIdbHydrationPending = true;
      hydrateUserQuestionsStoreFromIndexedDB().finally(() => {
        isIdbHydrationPending = false;
      });
    }
    return inMemoryQuestionsStore;
  }
  try {
    const raw = safeGetLocalStorageItem(USER_QUESTIONS_KEY);
    if (!raw) {
      isMemoryStoreHydrated = true;
      if (!skipBg && !isIdbHydrationPending) {
        isIdbHydrationPending = true;
        lastR2RecheckAt = Date.now();
        hydrateUserQuestionsStoreFromIndexedDB().finally(() => {
          isIdbHydrationPending = false;
        });
      }
      return inMemoryQuestionsStore;
    }
    const parsedRaw = JSON.parse(raw);
    const parsed = Array.isArray(parsedRaw) ? {} : (parsedRaw && typeof parsedRaw === "object" ? parsedRaw : {});
    const store = {
      customSubjects: Array.isArray(parsed.customSubjects) ? parsed.customSubjects : [],
      editedSubjects: parsed.editedSubjects && typeof parsed.editedSubjects === "object" ? parsed.editedSubjects : {},
      deletedSubjectIds: Array.isArray(parsed.deletedSubjectIds) ? parsed.deletedSubjectIds : [],
      customQuestions: Array.isArray(parsed.customQuestions) ? parsed.customQuestions : [],
      editedQuestions: parsed.editedQuestions && typeof parsed.editedQuestions === "object" ? parsed.editedQuestions : {},
      deletedQuestionIds: Array.isArray(parsed.deletedQuestionIds) ? parsed.deletedQuestionIds : [],
      customChapters: Array.isArray(parsed.customChapters) ? parsed.customChapters : [],
      editedChapters: parsed.editedChapters && typeof parsed.editedChapters === "object" ? parsed.editedChapters : {},
      deletedChapterIds: Array.isArray(parsed.deletedChapterIds) ? parsed.deletedChapterIds : [],
      customTopics: Array.isArray(parsed.customTopics) ? parsed.customTopics : [],
      editedTopics: parsed.editedTopics && typeof parsed.editedTopics === "object" ? parsed.editedTopics : {},
      deletedTopicIds: Array.isArray(parsed.deletedTopicIds) ? parsed.deletedTopicIds : [],
      customSubTopics: Array.isArray(parsed.customSubTopics) ? parsed.customSubTopics : [],
      editedSubTopics: parsed.editedSubTopics && typeof parsed.editedSubTopics === "object" ? parsed.editedSubTopics : {},
      deletedSubTopicIds: Array.isArray(parsed.deletedSubTopicIds) ? parsed.deletedSubTopicIds : [],
      cloudCacheQuestions: Array.isArray(parsed.cloudCacheQuestions) ? parsed.cloudCacheQuestions : [],
      syncedTopicIds: Array.isArray(parsed.syncedTopicIds) ? parsed.syncedTopicIds : [],
      syncedTopicVersions: parsed.syncedTopicVersions && typeof parsed.syncedTopicVersions === "object" ? parsed.syncedTopicVersions : {},
      recycleBinQuestions: Array.isArray(parsed.recycleBinQuestions) ? parsed.recycleBinQuestions : [],
      archivedQuestions: Array.isArray(parsed.archivedQuestions) ? parsed.archivedQuestions : [],
      archivedQuestionIds: Array.isArray(parsed.archivedQuestionIds) ? parsed.archivedQuestionIds : [],
    };

    const { sanitized, changed } = sanitizeUserQuestionsStore(store);
    const effective = changed ? sanitized : store;

    inMemoryQuestionsStore = effective;
    isMemoryStoreHydrated = true;

    if (!skipBg && !isIdbHydrationPending && !hasAttemptedIdbHydration) {
      isIdbHydrationPending = true;
      hasAttemptedIdbHydration = true;
      lastR2RecheckAt = Date.now();
      hydrateUserQuestionsStoreFromIndexedDB().finally(() => {
        isIdbHydrationPending = false;
      });
    }

    return effective;
  } catch (e) {
    console.error("Failed to load user questions store", e);
    return {
      ...inMemoryQuestionsStore
    };
  }
}

const combinedSubjectsCache = new WeakMap<
  UserQuestionsStore,
  {
    customRef: unknown;
    deletedRef: unknown;
    editedRef: unknown;
    result: Subject[];
  }
>();

// Get combined subjects list
export function getCombinedSubjects(store: UserQuestionsStore = loadUserQuestionsStore()): Subject[] {
  try {
    const safeStore: Partial<UserQuestionsStore> = store || {};
    const deletedList = safeStore.deletedSubjectIds || [];
    const editedMap = safeStore.editedSubjects || {};
    const customList = Array.isArray(safeStore.customSubjects) ? safeStore.customSubjects : [];

    if (store && typeof store === "object") {
      const cached = combinedSubjectsCache.get(store);
      if (
        cached &&
        cached.customRef === customList &&
        cached.deletedRef === deletedList &&
        cached.editedRef === editedMap
      ) {
        return cached.result;
      }
    }

    const deletedSet = new Set(deletedList);

    const baseUpdated = (DEFAULT_SUBJECTS || [])
      .filter((s) => s && s.id && !deletedSet.has(s.id))
      .map((s) => (editedMap[s.id] ? { ...s, ...editedMap[s.id] } : s));

    const customUpdated = customList
      .filter((s) => s && s.id && !deletedSet.has(s.id) && !isTestOrMockSubject(s))
      .map((s) => (editedMap[s.id] ? { ...s, ...editedMap[s.id] } : s));

    const combined = [...baseUpdated, ...customUpdated].filter(s => s && !isTestOrMockSubject(s));

    const hasCurrentAffairs = combined.some(
      (s) =>
        s.id === CURRENT_AFFAIRS_SUBJECT.id ||
        (s.slug || "").toLowerCase() === "current-affairs" ||
        (s.name || "").trim().toLowerCase() === "current affairs"
    );
    if (!hasCurrentAffairs && !deletedSet.has(CURRENT_AFFAIRS_SUBJECT.id)) {
      combined.push(
        editedMap[CURRENT_AFFAIRS_SUBJECT.id]
          ? { ...CURRENT_AFFAIRS_SUBJECT, ...editedMap[CURRENT_AFFAIRS_SUBJECT.id] }
          : CURRENT_AFFAIRS_SUBJECT
      );
    }

    combined.sort((a, b) => {
      const orderA = typeof a.order === "number" && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER;
      const orderB = typeof b.order === "number" && Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER;
      return orderA - orderB;
    });

    if (store && typeof store === "object") {
      combinedSubjectsCache.set(store, {
        customRef: customList,
        deletedRef: deletedList,
        editedRef: editedMap,
        result: combined,
      });
    }

    return combined;
  } catch (err) {
    console.error("[getCombinedSubjects] Fallback triggered due to error:", err);
    return [];
  }
}

// Helper to add subject
export function addSubject(store: UserQuestionsStore, subject: Subject): UserQuestionsStore {
  const current = store.customSubjects || [];
  const cleanDeleted = (store.deletedSubjectIds || []).filter(id => id !== subject.id);
  const remaining = current.filter(s => s.id !== subject.id);
  const updatedSubject: Subject = {
    ...subject,
    isUserAdded: true,
  };
  const updatedStore: UserQuestionsStore = {
    ...store,
    customSubjects: [...remaining, updatedSubject],
    deletedSubjectIds: cleanDeleted,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to edit subject
export function editSubject(store: UserQuestionsStore, subject: Subject): UserQuestionsStore {
  const normName = (subject.name || "").trim();
  const normHindi = (subject.hindiName || "").trim();
  const harmonizedSubject: Subject = {
    ...subject,
    name: normName || normHindi || "Untitled Subject",
    hindiName: normHindi || normName || "Untitled Subject",
  };

  const newEdited = { ...(store.editedSubjects || {}) };
  newEdited[subject.id] = harmonizedSubject;

  // Directly update customSubjects array so local state is immediately consistent
  let found = false;
  const nextCustomSubjects = (store.customSubjects || []).map((s) => {
    if (s.id === subject.id) {
      found = true;
      return { ...s, ...harmonizedSubject };
    }
    return s;
  });
  if (!found) {
    nextCustomSubjects.push(harmonizedSubject);
  }

  const updatedStore: UserQuestionsStore = {
    ...store,
    customSubjects: nextCustomSubjects,
    editedSubjects: newEdited,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to delete subject
export function deleteSubject(store: UserQuestionsStore, subjectId: string): UserQuestionsStore {
  const newDeleted = new Set(store.deletedSubjectIds || []);
  newDeleted.add(subjectId);

  const remainingSubjects = (store.customSubjects || []).filter(s => s.id !== subjectId);
  const chaptersToDelete = (store.customChapters || []).filter(c => c.subjectId === subjectId);
  const chapterIdsToDelete = new Set(chaptersToDelete.map(c => c.id));
  const remainingChapters = (store.customChapters || []).filter(c => c.subjectId !== subjectId);
  const topicsToDelete = (store.customTopics || []).filter(
    t => t.subjectId === subjectId || chapterIdsToDelete.has(t.chapterId)
  );
  const embeddedChapterTopicIds = chaptersToDelete.flatMap(c => (c.topics || []).map(t => t.id));
  const topicIdsToDelete = new Set([
    ...topicsToDelete.map(t => t.id),
    ...embeddedChapterTopicIds,
  ]);
  const remainingTopics = (store.customTopics || []).filter(
    t => t.subjectId !== subjectId && !chapterIdsToDelete.has(t.chapterId)
  );

  const subTopicsToDelete = (store.customSubTopics || []).filter(
    st => st.subjectId === subjectId || chapterIdsToDelete.has(st.chapterId) || topicIdsToDelete.has(st.topicId)
  );
  const remainingSubTopics = (store.customSubTopics || []).filter(
    st => st.subjectId !== subjectId && !chapterIdsToDelete.has(st.chapterId) && !topicIdsToDelete.has(st.topicId)
  );
  const newDeletedSubTopics = new Set(store.deletedSubTopicIds || []);
  const newEditedSubTopics = { ...(store.editedSubTopics || {}) };
  for (const st of subTopicsToDelete) {
    if (st?.id) {
      newDeletedSubTopics.add(st.id);
      delete newEditedSubTopics[st.id];
    }
  }

  const newEditedSubjects = { ...(store.editedSubjects || {}) };
  delete newEditedSubjects[subjectId];

  const newCustomQuestions = (store.customQuestions || []).filter(
    q => q.subjectId !== subjectId && !chapterIdsToDelete.has(q.chapterId || "")
  );
  const newCloudCacheQuestions = (store.cloudCacheQuestions || []).filter(
    q => q.subjectId !== subjectId && !chapterIdsToDelete.has(q.chapterId || "")
  );

  const updatedStore: UserQuestionsStore = {
    ...store,
    customSubjects: remainingSubjects,
    customChapters: remainingChapters,
    customTopics: remainingTopics,
    customSubTopics: remainingSubTopics,
    customQuestions: newCustomQuestions,
    cloudCacheQuestions: newCloudCacheQuestions,
    editedSubjects: newEditedSubjects,
    editedSubTopics: newEditedSubTopics,
    deletedSubjectIds: Array.from(newDeleted),
    deletedSubTopicIds: Array.from(newDeletedSubTopics),
  };

  // Sync to IndexedDB curriculum cache immediately
  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || [],
    undefined,
    undefined,
    updatedStore.customSubTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Save user custom questions store to localStorage + IndexedDB
export function saveUserQuestionsStore(
  store: UserQuestionsStore,
  options?: { changedQuestions?: Question[]; skipQuestionBankCacheMirror?: boolean }
): void {
  // CRITICAL: Always sanitize store to guarantee zero mock or test items
  const { sanitized } = sanitizeUserQuestionsStore(store);
  const cleanStore = sanitized;
  storeSaveGeneration += 1;
  inMemoryQuestionsStore = cleanStore;
  isMemoryStoreHydrated = true;

  // Always persist full curriculum + question bank in IndexedDB (no 5MB limit)
  saveCachedCurriculum(
    cleanStore.customSubjects || [],
    cleanStore.customChapters || [],
    cleanStore.customTopics || [],
    cleanStore.cloudCacheQuestions || [],
    cleanStore.customQuestions || [],
    cleanStore.customSubTopics || []
  ).catch(() => {});

  // Mirror only changed questions (when known) to localforage questionBankCache
  // to avoid rewriting hundreds of untouched topic bundles on every small import.
  if (!options?.skipQuestionBankCacheMirror) {
    const questionsToMirror = options?.changedQuestions
      ? options.changedQuestions
      : [...(cleanStore.customQuestions || []), ...(cleanStore.cloudCacheQuestions || [])];
    if (questionsToMirror.length > 0) {
      import("./questionBankCache").then(({ saveQuestionsToCache }) => {
        saveQuestionsToCache(questionsToMirror, { source: "user" }).catch(() => {});
      }).catch(() => {});
    }
  }

  try {
    dispatchStoreUpdated(cleanStore);
    // For localStorage: keep curriculum metadata lean and cap questions cache to avoid QuotaExceededError
    // IndexedDB above already persists the complete unconstrained set of questions
    const maxLocalQuestions = 150;
    const stripHeavyInlineAssets = (q: Question): Question => {
      const copy: any = { ...q };
      if (copy.imageUrl && typeof copy.imageUrl === "string" && copy.imageUrl.length > 25 * 1024) {
        delete copy.imageUrl;
      }
      if (copy.image && typeof copy.image === "object" && copy.image.dataUrl && copy.image.dataUrl.length > 25 * 1024) {
        copy.image = { ...copy.image, dataUrl: "" };
      }
      return copy as Question;
    };
    const leanCustomQuestions = (cleanStore.customQuestions || []).map(stripHeavyInlineAssets);
    const storeForLocalStorage = {
      ...cleanStore,
      customQuestions: leanCustomQuestions,
      cloudCacheQuestions: (cleanStore.cloudCacheQuestions || []).slice(0, maxLocalQuestions).map(stripHeavyInlineAssets),
    };

    safeSetLocalStorageItem(
      USER_QUESTIONS_KEY,
      JSON.stringify(storeForLocalStorage),
      () => JSON.stringify({
        ...cleanStore,
        customQuestions: leanCustomQuestions.slice(0, maxLocalQuestions),
        cloudCacheQuestions: [],
      })
    );
    recordLocalChange();
  } catch (e) {
    console.warn("[QuestionsStorage] Notice while persisting questions store:", e);
  }
}

/**
 * Merges questions into the in-memory questions store and returns updated store.
 * Compares updatedAt timestamps so stale legacy records never overwrite newer moved records.
 */
export function mergeQuestionsIntoStore(questionsToAdd: Question[]): UserQuestionsStore {
  const currentStore = loadUserQuestionsStore();
  const existingMap = new Map<string, Question>();
  (currentStore.cloudCacheQuestions || []).forEach(q => {
    if (q && q.id) existingMap.set(q.id, q);
  });
  (currentStore.customQuestions || []).forEach(q => {
    if (q && q.id) existingMap.set(q.id, q);
  });

  questionsToAdd.forEach(q => {
    if (q && q.id) {
      const existing = existingMap.get(q.id);
      if (!existing) {
        const next: any = { ...q };
        if ('subtopicId' in q && !q.subtopicId) {
          delete next.subtopicId;
          delete next.subtopic_id;
        }
        existingMap.set(q.id, next);
      } else {
        const tExisting = new Date((existing as any).updatedAt || existing.createdAt || 0).getTime() || 0;
        const tIncoming = new Date((q as any).updatedAt || q.createdAt || 0).getTime() || 0;
        const incomingWins =
          tIncoming >= tExisting &&
          !(existing.syncStatus === "pending" && q.syncStatus !== "synced");
        const merged: any = incomingWins ? { ...existing, ...q } : { ...q, ...existing };
        if (incomingWins && 'subtopicId' in q && !q.subtopicId) {
          delete merged.subtopicId;
          delete merged.subtopic_id;
        } else if (!incomingWins && !existing.subtopicId) {
          delete merged.subtopicId;
          delete merged.subtopic_id;
        }
        existingMap.set(q.id, merged);
      }
    }
  });

  const nextCloudCache = Array.from(existingMap.values());
  const updatedStore: UserQuestionsStore = {
    ...currentStore,
    cloudCacheQuestions: nextCloudCache,
  };

  saveUserQuestionsStore(updatedStore, { changedQuestions: questionsToAdd });
  return updatedStore;
}

let lastLoggedCombinedState = "";

const combinedChaptersCache = new WeakMap<
  UserQuestionsStore,
  {
    customQRef: unknown;
    cloudQRef: unknown;
    deletedQRef: unknown;
    customSubjRef: unknown;
    customChapRef: unknown;
    customTopRef: unknown;
    customSubTopRef: unknown;
    deletedChapRef: unknown;
    deletedTopRef: unknown;
    deletedSubTopRef: unknown;
    editedQRef: unknown;
    editedChapRef: unknown;
    editedTopRef: unknown;
    editedSubTopRef: unknown;
    result: Chapter[];
  }
>();

// Merge base CHAPTERS_DATA with user custom additions, edits, categorization moves, and deletions
export function getCombinedChapters(store: UserQuestionsStore = loadUserQuestionsStore()): Chapter[] {
  try {
    const safeStore: Partial<UserQuestionsStore> = store || {};
    const customListRaw = Array.isArray(safeStore.customQuestions) ? safeStore.customQuestions : [];
    const cloudCacheRaw = Array.isArray(safeStore.cloudCacheQuestions) ? safeStore.cloudCacheQuestions : [];
    const deletedQList = safeStore.deletedQuestionIds || [];
    const editedMap = safeStore.editedQuestions || {};
    const customSubjectsRaw = Array.isArray(safeStore.customSubjects) ? safeStore.customSubjects : [];
    const customChaptersRaw = Array.isArray(safeStore.customChapters) ? safeStore.customChapters : [];
    const customTopicsRaw = Array.isArray(safeStore.customTopics) ? safeStore.customTopics : [];
    const customSubTopicsRaw = Array.isArray(safeStore.customSubTopics) ? safeStore.customSubTopics : [];
    const deletedChapList = safeStore.deletedChapterIds || [];
    const deletedTopList = safeStore.deletedTopicIds || [];
    const deletedSubTopList = safeStore.deletedSubTopicIds || [];
    const editedChapterMap = safeStore.editedChapters || {};
    const editedTopicMap = safeStore.editedTopics || {};
    const editedSubTopicMap = safeStore.editedSubTopics || {};

    if (store && typeof store === "object") {
      const cached = combinedChaptersCache.get(store);
      if (
        cached &&
        cached.customQRef === customListRaw &&
        cached.cloudQRef === cloudCacheRaw &&
        cached.deletedQRef === deletedQList &&
        cached.customSubjRef === customSubjectsRaw &&
        cached.customChapRef === customChaptersRaw &&
        cached.customTopRef === customTopicsRaw &&
        cached.customSubTopRef === customSubTopicsRaw &&
        cached.deletedChapRef === deletedChapList &&
        cached.deletedTopRef === deletedTopList &&
        cached.deletedSubTopRef === deletedSubTopList &&
        cached.editedQRef === editedMap &&
        cached.editedChapRef === editedChapterMap &&
        cached.editedTopRef === editedTopicMap &&
        cached.editedSubTopRef === editedSubTopicMap
      ) {
        return cached.result;
      }
    }

    const deletedSet = new Set(deletedQList);
    const customList = customListRaw;
    
    const deletedChapterSet = new Set(deletedChapList);
    const deletedTopicSet = new Set(deletedTopList);
    const deletedSubTopicSet = new Set(deletedSubTopList);
    const customChaptersList = customChaptersRaw
      .filter(ch => ch && !deletedChapterSet.has(ch.id) && !isTestOrMockChapter(ch));
    const customTopicsList = customTopicsRaw
      .filter(t => t && !deletedTopicSet.has(t.id) && !isTestOrMockTopic(t));
    const customSubTopicsList = customSubTopicsRaw
      .filter(st => st && st.id && !deletedSubTopicSet.has(st.id) && !isTestOrMockId(st.id));

    // All base questions
    const allBaseQuestions: Question[] = (CHAPTERS_DATA || []).flatMap((c) =>
      (c?.topics || []).flatMap((t) => (Array.isArray(t?.questions) ? t.questions : []))
    );

    // Apply edits (including topic/chapter moves) to base questions and filter deleted
    const activeBaseQuestions = allBaseQuestions
      .filter((q) => q && q.id && !deletedSet.has(q.id) && !isTestOrMockQuestion(q))
      .map((q) => (editedMap[q.id] ? { ...q, ...editedMap[q.id] } : q));

  // Apply edits to custom questions and filter deleted
  const activeCustomQuestions = customList
    .filter((q) => !deletedSet.has(q.id) && !isTestOrMockQuestion(q))
    .map((q) => (editedMap[q.id] ? { ...q, ...editedMap[q.id] } : q));

  // Include cloud cached questions
  const activeCachedQuestions = (store?.cloudCacheQuestions || [])
    .filter((q) => !deletedSet.has(q.id) && !isTestOrMockQuestion(q))
    .map((q) => (editedMap[q.id] ? { ...q, ...editedMap[q.id] } : q));

  // Include any questions embedded directly inside customTopics or customChapters.topics
  const embeddedTopicQuestions: Question[] = [];
  for (const ch of customChaptersList) {
    for (const t of ch.topics || []) {
      if (Array.isArray(t?.questions)) {
        for (const q of t.questions) {
          if (q && q.id && !deletedSet.has(q.id) && !isTestOrMockQuestion(q)) {
            const enriched = {
              ...q,
              topicId: q.topicId || t.id,
              chapterId: q.chapterId || ch.id,
              subjectId: q.subjectId || t.subjectId || ch.subjectId,
            };
            embeddedTopicQuestions.push(editedMap[q.id] ? { ...enriched, ...editedMap[q.id] } : enriched);
          }
        }
      }
    }
  }
  for (const t of customTopicsList) {
    if (Array.isArray(t?.questions)) {
      for (const q of t.questions) {
        if (q && q.id && !deletedSet.has(q.id) && !isTestOrMockQuestion(q)) {
          const enriched = {
            ...q,
            topicId: q.topicId || t.id,
            chapterId: q.chapterId || t.chapterId,
            subjectId: q.subjectId || t.subjectId,
          };
          embeddedTopicQuestions.push(editedMap[q.id] ? { ...enriched, ...editedMap[q.id] } : enriched);
        }
      }
    }
  }

  const allActive = [
    ...embeddedTopicQuestions,
    ...activeBaseQuestions,
    ...activeCustomQuestions,
    ...activeCachedQuestions,
  ];

  // Deduplicate questions:
  // Step 1: Deduplicate by ID (custom/edited versions take precedence)
  const dedupedMap = new Map<string, Question>();
  allActive.forEach(q => {
    if (q && q.id) dedupedMap.set(q.id, q);
  });

  // Step 2: Deduplicate identical questions across ID formats ONLY for stale move copies:
  // e.g. an mcq_ copy created at destination by old move bug vs canonical usr-q- original at source.
  // Legitimate identical question text with different options or distinct user-imported records in the same topic are PRESERVED.
  // O(N) optimization: Bucket by chapterId and normalized text to avoid O(N^2) nested scan on large datasets.
  const docsList = Array.from(dedupedMap.values());
  const finalActiveList: Question[] = [];
  const processedDocIds = new Set<string>();

  const normalizeOpts = (options: string[] = []): string =>
    (options || []).map((o: any) => (typeof o === "string" ? o.trim().toLowerCase() : "")).sort().join("|");

  const bucketMap = new Map<string, Question[]>();
  for (let i = 0; i < docsList.length; i++) {
    const q = docsList[i];
    const text = (q.text || (q as any).question || "").trim().toLowerCase();
    const key = text || q.id;
    let b = bucketMap.get(key);
    if (!b) {
      b = [];
      bucketMap.set(key, b);
    }
    b.push(q);
  }

  bucketMap.forEach((bucket) => {
    if (bucket.length === 1) {
      finalActiveList.push(bucket[0]);
      processedDocIds.add(bucket[0].id);
      return;
    }

    for (let i = 0; i < bucket.length; i++) {
      const q1 = bucket[i];
      if (processedDocIds.has(q1.id)) continue;

      let reconciledDoc = q1;

      for (let j = i + 1; j < bucket.length; j++) {
        const q2 = bucket[j];
        if (processedDocIds.has(q2.id)) continue;

        // Verify options match (if both have options, different options mean different questions!)
        const opts1 = normalizeOpts(q1.options);
        const opts2 = normalizeOpts(q2.options);
        if (opts1 && opts2 && opts1 !== opts2) continue;

        // Check if this is a stale move copy, cross-format duplicate, or identical question
        const hasMcqAndUsrQ = (q1.id.startsWith("usr-q-") && q2.id.startsWith("mcq_")) ||
                              (q2.id.startsWith("usr-q-") && q1.id.startsWith("mcq_"));
        const isDiffTopic = Boolean(q1.topicId && q2.topicId && q1.topicId !== q2.topicId);
        const isDiffChapter = Boolean(q1.chapterId && q2.chapterId && q1.chapterId !== q2.chapterId);
        const isDuplicateRecord = q1.id !== q2.id;

        if (hasMcqAndUsrQ || isDiffTopic || isDiffChapter || isDuplicateRecord) {
          const time1 = new Date((q1 as any).updatedAt || q1.createdAt || 0).getTime();
          const time2 = new Date((q2 as any).updatedAt || q2.createdAt || 0).getTime();
          const isQ2Newer = time2 > time1 || (time2 === time1 && q2.topicId && !q1.topicId);

          const newerDoc = isQ2Newer ? q2 : q1;
          const olderDoc = isQ2Newer ? q1 : q2;

          const canonicalId = (newerDoc.id.startsWith("usr-q-") 
            ? newerDoc.id 
            : (olderDoc.id.startsWith("usr-q-") ? olderDoc.id : newerDoc.id));

          reconciledDoc = {
            ...newerDoc,
            id: canonicalId,
            topicId: newerDoc.topicId || olderDoc.topicId,
            chapterId: newerDoc.chapterId || olderDoc.chapterId,
            subjectId: newerDoc.subjectId || olderDoc.subjectId,
          };

          processedDocIds.add(q1.id);
          processedDocIds.add(q2.id);
          break;
        }
      }

      processedDocIds.add(q1.id);
      finalActiveList.push(reconciledDoc);
    }
  });

  const activeSubjectsForResolution = getCombinedSubjects(store);
  const { reconciledQuestions: finalActive } = resolveCanonicalForeignKeys(
    finalActiveList,
    activeSubjectsForResolution,
    [...(CHAPTERS_DATA || []), ...customChaptersList],
    customTopicsList
  );

  const logStateKey = `${allActive.length}-${finalActive.length}-${activeBaseQuestions.length}-${activeCustomQuestions.length}-${activeCachedQuestions.length}`;
  if (logStateKey !== lastLoggedCombinedState && (allActive.length > 0 || finalActive.length > 0)) {
    lastLoggedCombinedState = logStateKey;
    console.info(`[getCombinedChapters] Total: ${allActive.length}, Deduped: ${finalActive.length}, Base: ${activeBaseQuestions.length}, Custom: ${activeCustomQuestions.length}, Cached: ${activeCachedQuestions.length}`);
  }

  // Flexible topic matching helper
  const isQuestionInTopic = (q: Question, t: Topic, ch: Chapter): boolean => {
    if (!q || !t || !ch) return false;
    
    // 1. Direct ID match: When question has a topicId assigned, STRICT topic ID equality is required.
    // Never allow a question with an explicit topicId to match another topic.
    if (q.topicId) {
      const isMatchingTopic = q.topicId === t.id || q.topicId.toLowerCase() === t.id.toLowerCase();
      if (!isMatchingTopic) {
        return false;
      }
      const chapterOk = !q.chapterId || q.chapterId === ch.id || q.chapterId.toLowerCase() === ch.id.toLowerCase();
      const subjectOk = !q.subjectId || !ch.subjectId || q.subjectId === ch.subjectId || q.subjectId.toLowerCase() === ch.subjectId.toLowerCase();
      return chapterOk && subjectOk;
    }

    // 2. Direct Chapter + Topic match (only if topicId was empty on question and topic is default)
    if (q.chapterId && q.chapterId === ch.id && t.id.startsWith("default_")) {
      return true;
    }

    // 3. Title / Text normalization match ONLY for legacy questions that have NO topicId
    const qTopicTitle = (q as any).topicTitle || (q as any).topicName || (q as any).topic || "";
    const qHindiTitle = (q as any).hindiTopicTitle || (q as any).hindiTopicName || "";

    const tTitleNorm = (t.title || "").toLowerCase().trim();
    const tHindiNorm = (t.hindiTitle || "").toLowerCase().trim();
    const qTitleNorm = qTopicTitle.toLowerCase().trim();
    const qHindiNorm = qHindiTitle.toLowerCase().trim();

    // Strict or non-generic equality matching (never substring match short tokens like 'mcq' or 'test')
    const isExactOrStrongMatch = (a: string, b: string) => {
      if (!a || !b) return false;
      if (a === b) return true;
      // Only allow substring matching if both strings are substantial and do not end in differing digits
      if (a.length > 6 && b.length > 6 && (a.includes(b) || b.includes(a))) {
        const aNum = a.match(/\d+$/)?.[0];
        const bNum = b.match(/\d+$/)?.[0];
        if (aNum && bNum && aNum !== bNum) return false;
        return true;
      }
      return false;
    };

    if (
      isExactOrStrongMatch(qTitleNorm, tTitleNorm) ||
      isExactOrStrongMatch(qHindiNorm, tHindiNorm) ||
      isExactOrStrongMatch(qTitleNorm, tHindiNorm)
    ) {
      const qSubNorm = (q.subjectId || "").toLowerCase().replace(/[-_]/g, "");
      const chSubNorm = (ch.subjectId || "").toLowerCase().replace(/[-_]/g, "");
      if (!q.subjectId || !ch.subjectId || qSubNorm === chSubNorm) {
        return true;
      }
    }

    return false;
  };

  // Index custom topics by chapterId
  const customTopicsByChapter = new Map<string, Topic[]>();
  for (const t of (customTopicsList || [])) {
    const list = customTopicsByChapter.get(t.chapterId);
    if (list) {
      list.push(t);
    } else {
      customTopicsByChapter.set(t.chapterId, [t]);
    }
  }

  // Index custom sub-topics by topicId (case-insensitive) for O(1) lookup
  const customSubTopicsByTopic = new Map<string, SubTopic[]>();
  for (const st of customSubTopicsList) {
    if (!st || !st.topicId) continue;
    const topicKey = st.topicId.toLowerCase();
    const list = customSubTopicsByTopic.get(topicKey);
    if (list) {
      list.push(st);
    } else {
      customSubTopicsByTopic.set(topicKey, [st]);
    }
  }

  const buildSubTopicsForTopic = (t: Topic, ch: Chapter, topicQuestions: Question[]): SubTopic[] => {
    const subTopicsMap = new Map<string, SubTopic>();
    if (Array.isArray(t.subTopics)) {
      for (const st of t.subTopics) {
        if (st && st.id && !deletedSubTopicSet.has(st.id) && !isTestOrMockId(st.id)) {
          subTopicsMap.set(st.id, st);
        }
      }
    }
    const registeredSubs = customSubTopicsByTopic.get(t.id.toLowerCase()) || [];
    for (const st of registeredSubs) {
      if (st && st.id && !deletedSubTopicSet.has(st.id) && !isTestOrMockId(st.id)) {
        const prev = subTopicsMap.get(st.id);
        subTopicsMap.set(st.id, prev ? { ...prev, ...st } : st);
      }
    }

    if (subTopicsMap.size === 0) return [];

    // Single-pass O(Q_t) bucket by q.subtopicId
    const questionsBySubTopicId = new Map<string, Question[]>();
    for (let i = 0; i < topicQuestions.length; i++) {
      const q = topicQuestions[i];
      if (q && q.subtopicId && !deletedSubTopicSet.has(q.subtopicId)) {
        const stKey = String(q.subtopicId).toLowerCase();
        let arr = questionsBySubTopicId.get(stKey);
        if (!arr) {
          arr = [];
          questionsBySubTopicId.set(stKey, arr);
        }
        arr.push(q);
      }
    }

    const assembled: SubTopic[] = [];
    subTopicsMap.forEach((rawSt) => {
      const editedSt = editedSubTopicMap[rawSt.id];
      const mergedSt = editedSt ? { ...rawSt, ...editedSt } : rawSt;
      const stQuestions = questionsBySubTopicId.get(mergedSt.id.toLowerCase()) || [];
      const effectiveStCount =
        stQuestions.length > 0
          ? stQuestions.length
          : typeof mergedSt.questionCount === "number" && mergedSt.questionCount > 0
          ? mergedSt.questionCount
          : 0;
      const cascadedPremium = Boolean(mergedSt.isPremium || t.isPremium);

      assembled.push({
        ...mergedSt,
        topicId: t.id,
        chapterId: mergedSt.chapterId || ch.id,
        subjectId: mergedSt.subjectId || t.subjectId || ch.subjectId,
        questions: stQuestions,
        questionCount: effectiveStCount,
        ...(cascadedPremium ? { isPremium: true } : {}),
      });
    });

    assembled.sort(
      (a, b) =>
        (a.number ?? Number.MAX_SAFE_INTEGER) - (b.number ?? Number.MAX_SAFE_INTEGER) ||
        a.id.localeCompare(b.id)
    );
    return assembled.map((st, idx) => ({
      ...st,
      number: st.number || idx + 1,
    }));
  };

  // Track claimed question IDs so unassigned ones can be salvaged into dynamic topics
  const assignedQuestionIds = new Set<string>();

  // Index questions by topicId for O(1) direct matching to avoid O(T * Q) scans
  const questionsByTopicId = new Map<string, Question[]>();
  const unassignedCandidates: Question[] = [];
  for (let i = 0; i < finalActive.length; i++) {
    const q = finalActive[i];
    if (q.topicId) {
      const k = q.topicId.toLowerCase();
      let arr = questionsByTopicId.get(k);
      if (!arr) {
        arr = [];
        questionsByTopicId.set(k, arr);
      }
      arr.push(q);
    } else {
      unassignedCandidates.push(q);
    }
  }

  const getQuestionsForTopic = (t: Topic, chapter: Chapter): Question[] => {
    const list: Question[] = [];
    const direct = questionsByTopicId.get(t.id.toLowerCase()) || [];
    for (let i = 0; i < direct.length; i++) {
      const q = direct[i];
      assignedQuestionIds.add(q.id);
      list.push(q);
    }
    for (let i = 0; i < unassignedCandidates.length; i++) {
      const q = unassignedCandidates[i];
      if (isQuestionInTopic(q, t, chapter)) {
        assignedQuestionIds.add(q.id);
        list.push(q);
      }
    }
    return list;
  };

  // Update base chapters with questions and any added custom topics
  const baseUpdatedChapters: Chapter[] = (CHAPTERS_DATA || [])
    .filter(ch => ch && !deletedChapterSet.has(ch.id))
    .map((ch) => {
      const edited = editedChapterMap[ch.id];
      const baseChapter = edited ? { ...ch, ...edited } : ch;
      const extraTopics = customTopicsByChapter.get(baseChapter.id) || [];

      // Deduplicate topics by ID
      const topicsMap = new Map<string, Topic>();
      (baseChapter.topics || []).forEach((t: Topic) => {
        if (t && t.id) topicsMap.set(t.id, t);
      });
      extraTopics.forEach((t: Topic) => {
        if (t && t.id) topicsMap.set(t.id, t);
      });

      const allChTopics = Array.from(topicsMap.values())
        .filter((t: Topic) => t && !deletedTopicSet.has(t.id))
        .map((t: Topic) => {
            const editedTopic = editedTopicMap[t.id];
            return editedTopic ? { ...t, ...editedTopic } : t;
        });

      const updatedTopics: Topic[] = allChTopics.map((t, tIdx) => {
        const topicQuestions = getQuestionsForTopic(t, baseChapter);
        const effectiveQuestionCount =
          topicQuestions.length > 0
            ? topicQuestions.length
            : typeof t.questionCount === "number" && t.questionCount > 0
            ? t.questionCount
            : 0;
        const subTopics = buildSubTopicsForTopic(t, baseChapter, topicQuestions);

        return {
          ...t,
          number: t.number || tIdx + 1,
          subTopics,
          questions: topicQuestions,
          questionCount: effectiveQuestionCount,
        };
      });

      const chapterQuestionCount = updatedTopics.reduce(
        (sum, t) => sum + (Array.isArray(t?.questions) && t.questions.length > 0 ? t.questions.length : (t?.questionCount || 0)),
        0
      );

      return {
        ...baseChapter,
        subjectId: baseChapter.subjectId || "economics",
        topics: updatedTopics,
        questionCount: chapterQuestionCount,
      };
    });

  const fallbackSubjectId = (safeStore.customSubjects && safeStore.customSubjects.length > 0)
    ? safeStore.customSubjects[0].id
    : "economics";

  // Update custom chapters with questions
  const customUpdatedChapters: Chapter[] = customChaptersList.map((ch) => {
    const edited = editedChapterMap[ch.id];
    const customChapter = edited ? { ...ch, ...edited } : ch;
    const chSubjectId = customChapter.subjectId || fallbackSubjectId;
    
    const extraTopics = customTopicsByChapter.get(customChapter.id) || [];
    
    // Deduplicate topics by ID while preserving questionCount and embedded questions
    const topicsMap = new Map<string, Topic>();
    (customChapter.topics || []).forEach((t: Topic) => {
      if (t && t.id) topicsMap.set(t.id, t);
    });
    extraTopics.forEach((t: Topic) => {
      if (!t || !t.id) return;
      const prev = topicsMap.get(t.id);
      const mergedQuestions =
        Array.isArray(t.questions) && t.questions.length > 0
          ? t.questions
          : Array.isArray(prev?.questions)
          ? prev.questions
          : [];
      const mergedQuestionCount =
        mergedQuestions.length > 0
          ? mergedQuestions.length
          : typeof t.questionCount === "number"
          ? t.questionCount
          : typeof prev?.questionCount === "number"
          ? prev.questionCount
          : 0;
      const mergedSubTopics =
        Array.isArray(t.subTopics) && t.subTopics.length > 0
          ? t.subTopics
          : prev?.subTopics;
      topicsMap.set(t.id, {
        ...prev,
        ...t,
        ...(mergedSubTopics ? { subTopics: mergedSubTopics } : {}),
        questions: mergedQuestions,
        ...(mergedQuestionCount > 0 ? { questionCount: mergedQuestionCount } : {}),
      });
    });

    const allChTopics = Array.from(topicsMap.values())
        .filter((t: Topic) => t && !deletedTopicSet.has(t.id))
        .map((t: Topic) => {
            const editedTopic = editedTopicMap[t.id];
            return editedTopic ? { ...t, ...editedTopic } : t;
        });

    const updatedTopics: Topic[] = allChTopics.map((t, tIdx) => {
      const topicQuestions = getQuestionsForTopic(t, customChapter);
      const effectiveQuestionCount =
        topicQuestions.length > 0
          ? topicQuestions.length
          : typeof t.questionCount === "number" && t.questionCount > 0
          ? t.questionCount
          : 0;
      const subTopics = buildSubTopicsForTopic(t, customChapter, topicQuestions);

      return {
        ...t,
        chapterId: customChapter.id,
        subjectId: chSubjectId,
        number: t.number || tIdx + 1,
        subTopics,
        questions: topicQuestions,
        questionCount: effectiveQuestionCount,
      };
    });

    const chapterQuestionCount = updatedTopics.reduce(
      (sum, t) => sum + (Array.isArray(t?.questions) && t.questions.length > 0 ? t.questions.length : (t?.questionCount || 0)),
      0
    );

    return {
      ...customChapter,
      subjectId: chSubjectId,
      topics: updatedTopics,
      questionCount: chapterQuestionCount,
    };
  });

  // Salvage unassigned / orphaned questions to ensure 100% visibility across subjects & chapters
  const unassignedQuestions = finalActive.filter(q => !assignedQuestionIds.has(q.id));

  if (unassignedQuestions.length > 0) {
    const allCombined = [...baseUpdatedChapters, ...customUpdatedChapters];

    unassignedQuestions.forEach(q => {
      const qSubNorm = (q.subjectId || (q as any).subject || "").toLowerCase().replace(/[-_]/g, "").trim();
      const qChapId = q.chapterId;

      // Find matching chapter by ID, subject ID, subject name, or topic ID matching subject slug
      let targetChapter = allCombined.find(ch => ch.id === qChapId);

      if (!targetChapter && qSubNorm) {
        targetChapter = allCombined.find(
          ch => (ch.subjectId || "").toLowerCase().replace(/[-_]/g, "").trim() === qSubNorm ||
                (ch.title || "").toLowerCase().includes(qSubNorm)
        );
      }

      // NOTE: fuzzy topic-substring matching and the old "attach to first chapter"
      // fallback were removed (2026-12-12). They silently nested questions under
      // chapters/topics of OTHER subjects, producing orphan rows that students
      // could never reach from the correct subject. An unresolved question now
      // stays un-nested (still present in the flat question list, visible in
      // admin diagnostics) instead of being attached to a wrong parent.

      if (targetChapter) {
        // Never nest a question under a chapter belonging to a different subject.
        if (q.subjectId && targetChapter.subjectId && q.subjectId !== targetChapter.subjectId) {
          return;
        }
        // Never nest under a topic that is registered to a different subject.
        const globallyKnownTopic = q.topicId && q.topicId !== "gen"
          ? allCombined.flatMap(c => (c.topics || [])).find(t => t && t.id === q.topicId)
          : undefined;
        if (globallyKnownTopic && globallyKnownTopic.subjectId && q.subjectId && globallyKnownTopic.subjectId !== q.subjectId) {
          return;
        }
        if (!Array.isArray(targetChapter.topics)) {
          targetChapter.topics = [];
        }

        // Resolve known topic details first to prevent renaming custom topics to "General Practice"
        const knownCustomTopic =
          (customTopicsList || []).find(t => t.id === q.topicId) ||
          (safeStore.customTopics || []).find(t => t.id === q.topicId) ||
          allCombined.flatMap(c => c.topics || []).find(t => t.id === q.topicId);

        const knownEdited = q.topicId && safeStore.editedTopics ? safeStore.editedTopics[q.topicId] : undefined;

        const resolvedTitle =
          knownEdited?.title ||
          knownCustomTopic?.title ||
          (q as any).topicTitle ||
          (q as any).topicName ||
          (q as any).topic ||
          (q.topicId && q.topicId !== "gen" && q.topicId !== "chapter_general"
            ? (knownCustomTopic?.title || (q.topicId.startsWith("custom-topic-") ? "Custom Topic" : `Topic ${q.topicId}`))
            : (knownCustomTopic?.title || (targetChapter.title ? `${targetChapter.title} Practice` : "Topic Practice")));


        const resolvedHindiTitle =
          knownEdited?.hindiTitle ||
          knownCustomTopic?.hindiTitle ||
          (q as any).hindiTopicTitle ||
          (q as any).hindiTopicName ||
          resolvedTitle;

        const qTopTitle = resolvedTitle;
        const qHindiTitle = resolvedHindiTitle;

        // Find existing topic or create salvage topic
        let targetTopic = targetChapter.topics.find(
          t => t && (t.id === q.topicId || (qTopTitle && (t.title || "").toLowerCase() === qTopTitle.toLowerCase()))
        );

        if (targetTopic) {
          if (!Array.isArray(targetTopic.questions)) {
            targetTopic.questions = [];
          }
          // If the existing topic was previously defaulted to "General Practice" but has a known custom topic with a real name, restore the real name!
          if (knownCustomTopic && (targetTopic.title.includes("General Practice") || targetTopic.title.includes("सामान्य अभ्यास"))) {
            targetTopic.title = knownCustomTopic.title;
            targetTopic.hindiTitle = knownCustomTopic.hindiTitle || knownCustomTopic.title;
          }
          if (!targetTopic.questions.some(existingQ => existingQ && existingQ.id === q.id)) {
            targetTopic.questions.push(q);
          }
        } else {
          const newTopicId = (q.topicId && q.topicId !== "gen")
            ? q.topicId
            : `salvage_${targetChapter.id}_general`;
          const existingSalvage = targetChapter.topics.find(t => t && t.id === newTopicId);
          if (existingSalvage) {
            if (!Array.isArray(existingSalvage.questions)) {
              existingSalvage.questions = [];
            }
            if (knownCustomTopic && (existingSalvage.title.includes("General Practice") || existingSalvage.title.includes("सामान्य अभ्यास"))) {
              existingSalvage.title = knownCustomTopic.title;
              existingSalvage.hindiTitle = knownCustomTopic.hindiTitle || knownCustomTopic.title;
            }
            if (!existingSalvage.questions.some(existingQ => existingQ && existingQ.id === q.id)) {
              existingSalvage.questions.push(q);
            }
          } else {
              targetChapter.topics.push({
              id: newTopicId,
              chapterId: targetChapter.id,
              subjectId: targetChapter.subjectId,
              title: knownCustomTopic?.title || qTopTitle,
              hindiTitle: knownCustomTopic?.hindiTitle || qHindiTitle,
              number: targetChapter.topics.length + 1,
              subTopics: [],
              questions: [q],
              questionCount: 1,
              isUserAdded: knownCustomTopic?.isUserAdded ?? true,
            });
          }
        }
      }
    });

    // Re-sync subTopics & counts on salvaged chapters so totals never drift or double-count
    allCombined.forEach((ch) => {
      if (!ch || !Array.isArray(ch.topics)) return;
      ch.topics = ch.topics.map((t) => {
        const tQs = Array.isArray(t.questions) ? t.questions : [];
        return {
          ...t,
          subTopics: buildSubTopicsForTopic(t, ch, tQs),
          questionCount:
            tQs.length > 0
              ? tQs.length
              : typeof t.questionCount === "number" && t.questionCount > 0
              ? t.questionCount
              : 0,
        };
      });
      ch.questionCount = ch.topics.reduce(
        (sum, t) => sum + (Array.isArray(t?.questions) && t.questions.length > 0 ? t.questions.length : (t?.questionCount || 0)),
        0
      );
    });
  }

  const allCombinedChapters = [...baseUpdatedChapters, ...customUpdatedChapters];
  
  // Final deduplication by chapter ID (custom wins)
  const finalChaptersMap = new Map<string, Chapter>();
  allCombinedChapters.forEach(ch => {
    if (ch && ch.id) finalChaptersMap.set(ch.id, ch);
  });
  const uniqueChapters = Array.from(finalChaptersMap.values());

  // Group by subjectId and assign independent 1-based numbering per subject
  const chaptersBySubjectMap = new Map<string, Chapter[]>();
  for (const ch of uniqueChapters) {
    const sId = ch.subjectId || "economics";
    const list = chaptersBySubjectMap.get(sId) || [];
    list.push(ch);
    chaptersBySubjectMap.set(sId, list);
  }

  const resultChapters: Chapter[] = [];
  chaptersBySubjectMap.forEach((subjChapters, sId) => {
    subjChapters.sort((a, b) => (a.number || 0) - (b.number || 0) || a.id.localeCompare(b.id));
    subjChapters.forEach((ch, idx) => {
      resultChapters.push({
        ...ch,
        subjectId: sId,
        number: idx + 1,
      });
    });
  });

  if (store && typeof store === "object") {
    combinedChaptersCache.set(store, {
      customQRef: customListRaw,
      cloudQRef: cloudCacheRaw,
      deletedQRef: deletedQList,
      customSubjRef: customSubjectsRaw,
      customChapRef: customChaptersRaw,
      customTopRef: customTopicsRaw,
      customSubTopRef: customSubTopicsRaw,
      deletedChapRef: deletedChapList,
      deletedTopRef: deletedTopList,
      deletedSubTopRef: deletedSubTopList,
      editedQRef: editedMap,
      editedChapRef: editedChapterMap,
      editedTopRef: editedTopicMap,
      editedSubTopRef: editedSubTopicMap,
      result: resultChapters,
    });
  }

  return resultChapters;
  } catch (err) {
    console.error("[getCombinedChapters] Fallback triggered due to error:", err);
    return CHAPTERS_DATA || [];
  }
}

// Deduplicate questions by ID (last one wins)
export function deduplicateQuestions(questions: Question[]): Question[] {
  if (!questions || questions.length === 0) return [];
  const deduped = new Map<string, Question>();
  questions.forEach(q => {
    if (q && q.id) {
      deduped.set(q.id, q);
    }
  });
  return Array.from(deduped.values());
}

// Extract flat array of all combined questions (deduplicated by ID)
export function getCombinedQuestions(
  chapters: Chapter[],
  store?: UserQuestionsStore,
  options?: { includeArchived?: boolean }
): Question[] {
  try {
    const effectiveStore = store || loadUserQuestionsStore();
    const deletedSet = new Set(effectiveStore?.deletedQuestionIds || []);
    const archivedSet = new Set(effectiveStore?.archivedQuestionIds || []);
    const includeArchived = Boolean(options?.includeArchived);

    const isCompleteQ = (q: any): boolean =>
      Boolean(
        q &&
        q.id &&
        !deletedSet.has(q.id) &&
        (includeArchived || (!archivedSet.has(q.id) && !q.isArchived)) &&
        (q.text || q.question) &&
        Array.isArray(q.options) &&
        q.options.length >= 2
      );

    const allRaw = (Array.isArray(chapters) ? chapters : [])
      .flatMap((ch) => (Array.isArray(ch?.topics) ? ch.topics : []).flatMap((t) => (Array.isArray(t?.questions) ? t.questions : [])))
      .filter(isCompleteQ);
    
    if (effectiveStore) {
      const chapterIds = new Set((Array.isArray(chapters) ? chapters : []).map((c) => c?.id).filter(Boolean));
      const topicIds = new Set(
        (Array.isArray(chapters) ? chapters : []).flatMap((c) => (Array.isArray(c?.topics) ? c.topics : []).map((t) => t?.id)).filter(Boolean)
      );
      const subjectIds = new Set(
        (Array.isArray(chapters) ? chapters : []).map((c) => (c?.subjectId || "").toLowerCase().replace(/[-_]/g, "")).filter(Boolean)
      );
      const allStoreChaptersCount = (effectiveStore.customChapters || []).length;
      const isGlobalQuery = chapters.length === 0 || chapters.length >= allStoreChaptersCount;

      const storeQuestions = [
        ...(Array.isArray(effectiveStore.customQuestions) ? effectiveStore.customQuestions : []),
        ...(Array.isArray(effectiveStore.cloudCacheQuestions) ? effectiveStore.cloudCacheQuestions : [])
      ].filter(isCompleteQ);

      const matchingStoreQuestions = storeQuestions.filter((q) => {
        if (!q) return false;
        if (isGlobalQuery) return true;
        if (q.chapterId && chapterIds.has(q.chapterId)) return true;
        if (q.topicId && topicIds.has(q.topicId)) return true;
        const qSubNorm = (q.subjectId || "").toLowerCase().replace(/[-_]/g, "");
        if (qSubNorm && subjectIds.has(qSubNorm)) return true;
        return false;
      });

      return deduplicateQuestions([...allRaw, ...matchingStoreQuestions])
        .filter(q => q && !deletedSet.has(q.id) && (includeArchived || (!archivedSet.has(q.id) && !q.isArchived)) && !isTestOrMockQuestion(q));
    }

    return deduplicateQuestions(allRaw).filter(q => q && !deletedSet.has(q.id) && (includeArchived || (!archivedSet.has(q.id) && !q.isArchived)) && !isTestOrMockQuestion(q));
  } catch (err) {
    console.error("[getCombinedQuestions] Fallback triggered due to error:", err);
    return [];
  }
}

// Build helper lookup maps
export function getCombinedQuestionsMap(questions: Question[]): Record<string, Question> {
  if (!Array.isArray(questions)) return {};
  return questions.reduce((acc, q) => {
    if (q && q.id) {
      acc[q.id] = q;
    }
    return acc;
  }, {} as Record<string, Question>);
}

export function getCombinedChaptersMap(chapters: Chapter[]): Record<string, Chapter> {
  if (!Array.isArray(chapters)) return {};
  return chapters.reduce((acc, ch) => {
    if (ch && ch.id) {
      acc[ch.id] = ch;
    }
    return acc;
  }, {} as Record<string, Chapter>);
}

export function getCombinedTopicsMap(chapters: Chapter[]): Record<string, Topic> {
  if (!Array.isArray(chapters)) return {};
  const map: Record<string, Topic> = {};
  chapters.forEach((ch) => {
    if (ch && Array.isArray(ch.topics)) {
      ch.topics.forEach((t) => {
        if (t && t.id) {
          map[t.id] = t;
        }
      });
    }
  });
  return map;
}

// Bulk delete questions helper (Soft Deletion with Question Recycle Bin preservation)
export function bulkDeleteQuestions(
  store: UserQuestionsStore,
  questionIds: string[],
  fallbackQuestionsMap?: Record<string, Question>
): UserQuestionsStore {
  if (!questionIds || questionIds.length === 0) return store;
  const idsToDeleteSet = new Set(questionIds);
  const existingDeletedSet = new Set(store.deletedQuestionIds || []);
  questionIds.forEach((id) => existingDeletedSet.add(id));

  // Extract deleted questions to preserve in recycleBinQuestions for accidental recovery
  const nowStr = new Date().toISOString();
  const existingRecycleBin = store.recycleBinQuestions || [];
  const existingRecycleBinIds = new Set(existingRecycleBin.map(q => q.id));

  const questionMap = new Map<string, Question>();
  (store.customQuestions || []).forEach(q => { if (q && q.id) questionMap.set(q.id, q); });
  (store.cloudCacheQuestions || []).forEach(q => { if (q && q.id && !questionMap.has(q.id)) questionMap.set(q.id, q); });
  Object.values(store.editedQuestions || {}).forEach(q => { if (q && q.id && !questionMap.has(q.id)) questionMap.set(q.id, q); });
  (store.customTopics || []).forEach(t => {
    (t.questions || []).forEach(q => { if (q && q.id && !questionMap.has(q.id)) questionMap.set(q.id, q); });
  });
  // Also collect base questions from CHAPTERS_DATA for full metadata preservation
  (CHAPTERS_DATA || []).forEach(ch => {
    (ch.topics || []).forEach(t => {
      (t.questions || []).forEach(q => {
        if (q && q.id && !questionMap.has(q.id)) {
          questionMap.set(q.id, {
            ...q,
            chapterId: q.chapterId || ch.id,
            topicId: q.topicId || t.id,
            subjectId: q.subjectId || ch.subjectId,
          });
        }
      });
    });
  });
  if (fallbackQuestionsMap) {
    Object.entries(fallbackQuestionsMap).forEach(([id, q]) => {
      if (q && id && !questionMap.has(id)) questionMap.set(id, q);
    });
  }

  const newlyDeletedQuestions: Question[] = [];
  questionIds.forEach(id => {
    if (existingRecycleBinIds.has(id)) return;
    const original = questionMap.get(id);
    if (original) {
      newlyDeletedQuestions.push({
        ...original,
        deletedAt: nowStr,
        deleted_at: nowStr,
        isDeleted: true,
        is_deleted: true,
      });
    } else {
      newlyDeletedQuestions.push({
        id,
        topicId: "custom",
        chapterId: "custom",
        text: `Question #${id}`,
        options: [],
        correctIndex: 0,
        explanation: "",
        deletedAt: nowStr,
        deleted_at: nowStr,
        isDeleted: true,
        is_deleted: true,
      });
    }
  });

  const updatedRecycleBin = [...existingRecycleBin, ...newlyDeletedQuestions];

  const newCustom = (store.customQuestions || []).filter(
    (q) => !idsToDeleteSet.has(q.id)
  );

  const newCloudCache = (store.cloudCacheQuestions || []).filter(
    (q) => !idsToDeleteSet.has(q.id)
  );

  const newCustomTopics = (store.customTopics || []).map((t) => ({
    ...t,
    questions: (t.questions || []).filter((q) => !idsToDeleteSet.has(q.id)),
  }));

  const newCustomChapters = (store.customChapters || []).map((ch) => ({
    ...ch,
    topics: (ch.topics || []).map((t) => ({
      ...t,
      questions: (t.questions || []).filter((q) => !idsToDeleteSet.has(q.id)),
    })),
  }));

  const newEdited = { ...(store.editedQuestions || {}) };
  questionIds.forEach((id) => {
    delete newEdited[id];
  });

  return {
    ...store,
    customQuestions: newCustom,
    cloudCacheQuestions: newCloudCache,
    customTopics: newCustomTopics,
    customChapters: newCustomChapters,
    editedQuestions: newEdited,
    deletedQuestionIds: Array.from(existingDeletedSet),
    recycleBinQuestions: updatedRecycleBin,
  };
}

// Single question deletion (soft delete to recycle bin)
export function deleteQuestion(
  store: UserQuestionsStore,
  questionId: string,
  fallbackQuestion?: Question
): UserQuestionsStore {
  const fallbackMap = fallbackQuestion ? { [questionId]: fallbackQuestion } : undefined;
  return bulkDeleteQuestions(store, [questionId], fallbackMap);
}

// Alias for explicit soft deletion
export const softDeleteQuestion = deleteQuestion;
export const softDeleteQuestions = bulkDeleteQuestions;

// Restore single question from Recycle Bin
export function restoreQuestion(
  store: UserQuestionsStore,
  questionId: string
): { nextStore: UserQuestionsStore; restoredQuestion: Question | null } {
  const { nextStore, restoredQuestions } = restoreQuestionsFromRecycleBin(store, [questionId]);
  return {
    nextStore,
    restoredQuestion: restoredQuestions[0] || null,
  };
}

// Restore multiple questions from Recycle Bin
export function restoreQuestionsFromRecycleBin(
  store: UserQuestionsStore,
  questionIds: string[]
): { nextStore: UserQuestionsStore; restoredQuestions: Question[] } {
  if (!questionIds || questionIds.length === 0) {
    return { nextStore: store, restoredQuestions: [] };
  }
  const idsToRestore = new Set(questionIds);
  const existingDeleted = new Set(store.deletedQuestionIds || []);
  questionIds.forEach(id => existingDeleted.delete(id));

  const restoredQuestions: Question[] = [];
  const remainingRecycleBin: Question[] = [];

  (store.recycleBinQuestions || []).forEach(q => {
    if (idsToRestore.has(q.id)) {
      const cleanQ: Question = {
        ...q,
        deletedAt: undefined,
        deleted_at: undefined,
        isDeleted: false,
        is_deleted: false,
      };
      delete (cleanQ as any).deletedAt;
      delete (cleanQ as any).deleted_at;
      delete (cleanQ as any).isDeleted;
      delete (cleanQ as any).is_deleted;
      restoredQuestions.push(cleanQ);
    } else {
      remainingRecycleBin.push(q);
    }
  });

  // Re-add restored questions to customQuestions (avoiding duplicates)
  const existingCustomIds = new Set((store.customQuestions || []).map(q => q.id));
  const newCustomQuestions = [...(store.customQuestions || [])];
  restoredQuestions.forEach(q => {
    if (!existingCustomIds.has(q.id)) {
      newCustomQuestions.push(q);
    }
  });

  const nextStore: UserQuestionsStore = {
    ...store,
    deletedQuestionIds: Array.from(existingDeleted),
    recycleBinQuestions: remainingRecycleBin,
    customQuestions: newCustomQuestions,
  };

  return { nextStore, restoredQuestions };
}

// Permanently delete single question from Recycle Bin
export function permanentDeleteQuestion(
  store: UserQuestionsStore,
  questionId: string
): UserQuestionsStore {
  return permanentDeleteQuestionsFromRecycleBin(store, [questionId]);
}

// Permanently delete multiple questions from Recycle Bin
export function permanentDeleteQuestionsFromRecycleBin(
  store: UserQuestionsStore,
  questionIds: string[]
): UserQuestionsStore {
  if (!questionIds || questionIds.length === 0) return store;
  const idsToDelete = new Set(questionIds);
  const remainingRecycleBin = (store.recycleBinQuestions || []).filter(
    q => !idsToDelete.has(q.id)
  );

  return {
    ...store,
    recycleBinQuestions: remainingRecycleBin,
  };
}

// Empty the entire Recycle Bin
export function emptyRecycleBin(store: UserQuestionsStore): UserQuestionsStore {
  return {
    ...store,
    recycleBinQuestions: [],
  };
}

// Helper to get all recycle bin questions
export function getRecycleBinQuestions(store: UserQuestionsStore): Question[] {
  return store.recycleBinQuestions || [];
}


// Bulk move questions helper (categorization move)
export function bulkMoveQuestions(
  store: UserQuestionsStore,
  questionIds: string[],
  targetChapterId: string,
  targetTopicId: string,
  allCombinedQuestionsMap: Record<string, Question>,
  targetSubjectId?: string,
  targetSubTopicId?: string | null
): UserQuestionsStore {
  const idsSet = new Set(questionIds);
  const resolvedSubtopicId = targetSubTopicId ? String(targetSubTopicId).trim() || undefined : undefined;
  // Collect normalized text of moved questions to ensure duplicate copies in cache also move
  const movedTextsSet = new Set<string>();
  questionIds.forEach((id) => {
    const q = allCombinedQuestionsMap[id];
    if (q) {
      const txt = (q.text || (q as any).question || "").trim().toLowerCase();
      if (txt) movedTextsSet.add(txt);
    }
  });

  const isTargetQuestion = (q: Question) => {
    if (idsSet.has(q.id)) return true;
    const txt = (q.text || (q as any).question || "").trim().toLowerCase();
    return txt ? movedTextsSet.has(txt) : false;
  };

  const nowIso = new Date().toISOString();

  const applyMovedQuestionFields = (q: Question): Question => {
    const nextQ: Question = {
      ...q,
      chapterId: targetChapterId,
      topicId: targetTopicId,
      ...(targetSubjectId ? { subjectId: targetSubjectId } : {}),
      updatedAt: nowIso,
    };
    if (resolvedSubtopicId) {
      nextQ.subtopicId = resolvedSubtopicId;
    } else {
      delete nextQ.subtopicId;
      delete (nextQ as any).subtopic_id;
    }
    return nextQ;
  };

  // 1. Update custom questions directly
  const newCustom = (store.customQuestions || []).map((q) =>
    isTargetQuestion(q) ? applyMovedQuestionFields(q) : q
  );

  // 2. Update cloudCacheQuestions directly for instant local responsiveness
  const newCloudCache = (store.cloudCacheQuestions || []).map((q) =>
    isTargetQuestion(q) ? applyMovedQuestionFields(q) : q
  );

  // 3. Record/update in editedQuestions for any base or custom question
  const newEdited = { ...(store.editedQuestions || {}) };
  questionIds.forEach((id) => {
    const existing = newEdited[id] || allCombinedQuestionsMap[id];
    if (existing) {
      newEdited[id] = applyMovedQuestionFields(existing);
    }
  });

  // 4. Update customChapters and their embedded topics
  const movedQuestionsObjects = questionIds
    .map((id) => {
      const orig = allCombinedQuestionsMap[id];
      if (!orig) return null;
      return applyMovedQuestionFields(orig);
    })
    .filter((q): q is Question => q !== null);

  const newCustomChapters = (store.customChapters || []).map((ch) => {
    const updatedTopics = (ch.topics || []).map((t) => {
      if (t.id === targetTopicId) {
        // Destination topic: remove duplicates and append moved questions
        const remaining = (t.questions || []).filter((q) => !isTargetQuestion(q));
        const combined = [...remaining, ...movedQuestionsObjects];
        const deduped = deduplicateQuestions(combined);
        return {
          ...t,
          questions: deduped,
          questionCount: deduped.length,
        };
      } else {
        // Any other topic (including source topic): remove moved questions
        const remaining = (t.questions || []).filter((q) => !isTargetQuestion(q));
        return {
          ...t,
          questions: remaining,
          questionCount: remaining.length,
        };
      }
    });
    return {
      ...ch,
      topics: updatedTopics,
    };
  });

  // 5. Update customTopics
  const newCustomTopics = (store.customTopics || []).map((t) => {
    if (t.id === targetTopicId) {
      const remaining = (t.questions || []).filter((q) => !isTargetQuestion(q));
      const combined = [...remaining, ...movedQuestionsObjects];
      const deduped = deduplicateQuestions(combined);
      return {
        ...t,
        chapterId: targetChapterId,
        questions: deduped,
        questionCount: deduped.length,
      };
    } else {
      const remaining = (t.questions || []).filter((q) => !isTargetQuestion(q));
      return {
        ...t,
        questions: remaining,
        questionCount: remaining.length,
      };
    }
  });

  // 6. Invalidate caches asynchronously (localStorage, localforage questionBankStore, localDatabaseEngine, question_bundles)
  const sourceTopicIds = Array.from(
    new Set(questionIds.map((id) => allCombinedQuestionsMap[id]?.topicId).filter(Boolean))
  ) as string[];

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(`disha2020_mcqs_${targetTopicId}`);
      localStorage.removeItem("disha2020_mcqs_all");
      localStorage.removeItem(`quizpro_mcqs_${targetTopicId}`);
      localStorage.removeItem("quizpro_mcqs_all");
      sourceTopicIds.forEach((tId) => {
        localStorage.removeItem(`disha2020_mcqs_${tId}`);
        localStorage.removeItem(`quizpro_mcqs_${tId}`);
      });
      questionIds.forEach((id) => {
        const q = allCombinedQuestionsMap[id];
        if (q?.topicId) {
          localStorage.removeItem(`disha2020_mcqs_${q.topicId}`);
          localStorage.removeItem(`quizpro_mcqs_${q.topicId}`);
        }
      });
    }
  } catch {}

  try {
    import("./questionBankCache").then(({ removeQuestionsFromCache, saveQuestionsToCache }) => {
      removeQuestionsFromCache(questionIds, sourceTopicIds).catch(() => {});
      if (movedQuestionsObjects.length > 0) {
        saveQuestionsToCache(movedQuestionsObjects, {
          topicId: targetTopicId,
          chapterId: targetChapterId,
          subjectId: targetSubjectId,
          source: "user",
        }).catch(() => {});
      }
    }).catch(() => {});
  } catch {}

  try {
    import("./localDatabaseEngine").then(({ saveLocalMCQs }) => {
      if (movedQuestionsObjects.length > 0) {
        saveLocalMCQs(movedQuestionsObjects).catch(() => {});
      }
    }).catch(() => {});
  } catch {}

  try {
    import("./indexedDbCache").then(({ getCachedQuestionBundle, saveCachedQuestionBundle, deleteCachedQuestionBundle }) => {
      sourceTopicIds.forEach((sId) => {
        getCachedQuestionBundle(sId).then((existingBundle) => {
          if (existingBundle && existingBundle.length > 0) {
            const filtered = existingBundle.filter(
              (q) => !idsSet.has(q.id) && !movedTextsSet.has((q.text || (q as any).question || "").trim().toLowerCase())
            );
            saveCachedQuestionBundle(sId, filtered).catch(() => {});
          }
        }).catch(() => {});
      });
      deleteCachedQuestionBundle(targetTopicId).catch(() => {});
    }).catch(() => {});
  } catch {}

  return {
    ...store,
    customChapters: newCustomChapters,
    customTopics: newCustomTopics,
    customQuestions: newCustom,
    cloudCacheQuestions: newCloudCache,
    editedQuestions: newEdited,
  };
}

export interface ReconciledCurriculumTotals {
  totalSubjects: number;
  totalChapters: number;
  totalTopics: number;
  totalQuestions: number;
}

/**
 * Standardized, authoritative curriculum counting service.
 * Reconciles subject, chapter, topic, and MCQ totals directly from active merged syllabus state.
 */
export function getReconciledCurriculumCounts(store?: UserQuestionsStore): ReconciledCurriculumTotals {
  const effectiveStore = store || loadUserQuestionsStore();
  const subjects = getCombinedSubjects(effectiveStore);
  const chapters = getCombinedChapters(effectiveStore);
  const questions = getCombinedQuestions(chapters, effectiveStore);
  const topics = chapters.flatMap((c) => c.topics || []);

  return {
    totalSubjects: subjects.length,
    totalChapters: chapters.length,
    totalTopics: topics.length,
    totalQuestions: questions.length,
  };
}

/**
 * Subject-level question count helper.
 * Computes distinct, valid questions belonging to a specific subject.
 */
export function getSubjectQuestionsCount(subjectId: string, store?: UserQuestionsStore): number {
  if (!subjectId) return 0;
  const effectiveStore = store || loadUserQuestionsStore();
  const sNorm = (subjectId || "").toLowerCase().replace(/[-_]/g, "").trim();

  // Find subject definition to match by slug or alias if applicable
  const subjects = getCombinedSubjects(effectiveStore);
  const targetSubject = subjects.find(
    (s) => (s.id || "").toLowerCase().replace(/[-_]/g, "").trim() === sNorm ||
           (s.slug && (s.slug || "").toLowerCase().replace(/[-_]/g, "").trim() === sNorm)
  );
  const sSlugNorm = targetSubject?.slug ? (targetSubject.slug || "").toLowerCase().replace(/[-_]/g, "").trim() : "";

  // 1. Get chapters belonging to this subject
  const chapters = getCombinedChapters(effectiveStore);
  const subjectChapters = chapters.filter((c) => {
    const cSubNorm = (c.subjectId || "").toLowerCase().replace(/[-_]/g, "").trim();
    return cSubNorm === sNorm || (sSlugNorm && cSubNorm === sSlugNorm);
  });

  const subjectChapterIds = new Set(subjectChapters.map((c) => c.id));
  const subjectTopicIds = new Set(
    subjectChapters.flatMap((c) => (c.topics || []).map((t) => t.id))
  );

  // Also include customTopics associated with this subject
  (effectiveStore.customTopics || []).forEach((t) => {
    const tSubNorm = (t.subjectId || "").toLowerCase().replace(/[-_]/g, "").trim();
    if (
      tSubNorm === sNorm ||
      (sSlugNorm && tSubNorm === sSlugNorm) ||
      (t.chapterId && subjectChapterIds.has(t.chapterId))
    ) {
      subjectTopicIds.add(t.id);
    }
  });

  const isCompleteQ = (q: any): boolean =>
    Boolean(q && (q.text || q.question) && Array.isArray(q.options) && q.options.length >= 2);

  const deletedSet = new Set(effectiveStore.deletedQuestionIds || []);
  const questionMap = new Map<string, Question>();
  let unloadedTopicsMetadataCount = 0;

  // Questions from subject chapters/topics in canonical deduplicated hierarchy
  subjectChapters.forEach((ch) => {
    let chSum = 0;
    (ch.topics || []).forEach((top) => {
      let topValid = 0;
      (top.questions || []).forEach((q) => {
        if (q && q.id && !deletedSet.has(q.id) && isCompleteQ(q)) {
          questionMap.set(q.id, q);
          topValid++;
        }
      });
      if (topValid === 0 && typeof top.questionCount === "number" && top.questionCount > 0) {
        unloadedTopicsMetadataCount += top.questionCount;
        chSum += top.questionCount;
      } else {
        chSum += topValid;
      }
    });
    if (chSum === 0 && typeof ch.questionCount === "number" && ch.questionCount > 0) {
      unloadedTopicsMetadataCount += ch.questionCount;
    }
  });

  const computedTotal = questionMap.size + unloadedTopicsMetadataCount;
  if (computedTotal > 0) {
    return computedTotal;
  }

  if (targetSubject && typeof targetSubject.questionCount === "number" && targetSubject.questionCount > 0) {
    return targetSubject.questionCount;
  }

  return 0;
}

/**
 * Chapter-level question count helper.
 * Strictly derives from unified getCombinedChapters hierarchy to ensure parent-child consistency.
 */
export function getChapterDisplayCount(chapterId: string, store?: UserQuestionsStore): number {
  if (!chapterId) return 0;
  const effectiveStore = store || loadUserQuestionsStore();
  const chapters = getCombinedChapters(effectiveStore);
  const chapter = chapters.find((ch) => ch.id === chapterId);
  if (!chapter) return 0;

  const isCompleteQ = (q: any): boolean =>
    Boolean(q && (q.text || q.question) && Array.isArray(q.options) && q.options.length >= 2);
  const deletedSet = new Set(effectiveStore.deletedQuestionIds || []);

  const questionMap = new Map<string, Question>();
  let unloadedMetadataCount = 0;
  (chapter.topics || []).forEach((top) => {
    let topValid = 0;
    (top.questions || []).forEach((q) => {
      if (q && q.id && !deletedSet.has(q.id) && isCompleteQ(q)) {
        questionMap.set(q.id, q);
        topValid++;
      }
    });
    if (topValid === 0 && typeof top.questionCount === "number" && top.questionCount > 0) {
      unloadedMetadataCount += top.questionCount;
    }
  });

  const total = questionMap.size + unloadedMetadataCount;
  if (total > 0) return total;
  return typeof chapter.questionCount === "number" && chapter.questionCount > 0 ? chapter.questionCount : 0;
}

/**
 * Topic-level question count helper.
 * Strictly derives from unified getCombinedChapters hierarchy to ensure parent-child consistency.
 */
export function getTopicQuestionsCount(topicId: string, store?: UserQuestionsStore): number {
  if (!topicId) return 0;
  const effectiveStore = store || loadUserQuestionsStore();
  const chapters = getCombinedChapters(effectiveStore);
  const isCompleteQ = (q: any): boolean =>
    Boolean(q && (q.text || q.question) && Array.isArray(q.options) && q.options.length >= 2);
  const deletedSet = new Set(effectiveStore.deletedQuestionIds || []);

  for (const ch of chapters) {
    const topic = ch.topics.find((t) => t.id === topicId);
    if (topic) {
      const validLen = Array.isArray(topic.questions)
        ? topic.questions.filter((q) => !deletedSet.has(q.id) && isCompleteQ(q)).length
        : 0;
      if (validLen > 0) return validLen;
      if (typeof topic.questionCount === "number" && topic.questionCount > 0) {
        return topic.questionCount;
      }
    }
  }

  // Fallback to checking store directly if not in chapter topics
  const allStoreCandidates = [
    ...(effectiveStore.customQuestions || []),
    ...(effectiveStore.cloudCacheQuestions || []),
  ];
  const matching = allStoreCandidates.filter(
    (q) => q && q.topicId === topicId && !deletedSet.has(q.id) && isCompleteQ(q)
  );
  return deduplicateQuestions(matching).length;
}

/**
 * Calculate dynamic total questions count directly from reconciled syllabus.
 */
export function getTotalDisplayCount(store?: UserQuestionsStore): number {
  return getReconciledCurriculumCounts(store).totalQuestions;
}

// Helper to add chapter
export function addChapter(store: UserQuestionsStore, chapter: Chapter): UserQuestionsStore {
  const normTitle = (chapter.title || (chapter as any).name || "").trim();
  const normHindi = (chapter.hindiTitle || normTitle).trim();
  const harmonizedChapter: Chapter = {
    ...chapter,
    title: normTitle || normHindi || "Untitled Chapter",
    hindiTitle: normHindi || normTitle || "Untitled Chapter",
    isUserAdded: true,
  };

  const cleanDeleted = (store.deletedChapterIds || []).filter(id => id !== chapter.id);
  const remaining = (store.customChapters || []).filter(c => c.id !== chapter.id);

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: [...remaining, harmonizedChapter],
    deletedChapterIds: cleanDeleted,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to mark chapter for deletion
export function deleteChapter(store: UserQuestionsStore, chapterId: string): UserQuestionsStore {
  const newDeleted = new Set(store.deletedChapterIds || []);
  newDeleted.add(chapterId);

  const targetChapter = (store.customChapters || []).find(c => c.id === chapterId);
  const topicsToDelete = (store.customTopics || []).filter(t => t.chapterId === chapterId);
  const topicIdsToDelete = new Set([
    ...topicsToDelete.map(t => t.id),
    ...((targetChapter?.topics || []).map(t => t.id)),
  ]);

  const remainingChapters = (store.customChapters || []).filter(c => c.id !== chapterId);
  const remainingTopics = (store.customTopics || []).filter(t => t.chapterId !== chapterId);

  const subTopicsToDelete = (store.customSubTopics || []).filter(
    st => st.chapterId === chapterId || topicIdsToDelete.has(st.topicId)
  );
  const remainingSubTopics = (store.customSubTopics || []).filter(
    st => st.chapterId !== chapterId && !topicIdsToDelete.has(st.topicId)
  );
  const newDeletedSubTopics = new Set(store.deletedSubTopicIds || []);
  const newEditedSubTopics = { ...(store.editedSubTopics || {}) };
  for (const st of subTopicsToDelete) {
    if (st?.id) {
      newDeletedSubTopics.add(st.id);
      delete newEditedSubTopics[st.id];
    }
  }

  const newEditedChapters = { ...(store.editedChapters || {}) };
  delete newEditedChapters[chapterId];

  const newCustomQuestions = (store.customQuestions || []).filter(q => q.chapterId !== chapterId);
  const newCloudCacheQuestions = (store.cloudCacheQuestions || []).filter(q => q.chapterId !== chapterId);

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: remainingChapters,
    customTopics: remainingTopics,
    customSubTopics: remainingSubTopics,
    customQuestions: newCustomQuestions,
    cloudCacheQuestions: newCloudCacheQuestions,
    editedChapters: newEditedChapters,
    editedSubTopics: newEditedSubTopics,
    deletedChapterIds: Array.from(newDeleted),
    deletedSubTopicIds: Array.from(newDeletedSubTopics),
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || [],
    undefined,
    undefined,
    updatedStore.customSubTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to edit chapter
export function editChapter(store: UserQuestionsStore, chapter: Chapter): UserQuestionsStore {
  const normTitle = (chapter.title || (chapter as any).name || "").trim();
  const normHindi = (chapter.hindiTitle || "").trim();
  const harmonizedChapter: Chapter = {
    ...chapter,
    title: normTitle || normHindi || "Untitled Chapter",
    hindiTitle: normHindi || normTitle || "Untitled Chapter",
  };

  const newEdited = { ...(store.editedChapters || {}) };
  newEdited[chapter.id] = harmonizedChapter;

  let found = false;
  const nextCustomChapters = (store.customChapters || []).map((c) => {
    if (c.id === chapter.id) {
      found = true;
      return { ...c, ...harmonizedChapter };
    }
    return c;
  });
  if (!found) {
    nextCustomChapters.push(harmonizedChapter);
  }

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: nextCustomChapters,
    editedChapters: newEdited,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to mark topic for deletion
export function deleteTopic(store: UserQuestionsStore, topicId: string): UserQuestionsStore {
  const newDeleted = new Set(store.deletedTopicIds || []);
  newDeleted.add(topicId);

  const remainingTopics = (store.customTopics || []).filter(t => t.id !== topicId);

  const subTopicsToDelete = (store.customSubTopics || []).filter(st => st.topicId === topicId);
  const remainingSubTopics = (store.customSubTopics || []).filter(st => st.topicId !== topicId);
  const newDeletedSubTopics = new Set(store.deletedSubTopicIds || []);
  const newEditedSubTopics = { ...(store.editedSubTopics || {}) };
  for (const st of subTopicsToDelete) {
    if (st?.id) {
      newDeletedSubTopics.add(st.id);
      delete newEditedSubTopics[st.id];
    }
  }

  // Also clean the topic from within each custom chapter's topics array
  const updatedChapters = (store.customChapters || []).map(ch => ({
    ...ch,
    topics: (ch.topics || []).filter(t => t.id !== topicId)
  }));

  const newEditedTopics = { ...(store.editedTopics || {}) };
  delete newEditedTopics[topicId];

  const newCustomQuestions = (store.customQuestions || []).filter(q => q.topicId !== topicId);
  const newCloudCacheQuestions = (store.cloudCacheQuestions || []).filter(q => q.topicId !== topicId);

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: updatedChapters,
    customTopics: remainingTopics,
    customSubTopics: remainingSubTopics,
    customQuestions: newCustomQuestions,
    cloudCacheQuestions: newCloudCacheQuestions,
    editedTopics: newEditedTopics,
    editedSubTopics: newEditedSubTopics,
    deletedTopicIds: Array.from(newDeleted),
    deletedSubTopicIds: Array.from(newDeletedSubTopics),
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || [],
    undefined,
    undefined,
    updatedStore.customSubTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to add topic
export function addTopic(
  store: UserQuestionsStore, 
  topic: Topic, 
  chapterId?: string
): UserQuestionsStore {
  const targetChapterId = chapterId || topic.chapterId;
  const normTitle = (topic.title || (topic as any).name || "").trim();
  const normHindi = (topic.hindiTitle || (topic as any).hindi_name || normTitle).trim();

  // Find parent chapter to resolve subjectId and ordering
  const combinedChaps = getCombinedChapters(store);
  const parentChapter = combinedChaps.find(c => c.id === targetChapterId) ||
                        (store.customChapters || []).find(c => c.id === targetChapterId);

  const resolvedSubjectId = topic.subjectId || parentChapter?.subjectId || "economics";
  const existingTopicsInChapter = parentChapter?.topics || [];
  const assignedNumber = topic.number || (existingTopicsInChapter.length + 1);

  const harmonizedTopic: Topic = {
    ...topic,
    id: topic.id,
    chapterId: targetChapterId,
    subjectId: resolvedSubjectId,
    title: normTitle || "Untitled Topic",
    hindiTitle: normHindi || normTitle || "Untitled Topic",
    number: assignedNumber,
    isUserAdded: true,
    questions: Array.isArray(topic.questions) ? topic.questions : [],
  };

  // Clean from deletedTopicIds if present
  const cleanDeleted = (store.deletedTopicIds || []).filter(id => id !== topic.id);

  // Clean from editedTopics if present
  const newEdited = { ...(store.editedTopics || {}) };
  delete newEdited[topic.id];

  // Update customTopics list
  const currentCustomTopics = (store.customTopics || []).filter(t => t.id !== topic.id);
  const nextCustomTopics = [...currentCustomTopics, harmonizedTopic];

  // Update customChapters:
  let chapterFoundInCustom = false;
  let nextCustomChapters = (store.customChapters || []).map(ch => {
    if (ch.id === targetChapterId) {
      chapterFoundInCustom = true;
      const filteredTopics = (ch.topics || []).filter(t => t.id !== topic.id);
      return {
        ...ch,
        topics: [...filteredTopics, harmonizedTopic],
      };
    }
    return ch;
  });

  if (!chapterFoundInCustom && parentChapter) {
    const filteredTopics = (parentChapter.topics || []).filter(t => t.id !== topic.id);
    const newCustomChapter: Chapter = {
      ...parentChapter,
      topics: [...filteredTopics, harmonizedTopic],
      isUserAdded: true,
    };
    nextCustomChapters.push(newCustomChapter);
  }

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: nextCustomChapters,
    customTopics: nextCustomTopics,
    deletedTopicIds: cleanDeleted,
    editedTopics: newEdited,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to edit topic
export function editTopic(store: UserQuestionsStore, topic: Topic): UserQuestionsStore {
  const normTitle = (topic.title || (topic as any).name || "").trim();
  const normHindi = (topic.hindiTitle || "").trim();
  const harmonizedTopic: Topic = {
    ...topic,
    title: normTitle || normHindi || "Untitled Topic",
    hindiTitle: normHindi || normTitle || "Untitled Topic",
  };

  const newEdited = { ...(store.editedTopics || {}) };
  newEdited[topic.id] = harmonizedTopic;

  let found = false;
  const nextCustomTopics = (store.customTopics || []).map((t) => {
    if (t.id === topic.id) {
      found = true;
      return { ...t, ...harmonizedTopic };
    }
    return t;
  });
  if (!found) {
    nextCustomTopics.push(harmonizedTopic);
  }

  // Also update topic inside each customChapter's topics array
  const updatedChapters = (store.customChapters || []).map((ch) => {
    if (ch.topics && ch.topics.some((t) => t.id === topic.id)) {
      return {
        ...ch,
        topics: ch.topics.map((t) => (t.id === topic.id ? { ...t, ...harmonizedTopic } : t)),
      };
    }
    return ch;
  });

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: updatedChapters,
    customTopics: nextCustomTopics,
    editedTopics: newEdited,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to add sub-topic
export function addSubTopic(
  store: UserQuestionsStore,
  subTopic: SubTopic,
  topicId?: string
): UserQuestionsStore {
  const targetTopicId = topicId || subTopic.topicId;
  const normTitle = (subTopic.title || (subTopic as any).name || "").trim();
  const normHindi = (subTopic.hindiTitle || (subTopic as any).hindi_name || normTitle).trim();

  const combinedChaps = getCombinedChapters(store);
  const parentChapter =
    combinedChaps.find(
      (c) => c.id === subTopic.chapterId || (c.topics || []).some((t) => t.id === targetTopicId)
    ) || (store.customChapters || []).find((c) => c.id === subTopic.chapterId);
  const parentTopic =
    (parentChapter?.topics || []).find((t) => t.id === targetTopicId) ||
    (store.customTopics || []).find((t) => t.id === targetTopicId);

  const resolvedChapterId = subTopic.chapterId || parentTopic?.chapterId || parentChapter?.id || "";
  const resolvedSubjectId =
    subTopic.subjectId || parentTopic?.subjectId || parentChapter?.subjectId || "economics";

  const existingSubTopicsInTopic = (store.customSubTopics || []).filter(
    (st) => st.topicId === targetTopicId && st.id !== subTopic.id
  );
  const assignedNumber = subTopic.number || existingSubTopicsInTopic.length + 1;

  const resolvedQuestionCount =
    typeof subTopic.questionCount === "number"
      ? subTopic.questionCount
      : Array.isArray(subTopic.questions) && subTopic.questions.length > 0
      ? subTopic.questions.length
      : undefined;

  const harmonizedSubTopic: SubTopic = {
    ...subTopic,
    id: subTopic.id,
    topicId: targetTopicId,
    chapterId: resolvedChapterId,
    subjectId: resolvedSubjectId,
    title: normTitle || "Untitled Sub-Topic",
    hindiTitle: normHindi || normTitle || "Untitled Sub-Topic",
    number: assignedNumber,
    isUserAdded: subTopic.isUserAdded ?? true,
    ...(resolvedQuestionCount !== undefined ? { questionCount: resolvedQuestionCount } : {}),
    questions: [],
  };

  const cleanDeleted = (store.deletedSubTopicIds || []).filter((id) => id !== subTopic.id);
  const newEdited = { ...(store.editedSubTopics || {}) };
  delete newEdited[subTopic.id];

  const currentCustomSubTopics = (store.customSubTopics || []).filter((st) => st.id !== subTopic.id);
  const nextCustomSubTopics = [...currentCustomSubTopics, harmonizedSubTopic];

  const updatedStore: UserQuestionsStore = {
    ...store,
    customSubTopics: nextCustomSubTopics,
    deletedSubTopicIds: cleanDeleted,
    editedSubTopics: newEdited,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || [],
    undefined,
    undefined,
    updatedStore.customSubTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to edit sub-topic
export function editSubTopic(store: UserQuestionsStore, subTopic: SubTopic): UserQuestionsStore {
  const normTitle = (subTopic.title || (subTopic as any).name || "").trim();
  const normHindi = (subTopic.hindiTitle || (subTopic as any).hindi_name || "").trim();
  const resolvedQuestionCount =
    typeof subTopic.questionCount === "number"
      ? subTopic.questionCount
      : Array.isArray(subTopic.questions) && subTopic.questions.length > 0
      ? subTopic.questions.length
      : undefined;

  const harmonizedSubTopic: SubTopic = {
    ...subTopic,
    title: normTitle || normHindi || "Untitled Sub-Topic",
    hindiTitle: normHindi || normTitle || "Untitled Sub-Topic",
    ...(resolvedQuestionCount !== undefined ? { questionCount: resolvedQuestionCount } : {}),
    questions: [],
  };

  const newEdited = { ...(store.editedSubTopics || {}) };
  newEdited[subTopic.id] = harmonizedSubTopic;

  let found = false;
  const nextCustomSubTopics = (store.customSubTopics || []).map((st) => {
    if (st.id === subTopic.id) {
      found = true;
      return { ...st, ...harmonizedSubTopic };
    }
    return st;
  });
  if (!found) {
    nextCustomSubTopics.push(harmonizedSubTopic);
  }

  const updatedStore: UserQuestionsStore = {
    ...store,
    customSubTopics: nextCustomSubTopics,
    editedSubTopics: newEdited,
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || [],
    undefined,
    undefined,
    updatedStore.customSubTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to delete sub-topic safely: detaches subtopicId from matching questions without deleting any MCQs
export function deleteSubTopic(store: UserQuestionsStore, subTopicId: string): UserQuestionsStore {
  const newDeleted = new Set(store.deletedSubTopicIds || []);
  newDeleted.add(subTopicId);

  const remainingSubTopics = (store.customSubTopics || []).filter((st) => st.id !== subTopicId);
  const newEditedSubTopics = { ...(store.editedSubTopics || {}) };
  delete newEditedSubTopics[subTopicId];

  const detachSubTopic = (q: Question): Question => {
    if (!q || q.subtopicId !== subTopicId) return q;
    const copy: Question = { ...q };
    delete copy.subtopicId;
    return copy;
  };

  const nextCustomQuestions = (store.customQuestions || []).map(detachSubTopic);
  const nextCloudCacheQuestions = (store.cloudCacheQuestions || []).map(detachSubTopic);

  const nextEditedQuestions: Record<string, Question> = {};
  for (const [qId, eq] of Object.entries(store.editedQuestions || {})) {
    nextEditedQuestions[qId] = detachSubTopic(eq);
  }

  const nextCustomTopics = (store.customTopics || []).map((t) => ({
    ...t,
    ...(Array.isArray(t.subTopics)
      ? { subTopics: t.subTopics.filter((st) => st.id !== subTopicId) }
      : {}),
    ...(Array.isArray(t.questions) ? { questions: t.questions.map(detachSubTopic) } : {}),
  }));

  const nextCustomChapters = (store.customChapters || []).map((ch) => ({
    ...ch,
    topics: (ch.topics || []).map((t) => ({
      ...t,
      ...(Array.isArray(t.subTopics)
        ? { subTopics: t.subTopics.filter((st) => st.id !== subTopicId) }
        : {}),
      ...(Array.isArray(t.questions) ? { questions: t.questions.map(detachSubTopic) } : {}),
    })),
  }));

  const updatedStore: UserQuestionsStore = {
    ...store,
    customChapters: nextCustomChapters,
    customTopics: nextCustomTopics,
    customSubTopics: remainingSubTopics,
    customQuestions: nextCustomQuestions,
    cloudCacheQuestions: nextCloudCacheQuestions,
    editedQuestions: nextEditedQuestions,
    editedSubTopics: newEditedSubTopics,
    deletedSubTopicIds: Array.from(newDeleted),
  };

  saveCachedCurriculum(
    updatedStore.customSubjects || [],
    updatedStore.customChapters || [],
    updatedStore.customTopics || [],
    updatedStore.cloudCacheQuestions,
    updatedStore.customQuestions,
    updatedStore.customSubTopics || []
  ).catch(() => {});

  return updatedStore;
}

// Helper to edit question in store
export function editQuestionInStore(store: UserQuestionsStore, updatedQuestion: Question): UserQuestionsStore {
  const nowIso = new Date().toISOString();
  const resolvedSubtopicId = updatedQuestion.subtopicId ? String(updatedQuestion.subtopicId).trim() || undefined : undefined;
  const qWithTimestamp: Question = {
    ...updatedQuestion,
    updatedAt: nowIso,
  };
  if (resolvedSubtopicId) {
    qWithTimestamp.subtopicId = resolvedSubtopicId;
  } else {
    delete qWithTimestamp.subtopicId;
    delete (qWithTimestamp as any).subtopic_id;
  }

  const mergeUpdatedQuestion = (existing: Question): Question => {
    const merged: Question = { ...existing, ...qWithTimestamp };
    if (!resolvedSubtopicId) {
      delete merged.subtopicId;
      delete (merged as any).subtopic_id;
    }
    return merged;
  };

  const newEdited = {
    ...(store.editedQuestions || {}),
    [updatedQuestion.id]: qWithTimestamp,
  };

  // 1. Update in cloudCacheQuestions
  let foundInCache = false;
  const nextCloudCache = (store.cloudCacheQuestions || []).map((q) => {
    if (q.id === updatedQuestion.id) {
      foundInCache = true;
      return mergeUpdatedQuestion(q);
    }
    return q;
  });
  if (!foundInCache) {
    nextCloudCache.push(qWithTimestamp);
  }

  // 2. Update in customQuestions
  const nextCustom = (store.customQuestions || []).map((q) => {
    if (q.id === updatedQuestion.id) {
      return mergeUpdatedQuestion(q);
    }
    return q;
  });

  // 3. Update in customChapters topics
  const nextChapters = (store.customChapters || []).map((ch) => ({
    ...ch,
    topics: (ch.topics || []).map((top) => ({
      ...top,
      questions: (top.questions || []).map((q) => (q.id === updatedQuestion.id ? mergeUpdatedQuestion(q) : q)),
    })),
  }));

  // Invalidate individual topic cache without flooding localStorage with bulk question JSON
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(`disha2020_mcqs_${updatedQuestion.topicId}`);
      localStorage.removeItem("disha2020_mcqs_all");
      localStorage.removeItem(`disha2020_mcq_${updatedQuestion.id}`);
      localStorage.removeItem(`quizpro_mcqs_${updatedQuestion.topicId}`);
      localStorage.removeItem("quizpro_mcqs_all");
      localStorage.removeItem(`quizpro_mcq_${updatedQuestion.id}`);
    }
  } catch {}

  const updatedStore: UserQuestionsStore = {
    ...store,
    cloudCacheQuestions: nextCloudCache,
    customQuestions: nextCustom,
    customChapters: nextChapters,
    editedQuestions: newEdited,
  };

  return updatedStore;
}

/* ============================================================================
 * PARTIAL HYDRATION & ON-DEMAND FETCHING ARCHITECTURE
 * ============================================================================
 */

export interface EssentialSyllabusMetadata {
  subjectIds: string[];
  chapterIds: string[];
  topicIds: string[];
  customSubjects: Subject[];
  customChapters: Chapter[];
  customTopics: Topic[];
  deletedSubjectIds: string[];
  deletedChapterIds: string[];
  deletedTopicIds: string[];
  deletedQuestionIds: string[];
  totalQuestionStubsCount: number;
}

/**
 * Partial Hydration: Loads ONLY essential syllabus structure (Subject, Chapter, Topic IDs and custom items)
 * from localStorage at startup without parsing or holding heavy question texts, options, or explanations.
 */
export function loadEssentialSyllabusMetadata(): EssentialSyllabusMetadata {
  const store = loadUserQuestionsStore();
  const subjects = getCombinedSubjects(store);
  const chapters = getCombinedChapters(store);

  const subjectIds = subjects.map((s) => s.id);
  const chapterIds = chapters.map((c) => c.id);
  const topicIds = chapters.flatMap((c) => (c.topics || []).map((t) => t.id));

  const totalQuestionStubsCount = 
    (store.customQuestions?.length || 0) + 
    (store.cloudCacheQuestions?.length || 0);

  return {
    subjectIds,
    chapterIds,
    topicIds,
    customSubjects: store.customSubjects || [],
    customChapters: store.customChapters || [],
    customTopics: store.customTopics || [],
    deletedSubjectIds: store.deletedSubjectIds || [],
    deletedChapterIds: store.deletedChapterIds || [],
    deletedTopicIds: store.deletedTopicIds || [],
    deletedQuestionIds: store.deletedQuestionIds || [],
    totalQuestionStubsCount,
  };
}

const topicRefreshInFlight = new Set<string>();

/**
 * Background revalidation for topics already present in local cache.
 * Previously any cached question caused an early return forever, so newly
 * published MCQs (or deletions) never reached existing students until they
 * cleared app data. This fetches the current R2 chunk (hash-busted by the
 * manifest), prunes stale cloud rows for the topic, and merges fresh ones.
 * Local pending/user-added rows are always preserved.
 */
function refreshTopicQuestionsInBackground(topicId: string): void {
  if (!topicId || topicRefreshInFlight.has(topicId)) return;
  topicRefreshInFlight.add(topicId);
  (async () => {
    try {
      const { fetchR2TopicQuestions } = await import("./r2CurriculumLoader");
      const r2Qs = await fetchR2TopicQuestions(topicId);
      let normalized = Array.isArray(r2Qs)
        ? r2Qs.map((q: any) => normalizeR2QuestionRow(q)).filter((q) => q && q.id)
        : [];
      const r2ExplicitEmpty = Array.isArray(r2Qs) && r2Qs.length === 0;

      // Fallback to Supabase (bypassing stale local cache) if R2 topic chunk is missing/null
      if (!r2ExplicitEmpty && normalized.length === 0) {
        try {
          const { isSupabaseConfigured } = await import("../lib/supabase");
          if (isSupabaseConfigured()) {
            const { fetchQuestionsByTopic } = await import("./supabaseSyncService");
            const sbQs = await fetchQuestionsByTopic(topicId, { bypassLocalCache: true });
            if (Array.isArray(sbQs) && sbQs.length > 0) {
              normalized = sbQs.filter((q) => q && q.id);
            }
          }
        } catch {}
      }

      if (!r2ExplicitEmpty && normalized.length === 0) return;
      const serverIds = new Set(normalized.map((q) => q.id));
      const storeNow = loadUserQuestionsStore();
      const cloudQs = storeNow.cloudCacheQuestions || [];
      const hasStaleCloudRow = cloudQs.some((q) => q.topicId === topicId && !serverIds.has(q.id));
      if (hasStaleCloudRow) {
        saveUserQuestionsStore({
          ...storeNow,
          cloudCacheQuestions: cloudQs.filter((q) => !(q.topicId === topicId && !serverIds.has(q.id))),
        });
      }
      if (normalized.length > 0) {
        mergeQuestionsIntoStore(normalized);
        saveCachedQuestionBundle(topicId, normalized).catch(() => {});
      }
    } catch (e) {
      console.warn("R2 topic background revalidation notice:", e);
    } finally {
      topicRefreshInFlight.delete(topicId);
    }
  })();
}

/**
 * Asynchronously fetches and hydrates full question details for a specific topic on-demand.
 * Checks IndexedDB bundle cache first, falling back to Supabase if needed.
 */
export async function fetchTopicQuestionsOnDemand(topicId: string): Promise<Question[]> {
  if (!topicId) return [];

  // 1. Check in-memory store
  const store = loadUserQuestionsStore();
  const deletedSet = new Set(store.deletedQuestionIds || []);
  const inMemory = [...(store.customQuestions || []), ...(store.cloudCacheQuestions || [])].filter(
    (q) => q && q.topicId === topicId && !deletedSet.has(q.id) && (q.text || (q as any).question)
  );

  if (inMemory.length > 0) {
    // Serve cache instantly, but revalidate against the latest R2 publish in
    // the background so new/deleted questions appear without clearing data.
    refreshTopicQuestionsInBackground(topicId);
    return deduplicateQuestions(inMemory);
  }

  // 2. Check localforage IndexedDB question bank cache (<10ms, offline-ready)
  try {
    const { getCachedQuestionsByTopic } = await import("./questionBankCache");
    const idbCached = await getCachedQuestionsByTopic(topicId);
    if (idbCached && idbCached.length > 0) {
      mergeQuestionsIntoStore(idbCached);
      refreshTopicQuestionsInBackground(topicId);
      return idbCached;
    }
  } catch (e) {
    console.warn("localforage IndexedDB topic question fetch fallback:", e);
  }

  // 3. Check legacy IndexedDB topic bundle cache (<15ms)
  try {
    const cached = await getCachedQuestionBundle(topicId);
    if (cached && cached.length > 0) {
      mergeQuestionsIntoStore(cached);
      refreshTopicQuestionsInBackground(topicId);
      return cached;
    }
  } catch (e) {
    console.warn("IndexedDB topic question fetch fallback:", e);
  }

  // 4. Check Cloudflare R2 CDN topic chunk (primary student MCQ source)
  try {
    const { fetchR2TopicQuestions } = await import("./r2CurriculumLoader");
    const r2Qs = await fetchR2TopicQuestions(topicId);
    if (r2Qs && r2Qs.length > 0) {
      const normalized = r2Qs.map((q: any) => normalizeR2QuestionRow(q)).filter((q) => q && q.id);
      if (normalized.length > 0) {
        mergeQuestionsIntoStore(normalized);
        saveCachedQuestionBundle(topicId, normalized).catch(() => {});
        return deduplicateQuestions(normalized);
      }
    }
  } catch (e) {
    console.warn("R2 topic question fetch fallback:", e);
  }

  // 5. Check Supabase (quota-free PostgreSQL) as last resort
  try {
    const { isSupabaseConfigured } = await import("../lib/supabase");
    if (isSupabaseConfigured()) {
      const { fetchQuestionsByTopic } = await import("./supabaseSyncService");
      const supabaseQs = await fetchQuestionsByTopic(topicId);
      if (supabaseQs && supabaseQs.length > 0) {
        mergeQuestionsIntoStore(supabaseQs);
        saveCachedQuestionBundle(topicId, supabaseQs).catch(() => {});
        return supabaseQs;
      }
    }
  } catch (e) {
    console.warn("Supabase topic question fetch fallback:", e);
  }

  return [];
}

let allTopicPreloadPromise: Promise<number> | null = null;

/**
 * Loads questions for every topic into the store (cache -> R2 -> Supabase
 * per topic, merged into cloudCache as they arrive). Used when the Custom
 * Test builder opens so its pool reflects the full bank instead of only
 * topics the student happened to visit. Singleton: concurrent calls share
 * one in-flight pass; resolves with the total number of questions loaded.
 */
export function preloadAllTopicQuestions(topicIds: string[]): Promise<number> {
  if (allTopicPreloadPromise) return allTopicPreloadPromise;
  const ids = Array.from(new Set((topicIds || []).filter(Boolean)));
  if (ids.length === 0) return Promise.resolve(0);
  allTopicPreloadPromise = (async () => {
    const collected: Question[] = [];
    const BATCH = 6;
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH);
      const results = await Promise.allSettled(batch.map((id) => fetchTopicQuestionsOnDemand(id)));
      for (const r of results) {
        if (r.status === "fulfilled" && Array.isArray(r.value)) {
          collected.push(...r.value);
        }
      }
    }
    return deduplicateQuestions(collected).length;
  })().finally(() => {
    allTopicPreloadPromise = null;
  });
  return allTopicPreloadPromise;
}

/**
 * Normalizes a raw Cloudflare R2 / Supabase question row (snake_case) into the app Question shape,
 * preserving structured MCQ fields (match tables, tables, statements, assertion/reason, etc.).
 */
export function normalizeR2QuestionRow(q: any): Question {
  const raw = q && q.data && typeof q.data === "object" ? { ...q, ...q.data } : q || {};
  const subtopicId = raw.subtopicId || raw.subtopic_id;
  const rawMatchTable = raw.matchTable ?? raw.match_table;
  const rawTableData = raw.tableData ?? raw.table_data ?? raw.table;
  const rawStatements = raw.statements;
  const rawSequenceItems = raw.sequenceItems ?? raw.sequence_items;
  const qType = raw.questionType ?? raw.question_type;
  const impFact = raw.importantFact ?? raw.important_fact;
  return {
    id: raw.id,
    text: raw.text || raw.question || "",
    options: Array.isArray(raw.options) ? raw.options : [],
    correctIndex:
      typeof raw.correctIndex === "number"
        ? raw.correctIndex
        : typeof raw.correct_answer === "number"
        ? raw.correct_answer
        : parseInt(raw.correct_answer, 10) || 0,
    explanation: raw.explanation || "",
    subjectId: raw.subjectId || raw.subject_id,
    chapterId: raw.chapterId || raw.chapter_id,
    topicId: raw.topicId || raw.topic_id,
    ...(subtopicId ? { subtopicId } : {}),
    exam: raw.exam,
    year: raw.year,
    difficulty: raw.difficulty || raw.level || "medium",
    isUserAdded: false,
    updatedAt: raw.updatedAt || raw.updated_at || raw.created_at,
    ...(qType ? { questionType: qType } : {}),
    ...(rawMatchTable ? { matchTable: rawMatchTable } : {}),
    ...(raw.matchData ? { matchData: raw.matchData } : {}),
    ...(rawTableData ? { table: rawTableData, tableData: rawTableData } : {}),
    ...(Array.isArray(rawStatements) && rawStatements.length > 0 ? { statements: rawStatements } : {}),
    ...(raw.assertion ? { assertion: raw.assertion } : {}),
    ...(raw.reason ? { reason: raw.reason } : {}),
    ...(raw.instruction ? { instruction: raw.instruction } : {}),
    ...(raw.passage ? { passage: raw.passage } : {}),
    ...(Array.isArray(rawSequenceItems) && rawSequenceItems.length > 0 ? { sequenceItems: rawSequenceItems } : {}),
    ...(impFact ? { importantFact: impFact } : {}),
  } as Question;
}

const subTopicRefreshInFlight = new Set<string>();

function refreshSubTopicQuestionsInBackground(subtopicId: string): void {
  if (!subtopicId || subTopicRefreshInFlight.has(subtopicId)) return;
  subTopicRefreshInFlight.add(subtopicId);
  (async () => {
    try {
      const { fetchR2QuestionsBySubTopic } = await import("./r2CurriculumLoader");
      const r2SubQs = await fetchR2QuestionsBySubTopic(subtopicId);
      let normalized = Array.isArray(r2SubQs)
        ? r2SubQs.map((q: any) => normalizeR2QuestionRow(q)).filter((q) => q && q.id)
        : [];
      const r2ExplicitEmpty = Array.isArray(r2SubQs) && r2SubQs.length === 0;

      if (!r2ExplicitEmpty && normalized.length === 0) {
        try {
          const { isSupabaseConfigured } = await import("../lib/supabase");
          if (isSupabaseConfigured()) {
            const { fetchQuestionsBySubTopic } = await import("./supabaseSyncService");
            const sbQs = await fetchQuestionsBySubTopic(subtopicId, { bypassLocalCache: true });
            if (Array.isArray(sbQs) && sbQs.length > 0) {
              normalized = sbQs.filter((q) => q && q.id);
            }
          }
        } catch {}
      }

      if (!r2ExplicitEmpty && normalized.length === 0) return;
      const serverIds = new Set(normalized.map((q) => q.id));
      const stLower = subtopicId.toLowerCase();
      const storeNow = loadUserQuestionsStore();
      const cloudQs = storeNow.cloudCacheQuestions || [];
      const hasStaleRow = cloudQs.some(
        (q) => q?.subtopicId && q.subtopicId.toLowerCase() === stLower && !serverIds.has(q.id)
      );
      if (hasStaleRow) {
        saveUserQuestionsStore({
          ...storeNow,
          cloudCacheQuestions: cloudQs.filter(
            (q) => !(q?.subtopicId && q.subtopicId.toLowerCase() === stLower && !serverIds.has(q.id))
          ),
        });
      }
      if (normalized.length > 0) {
        mergeQuestionsIntoStore(normalized);
      }
    } catch (e) {
      console.warn("R2 subtopic background revalidation notice:", e);
    } finally {
      subTopicRefreshInFlight.delete(subtopicId);
    }
  })();
}

/**
 * Asynchronously fetches and hydrates full question details for a specific sub-topic on-demand.
 * Checks in-memory store and IndexedDB sub-topic index first, falling back to Supabase if needed.
 */
export async function fetchSubTopicQuestionsOnDemand(subtopicId: string): Promise<Question[]> {
  if (!subtopicId) return [];

  const store = loadUserQuestionsStore();
  const deletedSet = new Set(store.deletedQuestionIds || []);
  const stLower = subtopicId.toLowerCase();

  // 1. Check in-memory store (serve immediately, revalidate in background)
  const inMemory = [...(store.customQuestions || []), ...(store.cloudCacheQuestions || [])].filter(
    (q) =>
      q &&
      q.subtopicId &&
      q.subtopicId.toLowerCase() === stLower &&
      !deletedSet.has(q.id) &&
      (q.text || (q as any).question)
  );
  if (inMemory.length > 0) {
    refreshSubTopicQuestionsInBackground(subtopicId);
    return deduplicateQuestions(inMemory);
  }

  // 2. Check local IndexedDB engine by subtopicId index (serve immediately, revalidate in background)
  try {
    const { getLocalMCQsBySubTopic } = await import("./localDatabaseEngine");
    const idbSubQs = await getLocalMCQsBySubTopic(subtopicId);
    const activeIdbQs = (idbSubQs || []).filter(
      (q) => q && q.id && !deletedSet.has(q.id) && (q.text || (q as any).question)
    );
    if (activeIdbQs.length > 0) {
      mergeQuestionsIntoStore(activeIdbQs);
      refreshSubTopicQuestionsInBackground(subtopicId);
      return deduplicateQuestions(activeIdbQs);
    }
  } catch (e) {
    console.warn("IndexedDB subtopic question fetch fallback:", e);
  }

  // 3. Check Cloudflare R2 CDN (resolve subtopic -> parent topic from curriculum.json, then filter)
  try {
    const { fetchR2QuestionsBySubTopic } = await import("./r2CurriculumLoader");
    const r2SubQs = await fetchR2QuestionsBySubTopic(subtopicId);
    if (r2SubQs && r2SubQs.length > 0) {
      const normalized = r2SubQs.map((q: any) => normalizeR2QuestionRow(q)).filter((q) => q && q.id);
      if (normalized.length > 0) {
        mergeQuestionsIntoStore(normalized);
        return deduplicateQuestions(normalized);
      }
    }
  } catch (e) {
    console.warn("R2 subtopic question fetch fallback:", e);
  }

  // 4. Check Supabase (with graceful fallback to topic fetch if fetchQuestionsBySubTopic is not yet present)
  try {
    const { isSupabaseConfigured } = await import("../lib/supabase");
    if (isSupabaseConfigured()) {
      const syncMod: any = await import("./supabaseSyncService");
      if (typeof syncMod.fetchQuestionsBySubTopic === "function") {
        const supabaseQs: Question[] = await syncMod.fetchQuestionsBySubTopic(subtopicId);
        const activeQs = (supabaseQs || []).filter((q) => q && q.id && !deletedSet.has(q.id));
        if (activeQs.length > 0) {
          mergeQuestionsIntoStore(activeQs);
          return deduplicateQuestions(activeQs);
        }
      } else if (typeof syncMod.fetchQuestionsByTopic === "function") {
        let parentTopicId =
          (store.customSubTopics || []).find((st) => st && st.id && st.id.toLowerCase() === stLower)?.topicId;
        if (!parentTopicId) {
          const { getLocalSubTopics } = await import("./localDatabaseEngine");
          const localSubs = await getLocalSubTopics();
          parentTopicId = (localSubs || []).find((st) => st && st.id && st.id.toLowerCase() === stLower)?.topicId;
        }
        if (parentTopicId) {
          const topicQs: Question[] = await syncMod.fetchQuestionsByTopic(parentTopicId);
          const activeTopicQs = (topicQs || []).filter((q) => q && q.id && !deletedSet.has(q.id));
          if (activeTopicQs.length > 0) {
            mergeQuestionsIntoStore(activeTopicQs);
            const filtered = activeTopicQs.filter(
              (q) => q.subtopicId && q.subtopicId.toLowerCase() === stLower
            );
            return deduplicateQuestions(filtered);
          }
        }
      }
    }
  } catch (e) {
    console.warn("Supabase subtopic question fetch fallback:", e);
  }

  return [];
}

/**
 * Asynchronously fetches and hydrates full question details for all topics within a chapter on-demand.
 * High-performance: Fetches all questions for the chapter in a single indexed query, eliminating N+1 topic query loops.
 */
export async function fetchChapterQuestionsOnDemand(chapterId: string): Promise<Question[]> {
  if (!chapterId) return [];

  // 1. Aggregate topic-by-topic from local cache / Cloudflare R2 first (zero Supabase reads)
  const store = loadUserQuestionsStore();
  const chapters = getCombinedChapters(store);
  const targetChapter = chapters.find((ch) => ch.id === chapterId);
  if (targetChapter) {
    const topicIds = (targetChapter.topics || []).map((t) => t.id);
    const results = await Promise.all(topicIds.map((tid) => fetchTopicQuestionsOnDemand(tid)));
    const allQs = results.flat();
    if (allQs.length > 0) {
      return deduplicateQuestions(allQs);
    }
  }

  // 2. Last resort: single indexed Supabase chapter query
  try {
    const { fetchQuestionsByChapter } = await import("./supabaseSyncService");
    const chapterQs = await fetchQuestionsByChapter(chapterId);
    if (chapterQs && chapterQs.length > 0) {
      return deduplicateQuestions(chapterQs);
    }
  } catch (e) {
    console.warn("[questionsStorage] fetchQuestionsByChapter fallback failed:", e);
  }

  return [];
}

