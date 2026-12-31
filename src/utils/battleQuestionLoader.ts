/**
 * Async Battle Curriculum & Question Loader
 *
 * Replaces synchronous in-memory-only reads (which return empty arrays under lazy
 * R2/IDB loading) with real Cloudflare R2 / Supabase Postgres queries.
 * - Admin flows pass `preferDirectCloud: true` to read fresh Supabase rows directly.
 * - Student flows read R2 CDN first ($0 Supabase egress) with Supabase fallback.
 * - Targeted modes (subject/chapter/topic/manual_pick) never silently fall back to
 *   hardcoded FALLBACK_BATTLE_QUESTIONS when `allowFallback: false`.
 */

import { supabase, isSupabaseConfigured } from "../lib/supabase";
import type { BattleCategory, BattleQuestion, QuestionSourceType } from "../components/battle/types";
import {
  FALLBACK_BATTLE_QUESTIONS,
  formatToBattleQuestion,
  getAvailableChaptersList,
  getAvailableSubjectsList,
  getAvailableTopicsList,
  getUserCustomQuestionsList,
  shuffleQuestionOptions,
} from "./realtimeBattleService";
import {
  fetchR2Curriculum,
  fetchR2ManifestCached,
  fetchR2TopicQuestions,
  isR2CurriculumEnabled,
  resolveR2CurriculumCounts,
} from "./r2CurriculumLoader";

export interface BattleCurriculumSubject {
  id: string;
  title: string;
  count: number;
}

export interface BattleCurriculumChapter {
  id: string;
  title: string;
  count: number;
  subjectId: string;
}

export interface BattleCurriculumTopic {
  id: string;
  title: string;
  count: number;
  chapterId: string;
  subjectId: string;
}

export interface BattleCurriculumCatalog {
  subjects: BattleCurriculumSubject[];
  chapters: BattleCurriculumChapter[];
  topics: BattleCurriculumTopic[];
  subjectTitleMap: Record<string, string>;
  source: "supabase" | "r2" | "local";
  fetchedAt: number;
}

export interface FetchBattleQuestionsOptions {
  category?: BattleCategory;
  count?: number;
  questionSource?: QuestionSourceType;
  selectedSubjectId?: string;
  selectedChapterId?: string;
  selectedTopicId?: string;
  selectedQuestionIds?: string[];
  preferDirectCloud?: boolean;
  allowFallback?: boolean;
}

export interface FetchBattleQuestionsResult {
  questions: BattleQuestion[];
  availableCount: number;
  source: "supabase" | "r2" | "custom" | "fallback";
  warning?: string;
  error?: string;
}

export interface SearchBattleQuestionsParams {
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  search?: string;
  limit?: number;
  offset?: number;
  preferDirectCloud?: boolean;
}

export interface SearchBattleQuestionsResult {
  questions: BattleQuestion[];
  totalCount: number;
  nextOffset: number;
  hasMore: boolean;
  source: "supabase" | "r2" | "fallback";
  error?: string;
}

const QUESTION_COLS =
  "id, subject_id, chapter_id, topic_id, question, options, correct_answer, explanation, level";

const CATALOG_TTL_ADMIN_MS = 30 * 1000;
const CATALOG_TTL_R2_MS = 60 * 1000;

let cachedAdminCatalog: BattleCurriculumCatalog | null = null;
let cachedR2Catalog: BattleCurriculumCatalog | null = null;

const CATEGORY_KEYWORDS: Record<Exclude<BattleCategory, "all">, string[]> = {
  history: ["history", "इतिहास", "ancient", "medieval", "modern", "राजवंश", "सभ्यता"],
  geography: ["geography", "भूगोल", "river", "नदी", "climate", "जलवायु", "soil"],
  culture: ["culture", "art", "कला", "संस्कृति", "heritage", "मेला", "लोक", "festival"],
  polity: ["polity", "संविधान", "राजव्यवस्था", "constitution", "parliament", "पंचायती"],
  economy: ["economy", "economics", "अर्थव्यवस्था", "अर्थशास्त्र", "budget", "gdp", "gst"],
};

function shuffleItems<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function clearBattleCatalogCache(): void {
  cachedAdminCatalog = null;
  cachedR2Catalog = null;
}

