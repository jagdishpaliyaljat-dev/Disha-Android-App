import { SubTopic, Question } from "../../types";
import {
  normalizeGenericTable,
  resolveMatchTable,
} from "../tableUtils";

export const CORE_QUESTION_SELECT =
  "id, question, options, correct_answer, explanation, subject_id, chapter_id, topic_id, subtopic_id, exam, year, level, verified, created_at, updated_at";

export const STRUCTURED_QUESTION_SELECT =
  `${CORE_QUESTION_SELECT}, question_type, match_table, table_data, statements, assertion, reason, instruction, passage, sequence_items, important_fact`;

// Cache whether PostgREST currently exposes the structured columns (resets on reload)
let structuredColumnsUnavailable = false;

export function isStructuredColumnsUnavailable(): boolean {
  return structuredColumnsUnavailable;
}

export function markStructuredColumnsUnavailable(): void {
  structuredColumnsUnavailable = true;
}

export function getQuestionSelectCols(): string {
  return structuredColumnsUnavailable ? CORE_QUESTION_SELECT : STRUCTURED_QUESTION_SELECT;
}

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


/**
 * Students read curriculum/MCQs from the local cache + Cloudflare R2 CDN.
 * Direct Supabase curriculum pulls stay available to admins and explicit admin actions only.
 */
export async function isAdminUser(): Promise<boolean> {
  try {
    const { isUserAdmin, loadUserProfile } = await import("../userProfileStorage");
    return isUserAdmin(loadUserProfile());
  } catch {
    return false;
  }
}

export function mapServerSubTopicRow(st: any, questionCount = 0): SubTopic {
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

export function isMissingSubtopicsTableError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || "");
  const msg = String(err.message || "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /relation.*subtopics.*does not exist|could not find the table.*subtopics|schema cache/i.test(msg)
  );
}


export function isUserDraftOrCustom(item: { id?: string; isUserAdded?: boolean; syncStatus?: string } | null | undefined): boolean {
  if (!item) return false;
  if (item.isUserAdded === true || item.syncStatus === 'pending') return true;
  if (item.isUserAdded === false && item.syncStatus !== 'pending') return false;
  const id = String(item.id || '');
  return id.startsWith('draft-') || id.startsWith('qa-') || id.startsWith('qa_') || id.includes('admin_crud') || id.startsWith('subj-') || id.startsWith('custom-');
}

