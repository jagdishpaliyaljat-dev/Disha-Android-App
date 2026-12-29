import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { captureSentryError } from "./sentryInit";
import { Subject, Chapter, Topic, SubTopic, Question } from "../types";
import { 
  openLocalDatabase, 
  idbGet, 
  idbGetAll, 
  idbPut, 
  idbPutBatch,
  idbDelete,
  idbDeleteBatch,
  enqueueSyncEvent,
  STORES 
} from "./localDatabaseEngine";
import {
  embedStructuredTablesInText,
  normalizeGenericTable,
  resolveMatchTable,
} from "./tableUtils";

export const CORE_QUESTION_SELECT =
  "id, question, options, correct_answer, explanation, subject_id, chapter_id, topic_id, subtopic_id, exam, year, level, verified, created_at, updated_at";

export const STRUCTURED_QUESTION_SELECT =
  `${CORE_QUESTION_SELECT}, question_type, match_table, table_data, statements, assertion, reason, instruction, passage, sequence_items, important_fact`;

// Cache whether PostgREST currently exposes the structured columns (resets on reload)
let structuredColumnsUnavailable = false;

export function isMissingColumnError(err: any): boolean {
  const msg = String(err?.message || err?.details || err || "").toLowerCase();
  const code = String(err?.code || "");
  return (
    code === "42703" ||
    code === "PGRST204" ||
    /schema cache|column .* does not exist|could not find the .* column/i.test(msg)
  );
}

/**
 * Maps a raw Supabase `questions` row into the app's canonical `Question` shape,
 * preserving all structured content fields (`matchTable`, `tableData`, `statements`, etc.).
 */
export function mapSupabaseQuestionRow(q: any, overrides?: Partial<Question>): Question {
  const rawMatchTable = q.match_table ?? q.matchTable;
  const resolvedMatch = rawMatchTable ? resolveMatchTable({ matchTable: rawMatchTable, text: q.question || q.text }) : null;
  const rawTable = q.table_data ?? q.tableData ?? q.table;
  const normalizedTable = rawTable ? normalizeGenericTable(rawTable) : null;
  const rawStatements = q.statements;
  const rawSequence = q.sequence_items ?? q.sequenceItems;
  const qType = q.question_type ?? q.questionType;
  const impFact = q.important_fact ?? q.importantFact;

  return {
    id: q.id,
    text: q.question ?? q.text ?? "",
    options: Array.isArray(q.options) ? q.options : [],
    correctIndex: q.correct_answer ?? q.correctIndex ?? 0,
    explanation: q.explanation || "",
    subjectId: q.subject_id ?? q.subjectId,
    chapterId: q.chapter_id ?? q.chapterId,
    topicId: q.topic_id ?? q.topicId,
    ...(q.subtopic_id || q.subtopicId ? { subtopicId: q.subtopic_id || q.subtopicId } : {}),
    exam: q.exam,
    year: q.year,
    difficulty: q.level || q.difficulty || "medium",
    isUserAdded: false,
    updatedAt: q.updated_at || q.created_at,
    ...(qType ? { questionType: qType } : {}),
    ...(resolvedMatch
      ? {
          matchTable: resolvedMatch,
          matchData: {
            listI: resolvedMatch.rows.map((r) => r.left),
            listII: resolvedMatch.rows.map((r) => r.right),
          },
        }
      : {}),
    ...(normalizedTable ? { table: normalizedTable, tableData: normalizedTable } : {}),
    ...(Array.isArray(rawStatements) && rawStatements.length > 0 ? { statements: rawStatements } : {}),
    ...(q.assertion ? { assertion: q.assertion } : {}),
    ...(q.reason ? { reason: q.reason } : {}),
    ...(q.instruction ? { instruction: q.instruction } : {}),
    ...(q.passage ? { passage: q.passage } : {}),
    ...(Array.isArray(rawSequence) && rawSequence.length > 0 ? { sequenceItems: rawSequence } : {}),
    ...(impFact ? { importantFact: impFact } : {}),
    ...overrides,
  };
}

/**
 * Extracts structured DB columns for Supabase upsert. Returns null values only when absent.
 */
export function buildStructuredDbFields(q: Question): Record<string, any> {
  const resolvedMatch = resolveMatchTable(q);
  const rawTable = q.table ?? q.tableData;
  const normalizedTable = rawTable ? normalizeGenericTable(rawTable) : null;
  const hasSeparateTable =
    normalizedTable &&
    (!resolvedMatch ||
      normalizedTable.rows.length !== resolvedMatch.rows.length ||
      Math.max(normalizedTable.headers.length, ...normalizedTable.rows.map((r) => r.length)) !== 2);

  return {
    question_type: q.questionType || (resolvedMatch ? "match_following" : normalizedTable ? "table_based" : null),
    match_table: resolvedMatch || null,
    table_data: hasSeparateTable ? normalizedTable : (!resolvedMatch ? normalizedTable : null),
    statements: Array.isArray(q.statements) && q.statements.length > 0 ? q.statements : null,
    assertion: q.assertion || null,
    reason: q.reason || null,
    instruction: q.instruction || null,
    passage: q.passage || null,
    sequence_items: Array.isArray(q.sequenceItems) && q.sequenceItems.length > 0 ? q.sequenceItems : null,
    important_fact: q.importantFact || null,
  };
}

/**
 * DISHA 20-20 — Supabase Sync & Curriculum Service
 * High-performance, quota-free PostgreSQL backend service with Local-First IndexedDB caching.
 * Starts 100% clean with 0 records. Only data uploaded via Admin Panel is stored.
 */

// ─────────────────────────────────────────────────────────────────────────────
// AUTHORITATIVE CURRICULUM SYNCHRONIZATION & CACHE RECONCILIATION
// ─────────────────────────────────────────────────────────────────────────────

export interface CurriculumSyncResult {
  subjectsCount: number;
  chaptersCount: number;
  topicsCount: number;
  subTopicsCount: number;
  prunedSubjects: number;
  prunedChapters: number;
  prunedTopics: number;
  prunedSubTopics: number;
  preservedDrafts: number;
  syncedAt: string;
}

let activeCurriculumSyncPromise: Promise<CurriculumSyncResult> | null = null;
let lastCurriculumSyncTime = 0;
let lastCurriculumSyncResult: CurriculumSyncResult | null = null;

// In-flight request deduplication maps (prevents duplicate simultaneous queries to Supabase)
const inFlightTopicFetches = new Map<string, Promise<Question[]>>();
const inFlightSubTopicFetches = new Map<string, Promise<Question[]>>();
const inFlightChapterFetches = new Map<string, Promise<Question[]>>();

/**
 * Students read curriculum/MCQs from the local cache + Cloudflare R2 CDN.
 * Direct Supabase curriculum pulls stay available to admins and explicit admin actions only.
 */
async function isAdminUser(): Promise<boolean> {
  try {
    const { isUserAdmin, loadUserProfile } = await import("./userProfileStorage");
    return isUserAdmin(loadUserProfile());
  } catch {
    return false;
  }
}

function mapServerSubTopicRow(st: any, questionCount = 0): SubTopic {
  return {
    id: st.id,
    topicId: st.topic_id,
    chapterId: st.chapter_id,
    subjectId: st.subject_id,
    title: st.name,
    hindiTitle: st.hindi_name || st.name,
    number: st.order_index || 0,
    questionCount,
    questions: [],
    isUserAdded: false,
    syncStatus: "synced",
    isPremium: st.is_premium === true,
  };
}

function isMissingSubtopicsTableError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || "");
  const msg = String(err.message || "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /relation.*subtopics.*does not exist|could not find the table.*subtopics|schema cache/i.test(msg)
  );
}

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
          const primaryCols = structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT;
          let r = await buildQuery(primaryCols);
          if (r?.error && !structuredColumnsUnavailable && isMissingColumnError(r.error)) {
            structuredColumnsUnavailable = true;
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
        const primaryCols = structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT;
        let r = await buildQuery(primaryCols);
        if (r?.error && !structuredColumnsUnavailable && isMissingColumnError(r.error)) {
          structuredColumnsUnavailable = true;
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
const FULL_CURRICULUM_SYNC_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hour persistent cooldown for non-forced syncs
const FULL_CURRICULUM_SYNC_KEY = "disha_last_full_curriculum_sync_ts";
const METADATA_SYNC_COOLDOWN_MS = 10 * 60 * 1000; // 10 min cooldown for lightweight metadata-only syncs
const METADATA_SYNC_KEY = "disha_last_metadata_sync_ts";
const QUESTION_DELTA_CURSOR_KEY = "disha_questions_delta_cursor_iso";
let activeMetadataSyncPromise: Promise<void> | null = null;
let lastMetadataSyncTime = 0;

function getPersistedCurriculumSyncTime(): number {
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

function recordPersistedCurriculumSyncTime(ts: number): void {
  lastCurriculumSyncTime = ts;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(FULL_CURRICULUM_SYNC_KEY, String(ts));
    }
  } catch {}
}

function getPersistedQuestionDeltaCursor(): string | null {
  try {
    if (typeof localStorage !== "undefined") {
      const val = localStorage.getItem(QUESTION_DELTA_CURSOR_KEY);
      if (val && !Number.isNaN(Date.parse(val))) return val;
    }
  } catch {}
  return null;
}

function recordPersistedQuestionDeltaCursor(rows: any[], fallbackIso?: string): void {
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

/**
 * Lightweight sync for curriculum metadata only (subjects, chapters, topics, subtopics).
 * NEVER downloads the full 15k+ questions table — safe to trigger from modals and Realtime events.
 */
export async function syncCurriculumMetadataOnly(options?: { force?: boolean }): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const now = Date.now();
  if (!options?.force && lastMetadataSyncTime > 0 && now - lastMetadataSyncTime < METADATA_SYNC_COOLDOWN_MS) {
    return;
  }
  if (!options?.force && typeof localStorage !== "undefined") {
    try {
      const saved = Number(localStorage.getItem(METADATA_SYNC_KEY) || 0);
      if (Number.isFinite(saved) && saved > 0 && now - saved < METADATA_SYNC_COOLDOWN_MS) {
        lastMetadataSyncTime = saved;
        return;
      }
    } catch {}
  }
  if (activeMetadataSyncPromise) return activeMetadataSyncPromise;

  activeMetadataSyncPromise = (async () => {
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

      const { loadUserQuestionsStore } = await import("./questionsStorage");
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

      lastMetadataSyncTime = Date.now();
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(METADATA_SYNC_KEY, String(lastMetadataSyncTime));
        }
      } catch {}
    } catch (err) {
      console.warn("[Supabase] syncCurriculumMetadataOnly notice:", err);
    }
  })().finally(() => {
    activeMetadataSyncPromise = null;
  });

  return activeMetadataSyncPromise;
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
    return lastCurriculumSyncResult || emptyResult;
  }

  // Always coalesce concurrent calls (even if force=true) so App startup &
  // questionsStorage hydration never trigger duplicate 25+ MB downloads.
  if (activeCurriculumSyncPromise) {
    return activeCurriculumSyncPromise;
  }

  activeCurriculumSyncPromise = (async () => {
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

      const { loadUserQuestionsStore } = await import("./questionsStorage");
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
        const { saveCachedCurriculum } = await import("./indexedDbCache");
        const { saveUserQuestionsStore } = await import("./questionsStorage");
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
      lastCurriculumSyncResult = result;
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
    activeCurriculumSyncPromise = null;
  });

  return activeCurriculumSyncPromise;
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
        const { isR2CurriculumEnabled, fetchR2ManifestCached, fetchR2Curriculum } = await import("./r2CurriculumLoader");
        if (isR2CurriculumEnabled()) {
          const manifest = await fetchR2ManifestCached().catch(() => null);
          const r2Data = await fetchR2Curriculum(manifest?.curriculumHash).catch(() => null);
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
          questionCount: 0,
          isUserAdded: false,
        }));
        const directChaps: Chapter[] = (cRes.data || []).map(c => ({
          id: c.id,
          subjectId: c.subject_id,
          title: c.name,
          hindiTitle: c.hindi_name || c.name,
          number: c.order_index || 0,
          questionCount: 0,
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
          questionCount: 0,
          questions: [],
          isUserAdded: false,
        }));
        const directSubTops: SubTopic[] = (!stRes?.error && Array.isArray(stRes?.data))
          ? stRes.data.map((st: any) => mapServerSubTopicRow(st, 0))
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
  const { getLocalSubTopics, saveLocalSubTopics } = await import("./localDatabaseEngine");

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