function buildCatalogFromRows(
  rawSubjects: any[],
  rawChapters: any[],
  rawTopics: any[],
  topicCounts: Record<string, number>,
  source: "supabase" | "r2"
): BattleCurriculumCatalog {
  const subjectTitleMap: Record<string, string> = {};
  const chapterToSubject = new Map<string, string>();

  for (const c of rawChapters) {
    if (c?.id && c?.subject_id) chapterToSubject.set(String(c.id), String(c.subject_id));
  }

  const topicCountByChapter = new Map<string, number>();
  const topicCountBySubject = new Map<string, number>();

  const topics: BattleCurriculumTopic[] = rawTopics
    .filter((t) => t?.id)
    .map((t) => {
      const id = String(t.id);
      const chapterId = String(t.chapter_id || "");
      const subjectId = String(t.subject_id || chapterToSubject.get(chapterId) || "");
      const count =
        typeof t.questionCount === "number"
          ? t.questionCount
          : typeof topicCounts[id] === "number"
          ? topicCounts[id]
          : 0;
      if (chapterId) topicCountByChapter.set(chapterId, (topicCountByChapter.get(chapterId) || 0) + count);
      if (subjectId) topicCountBySubject.set(subjectId, (topicCountBySubject.get(subjectId) || 0) + count);
      return {
        id,
        title: String(t.hindi_name || t.hindiTitle || t.name || t.title || id),
        count,
        chapterId,
        subjectId,
      };
    });

  const chapters: BattleCurriculumChapter[] = rawChapters
    .filter((c) => c?.id)
    .map((c) => {
      const id = String(c.id);
      const subjectId = String(c.subject_id || "");
      const count =
        topicCountByChapter.has(id)
          ? topicCountByChapter.get(id) || 0
          : typeof c.questionCount === "number"
          ? c.questionCount
          : 0;
      return {
        id,
        title: String(c.hindi_name || c.hindiTitle || c.name || c.title || id),
        count,
        subjectId,
      };
    });

  const subjects: BattleCurriculumSubject[] = rawSubjects
    .filter((s) => s?.id)
    .map((s) => {
      const id = String(s.id);
      const title = String(s.hindi_name || s.hindiName || s.name || id);
      subjectTitleMap[id] = title;
      const count =
        topicCountBySubject.has(id)
          ? topicCountBySubject.get(id) || 0
          : typeof s.questionCount === "number"
          ? s.questionCount
          : 0;
      return { id, title, count };
    });

  return {
    subjects,
    chapters,
    topics,
    subjectTitleMap,
    source,
    fetchedAt: Date.now(),
  };
}

function buildLocalCatalogFallback(): BattleCurriculumCatalog {
  const subjects = getAvailableSubjectsList().map((s) => ({
    id: s.id,
    title: s.title,
    count: s.count,
  }));
  const subjectTitleMap: Record<string, string> = {};
  for (const s of subjects) subjectTitleMap[s.id] = s.title;
  const chapters = getAvailableChaptersList().map((c) => ({
    id: c.id,
    title: c.title,
    count: c.count,
    subjectId: c.subjectId || "",
  }));
  const chapterToSubject = new Map(chapters.map((c) => [c.id, c.subjectId]));
  const topics = getAvailableTopicsList().map((t) => ({
    id: t.id,
    title: t.title,
    count: t.count,
    chapterId: t.chapterId,
    subjectId: chapterToSubject.get(t.chapterId) || "",
  }));
  return {
    subjects,
    chapters,
    topics,
    subjectTitleMap,
    source: "local",
    fetchedAt: Date.now(),
  };
}

async function fetchR2Catalog(): Promise<BattleCurriculumCatalog | null> {
  if (!isR2CurriculumEnabled()) return null;
  const manifest = await fetchR2ManifestCached().catch(() => null);
  const curriculum = await fetchR2Curriculum(manifest?.curriculumHash).catch(() => null);
  if (!curriculum || !Array.isArray(curriculum.subjects)) return null;
  const enriched = resolveR2CurriculumCounts(curriculum, manifest);
  return buildCatalogFromRows(
    enriched.subjects || [],
    enriched.chapters || [],
    enriched.topics || [],
    manifest?.topicCounts || {},
    "r2"
  );
}

const CATALOG_PAGE_SIZE = 1000;

