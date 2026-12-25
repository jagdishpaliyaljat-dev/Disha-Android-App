import { LiveTest, PYQPaper, Question } from "../../../types";

/** Pure helpers for the unified Admin Test Management hub (unit-testable). */

export function moveQuestion(questions: Question[], index: number, direction: -1 | 1): Question[] {
  const target = index + direction;
  if (index < 0 || index >= questions.length || target < 0 || target >= questions.length) {
    return questions;
  }
  const next = [...questions];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function reorderQuestions(questions: Question[], from: number, to: number): Question[] {
  if (from < 0 || from >= questions.length || to < 0 || to >= questions.length || from === to) {
    return questions;
  }
  const next = [...questions];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function normalizeText(text: string): string {
  return (text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Ids that appear more than once, plus questions sharing the same text. */
export function findDuplicateQuestionIds(questions: Question[]): string[] {
  const seenIds = new Set<string>();
  const seenTexts = new Set<string>();
  const duplicates = new Set<string>();
  for (const q of questions) {
    const key = q.id || normalizeText(q.text || q.question || "");
    const textKey = normalizeText(q.text || q.question || "");
    if ((key && seenIds.has(key)) || (textKey && seenTexts.has(textKey))) {
      if (q.id) duplicates.add(q.id);
    }
    if (key) seenIds.add(key);
    if (textKey) seenTexts.add(textKey);
  }
  return Array.from(duplicates);
}

export function validateQuestionDraft(q: Partial<Question>): string | null {
  if (!(q.text || q.question || "").trim()) return "Question text is required.";
  const options = (q.options || []).filter((o) => (o || "").trim().length > 0);
  if (options.length < 2) return "At least 2 options are required.";
  if (typeof q.correctIndex !== "number" || q.correctIndex < 0 || q.correctIndex >= options.length) {
    return "Select a valid correct answer.";
  }
  return null;
}

export function validateTestDraft(input: {
  title: string;
  questions: Question[];
}): string[] {
  const errors: string[] = [];
  if (!input.title.trim()) errors.push("Test title is required.");
  if (!input.questions || input.questions.length === 0) {
    errors.push("Add at least 1 question before saving.");
  }
  (input.questions || []).forEach((q, idx) => {
    const err = validateQuestionDraft(q);
    if (err) errors.push(`Q${idx + 1}: ${err}`);
  });
  return errors;
}

export function buildManualQuestion(input: {
  text: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  topicId?: string;
  chapterId?: string;
  subjectId?: string;
}): Question {
  const now = new Date().toISOString();
  return {
    id: `q_manual_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    topicId: input.topicId || "",
    chapterId: input.chapterId || "",
    subjectId: input.subjectId,
    text: input.text.trim(),
    options: input.options.map((o) => o.trim()).filter(Boolean),
    correctIndex: input.correctIndex,
    correct_answer: input.correctIndex,
    explanation: (input.explanation || "").trim(),
    createdAt: now,
    updatedAt: now,
    isUserAdded: true,
  };
}

export function cloneLiveTest(test: LiveTest, newId: string): LiveTest {
  const now = new Date().toISOString();
  return {
    ...test,
    id: newId,
    title: `${test.title} (Copy)`,
    status: "draft",
    participantCount: 0,
    questions: (test.questions || []).map((q) => ({ ...q, options: [...(q.options || [])] })),
    questionCount: (test.questions || []).length,
    createdAt: now,
    updatedAt: now,
  };
}

export function clonePYQPaper(paper: PYQPaper, newId: string): PYQPaper {
  const now = new Date().toISOString();
  return {
    ...paper,
    id: newId,
    title: `${paper.title} (Copy)`,
    isPublished: false,
    questions: (paper.questions || []).map((q) => ({ ...q, options: [...(q.options || [])] })),
    questionCount: (paper.questions || []).length,
    attemptStats: { totalAttempts: 0, averageScore: 0, highestScore: 0 },
    createdAt: now,
    updatedAt: now,
  };
}

export type LiveTestStatusFilter = "all" | LiveTest["status"];

export function filterLiveTests(
  tests: LiveTest[],
  opts: { query?: string; status?: LiveTestStatusFilter; seriesId?: string }
): LiveTest[] {
  const q = (opts.query || "").trim().toLowerCase();
  return tests.filter((t) => {
    if (opts.status && opts.status !== "all" && t.status !== opts.status) return false;
    if (opts.seriesId && t.seriesId !== opts.seriesId) return false;
    if (!q) return true;
    return (
      (t.title || "").toLowerCase().includes(q) ||
      (t.hindiTitle || "").toLowerCase().includes(q) ||
      (t.examCategory || "").toLowerCase().includes(q)
    );
  });
}

/** A test belongs to a series via its tag OR via the series' testIds list. */
export function testBelongsToSeries(
  test: LiveTest,
  seriesId: string,
  seriesTestIds: string[] = []
): boolean {
  return test.seriesId === seriesId || seriesTestIds.includes(test.id);
}

/**
 * A test belongs directly to a Level 2 Test Series Name when it is NOT inside
 * any Level 3 optional Test Name Series and either its examId matches or its id
 * is listed in directTestIds.
 */
export function testBelongsDirectlyToExamSeries(
  test: LiveTest,
  examSeriesId: string,
  directTestIds: string[] = [],
  childSeriesTestIds: Set<string> = new Set()
): boolean {
  if (test.seriesId || childSeriesTestIds.has(test.id)) return false;
  return test.examId === examSeriesId || directTestIds.includes(test.id);
}

/** Moves an item one step up (-1) or down (+1) by id, returning a new array. */
export function moveItemById<T extends { id: string }>(
  items: T[],
  id: string,
  direction: -1 | 1
): T[] {
  const index = items.findIndex((item) => item.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/** Sorts tests in a series by their explicit position in series.testIds, preserving fallback order for others. */
export function sortTestsBySeriesOrder(
  tests: LiveTest[],
  seriesTestIds: string[] = []
): LiveTest[] {
  if (!seriesTestIds || seriesTestIds.length === 0) return tests;
  const rank = new Map(seriesTestIds.map((id, idx) => [id, idx]));
  return [...tests].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return 0;
  });
}
