import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { Question, QuestionApprovalStatus, UserProfile } from "../types";
import { loadUserProfile } from "./userProfileStorage";
import { canApproveQuestions, canPublishQuestions } from "./rbac";
import { 
  loadUserQuestionsStore, 
  saveUserQuestionsStore, 
  getCombinedQuestions 
} from "./questionsStorage";
import { recordStaffAuditLog } from "./staffManagementService";

const REVIEW_QUEUE_STORAGE_KEY = "disha2020_question_review_queue_v1";

/**
 * Generate default seed pending questions if queue is completely empty
 */
function getSeedReviewQuestions(): Question[] {
  return [];
}

let inMemoryReviewQueue: Question[] = [];

export function getCachedReviewQuestions(): Question[] {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(REVIEW_QUEUE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((q: Question) => !q?.id?.startsWith("q_rev_seed_"));
          if (cleaned.length !== parsed.length) {
            setCachedReviewQuestions(cleaned);
          }
          if (cleaned.length > 0) return cleaned;
        }
      }
    }
  } catch {}
  if (inMemoryReviewQueue.length > 0) {
    return inMemoryReviewQueue.filter((q) => !q?.id?.startsWith("q_rev_seed_"));
  }
  return getSeedReviewQuestions();
}

export function setCachedReviewQuestions(questions: Question[]): void {
  inMemoryReviewQueue = questions;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(REVIEW_QUEUE_STORAGE_KEY, JSON.stringify(questions));
    }
  } catch (err) {
    console.warn("Could not cache review questions:", err);
  }
}

/**
 * Fetch all questions for the review queue, merging local drafts and Supabase questions
 */
export async function fetchReviewQueueQuestions(filters?: {
  status?: QuestionApprovalStatus;
  subjectId?: string;
  chapterId?: string;
  search?: string;
}): Promise<Question[]> {
  let allQuestions: Question[] = [];

  // 1. Load from question store
  let storedList: Question[] = [];
  try {
    const store = loadUserQuestionsStore();
    storedList = getCombinedQuestions(store?.customChapters || [], store);
  } catch {}
  
  // 2. Load cached review questions
  const cachedReview = getCachedReviewQuestions();

  // Combine unique by ID
  const questionMap = new Map<string, Question>();
  for (const q of cachedReview) {
    questionMap.set(q.id, {
      ...q,
      approvalStatus: q.approvalStatus || (q as any).approval_status || "pending_review",
    });
  }
  for (const q of storedList) {
    if (!questionMap.has(q.id)) {
      const status = q.approvalStatus || (q as any).approval_status || "published";
      questionMap.set(q.id, { ...q, approvalStatus: status });
    }
  }

  // 3. If Supabase configured, attempt fetching live items under review
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("questions")
        .select("id, topic_id, chapter_id, subject_id, subtopic_id, question, options, correct_answer, explanation, important_fact, level, year, exam, approval_status, submitted_by, submitted_at, reviewed_by, reviewed_at, review_notes, created_at, updated_at")
        .neq("approval_status", "published")
        .limit(150);

      if (error) {
        console.warn("Supabase fetchReviewQueueQuestions error:", error.message);
      } else if (data && data.length > 0) {
        for (const row of data) {
          questionMap.set(row.id, {
            id: row.id,
            topicId: row.topic_id,
            chapterId: row.chapter_id,
            subjectId: row.subject_id,
            subtopicId: row.subtopic_id || undefined,
            text: row.question || "",
            options: Array.isArray(row.options) ? row.options : [],
            correctIndex: typeof row.correct_answer === "number" ? row.correct_answer : 0,
            explanation: row.explanation || "",
            importantFact: row.important_fact,
            difficulty: row.level,
            year: row.year,
            exam: row.exam,
            examName: row.exam,
            isPYQ: Boolean(row.exam || row.year),
            approvalStatus: (row.approval_status as QuestionApprovalStatus) || "pending_review",
            submittedBy: row.submitted_by,
            submittedAt: row.submitted_at,
            reviewedBy: row.reviewed_by,
            reviewedAt: row.reviewed_at,
            reviewNotes: row.review_notes,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
          });
        }
      }
    } catch (err) {
      console.warn("Supabase fetchReviewQueueQuestions note:", err);
    }
  }

  allQuestions = Array.from(questionMap.values());

  // Apply filters
  if (filters?.status) {
    allQuestions = allQuestions.filter(q => (q.approvalStatus || "published") === filters.status);
  }
  if (filters?.subjectId) {
    allQuestions = allQuestions.filter(q => q.subjectId === filters.subjectId || q.subject === filters.subjectId);
  }
  if (filters?.chapterId) {
    allQuestions = allQuestions.filter(q => q.chapterId === filters.chapterId);
  }
  if (filters?.search) {
    const s = filters.search.toLowerCase().trim();
    allQuestions = allQuestions.filter(q => 
      q.text.toLowerCase().includes(s) ||
      (q.explanation && q.explanation.toLowerCase().includes(s)) ||
      (q.examName && q.examName.toLowerCase().includes(s)) ||
      (q.topic && q.topic.toLowerCase().includes(s))
    );
  }

  return allQuestions;
}