async function fetchAllPaginatedCurriculumRows(
  table: "subjects" | "chapters" | "topics",
  cols: string
): Promise<{ data: any[] | null; error: any }> {
  const allRows: any[] = [];
  for (let offset = 0; offset < 50_000; offset += CATALOG_PAGE_SIZE) {
    const query: any = supabase
      .from(table)
      .select(cols)
      .order("order_index", { ascending: true })
      .order("id", { ascending: true });
    const res =
      typeof query.range === "function"
        ? await query.range(offset, offset + CATALOG_PAGE_SIZE - 1)
        : await query;
    if (res.error) return { data: null, error: res.error };
    const chunk = Array.isArray(res.data) ? res.data : [];
    allRows.push(...chunk);
    if (typeof query.range !== "function" || chunk.length < CATALOG_PAGE_SIZE) {
      break;
    }
  }
  return { data: allRows, error: null };
}

async function fetchSupabaseCatalog(): Promise<BattleCurriculumCatalog | null> {
  if (!isSupabaseConfigured()) return null;
  const [subsRes, chapsRes, topsRes, manifest] = await Promise.all([
    fetchAllPaginatedCurriculumRows("subjects", "id, name, hindi_name, order_index"),
    fetchAllPaginatedCurriculumRows("chapters", "id, subject_id, name, hindi_name, order_index"),
    fetchAllPaginatedCurriculumRows("topics", "id, chapter_id, subject_id, name, hindi_name, order_index"),
    fetchR2ManifestCached().catch(() => null),
  ]);

  if (subsRes.error || chapsRes.error || topsRes.error) return null;
  if (!Array.isArray(subsRes.data) || !Array.isArray(chapsRes.data) || !Array.isArray(topsRes.data)) {
    return null;
  }

  return buildCatalogFromRows(
    subsRes.data,
    chapsRes.data,
    topsRes.data,
    manifest?.topicCounts || {},
    "supabase"
  );
}

/**
 * Loads subjects, chapters, and topics with real question counts from R2/Supabase.
 */
export async function loadBattleCurriculumCatalog(options?: {
  preferDirectCloud?: boolean;
  forceRefresh?: boolean;
}): Promise<BattleCurriculumCatalog> {
  const preferDirectCloud = options?.preferDirectCloud === true;
  const forceRefresh = options?.forceRefresh === true;
  const now = Date.now();

  if (!forceRefresh) {
    if (preferDirectCloud && cachedAdminCatalog && now - cachedAdminCatalog.fetchedAt < CATALOG_TTL_ADMIN_MS) {
      return cachedAdminCatalog;
    }
    if (!preferDirectCloud && cachedR2Catalog && now - cachedR2Catalog.fetchedAt < CATALOG_TTL_R2_MS) {
      return cachedR2Catalog;
    }
  }

  if (preferDirectCloud) {
    const sb = await fetchSupabaseCatalog().catch(() => null);
    if (sb) {
      cachedAdminCatalog = sb;
      return sb;
    }
    const r2 = await fetchR2Catalog().catch(() => null);
    if (r2) {
      cachedR2Catalog = r2;
      return r2;
    }
  } else {
    const r2 = await fetchR2Catalog().catch(() => null);
    if (r2) {
      cachedR2Catalog = r2;
      return r2;
    }
    const sb = await fetchSupabaseCatalog().catch(() => null);
    if (sb) {
      cachedAdminCatalog = sb;
      return sb;
    }
  }

  return buildLocalCatalogFallback();
}

function normalizeQuestionRow(row: any, subjectTitleMap: Record<string, string>): BattleQuestion | null {
  if (!row) return null;
  const text = String(row.question ?? row.text ?? "").trim();
  const options = Array.isArray(row.options) ? row.options.map((o: any) => String(o ?? "").trim()) : [];
  if (!text || options.length < 2) return null;
  const rawSubjectId = String(row.subject_id ?? row.subjectId ?? "");
  return formatToBattleQuestion({
    ...row,
    text,
    options,
    subjectId: rawSubjectId || undefined,
    subjectTitle: subjectTitleMap[rawSubjectId] || row.subjectTitle || undefined,
    correctIndex: row.correctIndex ?? row.correct_answer,
    difficulty: row.difficulty || row.level || undefined,
  });
}

/**
 * Exact live Supabase count for the selected Subject / Chapter / Topic.
 */