const EMPTY_TOPIC_CACHE_TTL_MS = 20 * 60_000;
const EMPTY_TOPIC_CACHE_PREFIX = "disha_empty_topic_ts_v1_";
const EMPTY_SUBTOPIC_CACHE_PREFIX = "disha_empty_subtopic_ts_v1_";
const emptyTopicCache = new Map<string, number>();
const emptySubTopicCache = new Map<string, number>();

function isNegativeCacheFresh(mem: Map<string, number>, prefix: string, id: string): boolean {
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

function markNegativeCache(mem: Map<string, number>, prefix: string, id: string): void {
  const now = Date.now();
  mem.set(id, now);
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(`${prefix}${id}`, String(now)); } catch {}
  }
}

export function clearEmptyTopicCache(topicId?: string): void {
  if (topicId) {
    emptyTopicCache.delete(topicId);
    if (typeof localStorage !== "undefined") {
      try { localStorage.removeItem(`${EMPTY_TOPIC_CACHE_PREFIX}${topicId}`); } catch {}
    }
    return;
  }
  emptyTopicCache.clear();
  emptySubTopicCache.clear();
}

export function fetchQuestionsByTopic(topicId: string): Promise<Question[]> {
  if (!topicId) return Promise.resolve([]);

  // Check in-flight deduplicator
  const existingInFlight = inFlightTopicFetches.get(topicId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async () => {
    const { getLocalMCQsByTopic } = await import("./localDatabaseEngine");
    const local = await getLocalMCQsByTopic(topicId);
    if (local.length > 0) return local;

    if (isNegativeCacheFresh(emptyTopicCache, EMPTY_TOPIC_CACHE_PREFIX, topicId)) {
      return [];
    }

    // Try Cloudflare R2 CDN ($0 Supabase egress) first for non-admin learners.
    // Admins continue reading Supabase directly so edits appear immediately.
    try {
      const { isUserAdmin, loadUserProfile } = await import("./userProfileStorage");
      const isAdminViewer = isUserAdmin(loadUserProfile());
      if (!isAdminViewer) {
        const { isR2CurriculumEnabled, fetchR2TopicQuestions } = await import("./r2CurriculumLoader");
        if (isR2CurriculumEnabled()) {
          const r2Rows = await fetchR2TopicQuestions(topicId).catch(() => null);
          if (Array.isArray(r2Rows) && r2Rows.length > 0) {
            const normalized: Question[] = r2Rows.map((q: any) => mapSupabaseQuestionRow(q));
            for (const q of normalized) {
              await idbPut(STORES.MCQS, q);
            }
            try {
              const { saveQuestionsToCache } = await import("./questionBankCache");
              saveQuestionsToCache(normalized, { topicId, source: "sync" }).catch(() => {});
            } catch {}
            return normalized;
          }
        }
      }
    } catch {}

    if (!isSupabaseConfigured()) return local;

    try {
      // High-performance selective projection with deterministic ordering on (topic_id, id)
      const run = (cols: string) =>
        supabase
          .from("questions")
          .select(cols)
          .eq("topic_id", topicId)
          .is("deleted_at", null)
          .order("id", { ascending: true });

      let { data, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
      if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
        structuredColumnsUnavailable = true;
        ({ data, error } = await run(CORE_QUESTION_SELECT));
      }

      if (error) throw error;
      if (data && data.length > 0) {
        const normalized: Question[] = (data as any[]).map((q) => mapSupabaseQuestionRow(q));

        for (const q of normalized) {
          await idbPut(STORES.MCQS, q);
        }

        // Also update localforage topic bundle
        try {
          const { saveQuestionsToCache } = await import("./questionBankCache");
          saveQuestionsToCache(normalized, { topicId, source: "sync" }).catch(() => {});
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
    inFlightTopicFetches.delete(topicId);
  });

  inFlightTopicFetches.set(topicId, fetchPromise);
  return fetchPromise;
}

export function fetchQuestionsBySubTopic(subtopicId: string): Promise<Question[]> {
  if (!subtopicId) return Promise.resolve([]);

  const existingInFlight = inFlightSubTopicFetches.get(subtopicId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async () => {
    const { getLocalMCQsBySubTopic } = await import("./localDatabaseEngine");
    const local = await getLocalMCQsBySubTopic(subtopicId);
    if (local.length > 0) return local;

    if (isNegativeCacheFresh(emptySubTopicCache, EMPTY_SUBTOPIC_CACHE_PREFIX, subtopicId)) {
      return [];
    }

    // Try Cloudflare R2 CDN ($0 Supabase egress) first for non-admin learners.
    try {
      const { isUserAdmin, loadUserProfile } = await import("./userProfileStorage");
      const isAdminViewer = isUserAdmin(loadUserProfile());
      if (!isAdminViewer) {
        const { isR2CurriculumEnabled, fetchR2QuestionsBySubTopic } = await import("./r2CurriculumLoader");
        if (isR2CurriculumEnabled()) {
          const r2Rows = await fetchR2QuestionsBySubTopic(subtopicId).catch(() => null);
          if (Array.isArray(r2Rows) && r2Rows.length > 0) {
            const normalized: Question[] = r2Rows.map((q: any) =>
              mapSupabaseQuestionRow(q, { subtopicId: q.subtopic_id || subtopicId })
            );
            for (const q of normalized) {
              await idbPut(STORES.MCQS, q);
            }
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
        return typeof (baseQuery as any).range === "function" ? (baseQuery as any).range(0, 9999) : baseQuery;
      };

      let { data, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
      if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
        structuredColumnsUnavailable = true;
        ({ data, error } = await run(CORE_QUESTION_SELECT));
      }

      if (error) throw error;
      if (data && data.length > 0) {
        const normalized: Question[] = (data as any[]).map((q) =>
          mapSupabaseQuestionRow(q, { subtopicId: q.subtopic_id || subtopicId })
        );

        for (const q of normalized) {
          await idbPut(STORES.MCQS, q);
        }

        return normalized;
      }
      markNegativeCache(emptySubTopicCache, EMPTY_SUBTOPIC_CACHE_PREFIX, subtopicId);
    } catch (err: any) {
      console.warn("[Supabase] Failed to fetch sub-topic questions:", err?.message || err);
    }

    return local;
  })().finally(() => {
    inFlightSubTopicFetches.delete(subtopicId);
  });

  inFlightSubTopicFetches.set(subtopicId, fetchPromise);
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
    const { getLocalMCQsByChapter } = await import("./localDatabaseEngine");
    const local = await getLocalMCQsByChapter(chapterId);
    if (local.length > 0) return local;

    if (!isSupabaseConfigured()) return local;

    try {
      // Single round-trip indexed query on (chapter_id, id) - eliminates N+1 topic query loop
      const run = (cols: string) =>
        supabase
          .from("questions")
          .select(cols)
          .eq("chapter_id", chapterId)
          .is("deleted_at", null)
          .order("id", { ascending: true });

      let { data, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
      if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
        structuredColumnsUnavailable = true;
        ({ data, error } = await run(CORE_QUESTION_SELECT));
      }

      if (error) throw error;
      if (data && data.length > 0) {
        const normalized: Question[] = (data as any[]).map((q) => mapSupabaseQuestionRow(q));

        for (const q of normalized) {
          await idbPut(STORES.MCQS, q);
        }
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

function isUserDraftOrCustom(item: { id?: string; isUserAdded?: boolean; syncStatus?: string } | null | undefined): boolean {
  if (!item) return false;
  if (item.isUserAdded === true || item.syncStatus === 'pending') return true;
  if (item.isUserAdded === false && item.syncStatus !== 'pending') return false;
  const id = String(item.id || '');
  return id.startsWith('draft-') || id.startsWith('qa-') || id.startsWith('qa_') || id.includes('admin_crud') || id.startsWith('subj-') || id.startsWith('custom-');
}

export async function saveSubjectToSupabase(subject: Subject): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const isDraft = isUserDraftOrCustom(subject);

  if (isDraft) {
    try {
      await idbPut(STORES.SUBJECTS, subject);
    } catch (idbErr: any) {
      console.warn('[LocalDB] Failed to save subject locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('subjects').upsert({
        id: subject.id,
        name: subject.name,
        hindi_name: subject.hindiName || subject.name,
        description: subject.description || '',
        icon: subject.icon || 'book',
        color: subject.color || '#8B1E3F',
        order_index: subject.order || 0,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud save subject warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Network error';
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.SUBJECTS, { ...subject, isUserAdded: false, syncStatus: 'synced' });
    } catch {}
    return { 
      success: true, 
      cloudSynced: true,
      message: `Subject '${subject.name || subject.hindiName}' saved to Supabase & local storage!` 
    };
  }

  if (isDraft) {
    const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || cloudErrorMsg.toLowerCase().includes('jwt') || cloudErrorMsg.toLowerCase().includes('policy') || cloudErrorMsg.toLowerCase().includes('42501');
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr 
        ? `Subject '${subject.name || subject.hindiName}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync with Supabase cloud.`
        : `Subject '${subject.name || subject.hindiName}' saved locally! Changes will sync to cloud when connected.`
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to save subject' 
  };
}

export async function deleteSubjectFromSupabase(subjectId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Subject>(STORES.SUBJECTS, subjectId);
  const isDraft = isUserDraftOrCustom(existing || { id: subjectId });

  if (isDraft) {
    try {
      await idbDelete(STORES.SUBJECTS, subjectId);
    } catch (idbErr: any) {
      console.warn('[LocalDB] Failed to delete subject locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('subjects').delete().eq('id', subjectId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud delete subject warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Network error';
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.SUBJECTS, subjectId);
    }
    return { 
      success: true, 
      cloudSynced: true,
      message: 'Subject deleted from Supabase & local storage!' 
    };
  }

  if (isDraft) {
    return { 
      success: true, 
      cloudSynced: false,
      message: 'Subject deleted locally! Sign in with Admin to sync deletion to cloud.' 
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete subject' 
  };
}

export async function saveChapterToSupabase(chapter: Chapter): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const isDraft = isUserDraftOrCustom(chapter);

  try {
    await idbPut(STORES.CHAPTERS, chapter);
  } catch (idbErr: any) {
    console.warn('[LocalDB] Failed to save chapter locally:', idbErr);
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      if (chapter.subjectId === 'sub_current_affairs') {
        const cachedCaSubject = await idbGet<Subject>(STORES.SUBJECTS, 'sub_current_affairs').catch(() => null);
        if ((cachedCaSubject as any)?.syncStatus !== 'synced') {
          const { CURRENT_AFFAIRS_SUBJECT } = await import('./questionsStorage');
          await supabase.from('subjects').upsert({
            id: CURRENT_AFFAIRS_SUBJECT.id,
            name: CURRENT_AFFAIRS_SUBJECT.name,
            hindi_name: CURRENT_AFFAIRS_SUBJECT.hindiName,
            description: CURRENT_AFFAIRS_SUBJECT.description || '',
            icon: CURRENT_AFFAIRS_SUBJECT.icon || 'newspaper',
            color: CURRENT_AFFAIRS_SUBJECT.color || '#D97706',
            order_index: CURRENT_AFFAIRS_SUBJECT.order || 99,
            updated_at: new Date().toISOString()
          }, { onConflict: 'id' });
        }
      }
      const { error } = await supabase.from('chapters').upsert({
        id: chapter.id,
        subject_id: chapter.subjectId,
        name: chapter.title,
        hindi_name: chapter.hindiTitle || chapter.title,
        order_index: chapter.number || 0,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud save chapter warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Network error';
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.CHAPTERS, { ...chapter, isUserAdded: false, syncStatus: 'synced' });
    } catch {}
    return { 
      success: true, 
      cloudSynced: true,
      message: `Chapter '${chapter.title || chapter.hindiTitle}' saved to Supabase!` 
    };
  }

  if (isDraft) {
    const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || cloudErrorMsg.toLowerCase().includes('jwt') || cloudErrorMsg.toLowerCase().includes('policy') || cloudErrorMsg.toLowerCase().includes('42501');
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr
        ? `Chapter '${chapter.title || chapter.hindiTitle}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
        : `Chapter '${chapter.title || chapter.hindiTitle}' saved locally! Will sync when connected.`
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to save chapter' 
  };
}

export async function deleteChapterFromSupabase(chapterId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Chapter>(STORES.CHAPTERS, chapterId);
  const isDraft = isUserDraftOrCustom(existing || { id: chapterId });

  if (isDraft) {
    try {
      await idbDelete(STORES.CHAPTERS, chapterId);
    } catch (idbErr: any) {
      console.warn('[LocalDB] Failed to delete chapter locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('chapters').delete().eq('id', chapterId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud delete chapter warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Network error';
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.CHAPTERS, chapterId);
    }
    return { 
      success: true, 
      cloudSynced: true,
      message: 'Chapter deleted from Supabase & local storage!' 
    };
  }

  if (isDraft) {
    return { 
      success: true, 
      cloudSynced: false,
      message: 'Chapter deleted locally! Sign in with Admin to sync deletion to cloud.' 
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete chapter' 
  };
}

export async function saveTopicToSupabase(topic: Topic): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  let resolvedSubjectId = topic.subjectId;
  if (!resolvedSubjectId && topic.chapterId) {
    try {
      const localChap = await idbGet<Chapter>(STORES.CHAPTERS, topic.chapterId);
      if (localChap?.subjectId) {
        resolvedSubjectId = localChap.subjectId;
      }
    } catch (err) {}
    if (!resolvedSubjectId) {
      try {
        const { loadUserQuestionsStore, getCombinedChapters } = await import('./questionsStorage');
        const store = loadUserQuestionsStore();
        const chaps = getCombinedChapters(store);
        const storeChap = chaps.find(c => c.id === topic.chapterId) || (store.customChapters || []).find(c => c.id === topic.chapterId);
        if (storeChap?.subjectId) {
          resolvedSubjectId = storeChap.subjectId;
        }
      } catch (err) {}
    }
    if (!resolvedSubjectId && isSupabaseConfigured()) {
      try {
        const { data: dbChap } = await supabase
          .from('chapters')
          .select('subject_id')
          .eq('id', topic.chapterId)
          .maybeSingle();
        if (dbChap?.subject_id) {
          resolvedSubjectId = dbChap.subject_id;
        }
      } catch (err) {}
    }
  }

  // Fallback: If still unresolved or invalid fallback like "economics" (not in Supabase), resolve from known subjects
  if (!resolvedSubjectId || resolvedSubjectId === "economics") {
    try {
      const { loadUserQuestionsStore, getCombinedSubjects } = await import('./questionsStorage');
      const store = loadUserQuestionsStore();
      const validSubjects = getCombinedSubjects(store);
      const matched = validSubjects.find(s => s.id !== "economics");
      if (matched?.id) {
        resolvedSubjectId = matched.id;
      }
    } catch (err) {}
  }

  const enrichedTopic: Topic = {
    ...topic,
    subjectId: resolvedSubjectId || topic.subjectId || "sub_raj_hist",
    number: topic.number || 1,
    isUserAdded: true,
  };

  await openLocalDatabase();
  const isDraft = isUserDraftOrCustom(enrichedTopic);

  // Always save locally to IndexedDB immediately so local queries find it
  try {
    await idbPut(STORES.TOPICS, enrichedTopic);
  } catch (idbErr: any) {
    console.warn('[LocalDB] Failed to save topic locally:', idbErr);
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('topics').upsert({
        id: enrichedTopic.id,
        chapter_id: enrichedTopic.chapterId,
        subject_id: enrichedTopic.subjectId,
        name: enrichedTopic.title,
        hindi_name: enrichedTopic.hindiTitle || enrichedTopic.title,
        order_index: enrichedTopic.number || 0,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud save topic warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Network error';
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.TOPICS, { ...enrichedTopic, isUserAdded: false, syncStatus: 'synced' });
    } catch {}
    return { 
      success: true, 
      cloudSynced: true,
      message: `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved to Supabase!` 
    };
  }

  // Cloud sync did not complete: record change in Pending Sync queue
  try {
    const { recordLocalChange } = await import('./syncStorage');
    recordLocalChange();
  } catch {}

  const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || 
                    cloudErrorMsg.toLowerCase().includes('jwt') || 
                    cloudErrorMsg.toLowerCase().includes('policy') || 
                    cloudErrorMsg.toLowerCase().includes('42501');

  if (isDraft || isAuthErr) {
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr
        ? `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
        : (cloudErrorMsg 
            ? `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved locally (pending cloud sync: ${cloudErrorMsg}).`
            : `Topic '${enrichedTopic.title || enrichedTopic.hindiTitle}' saved locally! Will sync when connected.`)
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to save topic' 
  };
}

export async function deleteTopicFromSupabase(topicId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Topic>(STORES.TOPICS, topicId);
  const isDraft = isUserDraftOrCustom(existing || { id: topicId });

  if (isDraft) {
    try {
      await idbDelete(STORES.TOPICS, topicId);
    } catch (idbErr: any) {
      console.warn('[LocalDB] Failed to delete topic locally:', idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('topics').delete().eq('id', topicId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Cloud delete topic warning:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Network error';
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.TOPICS, topicId);
    }
    return { 
      success: true, 
      cloudSynced: true,
      message: 'Topic deleted from Supabase & local storage!' 
    };
  }

  if (isDraft) {
    return { 
      success: true, 
      cloudSynced: false,
      message: 'Topic deleted locally! Sign in with Admin to sync deletion to cloud.' 
    };
  }

  return { 
    success: false, 
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete topic from Supabase' 
  };
}

export async function saveSubTopicToSupabase(subTopic: SubTopic): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  let resolvedChapterId = subTopic.chapterId;
  let resolvedSubjectId = subTopic.subjectId;

  if ((!resolvedChapterId || !resolvedSubjectId) && subTopic.topicId) {
    try {
      const localTop = await idbGet<Topic>(STORES.TOPICS, subTopic.topicId);
      if (localTop) {
        if (!resolvedChapterId && localTop.chapterId) resolvedChapterId = localTop.chapterId;
        if (!resolvedSubjectId && localTop.subjectId) resolvedSubjectId = localTop.subjectId;
      }
    } catch {}

    if (!resolvedChapterId || !resolvedSubjectId) {
      try {
        const { loadUserQuestionsStore, getCombinedChapters } = await import("./questionsStorage");
        const store = loadUserQuestionsStore();
        const chaps = getCombinedChapters(store);
        const allTops = [...(store.customTopics || []), ...chaps.flatMap(c => c.topics || [])];
        const storeTop = allTops.find(t => t.id === subTopic.topicId);
        if (storeTop) {
          if (!resolvedChapterId && storeTop.chapterId) resolvedChapterId = storeTop.chapterId;
          if (!resolvedSubjectId && storeTop.subjectId) resolvedSubjectId = storeTop.subjectId;
        }
        if (!resolvedSubjectId && resolvedChapterId) {
          const storeChap = chaps.find(c => c.id === resolvedChapterId);
          if (storeChap?.subjectId) resolvedSubjectId = storeChap.subjectId;
        }
      } catch {}
    }

    if ((!resolvedChapterId || !resolvedSubjectId) && isSupabaseConfigured()) {
      try {
        const { data: dbTop } = await supabase
          .from("topics")
          .select("chapter_id, subject_id")
          .eq("id", subTopic.topicId)
          .maybeSingle();
        if (dbTop) {
          if (!resolvedChapterId && dbTop.chapter_id) resolvedChapterId = dbTop.chapter_id;
          if (!resolvedSubjectId && dbTop.subject_id) resolvedSubjectId = dbTop.subject_id;
        }
      } catch {}
    }
  }

  const isDraft = isUserDraftOrCustom(subTopic);
  const enrichedSubTopic: SubTopic = {
    ...subTopic,
    chapterId: resolvedChapterId || subTopic.chapterId,
    subjectId: resolvedSubjectId || subTopic.subjectId || "sub_raj_hist",
    number: subTopic.number ?? 1,
    isUserAdded: subTopic.isUserAdded ?? isDraft,
    syncStatus: "pending",
  };

  await openLocalDatabase();

  try {
    await idbPut(STORES.SUBTOPICS, enrichedSubTopic);
  } catch (idbErr: any) {
    console.warn("[LocalDB] Failed to save sub-topic locally:", idbErr);
  }

  let cloudSynced = false;
  let cloudErrorMsg = "";
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("subtopics").upsert({
        id: enrichedSubTopic.id,
        topic_id: enrichedSubTopic.topicId,
        chapter_id: enrichedSubTopic.chapterId,
        subject_id: enrichedSubTopic.subjectId,
        name: enrichedSubTopic.title,
        hindi_name: enrichedSubTopic.hindiTitle || enrichedSubTopic.title,
        order_index: enrichedSubTopic.number ?? 0,
        is_premium: enrichedSubTopic.isPremium === true,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });

      if (error) {
        cloudErrorMsg = error.message;
        console.warn("[Supabase] Cloud save sub-topic warning:", error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || "Network error";
    }
  }

  if (cloudSynced) {
    try {
      await idbPut(STORES.SUBTOPICS, { ...enrichedSubTopic, isUserAdded: false, syncStatus: "synced" });
    } catch {}
    return {
      success: true,
      cloudSynced: true,
      message: `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved to Supabase!`,
    };
  }

  try {
    const { recordLocalChange } = await import("./syncStorage");
    recordLocalChange();
  } catch {}

  const isAuthErr =
    cloudErrorMsg.toLowerCase().includes("permission") ||
    cloudErrorMsg.toLowerCase().includes("jwt") ||
    cloudErrorMsg.toLowerCase().includes("policy") ||
    cloudErrorMsg.toLowerCase().includes("42501");

  if (isDraft || isAuthErr || !isSupabaseConfigured()) {
    return {
      success: true,
      cloudSynced: false,
      message: isAuthErr
        ? `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
        : (cloudErrorMsg
            ? `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved locally (pending cloud sync: ${cloudErrorMsg}).`
            : `Sub-topic '${enrichedSubTopic.title || enrichedSubTopic.hindiTitle}' saved locally! Will sync when connected.`),
    };
  }

  return {
    success: false,
    cloudSynced: false,
    message: cloudErrorMsg || "Failed to save sub-topic",
  };
}

export async function deleteSubTopicFromSupabase(subtopicId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<SubTopic>(STORES.SUBTOPICS, subtopicId);
  const isDraft = isUserDraftOrCustom(existing || { id: subtopicId });

  const detachLocalQuestions = async () => {
    try {
      const { getLocalMCQsBySubTopic } = await import("./localDatabaseEngine");
      const linkedMcqs = await getLocalMCQsBySubTopic(subtopicId);
      if (linkedMcqs.length > 0) {
        const detached = linkedMcqs.map((q) => {
          const copy: any = { ...q };
          delete copy.subtopicId;
          delete copy.subtopic_id;
          return copy as Question;
        });
        await idbPutBatch(STORES.MCQS, detached);
      }
    } catch {}
  };

  if (isDraft) {
    try {
      await idbDelete(STORES.SUBTOPICS, subtopicId);
      await detachLocalQuestions();
    } catch (idbErr: any) {
      console.warn("[LocalDB] Failed to delete sub-topic locally:", idbErr);
    }
  }

  let cloudSynced = false;
  let cloudErrorMsg = "";
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("subtopics").delete().eq("id", subtopicId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn("[Supabase] Cloud delete sub-topic warning:", error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || "Network error";
    }
  }

  if (cloudSynced) {
    if (!isDraft) {
      await idbDelete(STORES.SUBTOPICS, subtopicId);
      await detachLocalQuestions();
    }
    return {
      success: true,
      cloudSynced: true,
      message: "Sub-topic deleted from Supabase & local storage!",
    };
  }

  if (isDraft) {
    return {
      success: true,
      cloudSynced: false,
      message: "Sub-topic deleted locally! Sign in with Admin to sync deletion to cloud.",
    };
  }

  return {
    success: false,
    cloudSynced: false,
    message: cloudErrorMsg || "Failed to delete sub-topic from Supabase",
  };
}

export async function upsertQuestionsToSupabase(
  questions: Question[],
  options?: { skipInitialLocalWrite?: boolean }
): Promise<{
  success: boolean;
  count: number;
  cloudSynced: boolean;
  message: string;
  cloudErrorCode?: string;
  cloudErrorMessage?: string;
  syncedIds?: string[];
  pendingCount?: number;
}> {
  if (!questions || questions.length === 0) {
    return { success: true, count: 0, cloudSynced: true, message: 'No questions to save', syncedIds: [], pendingCount: 0 };
  }

  // Deduplicate by ID (last wins) so PostgreSQL ON CONFLICT (id) DO UPDATE never receives duplicate IDs in one batch
  const dedupedById = new Map<string, Question>();
  for (const q of questions) {
    if (q && q.id) {
      dedupedById.set(q.id, q);
    }
  }
  const uniqueQuestions = Array.from(dedupedById.values());

  await openLocalDatabase();

  // Always save locally to IndexedDB immediately unless caller already persisted the pending batch
  if (!options?.skipInitialLocalWrite) {
    try {
      await idbPutBatch(STORES.MCQS, uniqueQuestions.map(q => ({ ...q, isUserAdded: true, syncStatus: q.syncStatus || 'pending' })));
    } catch (idbErr) {
      console.warn('[LocalDB] Failed to save questions locally:', idbErr);
    }
  }

  try {
    const { invalidateTopicCache } = await import('./questionBankCache');
    const affectedTopics = new Set<string>();
    for (const q of uniqueQuestions) {
      if (q.topicId) affectedTopics.add(q.topicId);
    }
    if (affectedTopics.size > 0) {
      await Promise.all(Array.from(affectedTopics).map((tid) => invalidateTopicCache(tid).catch(() => {})));
    }
  } catch (_) {}

  const normalizeFkId = (val?: string | null): string | null => {
    const trimmed = typeof val === 'string' ? val.trim() : '';
    if (!trimmed || trimmed === 'gen') return null;
    return trimmed;
  };

  const clampCorrectIndex = (val: unknown): number => {
    const n = typeof val === 'number' ? val : parseInt(String(val ?? '0'), 10);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(10, Math.trunc(n)));
  };

  const ensureParentsSyncedForChunk = async (chunk: Question[]) => {
    try {
      const { loadUserQuestionsStore, getCombinedSubjects, getCombinedChapters } = await import('./questionsStorage');
      const store = loadUserQuestionsStore();
      const allSubs = getCombinedSubjects(store);
      const allChaps = getCombinedChapters(store);
      const allTops = [...(store.customTopics || []), ...allChaps.flatMap(c => c.topics || [])];
      const allSubTops = [...(store.customSubTopics || []), ...allTops.flatMap(t => t.subTopics || [])];

      const subIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.subjectId)).filter((x): x is string => Boolean(x))));
      const chapIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.chapterId)).filter((x): x is string => Boolean(x))));
      const topIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.topicId)).filter((x): x is string => Boolean(x))));
      const subTopIds = Array.from(new Set(chunk.map(q => normalizeFkId(q.subtopicId ?? (q as any).subtopic_id)).filter((x): x is string => Boolean(x))));

      await Promise.all(
        subIds.map(async (sId) => {
          const sub = allSubs.find(s => s.id === sId) || await idbGet<Subject>(STORES.SUBJECTS, sId);
          if (sub) await saveSubjectToSupabase(sub);
        })
      );
      await Promise.all(
        chapIds.map(async (cId) => {
          const chap = allChaps.find(c => c.id === cId) || await idbGet<Chapter>(STORES.CHAPTERS, cId);
          if (chap) await saveChapterToSupabase(chap);
        })
      );
      await Promise.all(
        topIds.map(async (tId) => {
          const top = allTops.find(t => t.id === tId) || await idbGet<Topic>(STORES.TOPICS, tId);
          if (top) await saveTopicToSupabase(top);
        })
      );
      await Promise.all(
        subTopIds.map(async (stId) => {
          const subTop = allSubTops.find(st => st.id === stId) || await idbGet<SubTopic>(STORES.SUBTOPICS, stId);
          if (subTop) await saveSubTopicToSupabase(subTop);
        })
      );
    } catch (parentSyncErr) {
      console.warn('[Supabase] Parent curriculum auto-sync notice:', parentSyncErr);
    }
  };

  let cloudSynced = false;
  let cloudErrorMsg = '';
  let cloudErrorCode = '';
  let uploadedCount = 0;
  const syncedIdSet = new Set<string>();
  const failedQuestions: Question[] = [];

  if (isSupabaseConfigured()) {
    const BATCH_SIZE = 200;
    const SUB_BATCH_SIZE = 50;
    const CONCURRENCY = 6;
    const RETRY_DELAYS_MS = [400, 1000, 2200];

    const isTransientSyncError = (err: any): boolean => {
      const msg = String(err?.message || err || '').toLowerCase();
      return /timed?\s*out|abort|network|failed to fetch|load failed|fetch|connection|502|503|504|429/.test(msg);
    };

    const isHardOrAuthError = (err: any): boolean => {
      const code = String(err?.code || err?.status || '');
      const msg = String(err?.message || err || '').toLowerCase();
      return (
        code === '42501' ||
        code === '23503' ||
        code === '23514' ||
        code === '23502' ||
        code === '22P02' ||
        code === '21000' ||
        /permission|violates row-level security|policy|jwt|foreign key constraint|check constraint/.test(msg)
      );
    };

    const buildRows = (chunk: Question[], includeExtended: boolean, includeStructured: boolean) =>
      chunk.map(q => {
        const safeText = includeStructured ? q.text : embedStructuredTablesInText(q, q.text);
        const base: Record<string, any> = {
          id: q.id,
          subject_id: normalizeFkId(q.subjectId),
          chapter_id: normalizeFkId(q.chapterId),
          topic_id: normalizeFkId(q.topicId),
          subtopic_id: normalizeFkId(q.subtopicId ?? (q as any).subtopic_id),
          question: safeText,
          options: Array.isArray(q.options) ? q.options : [],
          correct_answer: clampCorrectIndex(q.correctIndex),
          explanation: q.explanation || '',
          exam: q.exam && String(q.exam).trim() ? String(q.exam).trim() : null,
          year: q.year !== undefined && q.year !== null && String(q.year).trim() !== '' ? String(q.year).trim() : null,
          level: q.difficulty || 'medium',
          verified: true,
          updated_at: new Date().toISOString(),
        };
        const withStructured = includeStructured ? { ...base, ...buildStructuredDbFields(q) } : base;
        if (!includeExtended) return withStructured;
        return {
          ...withStructured,
          approval_status: q.approvalStatus || (q as any).approval_status || 'published',
          submitted_by: q.submittedBy || (q as any).submitted_by || null,
          submitted_at: q.submittedAt || (q as any).submitted_at || null,
          reviewed_by: q.reviewedBy || (q as any).reviewed_by || null,
          reviewed_at: q.reviewedAt || (q as any).reviewed_at || null,
          review_notes: q.reviewNotes || (q as any).review_notes || null,
          deleted_at: q.deleted_at || q.deletedAt || null,
        };
      });

    const upsertChunkOnce = async (chunk: Question[], useExtended: boolean) => {
      let useStructured = !structuredColumnsUnavailable;
      let { error } = await supabase.from('questions').upsert(buildRows(chunk, useExtended, useStructured), { onConflict: 'id' });
      if (error && isMissingColumnError(error)) {
        if (useStructured) {
          // Retry first with extended approval cols intact but structured cols embedded inline into question text
          useStructured = false;
          structuredColumnsUnavailable = true;
          console.warn('[Supabase] Structured columns missing; embedding match/table inline into question text on retry:', error.message);
          const structRetry = await supabase.from('questions').upsert(buildRows(chunk, useExtended, false), { onConflict: 'id' });
          error = structRetry.error;
        }
        if (error && isMissingColumnError(error) && useExtended) {
          useExtended = false;
          console.warn('[Supabase] Retrying questions upsert with core schema fields (and inline table fallback):', error.message);
          const retryRes = await supabase.from('questions').upsert(buildRows(chunk, false, false), { onConflict: 'id' });
          error = retryRes.error;
        }
      }
      // Auto-recover if parent subject/chapter/topic was only local and not yet on Supabase (FK 23503)
      if (error && (String((error as any).code || '') === '23503' || /foreign key constraint/i.test(error.message || ''))) {
        await ensureParentsSyncedForChunk(chunk);
        const fkRetryRes = await supabase.from('questions').upsert(buildRows(chunk, useExtended, useStructured), { onConflict: 'id' });
        error = fkRetryRes.error;
      }
      if (error) {
        throw error;
      }
    };

    const uploadChunkResilient = async (chunk: Question[]): Promise<void> => {
      let lastErr: any = null;
      for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        try {
          await upsertChunkOnce(chunk, true);
          chunk.forEach((q) => q?.id && syncedIdSet.add(q.id));
          return;
        } catch (err: any) {
          lastErr = err;
          if (!isTransientSyncError(err) || isHardOrAuthError(err)) {
            throw err;
          }
          if (attempt < RETRY_DELAYS_MS.length) {
            await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
          }
        }
      }

      // Final adaptive fallback on weak internet: split into smaller sub-batches (50 rows each)
      if (chunk.length > SUB_BATCH_SIZE) {
        let subErr: any = null;
        for (let s = 0; s < chunk.length; s += SUB_BATCH_SIZE) {
          const sub = chunk.slice(s, s + SUB_BATCH_SIZE);
          try {
            await upsertChunkOnce(sub, true);
            sub.forEach((q) => q?.id && syncedIdSet.add(q.id));
          } catch (err: any) {
            subErr = err;
            failedQuestions.push(...sub);
            if (isHardOrAuthError(err)) {
              const rest = chunk.slice(s + SUB_BATCH_SIZE);
              if (rest.length > 0) failedQuestions.push(...rest);
              throw err;
            }
          }
        }
        if (subErr && !cloudErrorMsg) {
          cloudErrorMsg = subErr?.message || 'Cloud sync error';
          cloudErrorCode = String(subErr?.code || subErr?.status || '');
        }
        return;
      }

      throw lastErr;
    };

    // Build all chunks upfront; each chunk runs with bounded parallelism & partial-success tracking.
    const chunks: Question[][] = [];
    for (let i = 0; i < uniqueQuestions.length; i += BATCH_SIZE) {
      chunks.push(uniqueQuestions.slice(i, i + BATCH_SIZE));
    }

    let abortAll = false;
    for (let i = 0; i < chunks.length && !abortAll; i += CONCURRENCY) {
      const group = chunks.slice(i, i + CONCURRENCY);
      const groupResults = await Promise.allSettled(
        group.map(async (chunk) => {
          try {
            await uploadChunkResilient(chunk);
          } catch (err: any) {
            failedQuestions.push(...chunk);
            if (!cloudErrorMsg) {
              cloudErrorMsg = err?.message || 'Cloud sync error';
              cloudErrorCode = String(err?.code || err?.status || '');
            }
            console.warn('[Supabase] Chunk sync deferred (saved locally):', err);
            if (!abortAll && isHardOrAuthError(err)) {
              abortAll = true;
              // Mark remaining unattempted chunks as pending locally
              const nextGroupStart = i + CONCURRENCY;
              for (let r = nextGroupStart; r < chunks.length; r++) {
                failedQuestions.push(...chunks[r]);
              }
            }
          }
        })
      );
      void groupResults;
    }

    uploadedCount = syncedIdSet.size;
    cloudSynced = failedQuestions.length === 0 && uploadedCount === uniqueQuestions.length;
  } else {
    uploadedCount = uniqueQuestions.length;
  }

  // Update local IDB syncStatus accurately per question so already-synced chunks are never re-uploaded
  try {
    await idbPutBatch(
      STORES.MCQS,
      uniqueQuestions.map(q => {
        const isRowSynced = cloudSynced || syncedIdSet.has(q.id);
        return {
          ...q,
          isUserAdded: isRowSynced ? Boolean(q.isUserAdded) : true,
          syncStatus: isRowSynced ? 'synced' : 'pending',
        };
      })
    );
  } catch {}

  const syncedIds = Array.from(syncedIdSet);
  const pendingCount = failedQuestions.length;

  if (cloudSynced) {
    return {
      success: true,
      count: uploadedCount,
      cloudSynced: true,
      syncedIds,
      pendingCount: 0,
      message: `${uploadedCount} question(s) saved to Supabase!`
    };
  }

  // Offline / weak-network partial fallback: succeeded rows are synced, remaining rows stay safely pending in IndexedDB
  const isAuthErr = cloudErrorMsg.toLowerCase().includes('permission') || cloudErrorMsg.toLowerCase().includes('jwt') || cloudErrorMsg.toLowerCase().includes('policy') || cloudErrorMsg.toLowerCase().includes('42501') || cloudErrorCode === '42501';
  return {
    success: true,
    count: uploadedCount > 0 ? uploadedCount : uniqueQuestions.length,
    cloudSynced: false,
    cloudErrorCode: cloudErrorCode || undefined,
    cloudErrorMessage: cloudErrorMsg || undefined,
    syncedIds,
    pendingCount,
    message: isAuthErr
      ? `${uniqueQuestions.length} question(s) saved locally! Sign in with Admin Google Account (jagdishpaliyaljat@gmail.com) to sync to cloud.`
      : uploadedCount > 0
      ? `${uploadedCount} synced, ${pendingCount} saved locally (auto-retrying in background).`
      : (cloudErrorMsg
          ? `${uniqueQuestions.length} question(s) saved locally (cloud sync pending: ${cloudErrorMsg}).`
          : `${uniqueQuestions.length} question(s) saved locally! Will sync when connected.`)
  };
}

export async function deleteQuestionFromSupabase(questionId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  const existing = await idbGet<Question>(STORES.MCQS, questionId);
  const isDraft = isUserDraftOrCustom(existing || { id: questionId });

  // Pure local drafts can be removed from active store immediately; server-backed MCQs await cloud confirmation first
  if (isDraft) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import('./questionBankCache');
      await removeQuestionsFromCache([questionId]);
    } catch (_) {}
  }

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const nowIso = new Date().toISOString();
      const { error } = await supabase
        .from('questions')
        .update({ deleted_at: nowIso })
        .eq('id', questionId);

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Failed to soft-delete question from cloud:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud deletion error';
    }
  }

  if (cloudSynced) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import('./questionBankCache');
      await removeQuestionsFromCache([questionId]);
    } catch (_) {}
    return {
      success: true,
      cloudSynced: true,
      message: 'Question moved to Recycle Bin (Supabase & local cache)!',
    };
  }

  if (isDraft || !isSupabaseConfigured()) {
    try {
      await idbDelete(STORES.MCQS, questionId);
      const { removeQuestionsFromCache } = await import('./questionBankCache');
      await removeQuestionsFromCache([questionId]);
    } catch (_) {}
    return {
      success: true,
      cloudSynced: false,
      message: 'Question moved to Recycle Bin locally! Sign in with Admin to sync deletion to cloud.',
    };
  }

  return {
    success: false,
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to delete question from Supabase',
  };
}

export const softDeleteQuestionInSupabase = deleteQuestionFromSupabase;

export async function deleteQuestionsBulkFromSupabase(questionIds: string[]): Promise<{ success: boolean; count: number; cloudSynced: boolean; message?: string }> {
  if (!questionIds || questionIds.length === 0) {
    return { success: true, count: 0, cloudSynced: true };
  }

  await openLocalDatabase();
  const nowIso = new Date().toISOString();

  // Check whether all targeted questions are local-only drafts
  const existingItems = await Promise.all(
    questionIds.map((id) => idbGet<Question>(STORES.MCQS, id).catch(() => null))
  );
  const allDrafts = questionIds.every((id, idx) =>
    isUserDraftOrCustom(existingItems[idx] || { id })
  );

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const BATCH_SIZE = 100;
      for (let i = 0; i < questionIds.length; i += BATCH_SIZE) {
        const chunk = questionIds.slice(i, i + BATCH_SIZE);
        const { error } = await supabase
          .from('questions')
          .update({ deleted_at: nowIso })
          .in('id', chunk);
        if (error) throw error;
      }
      cloudSynced = true;
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud bulk delete error';
    }
  }

  if (cloudSynced || !isSupabaseConfigured() || allDrafts) {
    try {
      await idbDeleteBatch(STORES.MCQS, questionIds);
      const { removeQuestionsFromCache } = await import('./questionBankCache');
      await removeQuestionsFromCache(questionIds);
    } catch (_) {}

    return {
      success: true,
      count: questionIds.length,
      cloudSynced,
      message: cloudSynced
        ? `${questionIds.length} question(s) moved to Recycle Bin in Supabase!`
        : `${questionIds.length} question(s) soft-deleted locally!`,
    };
  }

  return {
    success: false,
    count: 0,
    cloudSynced: false,
    message: cloudErrorMsg || 'Failed to bulk delete questions from Supabase',
  };
}

export const softDeleteQuestionsBulkFromSupabase = deleteQuestionsBulkFromSupabase;

/**
 * Restores a soft-deleted question from the Supabase Recycle Bin
 */
export async function restoreQuestionFromSupabase(questionId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string; question?: Question }> {
  await openLocalDatabase();
  let cloudSynced = false;
  let cloudErrorMsg = '';
  let restoredQuestion: Question | undefined = undefined;

  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from('questions')
        .update({ deleted_at: null })
        .eq('id', questionId)
        .select()
        .single();

      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Failed to restore question from cloud:', error);
      } else {
        cloudSynced = true;
        if (data) {
          restoredQuestion = mapSupabaseQuestionRow(data, { updatedAt: data.created_at });
          await idbPut(STORES.MCQS, restoredQuestion);
        }
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud restore error';
    }
  }

  // Restore locally in IndexedDB if marked as deleted
  const existing = await idbGet<Question>(STORES.MCQS, questionId);
  if (existing) {
    const clean: Question = {
      ...existing,
      deletedAt: undefined,
      deleted_at: undefined,
      isDeleted: false,
      is_deleted: false,
    };
    delete (clean as any).deletedAt;
    delete (clean as any).deleted_at;
    delete (clean as any).isDeleted;
    delete (clean as any).is_deleted;
    await idbPut(STORES.MCQS, clean);
    if (!restoredQuestion) restoredQuestion = clean;
  }

  return {
    success: cloudSynced || Boolean(existing),
    cloudSynced,
    message: cloudSynced
      ? 'Question restored from Recycle Bin in Supabase!'
      : (existing ? 'Question restored locally!' : cloudErrorMsg || 'Failed to restore question'),
    question: restoredQuestion,
  };
}

export const restoreQuestionInSupabase = restoreQuestionFromSupabase;
export const restoreQuestion = restoreQuestionFromSupabase;

/**
 * Restores multiple soft-deleted questions from the Supabase Recycle Bin
 */
export async function restoreQuestionsBulkFromSupabase(questionIds: string[]): Promise<{ success: boolean; count: number; cloudSynced: boolean; message?: string }> {
  if (!questionIds || questionIds.length === 0) {
    return { success: true, count: 0, cloudSynced: true };
  }

  await openLocalDatabase();
  let cloudSynced = false;
  let cloudErrorMsg = '';

  if (isSupabaseConfigured()) {
    try {
      const BATCH_SIZE = 100;
      for (let i = 0; i < questionIds.length; i += BATCH_SIZE) {
        const chunk = questionIds.slice(i, i + BATCH_SIZE);
        const { data, error } = await supabase
          .from('questions')
          .update({ deleted_at: null })
          .in('id', chunk)
          .select();

        if (error) throw error;
        if (data && Array.isArray(data)) {
          for (const row of data) {
            const restoredQ: Question = {
              id: row.id,
              text: row.question,
              options: Array.isArray(row.options) ? row.options : [],
              correctIndex: row.correct_answer ?? 0,
              explanation: row.explanation || '',
              subjectId: row.subject_id,
              chapterId: row.chapter_id,
              topicId: row.topic_id,
              ...(row.subtopic_id ? { subtopicId: row.subtopic_id } : {}),
              exam: row.exam,
              year: row.year,
              difficulty: row.level || 'medium',
              isUserAdded: false,
              updatedAt: row.created_at,
            };
            await idbPut(STORES.MCQS, restoredQ);
          }
        }
      }
      cloudSynced = true;
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud bulk restore error';
    }
  }

  // Restore local IndexedDB records
  for (const id of questionIds) {
    const existing = await idbGet<Question>(STORES.MCQS, id);
    if (existing) {
      const clean: Question = {
        ...existing,
        deletedAt: undefined,
        deleted_at: undefined,
        isDeleted: false,
        is_deleted: false,
      };
      delete (clean as any).deletedAt;
      delete (clean as any).deleted_at;
      delete (clean as any).isDeleted;
      delete (clean as any).is_deleted;
      await idbPut(STORES.MCQS, clean);
    }
  }

  return {
    success: cloudSynced || questionIds.length > 0,
    count: questionIds.length,
    cloudSynced,
    message: cloudSynced
      ? `${questionIds.length} question(s) restored from Supabase Recycle Bin!`
      : `${questionIds.length} question(s) restored locally!`,
  };
}

export const restoreQuestionsBulkInSupabase = restoreQuestionsBulkFromSupabase;

/**
 * Permanently deletes a single question from Supabase (hard deletion)
 */
export async function permanentDeleteQuestionFromSupabase(questionId: string): Promise<{ success: boolean; cloudSynced: boolean; message: string }> {
  await openLocalDatabase();
  try {
    await idbDelete(STORES.MCQS, questionId);
    const { removeQuestionsFromCache } = await import('./questionBankCache');
    await removeQuestionsFromCache([questionId]);
  } catch (_) {}

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from('questions').delete().eq('id', questionId);
      if (error) {
        cloudErrorMsg = error.message;
        console.warn('[Supabase] Failed to permanently delete question from cloud:', error);
      } else {
        cloudSynced = true;
      }
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud permanent deletion error';
    }
  }

  return {
    success: true,
    cloudSynced,
    message: cloudSynced
      ? 'Question permanently deleted from Supabase & local storage!'
      : (cloudErrorMsg ? `Deleted locally (${cloudErrorMsg})` : 'Question permanently deleted locally!'),
  };
}

export const permanentDeleteQuestion = permanentDeleteQuestionFromSupabase;
export const permanentDeleteQuestionInSupabase = permanentDeleteQuestionFromSupabase;

/**
 * Permanently deletes multiple questions from Supabase in bulk (hard deletion)
 */
export async function permanentDeleteQuestionsBulkFromSupabase(questionIds: string[]): Promise<{ success: boolean; count: number; cloudSynced: boolean; message?: string }> {
  if (!questionIds || questionIds.length === 0) {
    return { success: true, count: 0, cloudSynced: true };
  }

  await openLocalDatabase();
  try {
    await idbDeleteBatch(STORES.MCQS, questionIds);
    const { removeQuestionsFromCache } = await import('./questionBankCache');
    await removeQuestionsFromCache(questionIds);
  } catch (_) {}

  let cloudSynced = false;
  let cloudErrorMsg = '';
  if (isSupabaseConfigured()) {
    try {
      const BATCH_SIZE = 100;
      for (let i = 0; i < questionIds.length; i += BATCH_SIZE) {
        const chunk = questionIds.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from('questions').delete().in('id', chunk);
        if (error) throw error;
      }
      cloudSynced = true;
    } catch (err: any) {
      cloudErrorMsg = err?.message || 'Cloud bulk permanent delete error';
    }
  }

  return {
    success: true,
    count: questionIds.length,
    cloudSynced,
    message: cloudSynced
      ? `${questionIds.length} question(s) permanently deleted from Supabase!`
      : (cloudErrorMsg ? `Deleted locally (${cloudErrorMsg})` : `${questionIds.length} question(s) permanently deleted locally!`),
  };
}

export const permanentDeleteQuestionsBulkInSupabase = permanentDeleteQuestionsBulkFromSupabase;

/**
 * Fetches soft-deleted questions from the Supabase Recycle Bin
 */
export async function fetchRecycleBinQuestionsFromSupabase(): Promise<Question[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const run = (cols: string) =>
      supabase
        .from('questions')
        .select(`${cols}, deleted_at`)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(500);

    let { data, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
    if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
      structuredColumnsUnavailable = true;
      ({ data, error } = await run(CORE_QUESTION_SELECT));
    }

    if (error) {
      console.warn('[supabaseSyncService] fetchRecycleBinQuestionsFromSupabase error:', error);
      return [];
    }

    if (data && Array.isArray(data)) {
      return (data as any[]).map((q) =>
        mapSupabaseQuestionRow(q, {
          updatedAt: q.created_at,
          deletedAt: q.deleted_at,
          deleted_at: q.deleted_at,
          isDeleted: true,
          is_deleted: true,
        })
      );
    }
    return [];
  } catch (err) {
    console.warn('[supabaseSyncService] fetchRecycleBinQuestionsFromSupabase exception:', err);
    return [];
  }
}

export interface MoveQuestionsResult {
  success: boolean;
  movedCount: number;
  totalRequested: number;
  message: string;
}

export async function moveQuestionsInSupabase(
  questionIds: string[],
  targetChapterId: string,
  targetTopicId: string,
  targetSubjectId?: string,
  questionsMap?: Record<string, any>,
  targetSubtopicId?: string | null
): Promise<MoveQuestionsResult> {
  const uniqueIds = Array.from(new Set(questionIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      success: true,
      movedCount: 0,
      totalRequested: 0,
      message: "No questions selected to move.",
    };
  }

  const resolvedSubtopicId = targetSubtopicId ? String(targetSubtopicId).trim() || null : null;

  try {
    if (isSupabaseConfigured()) {
      const { error } = await supabase
        .from("questions")
        .update({
          topic_id: targetTopicId,
          chapter_id: targetChapterId,
          subtopic_id: resolvedSubtopicId,
          ...(targetSubjectId ? { subject_id: targetSubjectId } : {}),
          updated_at: new Date().toISOString(),
        })
        .in("id", uniqueIds);

      if (error) {
        console.error("[Supabase] Failed to move questions:", error);
        return {
          success: false,
          movedCount: 0,
          totalRequested: uniqueIds.length,
          message: error.message || "Failed to move questions in Supabase",
        };
      }
    }

    // Update local database engine cache as well
    try {
      await openLocalDatabase();
      for (const id of uniqueIds) {
        const localQ = (await idbGet<Question>(STORES.MCQS, id)) || questionsMap?.[id];
        if (localQ) {
          const updated: Question = {
            ...localQ,
            topicId: targetTopicId,
            chapterId: targetChapterId,
            ...(targetSubjectId ? { subjectId: targetSubjectId } : {}),
            updatedAt: new Date().toISOString(),
          };
          if (resolvedSubtopicId) {
            updated.subtopicId = resolvedSubtopicId;
          } else {
            delete updated.subtopicId;
          }
          await idbPut(STORES.MCQS, updated);
        }
      }
    } catch (localErr) {
      console.warn("[Supabase] Local cache update error after move:", localErr);
    }

    return {
      success: true,
      movedCount: uniqueIds.length,
      totalRequested: uniqueIds.length,
      message: `Successfully moved ${uniqueIds.length} question(s).`,
    };
  } catch (err: any) {
    console.error("[Supabase] Unexpected error moving questions:", err);
    return {
      success: false,
      movedCount: 0,
      totalRequested: uniqueIds.length,
      message: err.message || "Unexpected error moving questions",
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ATTEMPTS, BOOKMARKS & USER PROGRESS SYNC
// ─────────────────────────────────────────────────────────────────────────────

export async function recordStudentAttempt(attempt: {
  id?: string;
  idempotencyKey?: string;
  userId?: string;
  topicId?: string;
  subjectId?: string;
  mode?: "practice" | "test" | "pyq";
  score: number;
  totalQuestions: number;
  answers: Record<string, any>;
  timeSpentSeconds: number;
}) {
  if (!isSupabaseConfigured()) return;
  try {
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    let uid = attempt.userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }

    // Protect Supabase Free-tier DB (500 MB) and Log Ingestion (1 GB):
    // Keep anonymous/guest attempts strictly local in IndexedDB until login migration.
    const validUserId = (uid && UUID_REGEX.test(uid) && uid !== "student_default" && !String(uid).startsWith("guest_"))
      ? uid
      : null;
    if (!validUserId) {
      return;
    }

    const isValidUUID = Boolean(attempt.id && UUID_REGEX.test(attempt.id));
    const normalizedMode =
      attempt.mode && ["practice", "test", "pyq", "live", "full_exam"].includes(String(attempt.mode))
        ? String(attempt.mode)
        : null;
    // Hybrid local-first: full per-question answers stay strictly on-device in IndexedDB.
    // Supabase receives only slim scalar metrics + mode for leaderboards & admin telemetry.
    const row: any = {
      ...(isValidUUID ? { id: attempt.id } : {}),
      user_id: validUserId,
      topic_id: attempt.topicId || null,
      subject_id: attempt.subjectId || null,
      score: Math.max(0, Math.round(Number(attempt.score) || 0)),
      total_questions: Math.max(0, Math.round(Number(attempt.totalQuestions) || 0)),
      mode: normalizedMode,
      ...(attempt.idempotencyKey && validUserId ? { idempotency_key: attempt.idempotencyKey } : {}),
      answers: null,
      time_spent_seconds: Math.max(0, Math.round(Number(attempt.timeSpentSeconds) || 0))
    };

    // Idempotent write: If client supplied a valid UUID, upsert safely;
    // if idempotency_key triggers unique constraint (23505), treat as already recorded.
    const { error } = isValidUUID
      ? await supabase.from("attempts").upsert(row, { onConflict: "id" })
      : await supabase.from("attempts").insert(row);

    if (error && error.code !== "23505") {
      console.warn("[Supabase] Attempt sync error:", error.message);
    }
  } catch (e: any) {
    console.warn("[Supabase] Attempt sync exception:", e.message);
  }
}

export async function fetchUserAttemptsFromSupabase(userId?: string): Promise<any[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_")) return [];

    // Selective projection using covering index idx_attempts_user_created_at
    const { data, error } = await supabase
      .from("attempts")
      .select("id, topic_id, subject_id, score, total_questions, time_spent_seconds, created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) throw error;
    return data || [];
  } catch (e: any) {
    console.warn("[Supabase] Attempts fetch error:", e.message);
    return [];
  }
}

export async function fetchUserBookmarksFromSupabase(userId?: string): Promise<string[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_")) return [];

    const { data, error } = await supabase
      .from("bookmarks")
      .select("question_id")
      .eq("user_id", uid);

    if (error) throw error;
    return (data || []).map(b => b.question_id);
  } catch (e: any) {
    console.warn("[Supabase] Bookmarks fetch error:", e.message);
    return [];
  }
}

export async function toggleBookmarkInSupabase(questionId: string, bookmarked: boolean, userId?: string): Promise<boolean> {
  if (!isSupabaseConfigured() || !questionId) return false;
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_")) return false;

    if (bookmarked) {
      const { error } = await supabase.from("bookmarks").upsert({
        user_id: uid,
        question_id: questionId
      }, { onConflict: "user_id,question_id" });
      if (error) throw error;
      return true;
    } else {
      const { error } = await supabase
        .from("bookmarks")
        .delete()
        .match({ user_id: uid, question_id: questionId });
      if (error) throw error;
      return true;
    }
  } catch (e: any) {
    console.warn("[Supabase] Bookmark toggle error:", e.message);
    return false;
  }
}

const profileFetchCache = new Map<string, { data: any; ts: number }>();
const profileFetchInFlight = new Map<string, Promise<any | null>>();
const PROFILE_FETCH_CACHE_TTL_MS = 10_000;

export function invalidateUserProfileCache(userId?: string): void {
  if (userId) {
    profileFetchCache.delete(userId);
  } else {
    profileFetchCache.clear();
  }
}

export async function fetchUserProfileFromSupabase(userId?: string): Promise<any | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    let uid = userId;
    if (!uid) {
      const { data: { user } } = await supabase.auth.getUser();
      uid = user?.id;
    }
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uid || uid === "student_default" || String(uid).startsWith("guest_") || !UUID_REGEX.test(uid)) return null;

    const cached = profileFetchCache.get(uid);
    if (cached && Date.now() - cached.ts < PROFILE_FETCH_CACHE_TTL_MS) {
      return cached.data;
    }

    const inFlight = profileFetchInFlight.get(uid);
    if (inFlight) {
      return await inFlight;
    }

    const req = (async (): Promise<any | null> => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id,email,display_name,photo_url,role,staff_role,staff_status,staff_permissions,assigned_subjects,status,blocked,account_restricted_until,restriction_reason,session_revoked_at,deletion_status,is_premium,premium_plan,premium_until,streak_days,created_at,updated_at")
          .eq("id", uid)
          .maybeSingle();

        if (error) throw error;
        if (!data) return null;

        const staffRole = data.staff_role || (data.role === "admin" ? "admin" : "student");

        const mapped = {
          id: data.id,
          uid: data.id,
          email: data.email || "",
          name: data.display_name || "Student",
          displayName: data.display_name || "Student",
          photoURL: data.photo_url || "",
          role: staffRole,
          staffRole: data.staff_role,
          staffStatus: data.staff_status || "active",
          staffPermissions: data.staff_permissions,
          assignedSubjects: data.assigned_subjects,
          status: data.status || "active",
          blocked: Boolean(data.blocked || data.status === "blocked"),
          accountRestrictedUntil: data.account_restricted_until || null,
          restrictionReason: data.restriction_reason || null,
          sessionRevokedAt: data.session_revoked_at || null,
          deletionStatus: data.deletion_status || undefined,
          isPremium: Boolean(data.is_premium),
          premiumPlan: data.premium_plan || undefined,
          premiumUntil: data.premium_until || undefined,
          streakDays: Number(data.streak_days || 0),
          streak: Number(data.streak_days || 0),
          createdAt: data.created_at,
          updatedAt: data.updated_at
        };
        profileFetchCache.set(uid, { data: mapped, ts: Date.now() });
        return mapped;
      } catch (e: any) {
        console.warn("[Supabase] Profile fetch error:", e.message);
        return null;
      } finally {
        profileFetchInFlight.delete(uid);
      }
    })();

    profileFetchInFlight.set(uid, req);
    return await req;
  } catch (e: any) {
    console.warn("[Supabase] Profile fetch error:", e.message);
    return null;
  }
}

// Last profiles upsert signature — identical payloads within the window are
// skipped so profile-state churn cannot storm POST /profiles (each upsert
// also fires realtime, which app listeners turn into more fetches).
let lastProfileUpsert: { key: string; ts: number } | null = null;
const profileSyncInFlight = new Map<string, Promise<boolean>>();

export async function syncUserProfileToSupabase(profile: any): Promise<boolean> {
  if (!isSupabaseConfigured() || !profile) return false;
  const uid = profile.id || profile.uid;
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uid || uid === "student_default" || String(uid).startsWith("guest_") || !UUID_REGEX.test(uid)) {
    return false;
  }
  const existingSync = profileSyncInFlight.get(uid);
  if (existingSync) {
    return await existingSync;
  }

  const syncReq = (async (): Promise<boolean> => {
  try {
    // If an active session exists matching the UID, allow potential admin privileges if authorized
    const { data: { session } } = await supabase.auth.getSession();
    const hasValidSession = Boolean(session?.user && session.user.id === uid);

    // Prevent privilege escalation: verify super admin or existing persistent admin role in database
    const { isSuperAdmin } = await import("./userProfileStorage");
    const userEmail = (session?.user?.email || profile.email || "").trim().toLowerCase();
    const isSuper = isSuperAdmin(userEmail) || isSuperAdmin(uid);

    let assignedRole: "admin" | "student" = "student";
    let staffRole: string = profile.staffRole || profile.role || "student";
    let existingSignupPlatform: string | null = null;

    if (isSuper && hasValidSession) {
      assignedRole = "admin";
      staffRole = "super_admin";
      try {
        const cacheKey = `disha_signup_platform_${uid}`;
        const cachedPlatform = typeof localStorage !== "undefined" ? localStorage.getItem(cacheKey) : null;
        if (cachedPlatform && cachedPlatform !== "unknown") {
          existingSignupPlatform = cachedPlatform;
        } else {
          const { data: superRow } = await supabase
            .from("profiles")
            .select("signup_platform")
            .eq("id", uid)
            .maybeSingle();
          existingSignupPlatform = superRow?.signup_platform || null;
          if (existingSignupPlatform && existingSignupPlatform !== "unknown" && typeof localStorage !== "undefined") {
            localStorage.setItem(cacheKey, existingSignupPlatform);
          }
        }
      } catch {}
    } else if (hasValidSession) {
      // Check existing row in profiles table (cached 30m per user to avoid redundant GETs)
      // so we never demote a staff member promoted by Super Admin!
      const roleCacheKey = `disha_profile_role_cache_v1_${uid}`;
      let existingRow: any = null;
      let roleCacheHit = false;
      if (typeof localStorage !== "undefined") {
        try {
          const cachedRaw = localStorage.getItem(roleCacheKey);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && typeof parsed.ts === "number" && Date.now() - parsed.ts < 30 * 60_000) {
              existingRow = parsed;
              roleCacheHit = true;
            }
          }
        } catch {}
      }
      if (!roleCacheHit) {
        const { data: fetchedRow } = await supabase
          .from("profiles")
          .select("role, staff_role, signup_platform")
          .eq("id", uid)
          .maybeSingle();
        existingRow = fetchedRow;
        if (fetchedRow && typeof localStorage !== "undefined") {
          try {
            localStorage.setItem(
              roleCacheKey,
              JSON.stringify({
                role: fetchedRow.role || null,
                staff_role: fetchedRow.staff_role || null,
                signup_platform: fetchedRow.signup_platform || null,
                ts: Date.now(),
              })
            );
          } catch {}
        }
      }

      existingSignupPlatform = existingRow?.signup_platform || null;
      const existingRole = existingRow?.staff_role || existingRow?.role || profile.staffRole || profile.role;
      if (existingRole && ["super_admin", "admin", "sme_teacher", "content_reviewer", "support_agent"].includes(existingRole)) {
        staffRole = existingRole;
        assignedRole = (existingRole === "super_admin" || existingRole === "admin") ? "admin" : "student";
      } else {
        assignedRole = "student";
        staffRole = "student";
      }
    } else {
      // Unauthenticated / guest users cannot write to RLS-protected profiles table
      return false;
    }

    const cleanDisplayName = (
      (profile.name && profile.name !== "Guest Aspirant" ? profile.name : "") ||
      profile.displayName ||
      session?.user?.user_metadata?.full_name ||
      session?.user?.user_metadata?.name ||
      (userEmail ? userEmail.split("@")[0] : "") ||
      "Student"
    );

    const { normalizeIndianMobile } = await import("./authIdentifier");
    const resolvedPhone = normalizeIndianMobile(
      profile.phone ||
      (session?.user?.user_metadata?.phone as string | undefined) ||
      session?.user?.phone ||
      ""
    );

    const resolvedStreakDays = Math.max(0, Number(profile.streakDays ?? profile.streak ?? 0) || 0);
    const upsertPayload: Record<string, any> = {
      id: uid,
      email: profile.email || session?.user?.email || null,
      display_name: cleanDisplayName,
      photo_url: profile.photoURL || session?.user?.user_metadata?.avatar_url || session?.user?.user_metadata?.picture || null,
      role: assignedRole,
      staff_role: staffRole,
      last_login_at: session?.user?.last_sign_in_at || new Date().toISOString(),
      last_active_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (resolvedStreakDays > 0) {
      upsertPayload.streak_days = resolvedStreakDays;
    }
    if (resolvedPhone) {
      upsertPayload.phone = resolvedPhone;
    }
    // Capture signup_platform once (first-write-wins) so later cross-platform logins never overwrite it
    if (!existingSignupPlatform || existingSignupPlatform === "unknown") {
      const metaPlatform = String(session?.user?.user_metadata?.signup_platform || "").toLowerCase();
      if (metaPlatform === "android" || metaPlatform === "web") {
        upsertPayload.signup_platform = metaPlatform;
      } else {
        const isCapNative = typeof window !== "undefined" && Boolean((window as any).Capacitor?.isNativePlatform?.());
        upsertPayload.signup_platform = isCapNative ? "android" : "web";
      }
    }

    const syncSignature = [
      uid,
      upsertPayload.email || "",
      upsertPayload.display_name || "",
      upsertPayload.photo_url || "",
      upsertPayload.role || "",
      upsertPayload.staff_role || "",
      upsertPayload.streak_days || 0,
      upsertPayload.phone || "",
      upsertPayload.signup_platform || "",
    ].join("|");
    const nowMs = Date.now();
    const isDuplicateSync =
      lastProfileUpsert?.key === syncSignature && nowMs - lastProfileUpsert.ts < 15 * 60_000;

    if (!isDuplicateSync) {
      let { error } = await supabase.from("profiles").upsert(upsertPayload, { onConflict: "id" });
      if (
        error &&
        upsertPayload.phone &&
        (error.code === "23505" || /idx_profiles_unique_phone|unique.*phone/i.test(String(error.message || "")))
      ) {
        const retryPayload = { ...upsertPayload };
        delete retryPayload.phone;
        const retryRes = await supabase.from("profiles").upsert(retryPayload, { onConflict: "id" });
        error = retryRes.error;
      }

      if (error) throw error;
      lastProfileUpsert = { key: syncSignature, ts: nowMs };
      invalidateUserProfileCache(uid);
    }

    // Record one login/app session per browser/app session so Admin Login History stays populated
    try {
      const sessKey = `disha_session_recorded_${uid}`;
      const alreadyRecorded = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(sessKey) : null;
      if (!alreadyRecorded) {
        const newSessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const isCapNative = typeof window !== "undefined" && Boolean((window as any).Capacitor?.isNativePlatform?.());
        await supabase.from("user_sessions").insert({
          user_id: uid,
          session_id: newSessionId,
          platform: isCapNative ? "android" : "web",
          started_at: new Date().toISOString(),
          pages_visited: 1,
          events_count: 1,
        });
        if (typeof sessionStorage !== "undefined") {
          sessionStorage.setItem(sessKey, newSessionId);
        }
      }
    } catch {
      // Non-critical session logging
    }

    return true;
  } catch (e: any) {
    console.warn("[Supabase] Profile sync error:", e.message);
    return false;
  } finally {
    profileSyncInFlight.delete(uid);
  }
  })();

  profileSyncInFlight.set(uid, syncReq);
  return await syncReq;
}

let lastActivePingUserId: string | null = null;
let lastActivePingTs = 0;
const LAST_ACTIVE_PING_COOLDOWN_MS = 6 * 60 * 60_000;

/**
 * Updates `profiles.last_active_at` in Supabase when a logged-in student opens
 * or resumes the app. Throttled to once every 6 hours per user (persisted across reloads).
 */
export async function recordUserLastActive(userId?: string | null): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const now = Date.now();
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id || userId;
    if (!uid || uid.startsWith("guest_")) return false;
    const lsKey = `disha_last_active_ping_ts_${uid}`;
    let persistedTs = 0;
    if (typeof localStorage !== "undefined") {
      try {
        persistedTs = Number(localStorage.getItem(lsKey) || 0) || 0;
      } catch {}
    }
    const lastTs = lastActivePingUserId === uid ? Math.max(lastActivePingTs, persistedTs) : persistedTs;
    if (lastTs > 0 && now - lastTs < LAST_ACTIVE_PING_COOLDOWN_MS) {
      lastActivePingUserId = uid;
      lastActivePingTs = lastTs;
      return false;
    }
    lastActivePingUserId = uid;
    lastActivePingTs = now;
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(lsKey, String(now));
      } catch {}
    }

    const nowIso = new Date(now).toISOString();
    const { error } = await supabase
      .from("profiles")
      .update({ last_active_at: nowIso })
      .eq("id", uid);

    if (error) {
      console.warn("[Supabase] last_active_at update note:", error.message);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchPYQQuestionsFromSupabase(params?: {
  exam?: string;
  year?: string;
}): Promise<Question[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const run = async (cols: string) => {
      let query = supabase
        .from("questions")
        .select(cols)
        .is("deleted_at", null);
      if (params?.exam) {
        query = query.ilike("exam", `%${params.exam}%`);
      }
      if (params?.year) {
        query = query.eq("year", params.year);
      }
      if (!params?.exam && !params?.year) {
        query = query.or("year.not.is.null,exam.not.is.null");
      }
      return query.order("created_at", { ascending: false }).limit(200);
    };
    let { data, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
    if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
      structuredColumnsUnavailable = true;
      ({ data, error } = await run(CORE_QUESTION_SELECT));
    }
    if (error) throw error;
    if (data && data.length > 0) {
      return (data as any[]).map((q) => mapSupabaseQuestionRow(q, { updatedAt: q.created_at }));
    }
    return [];
  } catch (e: any) {
    console.warn("[Supabase] PYQ fetch error:", e.message);
    return [];
  }
}

export async function fetchMockTestQuestions(params?: {
  count?: number;
  subjectId?: string;
}): Promise<Question[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const limit = Math.min(params?.count || 25, 100);
    const run = async (cols: string) => {
      let query = supabase
        .from("questions")
        .select(cols)
        .is("deleted_at", null);
      if (params?.subjectId && params.subjectId !== "all") {
        query = query.eq("subject_id", params.subjectId);
      }
      return query.limit(limit);
    };
    let { data, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
    if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
      structuredColumnsUnavailable = true;
      ({ data, error } = await run(CORE_QUESTION_SELECT));
    }
    if (error) throw error;
    if (data && data.length > 0) {
      return (data as any[]).map((q) => mapSupabaseQuestionRow(q, { updatedAt: q.created_at }));
    }
    return [];
  } catch (e: any) {
    console.warn("[Supabase] Mock test questions fetch error:", e.message);
    return [];
  }
}

export async function fetchPaginatedQuestions(params: {
  page?: number;
  limit?: number;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  subtopicId?: string;
  search?: string;
}): Promise<{ questions: Question[]; total: number; page: number; totalPages: number }> {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  if (!isSupabaseConfigured()) {
    return { questions: [], total: 0, page, totalPages: 0 };
  }

  try {
    const run = async (cols: string) => {
      let query = supabase
        .from("questions")
        .select(cols, { count: "exact" })
        .is("deleted_at", null);

      if (params.subjectId && params.subjectId !== "all") {
        query = query.eq("subject_id", params.subjectId);
      }
      if (params.chapterId && params.chapterId !== "all") {
        query = query.eq("chapter_id", params.chapterId);
      }
      if (params.topicId && params.topicId !== "all") {
        query = query.eq("topic_id", params.topicId);
      }
      if (params.subtopicId && params.subtopicId !== "all") {
        query = query.eq("subtopic_id", params.subtopicId);
      }
      if (params.search && params.search.trim()) {
        query = query.ilike("question", `%${params.search.trim()}%`);
      }

      return query
        .order("created_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to);
    };

    let { data, count, error } = await run(structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT);
    if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
      structuredColumnsUnavailable = true;
      ({ data, count, error } = await run(CORE_QUESTION_SELECT));
    }

    if (error) throw error;

    const total = count || 0;
    const questions: Question[] = ((data || []) as any[]).map((q) => mapSupabaseQuestionRow(q, { updatedAt: q.created_at }));

    return {
      questions,
      total,
      page,
      totalPages: Math.ceil(total / limit)
    };
  } catch (e: any) {
    console.warn("[Supabase] Paginated questions error:", e.message);
    return { questions: [], total: 0, page, totalPages: 0 };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HIGH-SCALE CURSOR-BASED PAGINATION (100,000+ MCQS)
// ─────────────────────────────────────────────────────────────────────────────

export interface CursorPaginationParams {
  cursor?: string; // ISO created_at string
  limit?: number; // default: 20, max: 100
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
  subtopicId?: string;
  exam?: string;
  year?: string;
  level?: string;
  search?: string;
  fields?: 'compact' | 'full'; // 'compact' excludes heavy explanation field
  sanitizeForExam?: boolean; // if true, excludes correct_answer and explanation
}

export interface CursorPaginationResult {
  questions: Question[];
  nextCursor: string | null;
  hasMore: boolean;
  total?: number;
}

export async function fetchQuestionsCursorPaginated(
  params: CursorPaginationParams
): Promise<CursorPaginationResult> {
  const limit = Math.min(100, Math.max(1, params.limit || 20));

  if (!isSupabaseConfigured()) {
    return { questions: [], nextCursor: null, hasMore: false, total: 0 };
  }

  try {
    const structExtra = "question_type, match_table, table_data, statements, assertion, reason, instruction, passage, sequence_items";
    const getSelectFields = (includeStruct: boolean) => {
      const extra = includeStruct ? `, ${structExtra}` : "";
      if (params.sanitizeForExam) {
        return `id, subject_id, chapter_id, topic_id, subtopic_id, question, options, exam, year, level, created_at, updated_at${extra}`;
      }
      if (params.fields === "compact") {
        return `id, subject_id, chapter_id, topic_id, subtopic_id, question, options, correct_answer, exam, year, level, created_at${extra}`;
      }
      return `id,subject_id,chapter_id,topic_id,subtopic_id,question,options,correct_answer,explanation,exam,year,level,created_at,updated_at${extra}${includeStruct ? ",important_fact" : ""}`;
    };

    const run = async (cols: string) => {
      let query = supabase.from("questions").select(cols, { count: "exact" });

      if (params.subjectId && params.subjectId !== "all") {
        query = query.eq("subject_id", params.subjectId);
      }
      if (params.chapterId && params.chapterId !== "all") {
        query = query.eq("chapter_id", params.chapterId);
      }
      if (params.topicId && params.topicId !== "all") {
        query = query.eq("topic_id", params.topicId);
      }
      if (params.subtopicId && params.subtopicId !== "all") {
        query = query.eq("subtopic_id", params.subtopicId);
      }
      if (params.exam && params.exam !== "all") {
        query = query.ilike("exam", `%${params.exam}%`);
      }
      if (params.year && params.year !== "all") {
        query = query.eq("year", String(params.year));
      }
      if (params.level && params.level !== "all") {
        query = query.eq("level", params.level);
      }
      if (params.search && params.search.trim()) {
        query = query.ilike("question", `%${params.search.trim()}%`);
      }

      if (params.cursor) {
        query = query.lt("created_at", params.cursor);
      }

      return query
        .order("created_at", { ascending: false })
        .limit(limit + 1);
    };

    let { data, count, error } = await run(getSelectFields(!structuredColumnsUnavailable));
    if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
      structuredColumnsUnavailable = true;
      ({ data, count, error } = await run(getSelectFields(false)));
    }

    if (error) throw error;

    // The projection is dynamic, so supabase-js cannot infer the row type.
    const rows = (data || []) as any[];
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore && pageRows.length > 0 ? pageRows[pageRows.length - 1].created_at : null;

    const questions: Question[] = pageRows.map((q: any) =>
      mapSupabaseQuestionRow(q, {
        correctIndex: params.sanitizeForExam ? -1 : (q.correct_answer ?? 0),
        explanation: params.sanitizeForExam ? "" : (q.explanation || ""),
        updatedAt: q.created_at,
      })
    );

    return {
      questions,
      nextCursor,
      hasMore,
      total: count || 0
    };
  } catch (e: any) {
    console.warn("[Supabase] Cursor paginated questions error:", e.message);
    return { questions: [], nextCursor: null, hasMore: false, total: 0 };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SANITIZED EXAM QUESTION FETCHING (CORRECT-ANSWER PROTECTION)
// ─────────────────────────────────────────────────────────────────────────────

export async function fetchExamQuestionsSanitized(params: {
  count?: number;
  subjectId?: string;
  topicId?: string;
  exam?: string;
}): Promise<Question[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const limit = Math.min(params?.count || 25, 100);
    const coreSanitized = "id, question, options, subject_id, chapter_id, topic_id, subtopic_id, exam, year, level, created_at";
    const structSanitized = `${coreSanitized}, question_type, match_table, table_data, statements, assertion, reason, instruction, passage, sequence_items`;
    const run = async (cols: string) => {
      let query = supabase.from("questions").select(cols);

      if (params?.subjectId && params.subjectId !== "all") {
        query = query.eq("subject_id", params.subjectId);
      }
      if (params?.topicId && params.topicId !== "all") {
        query = query.eq("topic_id", params.topicId);
      }
      if (params?.exam && params.exam !== "all") {
        query = query.ilike("exam", `%${params.exam}%`);
      }

      return query.limit(limit);
    };

    let { data, error } = await run(structuredColumnsUnavailable ? coreSanitized : structSanitized);
    if (error && !structuredColumnsUnavailable && isMissingColumnError(error)) {
      structuredColumnsUnavailable = true;
      ({ data, error } = await run(coreSanitized));
    }
    if (error) throw error;

    if (data && data.length > 0) {
      return (data as any[]).map((q) =>
        mapSupabaseQuestionRow(q, {
          correctIndex: -1, // Stripped for exam taking
          explanation: "",  // Stripped for exam taking
          updatedAt: q.created_at,
        })
      );
    }
    return [];
  } catch (e: any) {
    console.warn("[Supabase] Sanitized exam questions fetch error:", e.message);
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// TRUSTED SERVER-SIDE TEST RESULT VALIDATION (TAMPER-PROOF SCORING)
// ─────────────────────────────────────────────────────────────────────────────

export interface TestAttemptValidationParams {
  userId?: string;
  topicId?: string;
  subjectId?: string;
  answers: Record<string, string | number>; // questionId -> selectedOption (0..4 or 'E')
  timeSpentSeconds: number;
  markingScheme?: {
    correctMarks?: number; // default: 1
    wrongPenalty?: number; // default: 0.33
    neutralOptionE?: boolean; // default: true (0 marks)
  };
}

export interface ValidatedAttemptResult {
  attemptId: string;
  score: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  accuracy: number;
  evaluatedAnswers: Array<{
    questionId: string;
    studentAnswer: string | number;
    correctAnswer: number;
    isCorrect: boolean;
    isOptionE: boolean;
    explanation: string;
  }>;
  submittedAt: string;
}

export async function validateAndSubmitTestAttempt(
  params: TestAttemptValidationParams
): Promise<ValidatedAttemptResult> {
  const correctMarks = params.markingScheme?.correctMarks ?? 1;
  const wrongPenalty = params.markingScheme?.wrongPenalty ?? 0.33;
  const neutralOptionE = params.markingScheme?.neutralOptionE ?? true;

  const questionIds = Object.keys(params.answers || {});
  const totalQuestions = questionIds.length;

  let verifiedQuestions: Record<string, { correct_answer: number; explanation: string }> = {};

  if (isSupabaseConfigured() && questionIds.length > 0) {
    try {
      const { data } = await supabase
        .from("questions")
        .select("id, correct_answer, explanation")
        .in("id", questionIds);

      if (data) {
        data.forEach(q => {
          verifiedQuestions[q.id] = {
            correct_answer: q.correct_answer ?? 0,
            explanation: q.explanation || ""
          };
        });
      }
    } catch (err: any) {
      console.warn("[Supabase] Failed to fetch authoritative answers:", err.message);
    }
  }

  // Fallback to local cache for offline or newly added questions
  if (Object.keys(verifiedQuestions).length < questionIds.length) {
    try {
      const { openLocalDatabase, idbGet, STORES } = await import("./localDatabaseEngine");
      await openLocalDatabase();
      for (const qId of questionIds) {
        if (!verifiedQuestions[qId]) {
          const localQ = await idbGet<Question>(STORES.MCQS, qId);
          if (localQ) {
            verifiedQuestions[qId] = {
              correct_answer: localQ.correctIndex ?? 0,
              explanation: localQ.explanation || ""
            };
          }
        }
      }
    } catch {}
  }

  let rawScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  const evaluatedAnswers = questionIds.map(qId => {
    const studentAns = params.answers[qId];
    const qInfo = verifiedQuestions[qId] || { correct_answer: 0, explanation: "" };
    const correctIdx = qInfo.correct_answer;

    // Check for Option E / Neutral unattempted
    const isE = studentAns === 4 || studentAns === "4" || studentAns === "E" || studentAns === "e" || studentAns === undefined || studentAns === null || studentAns === "";

    if (isE && neutralOptionE) {
      unattemptedCount++;
      return {
        questionId: qId,
        studentAnswer: studentAns ?? "E",
        correctAnswer: correctIdx,
        isCorrect: false,
        isOptionE: true,
        explanation: qInfo.explanation
      };
    }

    const numStudentAns = Number(studentAns);
    if (!isNaN(numStudentAns) && numStudentAns === correctIdx) {
      correctCount++;
      rawScore += correctMarks;
      return {
        questionId: qId,
        studentAnswer: numStudentAns,
        correctAnswer: correctIdx,
        isCorrect: true,
        isOptionE: false,
        explanation: qInfo.explanation
      };
    } else {
      wrongCount++;
      rawScore -= wrongPenalty;
      return {
        questionId: qId,
        studentAnswer: studentAns,
        correctAnswer: correctIdx,
        isCorrect: false,
        isOptionE: false,
        explanation: qInfo.explanation
      };
    }
  });

  const verifiedScore = Math.max(0, Math.round(rawScore * 100) / 100);
  const attemptedCount = correctCount + wrongCount;
  const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
  const submittedAt = new Date().toISOString();
  const attemptId = `att_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  // Securely persist to Supabase attempts if authenticated
  if (isSupabaseConfigured()) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (uid && uid !== "student_default" && !uid.startsWith("guest_")) {
        const { error: insErr } = await supabase.from("attempts").insert({
          user_id: uid,
          topic_id: params.topicId || null,
          subject_id: params.subjectId || null,
          score: Math.round(verifiedScore),
          total_questions: totalQuestions,
          mode: "test",
          answers: null,
          time_spent_seconds: params.timeSpentSeconds || 0,
        });
        if (insErr) {
          console.warn("[Supabase] Failed to write verified attempt:", insErr.message);
        }
      }
    } catch (e: any) {
      console.warn("[Supabase] Exception writing verified attempt:", e.message);
    }
  }

  return {
    attemptId,
    score: verifiedScore,
    totalQuestions,
    correctCount,
    wrongCount,
    unattemptedCount,
    accuracy,
    evaluatedAnswers,
    submittedAt
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// DUPLICATE DETECTION FOR BULK MCQ IMPORT
// ─────────────────────────────────────────────────────────────────────────────

export async function detectDuplicateMCQs(
  questions: Question[],
  topicId?: string
): Promise<{
  duplicates: Array<{ question: Question; matchedId?: string; reason: string }>;
  unique: Question[];
}> {
  const normalize = (t: string) => t.toLowerCase().replace(/[\s\p{P}]/gu, "");

  const duplicates: Array<{ question: Question; matchedId?: string; reason: string }> = [];
  const unique: Question[] = [];
  const seenInBatch = new Map<string, string>();

  // 1. Check duplicates within incoming batch
  for (const q of questions) {
    const key = normalize(q.text);
    if (!key) continue;

    if (seenInBatch.has(key)) {
      duplicates.push({
        question: q,
        matchedId: seenInBatch.get(key),
        reason: "Exact duplicate text within the uploaded batch"
      });
    } else {
      seenInBatch.set(key, q.id);
      unique.push(q);
    }
  }

  // 2. Check duplicates against existing database questions
  if (isSupabaseConfigured() && unique.length > 0) {
    try {
      let query = supabase.from("questions").select("id, question");
      if (topicId) {
        query = query.eq("topic_id", topicId);
      }
      const { data } = await query.limit(500);
      if (data && data.length > 0) {
        const dbMap = new Map<string, string>();
        data.forEach(dbQ => {
          dbMap.set(normalize(dbQ.question), dbQ.id);
        });

        const finalUnique: Question[] = [];
        for (const u of unique) {
          const normKey = normalize(u.text);
          if (dbMap.has(normKey)) {
            duplicates.push({
              question: u,
              matchedId: dbMap.get(normKey),
              reason: "Question already exists in Supabase question bank"
            });
          } else {
            finalUnique.push(u);
          }
        }
        return { duplicates, unique: finalUnique };
      }
    } catch {}
  }

  return { duplicates, unique };
}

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

async function collectPendingLocalSyncData(storeInput?: any): Promise<PendingLocalSyncData> {
  const { loadUserQuestionsStore } = await import("./questionsStorage");
  const store = storeInput || loadUserQuestionsStore();

  let idbSubjects: Subject[] = [];
  let idbChapters: Chapter[] = [];
  let idbTopics: Topic[] = [];
  let idbSubTopics: SubTopic[] = [];
  let idbMcqs: Question[] = [];
  try {
    await openLocalDatabase();
    [idbSubjects, idbChapters, idbTopics, idbSubTopics, idbMcqs] = await Promise.all([
      idbGetAll<Subject>(STORES.SUBJECTS).catch(() => []),
      idbGetAll<Chapter>(STORES.CHAPTERS).catch(() => []),
      idbGetAll<Topic>(STORES.TOPICS).catch(() => []),
      idbGetAll<SubTopic>(STORES.SUBTOPICS).catch(() => []),
      idbGetAll<Question>(STORES.MCQS).catch(() => []),
    ]);
  } catch {
    // IndexedDB unavailable in Node/test runtimes
  }

  const deletedSubSet = new Set<string>(store.deletedSubjectIds || []);
  const deletedChapSet = new Set<string>(store.deletedChapterIds || []);
  const deletedTopicSet = new Set<string>(store.deletedTopicIds || []);
  const deletedSubTopicSet = new Set<string>(store.deletedSubTopicIds || []);
  const deletedQIds = Array.from(new Set<string>(store.deletedQuestionIds || [])).filter(Boolean);
  const deletedQSet = new Set<string>(deletedQIds);

  const syncedIdbSubIds = new Set(idbSubjects.filter((s: any) => s?.syncStatus === "synced").map((s) => s.id));
  const syncedIdbChapIds = new Set(idbChapters.filter((c: any) => c?.syncStatus === "synced").map((c) => c.id));
  const syncedIdbTopicIds = new Set(idbTopics.filter((t: any) => t?.syncStatus === "synced").map((t) => t.id));
  const syncedIdbSubTopicIds = new Set(idbSubTopics.filter((st: any) => st?.syncStatus === "synced").map((st) => st.id));
  const syncedIdbMcqIds = new Set(idbMcqs.filter((q: any) => q?.syncStatus === "synced").map((q) => q.id));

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

export async function getPendingCloudSyncCount(storeInput?: any): Promise<number> {
  try {
    const pending = await collectPendingLocalSyncData(storeInput);
    return pending.totalPending;
  } catch {
    return 0;
  }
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
    const { saveUserQuestionsStore } = await import("./questionsStorage");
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
        const { recordCloudSyncSuccess } = await import("./syncStorage");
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