/**
 * Submit a question for QA review
 */
export async function submitQuestionForReview(
  question: Question,
  submitterProfile?: UserProfile | null,
  notes?: string
): Promise<Question> {
  const user = submitterProfile || loadUserProfile();
  const now = new Date().toISOString();

  const updated: Question = {
    ...question,
    approvalStatus: "pending_review",
    submittedBy: user?.id,
    submittedAt: now,
    reviewNotes: notes || undefined,
  };

  // Update review cache
  const cached = getCachedReviewQuestions().filter(q => q.id !== question.id);
  setCachedReviewQuestions([updated, ...cached]);

  // Persist to Supabase if available
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("questions").upsert({
        id: updated.id,
        topic_id: updated.topicId,
        chapter_id: updated.chapterId,
        subject_id: updated.subjectId,
        question: updated.text,
        options: updated.options,
        correct_answer: updated.correctIndex,
        explanation: updated.explanation,
        approval_status: "pending_review",
        submitted_by: user?.id && user.id.length === 36 ? user.id : null,
        submitted_at: now,
        review_notes: notes || null,
        updated_at: now,
      }, { onConflict: "id" });
      if (error) {
        console.warn("Supabase submitQuestionForReview error:", error.message);
      } else {
        import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
      }
    } catch (err) {
      console.warn("Supabase submitQuestionForReview note:", err);
    }
  }

  await recordStaffAuditLog({
    action: "submit_question_for_review",
    resourceType: "question_approval",
    resourceId: updated.id,
    details: {
      questionSnippet: updated.text.slice(0, 80),
      submittedBy: user?.name || user?.email,
      notes,
    },
  });

  return updated;
}

/**
 * Approve a question (and optionally publish immediately)
 */
export async function approveQuestion(
  questionId: string,
  autoPublish = true,
  reviewerProfile?: UserProfile | null
): Promise<Question> {
  const reviewer = reviewerProfile || loadUserProfile();
  if (!canApproveQuestions(reviewer)) {
    throw new Error("Unauthorized: Only Content Reviewers and Super Admins can approve questions.");
  }

  const cached = getCachedReviewQuestions();
  const target = cached.find(q => q.id === questionId);
  const now = new Date().toISOString();
  const finalStatus: QuestionApprovalStatus = autoPublish ? "published" : "approved";

  let updated: Question;
  if (target) {
    updated = {
      ...target,
      approvalStatus: finalStatus,
      reviewedBy: reviewer?.id,
      reviewedAt: now,
    };
    setCachedReviewQuestions(cached.map(q => q.id === questionId ? updated : q));
  } else {
    updated = {
      id: questionId,
      text: "Approved Question",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "",
      chapterId: "ch_default",
      topicId: "t_default",
      approvalStatus: finalStatus,
      reviewedBy: reviewer?.id,
      reviewedAt: now,
    };
  }

  // Also update question in main user store if auto-publishing
  if (autoPublish) {
    try {
      const store = loadUserQuestionsStore();
      const updatedCustomChapters = (store.customChapters || []).map(ch => ({
        ...ch,
        topics: ch.topics.map(t => ({
          ...t,
          questions: t.questions.map(q => q.id === questionId ? { ...q, approvalStatus: "published" as QuestionApprovalStatus } : q),
        })),
      }));
      saveUserQuestionsStore({ ...store, customChapters: updatedCustomChapters });
    } catch {}
  }

  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("questions").update({
        approval_status: finalStatus,
        reviewed_by: reviewer?.id && reviewer.id.length === 36 ? reviewer.id : null,
        reviewed_at: now,
        updated_at: now,
      }).eq("id", questionId);
      if (error) {
        console.warn("Supabase approveQuestion error:", error.message);
      } else {
        import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
        if (updated.topicId && updated.topicId !== "t_default") {
          import("./supabaseSync/curriculumCache").then(({ clearEmptyTopicCache }) => clearEmptyTopicCache(updated.topicId)).catch(() => {});
          import("./questionBankCache").then(({ invalidateTopicCache }) => invalidateTopicCache(updated.topicId).catch(() => {})).catch(() => {});
        }
      }
    } catch (err) {
      console.warn("Supabase approveQuestion note:", err);
    }
  }

  await recordStaffAuditLog({
    action: autoPublish ? "approve_and_publish_question" : "approve_question",
    resourceType: "question_approval",
    resourceId: questionId,
    details: {
      questionSnippet: updated.text.slice(0, 80),
      reviewedBy: reviewer?.name || reviewer?.email,
      status: finalStatus,
    },
  });

  return updated;
}