export async function countMatchingBattleQuestions(filter: {
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
}): Promise<{ count: number; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { count: 0, error: "Supabase is not configured." };
  }
  try {
    let query = supabase
      .from("questions")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("approval_status", "published");

    if (filter.topicId) {
      query = query.eq("topic_id", filter.topicId);
    } else if (filter.chapterId) {
      query = query.eq("chapter_id", filter.chapterId);
    } else if (filter.subjectId) {
      query = query.eq("subject_id", filter.subjectId);
    } else {
      return { count: 0 };
    }

    const { count, error } = await query;
    if (error) return { count: 0, error: error.message };
    return { count: Number(count || 0) };
  } catch (err: any) {
    return { count: 0, error: err?.message || "Failed to count questions." };
  }
}

async function fetchSupabaseQuestionsByFilter(params: {
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  subjectIds?: string[];
  targetCount: number;
  subjectTitleMap: Record<string, string>;
}): Promise<{ questions: BattleQuestion[]; totalAvailable: number; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { questions: [], totalAvailable: 0, error: "Supabase is not configured." };
  }

  const applyFilter = (q: any) => {
    let next = q.is("deleted_at", null).eq("approval_status", "published");
    if (params.topicId) next = next.eq("topic_id", params.topicId);
    else if (params.chapterId) next = next.eq("chapter_id", params.chapterId);
    else if (params.subjectId) next = next.eq("subject_id", params.subjectId);
    else if (Array.isArray(params.subjectIds) && params.subjectIds.length > 0) {
      next = next.in("subject_id", params.subjectIds);
    }
    return next;
  };

  try {
    // Get total count first so we can sample a random window when the pool is huge (> 500 rows)
    const countRes = await applyFilter(
      supabase.from("questions").select("id", { count: "exact", head: true })
    );
    if (countRes.error) {
      return { questions: [], totalAvailable: 0, error: countRes.error.message };
    }
    const totalAvailable = Number(countRes.count || 0);
    if (totalAvailable === 0) {
      return { questions: [], totalAvailable: 0 };
    }

    const windowSize = Math.min(totalAvailable, Math.max(params.targetCount * 4, 200), 1000);
    const maxStart = Math.max(0, totalAvailable - windowSize);
    const startOffset = maxStart > 0 ? Math.floor(Math.random() * (maxStart + 1)) : 0;

    const { data, error } = await applyFilter(
      supabase.from("questions").select(QUESTION_COLS)
    )
      .order("id", { ascending: true })
      .range(startOffset, startOffset + windowSize - 1);

    if (error) {
      return { questions: [], totalAvailable: 0, error: error.message };
    }

    const normalized = (data || [])
      .map((row: any) => normalizeQuestionRow(row, params.subjectTitleMap))
      .filter(Boolean) as BattleQuestion[];

    return { questions: normalized, totalAvailable };
  } catch (err: any) {
    return { questions: [], totalAvailable: 0, error: err?.message || "Failed to load questions." };
  }
}

async function fetchSupabaseQuestionsByIds(
  ids: string[],
  subjectTitleMap: Record<string, string>
): Promise<{ questions: BattleQuestion[]; error?: string }> {
  if (!isSupabaseConfigured() || ids.length === 0) {
    return { questions: [] };
  }
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const collected: BattleQuestion[] = [];
  const BATCH_SIZE = 150;

  try {
    for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
      const batch = uniqueIds.slice(i, i + BATCH_SIZE);
      const { data, error } = await supabase
        .from("questions")
        .select(QUESTION_COLS)
        .in("id", batch)
        .is("deleted_at", null)
        .eq("approval_status", "published");
      if (error) return { questions: [], error: error.message };
      for (const row of data || []) {
        const mapped = normalizeQuestionRow(row, subjectTitleMap);
        if (mapped) collected.push(mapped);
      }
    }
    // Keep original selected order
    const byId = new Map(collected.map((q) => [q.id, q]));
    const ordered = uniqueIds.map((id) => byId.get(id)).filter(Boolean) as BattleQuestion[];
    return { questions: ordered };
  } catch (err: any) {
    return { questions: [], error: err?.message || "Failed to load selected questions." };
  }
}

function resolveCategorySubjectIds(
  category: BattleCategory,
  subjects: BattleCurriculumSubject[]
): string[] {
  if (category === "all") return [];
  const keywords = CATEGORY_KEYWORDS[category] || [];
  return subjects
    .filter((s) => {
      const lower = s.title.toLowerCase();
      return keywords.some((kw) => lower.includes(kw));
    })
    .map((s) => s.id);
}

