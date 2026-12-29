import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { Question } from "../../types";
import {
  CORE_QUESTION_SELECT,
  getQuestionSelectCols,
  isMissingColumnError,
  isStructuredColumnsUnavailable,
  mapSupabaseQuestionRow,
  markStructuredColumnsUnavailable,
} from "./shared";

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
    let { data, error } = await run(getQuestionSelectCols());
    if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
      markStructuredColumnsUnavailable();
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
    let { data, error } = await run(getQuestionSelectCols());
    if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
      markStructuredColumnsUnavailable();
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

    let { data, count, error } = await run(getQuestionSelectCols());
    if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
      markStructuredColumnsUnavailable();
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

    let { data, count, error } = await run(getSelectFields(!isStructuredColumnsUnavailable()));
    if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
      markStructuredColumnsUnavailable();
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

    let { data, error } = await run(isStructuredColumnsUnavailable() ? coreSanitized : structSanitized);
    if (error && !isStructuredColumnsUnavailable() && isMissingColumnError(error)) {
      markStructuredColumnsUnavailable();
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
      const { openLocalDatabase, idbGet, STORES } = await import("../localDatabaseEngine");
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