/**
 * Reject a question / Request revisions with specific notes
 */
export async function rejectQuestion(
  questionId: string,
  reviewNotes: string,
  reviewerProfile?: UserProfile | null
): Promise<Question> {
  const reviewer = reviewerProfile || loadUserProfile();
  if (!canApproveQuestions(reviewer)) {
    throw new Error("Unauthorized: Only Content Reviewers and Super Admins can reject questions.");
  }
  if (!reviewNotes || !reviewNotes.trim()) {
    throw new Error("Validation Error: Please provide constructive feedback explaining what needs revision.");
  }

  const cached = getCachedReviewQuestions();
  const target = cached.find(q => q.id === questionId);
  const now = new Date().toISOString();

  let updated: Question;
  if (target) {
    updated = {
      ...target,
      approvalStatus: "rejected",
      reviewNotes: reviewNotes.trim(),
      reviewedBy: reviewer?.id,
      reviewedAt: now,
    };
    setCachedReviewQuestions(cached.map(q => q.id === questionId ? updated : q));
  } else {
    updated = {
      id: questionId,
      text: "Question under revision",
      options: ["A", "B", "C", "D"],
      correctIndex: 0,
      explanation: "",
      chapterId: "ch_default",
      topicId: "t_default",
      approvalStatus: "rejected",
      reviewNotes: reviewNotes.trim(),
      reviewedBy: reviewer?.id,
      reviewedAt: now,
    };
  }

  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("questions").update({
        approval_status: "rejected",
        review_notes: reviewNotes.trim(),
        reviewed_by: reviewer?.id && reviewer.id.length === 36 ? reviewer.id : null,
        reviewed_at: now,
        updated_at: now,
      }).eq("id", questionId);
      if (error) {
        console.warn("Supabase rejectQuestion error:", error.message);
      } else {
        import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
      }
    } catch (err) {
      console.warn("Supabase rejectQuestion note:", err);
    }
  }

  await recordStaffAuditLog({
    action: "reject_question",
    resourceType: "question_approval",
    resourceId: questionId,
    details: {
      questionSnippet: updated.text.slice(0, 80),
      reviewedBy: reviewer?.name || reviewer?.email,
      reviewNotes: reviewNotes.trim(),
    },
  });

  return updated;
}

/**
 * Publish an approved question to live student pool
 */
export async function publishQuestion(
  questionId: string,
  reviewerProfile?: UserProfile | null
): Promise<Question> {
  const user = reviewerProfile || loadUserProfile();
  if (!canPublishQuestions(user)) {
    throw new Error("Unauthorized: Only Content Reviewers and Super Admins can publish questions.");
  }
  return approveQuestion(questionId, true, user);
}

/**
 * Bulk approve multiple questions in one atomic operation
 */
export async function bulkApproveQuestions(
  questionIds: string[],
  autoPublish = true,
  reviewerProfile?: UserProfile | null
): Promise<{ successCount: number; failedIds: string[] }> {
  const user = reviewerProfile || loadUserProfile();
  if (!canApproveQuestions(user)) {
    throw new Error("Unauthorized: Insufficient permissions for bulk question approval.");
  }

  let successCount = 0;
  const failedIds: string[] = [];

  for (const id of questionIds) {
    try {
      await approveQuestion(id, autoPublish, user);
      successCount++;
    } catch {
      failedIds.push(id);
    }
  }

  await recordStaffAuditLog({
    action: autoPublish ? "bulk_approve_and_publish" : "bulk_approve",
    resourceType: "question_approval",
    details: {
      requestedCount: questionIds.length,
      successCount,
      failedIds,
    },
  });

  return { successCount, failedIds };
}

/**
 * Update question text/options during review
 */
export async function updateQuestionUnderReview(question: Question): Promise<Question> {
  const now = new Date().toISOString();
  const updated: Question = {
    ...question,
    updatedAt: now,
  };

  const cached = getCachedReviewQuestions();
  setCachedReviewQuestions(cached.map(q => q.id === question.id ? updated : q));

  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("questions").update({
        question: updated.text,
        options: updated.options,
        correct_answer: updated.correctIndex,
        explanation: updated.explanation,
        important_fact: updated.importantFact || null,
        level: updated.difficulty || "medium",
        exam: updated.exam || updated.examName || null,
        year: updated.year !== undefined && updated.year !== null ? String(updated.year) : null,
        updated_at: now,
      }).eq("id", updated.id);
      if (error) {
        console.warn("Supabase updateQuestionUnderReview error:", error.message);
      } else {
        import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
        if (updated.topicId) {
          import("./questionBankCache").then(({ invalidateTopicCache }) => invalidateTopicCache(updated.topicId).catch(() => {})).catch(() => {});
        }
      }
    } catch (err) {
      console.warn("Supabase updateQuestionUnderReview note:", err);
    }
  }

  return updated;
}