/**
 * Fetches real battle questions asynchronously from Supabase/R2.
 * Never silently mixes hardcoded FALLBACK_BATTLE_QUESTIONS on targeted sources
 * (`subject`, `chapter`, `topic`, `manual_pick`) when `allowFallback === false`.
 */
export async function fetchBattleQuestionsAsync(
  options: FetchBattleQuestionsOptions
): Promise<FetchBattleQuestionsResult> {
  const category: BattleCategory = options.category || "all";
  const requestedCount = Math.min(200, Math.max(1, Number(options.count) || 10));
  const source: QuestionSourceType = options.questionSource || "curated";
  const preferDirectCloud = options.preferDirectCloud === true;
  const allowFallback = options.allowFallback === true;

  // Custom local bank mode
  if (source === "custom_bank") {
    const customList = getUserCustomQuestionsList();
    if (customList.length === 0) {
      if (allowFallback) {
        return {
          questions: shuffleItems(FALLBACK_BATTLE_QUESTIONS)
            .slice(0, Math.min(requestedCount, FALLBACK_BATTLE_QUESTIONS.length))
            .map(shuffleQuestionOptions),
          availableCount: FALLBACK_BATTLE_QUESTIONS.length,
          source: "fallback",
          warning: "Custom question bank is empty; using curated sample questions.",
        };
      }
      return {
        questions: [],
        availableCount: 0,
        source: "custom",
        error: "Custom question bank में कोई question नहीं है। कृपया पहले questions जोड़ें या दूसरा source चुनें।",
      };
    }
    const picked = shuffleItems(customList).slice(0, Math.min(requestedCount, customList.length));
    return {
      questions: picked.map(shuffleQuestionOptions),
      availableCount: customList.length,
      source: "custom",
      warning:
        customList.length < requestedCount
          ? `Custom bank में सिर्फ ${customList.length} questions मिले।`
          : undefined,
    };
  }

  const catalog = await loadBattleCurriculumCatalog({ preferDirectCloud });
  const subjectTitleMap = catalog.subjectTitleMap;

  // Hand-picked IDs
  if (source === "manual_pick") {
    const selectedIds = Array.isArray(options.selectedQuestionIds)
      ? Array.from(new Set(options.selectedQuestionIds.filter(Boolean)))
      : [];
    if (selectedIds.length === 0) {
      return {
        questions: [],
        availableCount: 0,
        source: "supabase",
        error: "कृपया कम से कम 1 question select करें।",
      };
    }

    const customById = new Map(getUserCustomQuestionsList().map((q) => [q.id, q]));
    const localFound: BattleQuestion[] = [];
    const missingIds: string[] = [];
    for (const id of selectedIds) {
      const localQ = customById.get(id);
      if (localQ) localFound.push(localQ);
      else missingIds.push(id);
    }

    let remoteFound: BattleQuestion[] = [];
    let remoteError: string | undefined;
    if (missingIds.length > 0) {
      const remoteRes = await fetchSupabaseQuestionsByIds(missingIds, subjectTitleMap);
      if (remoteRes.error) {
        remoteError = remoteRes.error;
        if (!allowFallback || localFound.length === 0) {
          return {
            questions: [],
            availableCount: 0,
            source: "supabase",
            error: remoteRes.error,
          };
        }
      }
      remoteFound = remoteRes.questions;
    }

    const foundById = new Map([...localFound, ...remoteFound].map((q) => [q.id, q]));
    const ordered = selectedIds.map((id) => foundById.get(id)).filter(Boolean) as BattleQuestion[];

    if (ordered.length === 0) {
      if (allowFallback) {
        const fbMatch = FALLBACK_BATTLE_QUESTIONS.filter((q) => selectedIds.includes(q.id));
        if (fbMatch.length > 0) {
          return {
            questions: fbMatch.slice(0, requestedCount).map(shuffleQuestionOptions),
            availableCount: fbMatch.length,
            source: "fallback",
            warning: remoteError ? `Cloud fetch error (${remoteError}) — sample questions used.` : undefined,
          };
        }
      }
      return {
        questions: [],
        availableCount: 0,
        source: "supabase",
        error:
          remoteError ||
          "चुने हुए questions database में नहीं मिले (शायद delete/unpublish हो गए हों)। कृपया दोबारा select करें।",
      };
    }

    const limited = ordered.slice(0, Math.min(requestedCount, ordered.length));
    return {
      questions: limited.map(shuffleQuestionOptions),
      availableCount: ordered.length,
      source: "supabase",
      warning: remoteError
        ? `कुछ questions load नहीं हुए (${remoteError}) — ${ordered.length}/${selectedIds.length} मिले।`
        : ordered.length < selectedIds.length
        ? `${selectedIds.length} में से ${ordered.length} valid questions मिले।`
        : undefined,
    };
  }

  // Validate required ID for targeted curriculum modes
  if (source === "topic" && !options.selectedTopicId) {
    return {
      questions: [],
      availableCount: 0,
      source: "supabase",
      error: "कृपया पहले एक Topic select करें।",
    };
  }
  if (source === "chapter" && !options.selectedChapterId) {
    return {
      questions: [],
      availableCount: 0,
      source: "supabase",
      error: "कृपया पहले एक Chapter select करें।",
    };
  }
  if (source === "subject" && !options.selectedSubjectId) {
    return {
      questions: [],
      availableCount: 0,
      source: "supabase",
      error: "कृपया पहले एक Subject select करें।",
    };
  }

  // Try R2 CDN first for non-admin learners in topic mode (single fast chunk, $0 egress)
  if (!preferDirectCloud && source === "topic" && options.selectedTopicId && isR2CurriculumEnabled()) {
    const r2Rows = await fetchR2TopicQuestions(options.selectedTopicId).catch(() => null);
    if (Array.isArray(r2Rows) && r2Rows.length > 0) {
      const normalized = r2Rows
        .map((row: any) => normalizeQuestionRow(row, subjectTitleMap))
        .filter(Boolean) as BattleQuestion[];
      if (normalized.length > 0) {
        const picked = shuffleItems(normalized).slice(0, Math.min(requestedCount, normalized.length));
        return {
          questions: picked.map(shuffleQuestionOptions),
          availableCount: normalized.length,
          source: "r2",
          warning:
            normalized.length < requestedCount
              ? `इस Topic में सिर्फ ${normalized.length} questions उपलब्ध हैं।`
              : undefined,
        };
      }
    }
  }

  // Supabase query for topic / chapter / subject / curated
  let subjectIdsForCurated: string[] | undefined;
  if (source === "curated" && category !== "all") {
    subjectIdsForCurated = resolveCategorySubjectIds(category, catalog.subjects);
    if (subjectIdsForCurated.length === 0) {
      if (allowFallback) {
        const filteredFb = FALLBACK_BATTLE_QUESTIONS.filter((q) =>
          String(q.category || "").toLowerCase().includes(category)
        );
        const pool = filteredFb.length > 0 ? filteredFb : FALLBACK_BATTLE_QUESTIONS;
        return {
          questions: shuffleItems(pool)
            .slice(0, Math.min(requestedCount, pool.length))
            .map(shuffleQuestionOptions),
          availableCount: pool.length,
          source: "fallback",
          warning: `Category "${category}" के लिए कोई matching subject नहीं मिला — sample questions इस्तेमाल हुए।`,
        };
      }
      return {
        questions: [],
        availableCount: 0,
        source: "supabase",
        error: `Category "${category}" के लिए कोई matching subject database में नहीं मिला। कृपया 'By Subject' चुनें।`,
      };
    }
  }

  const sbRes = await fetchSupabaseQuestionsByFilter({
    topicId: source === "topic" ? options.selectedTopicId : undefined,
    chapterId: source === "chapter" ? options.selectedChapterId : undefined,
    subjectId: source === "subject" ? options.selectedSubjectId : undefined,
    subjectIds: source === "curated" ? subjectIdsForCurated : undefined,
    targetCount: requestedCount,
    subjectTitleMap,
  });

  if (sbRes.questions.length > 0) {
    const picked = shuffleItems(sbRes.questions).slice(
      0,
      Math.min(requestedCount, sbRes.questions.length)
    );
    const label =
      source === "topic"
        ? "Topic"
        : source === "chapter"
        ? "Chapter"
        : source === "subject"
        ? "Subject"
        : "Database";
    return {
      questions: picked.map(shuffleQuestionOptions),
      availableCount: sbRes.totalAvailable,
      source: "supabase",
      warning:
        sbRes.totalAvailable < requestedCount
          ? `इस ${label} में सिर्फ ${sbRes.totalAvailable} published questions उपलब्ध हैं (माँगे गए: ${requestedCount})।`
          : undefined,
    };
  }

  // No real questions matched
  if (allowFallback) {
    const filteredFb =
      category === "all"
        ? FALLBACK_BATTLE_QUESTIONS
        : FALLBACK_BATTLE_QUESTIONS.filter((q) =>
            String(q.category || "").toLowerCase().includes(category)
          );
    const pool = filteredFb.length > 0 ? filteredFb : FALLBACK_BATTLE_QUESTIONS;
    return {
      questions: shuffleItems(pool)
        .slice(0, Math.min(requestedCount, pool.length))
        .map(shuffleQuestionOptions),
      availableCount: pool.length,
      source: "fallback",
      warning: sbRes.error
        ? `Cloud questions load नहीं हुए (${sbRes.error}) — sample questions इस्तेमाल हुए।`
        : "कोई matching DB question नहीं मिला — sample questions इस्तेमाल हुए।",
    };
  }

  return {
    questions: [],
    availableCount: 0,
    source: "supabase",
    error:
      sbRes.error ||
      (source === "topic"
        ? "इस Topic में कोई published question नहीं मिला।"
        : source === "chapter"
        ? "इस Chapter में कोई published question नहीं मिला।"
        : source === "subject"
        ? "इस Subject में कोई published question नहीं मिला।"
        : "Database में कोई published question नहीं मिला।"),
  };
}

/**
 * Server-side filtered & paginated question search for CustomQuestionPickerModal.
 * Leverages existing B-tree indexes on subject_id/chapter_id/topic_id and GIN trigram
 * index on `question`.
 */
export async function searchBattleQuestionsAsync(
  params: SearchBattleQuestionsParams
): Promise<SearchBattleQuestionsResult> {
  const limit = Math.min(100, Math.max(10, Number(params.limit) || 30));
  const offset = Math.max(0, Number(params.offset) || 0);
  const search = (params.search || "").trim();

  if (!isSupabaseConfigured()) {
    const lower = search.toLowerCase();
    const filtered = FALLBACK_BATTLE_QUESTIONS.filter((q) => {
      if (!lower) return true;
      return (
        q.text.toLowerCase().includes(lower) ||
        q.options.some((o) => o.toLowerCase().includes(lower)) ||
        String(q.category || "").toLowerCase().includes(lower)
      );
    });
    const slice = filtered.slice(offset, offset + limit);
    return {
      questions: slice,
      totalCount: filtered.length,
      nextOffset: offset + slice.length,
      hasMore: offset + slice.length < filtered.length,
      source: "fallback",
      error: "Supabase is not configured — showing sample questions.",
    };
  }

  try {
    const catalog = await loadBattleCurriculumCatalog({
      preferDirectCloud: params.preferDirectCloud,
    });

    let query = supabase
      .from("questions")
      .select(QUESTION_COLS, { count: "exact" })
      .is("deleted_at", null)
      .eq("approval_status", "published");

    if (params.topicId) query = query.eq("topic_id", params.topicId);
    else if (params.chapterId) query = query.eq("chapter_id", params.chapterId);
    else if (params.subjectId) query = query.eq("subject_id", params.subjectId);

    if (search) {
      const escaped = search.replace(/[%_\\]/g, (m) => `\\${m}`);
      query = query.ilike("question", `%${escaped}%`);
    }

    const { data, count, error } = await query
      .order("id", { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) {
      return {
        questions: [],
        totalCount: 0,
        nextOffset: offset,
        hasMore: false,
        source: "supabase",
        error: error.message,
      };
    }

    const normalized = (data || [])
      .map((row: any) => normalizeQuestionRow(row, catalog.subjectTitleMap))
      .filter(Boolean) as BattleQuestion[];
    const totalCount = Number(count ?? normalized.length);
    const nextOffset = offset + (data?.length || 0);

    return {
      questions: normalized,
      totalCount,
      nextOffset,
      hasMore: nextOffset < totalCount,
      source: "supabase",
    };
  } catch (err: any) {
    return {
      questions: [],
      totalCount: 0,
      nextOffset: offset,
      hasMore: false,
      source: "supabase",
      error: err?.message || "Failed to search questions.",
    };
  }
}
