import {
  BookmarkReasonTag,
  Chapter,
  PerformanceStore,
  ProgressStore,
  Question,
  SmartTestRecord,
  Subject,
  UserProfile,
} from "../types";
import { getTodayDateString, isDueToday } from "../utils/revision";
import { isValidBookmarkReasonTag } from "../utils/bookmarkTags";
import { isSubjectRecommendedForExam } from "../utils/examPersonalization";

export type DishaRecommendedActionKind =
  | "start_new_plan"
  | "due_revision"
  | "fast_wrong"
  | "weak_topic"
  | "confusing_bookmarks"
  | "daily_goal"
  | "review_last_test";

export interface DishaTopicMetric {
  id: string;
  name: string;
  subjectName: string;
  attempted: number;
  correct: number;
  wrong: number;
  accuracy: number;
  avgTimeSeconds: number;
  fastWrongCount: number;
  status: "critical" | "borderline" | "strong";
}

export interface DishaWrongQuestionSummary {
  id: string;
  text: string;
  correctOption: string;
  wrongCount: number;
  lastAnsweredTs: number;
  isFastWrong: boolean;
  topicName?: string;
}

export interface DishaUserSnapshot {
  studentName: string;
  targetExam: string;
  streakDays: number;
  dailyGoalQuestions: number;
  practicedTodayCount: number;
  dailyGoalRemaining: number;

  totalPracticed: number;
  totalCorrect: number;
  totalWrong: number;
  overallAccuracy: number;
  negativeMarksLost: number;

  avgTimeSeconds: number;
  dueTodayCount: number;
  dueQuestionIds: string[];

  fastWrongCount: number;
  fastWrongQuestionIds: string[];
  slowRecallCount: number;
  slowRecallQuestionIds: string[];

  repeatWrongCount: number;
  repeatWrongQuestionIds: string[];
  recentWrongQuestions: DishaWrongQuestionSummary[];

  totalBookmarks: number;
  bookmarkTagCounts: Record<BookmarkReasonTag, number> & { untagged: number };
  topBookmarkTag: BookmarkReasonTag | null;

  criticalWeakTopics: DishaTopicMetric[];
  borderlineTopics: DishaTopicMetric[];
  strongTopics: DishaTopicMetric[];
  unattemptedRecommendedSubjects: string[];

  latestTest: SmartTestRecord | null;
  recentTests: SmartTestRecord[];
  recentAccuracyTrendDelta: number | null;

  recommendedNextAction: {
    kind: DishaRecommendedActionKind;
    count?: number;
    topicId?: string;
    topicName?: string;
    bookmarkTag?: BookmarkReasonTag;
    label: string;
  };
  dataSignature: string;
}

export interface DishaUserContextInput {
  questions?: Question[];
  chapters?: Chapter[];
  subjects?: Subject[];
  progressStore?: ProgressStore;
  performanceStore?: PerformanceStore;
  smartTestHistory?: SmartTestRecord[];
  profile?: UserProfile | null;
  todayStr?: string;
}

/** Threshold aligned with smartPriority.ts (`specialTag === "fast_wrong"` at < 10s). */
export const FAST_WRONG_THRESHOLD_SECONDS = 10;
/** Threshold aligned with smartPriority.ts (`specialTag === "slow_recall"` at > 45s). */
export const SLOW_RECALL_THRESHOLD_SECONDS = 45;

function parseDateTimestamp(raw?: string | null): number {
  if (!raw || typeof raw !== "string") return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toLocalDateString(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  // Already a pure calendar date (YYYY-MM-DD)
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  // ISO timestamp with time/timezone — convert to local calendar date (IST in India)
  const ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  return trimmed.slice(0, 10);
}

function getDatePrefix(raw?: string | null): string {
  return toLocalDateString(raw);
}

function parseCorrectOptionIndex(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const s = raw.trim().toUpperCase();
    if (/^[A-F]$/.test(s)) return s.charCodeAt(0) - 65;
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function cleanQuestionText(raw?: string | null, maxLen = 90): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function getSafeStudentName(profile?: UserProfile | null): string {
  const raw = String(profile?.displayName || profile?.full_name || profile?.name || "").trim();
  if (!raw || /^guest aspirant$/i.test(raw) || /^student$/i.test(raw)) {
    return "Aspirant";
  }
  return raw.split(/\s+/)[0] || "Aspirant";
}

function normalizeTargetExam(profile?: UserProfile | null): string {
  const raw = String(profile?.targetExam || "RPSC / RSMSSB").trim();
  const normalized = raw
    .replace(/राजस्थान प्रतियोगी परीक्षाएं/g, "Rajasthan Competitive Exams")
    .trim();
  return normalized || "RPSC / RSMSSB";
}

/**
 * Pure, side-effect-free builder that unifies all local student signals
 * (progress, speed/accuracy performance, spaced-repetition due items,
 * bookmark reason tags, recent tests, and exam goals) into a single snapshot.
 */
export function buildDishaUserSnapshot(input: DishaUserContextInput = {}): DishaUserSnapshot {
  const questions = Array.isArray(input.questions) ? input.questions : [];
  const chapters = Array.isArray(input.chapters) ? input.chapters : [];
  const subjects = Array.isArray(input.subjects) ? input.subjects : [];
  const progressStore = input.progressStore && typeof input.progressStore === "object" ? input.progressStore : {};
  const perfStore = input.performanceStore && typeof input.performanceStore === "object" ? input.performanceStore : {};
  const testHistory = Array.isArray(input.smartTestHistory) ? input.smartTestHistory : [];
  const profile = input.profile ?? null;
  const todayStr = input.todayStr || getTodayDateString();

  const studentName = getSafeStudentName(profile);
  const targetExam = normalizeTargetExam(profile);
  const streakDays = Math.max(0, Number(profile?.streakDays ?? (profile as any)?.streak ?? 0) || 0);
  const dailyGoalQuestions = Math.max(5, Number(profile?.dailyGoalQuestions) || 30);

  const subjectNameMap = new Map<string, string>();
  const subjectAttemptCounts = new Map<string, number>();
  for (const s of subjects) {
    if (!s || !s.id) continue;
    const norm = s.id.toLowerCase().replace(/[-_]/g, "");
    subjectNameMap.set(norm, s.hindiName || s.name || s.id);
    subjectAttemptCounts.set(norm, 0);
  }

  const topicMetaMap = new Map<string, { name: string; subjectName: string; subjectNorm: string }>();
  for (const ch of chapters) {
    if (!ch) continue;
    const subNorm = String(ch.subjectId || "").toLowerCase().replace(/[-_]/g, "");
    const subName = subjectNameMap.get(subNorm) || ch.subjectId || "General";
    const chRec = ch as unknown as { id?: string; hindiTitle?: string; title?: string; name?: string };
    const chName = chRec.hindiTitle || chRec.title || chRec.name || "अध्याय";
    if (chRec.id && !topicMetaMap.has(chRec.id)) {
      topicMetaMap.set(chRec.id, { name: chName, subjectName: subName, subjectNorm: subNorm });
    }
    const topics = Array.isArray(ch.topics) ? ch.topics : [];
    for (const t of topics) {
      if (!t || !t.id) continue;
      const tRec = t as unknown as { hindiTitle?: string; title?: string; hindiName?: string; name?: string };
      const tName = tRec.hindiTitle || tRec.title || tRec.hindiName || tRec.name || chName;
      topicMetaMap.set(t.id, { name: tName, subjectName: subName, subjectNorm: subNorm });
    }
  }

  const questionMap = new Map<string, Question>();
  const questionBucketMap = new Map<string, string>();
  for (const q of questions) {
    if (!q || !q.id) continue;
    questionMap.set(q.id, q);
    const qRec = q as unknown as { topicId?: string; topic_id?: string; chapterId?: string; chapter_id?: string };
    const tId = qRec.topicId || qRec.topic_id || "";
    const cId = qRec.chapterId || qRec.chapter_id || "";
    if (tId && topicMetaMap.has(tId)) {
      questionBucketMap.set(q.id, tId);
    } else if (cId && topicMetaMap.has(cId)) {
      questionBucketMap.set(q.id, cId);
    } else if (tId) {
      questionBucketMap.set(q.id, tId);
    } else if (cId) {
      questionBucketMap.set(q.id, cId);
    }
  }

  let totalPracticed = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let practicedTodayCount = 0;
  let totalBookmarks = 0;
  let timeSum = 0;
  let timeCount = 0;

  const dueQuestionIds: string[] = [];
  const fastWrongQuestionIds: string[] = [];
  const slowRecallQuestionIds: string[] = [];
  const repeatWrongQuestionIds: string[] = [];
  const wrongSummaries: DishaWrongQuestionSummary[] = [];

  const bookmarkTagCounts: Record<BookmarkReasonTag, number> & { untagged: number } = {
    mug_up: 0,
    confusing: 0,
    silly_mistake: 0,
    high_yield: 0,
    untagged: 0,
  };

  const topicAgg = new Map<
    string,
    { attempted: number; correct: number; wrong: number; timeSum: number; timeCount: number; fastWrong: number }
  >();

  for (const [qId, tp] of Object.entries(progressStore)) {
    if (!tp || typeof tp !== "object") continue;

    const perf = perfStore[qId];
    const lastTime = Number(perf?.lastTimeTakenSeconds || perf?.averageTimeSeconds || 0);
    const hasValidTime = Number.isFinite(lastTime) && lastTime > 0;
    if (hasValidTime) {
      timeSum += lastTime;
      timeCount++;
    }

    if (tp.bookmarked === true) {
      totalBookmarks++;
      if (isValidBookmarkReasonTag(tp.bookmarkTag)) {
        bookmarkTagCounts[tp.bookmarkTag]++;
      } else {
        bookmarkTagCounts.untagged++;
      }
    }

    const status = tp.status;
    if (status !== "correct" && status !== "wrong" && status !== "mastered") continue;

    totalPracticed++;
    const isCorrectLike = status === "correct" || status === "mastered";
    if (isCorrectLike) {
      totalCorrect++;
    } else {
      totalWrong++;
    }

    const ansDate = getDatePrefix(tp.lastAnsweredAt || tp.lastAttemptedAt || perf?.lastAttemptAt);
    if (ansDate === todayStr) {
      practicedTodayCount++;
    }

    const normalizedNextReview = toLocalDateString(tp.nextReviewAt);
    if (
      normalizedNextReview &&
      isDueToday({ ...tp, nextReviewAt: normalizedNextReview }, todayStr)
    ) {
      dueQuestionIds.push(qId);
    }

    const isFastWrong =
      !isCorrectLike &&
      (perf?.specialTag === "fast_wrong" || (hasValidTime && lastTime < FAST_WRONG_THRESHOLD_SECONDS));
    if (isFastWrong) {
      fastWrongQuestionIds.push(qId);
    }

    const isSlowRecall =
      isCorrectLike &&
      (perf?.specialTag === "slow_recall" || (hasValidTime && lastTime > SLOW_RECALL_THRESHOLD_SECONDS));
    if (isSlowRecall) {
      slowRecallQuestionIds.push(qId);
    }

    const effectiveWrongCount = Math.max(Number(tp.wrongCount) || 0, Number(perf?.wrongCount) || 0);
    if (!isCorrectLike && (effectiveWrongCount >= 2 || perf?.priorityLevel === "high")) {
      repeatWrongQuestionIds.push(qId);
    }

    const bucketId = questionBucketMap.get(qId) || perf?.topicId || perf?.chapterId || "";
    const meta = bucketId ? topicMetaMap.get(bucketId) : undefined;
    if (bucketId) {
      const agg = topicAgg.get(bucketId) || {
        attempted: 0,
        correct: 0,
        wrong: 0,
        timeSum: 0,
        timeCount: 0,
        fastWrong: 0,
      };
      agg.attempted++;
      if (isCorrectLike) agg.correct++;
      else agg.wrong++;
      if (hasValidTime) {
        agg.timeSum += lastTime;
        agg.timeCount++;
      }
      if (isFastWrong) agg.fastWrong++;
      topicAgg.set(bucketId, agg);

      if (meta?.subjectNorm && subjectAttemptCounts.has(meta.subjectNorm)) {
        subjectAttemptCounts.set(meta.subjectNorm, (subjectAttemptCounts.get(meta.subjectNorm) || 0) + 1);
      }
    }

    if (!isCorrectLike) {
      const q = questionMap.get(qId);
      const qText = cleanQuestionText(q?.text || q?.question, 90);
      if (qText) {
        const correctIdx =
          typeof q?.correctIndex === "number"
            ? q.correctIndex
            : parseCorrectOptionIndex(q?.correct_answer);
        const correctOption =
          Array.isArray(q?.options) && q!.options[correctIdx]
            ? cleanQuestionText(String(q!.options[correctIdx]), 50)
            : "";
        wrongSummaries.push({
          id: qId,
          text: qText,
          correctOption,
          wrongCount: Math.max(1, effectiveWrongCount),
          lastAnsweredTs: parseDateTimestamp(tp.lastAnsweredAt || tp.lastAttemptedAt || perf?.lastAttemptAt),
          isFastWrong,
          topicName: meta?.name,
        });
      }
    }
  }

  // Sort wrong questions: repeat mistakes first, then fast wrongs, then most recent timestamp.
  wrongSummaries.sort((a, b) => {
    if (b.wrongCount !== a.wrongCount) return b.wrongCount - a.wrongCount;
    if (a.isFastWrong !== b.isFastWrong) return a.isFastWrong ? -1 : 1;
    return b.lastAnsweredTs - a.lastAnsweredTs;
  });

  const topicMetrics: DishaTopicMetric[] = [];
  for (const [id, agg] of topicAgg.entries()) {
    const meta = topicMetaMap.get(id);
    const accuracy = agg.attempted > 0 ? Math.round((agg.correct / agg.attempted) * 100) : 0;
    const avgTimeSeconds = agg.timeCount > 0 ? Math.round(agg.timeSum / agg.timeCount) : 0;
    let status: DishaTopicMetric["status"] = "strong";
    if (accuracy < 45 || agg.wrong >= 3) {
      status = "critical";
    } else if (accuracy < 75) {
      status = "borderline";
    }
    topicMetrics.push({
      id,
      name: meta?.name || id,
      subjectName: meta?.subjectName || "General",
      attempted: agg.attempted,
      correct: agg.correct,
      wrong: agg.wrong,
      accuracy,
      avgTimeSeconds,
      fastWrongCount: agg.fastWrong,
      status,
    });
  }

  const criticalWeakTopics = topicMetrics
    .filter((t) => t.status === "critical")
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong);
  const borderlineTopics = topicMetrics
    .filter((t) => t.status === "borderline")
    .sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong);
  const strongTopics = topicMetrics
    .filter((t) => t.status === "strong" && t.attempted >= 2)
    .sort((a, b) => b.accuracy - a.accuracy || b.attempted - a.attempted);

  const unattemptedRecommendedSubjects: string[] = [];
  for (const s of subjects) {
    if (!s || !s.id) continue;
    const norm = s.id.toLowerCase().replace(/[-_]/g, "");
    const displayName = s.hindiName || s.name || "";
    if (
      displayName &&
      (subjectAttemptCounts.get(norm) || 0) === 0 &&
      isSubjectRecommendedForExam(s.name || displayName, targetExam)
    ) {
      unattemptedRecommendedSubjects.push(displayName);
      if (unattemptedRecommendedSubjects.length >= 2) break;
    }
  }

  // `loadSmartTestHistory()` stores newest tests first via `history.unshift(record)`;
  // defensively sort when timestamps are present (e.g. cloud-merged history).
  const completedTests = testHistory
    .filter((t) => t && t.status === "completed")
    .sort((a, b) => {
      const tb = parseDateTimestamp(b.completedAt || b.createdAt);
      const ta = parseDateTimestamp(a.completedAt || a.createdAt);
      if (tb !== ta) return tb - ta;
      return 0;
    });
  const recentTests = completedTests.slice(0, 3);
  const latestTest = recentTests.length > 0 ? recentTests[0] : null;
  let recentAccuracyTrendDelta: number | null = null;
  if (recentTests.length >= 2) {
    const newestAcc = Math.round(Number(recentTests[0].accuracy) || 0);
    const prevAcc = Math.round(Number(recentTests[1].accuracy) || 0);
    recentAccuracyTrendDelta = newestAcc - prevAcc;
  }

  // Pick top reason-based bookmark tag (excluding untagged).
  const taggedOrder: BookmarkReasonTag[] = ["confusing", "silly_mistake", "mug_up", "high_yield"];
  let topBookmarkTag: BookmarkReasonTag | null = null;
  let topBookmarkTagCount = 0;
  for (const tag of taggedOrder) {
    if (bookmarkTagCounts[tag] > topBookmarkTagCount) {
      topBookmarkTagCount = bookmarkTagCounts[tag];
      topBookmarkTag = tag;
    }
  }

  const overallAccuracy = totalPracticed > 0 ? Math.round((totalCorrect / totalPracticed) * 100) : 0;
  const negativeMarksLost = Number((totalWrong * 0.33).toFixed(2));
  const avgTimeSeconds = timeCount > 0 ? Math.round(timeSum / timeCount) : 0;
  const dailyGoalRemaining = Math.max(0, dailyGoalQuestions - practicedTodayCount);

  // Zero-API-call priority next action recommendation
  let recommendedNextAction: DishaUserSnapshot["recommendedNextAction"];
  if (totalPracticed === 0) {
    recommendedNextAction = {
      kind: "start_new_plan",
      label: `Start 7-Day ${targetExam} Plan`,
    };
  } else if (dueQuestionIds.length >= 3) {
    recommendedNextAction = {
      kind: "due_revision",
      count: dueQuestionIds.length,
      label: `Practice ${dueQuestionIds.length} Due Questions`,
    };
  } else if (fastWrongQuestionIds.length >= 2) {
    recommendedNextAction = {
      kind: "fast_wrong",
      count: fastWrongQuestionIds.length,
      label: `Fix ${fastWrongQuestionIds.length} Fast Mistakes (<10s)`,
    };
  } else if (criticalWeakTopics.length > 0) {
    const topWeak = criticalWeakTopics[0];
    recommendedNextAction = {
      kind: "weak_topic",
      topicId: topWeak.id,
      topicName: topWeak.name,
      count: topWeak.wrong,
      label: `Fix ${topWeak.name} (${topWeak.accuracy}%)`,
    };
  } else if (topBookmarkTag && topBookmarkTagCount >= 2) {
    const tagLabel =
      topBookmarkTag === "confusing"
        ? "Confusing Saved"
        : topBookmarkTag === "silly_mistake"
          ? "Silly Mistake Saved"
          : topBookmarkTag === "mug_up"
            ? "Mug-Up Saved"
            : "High-Yield PYQs";
    recommendedNextAction = {
      kind: "confusing_bookmarks",
      bookmarkTag: topBookmarkTag,
      count: topBookmarkTagCount,
      label: `Revise ${tagLabel} (${topBookmarkTagCount})`,
    };
  } else if (latestTest) {
    recommendedNextAction = {
      kind: "review_last_test",
      label: `Review Last Test (${Math.round(latestTest.accuracy || 0)}%)`,
    };
  } else {
    recommendedNextAction = {
      kind: "daily_goal",
      count: dailyGoalRemaining,
      label:
        dailyGoalRemaining > 0
          ? `Complete Daily Goal (${dailyGoalRemaining} left)`
          : "Daily Goal Complete — Revise Weak Spots",
    };
  }

  const latestTestId = latestTest?.testId || "none";
  const dataSignature = [
    profile?.id || (profile as any)?.uid || "guest",
    targetExam,
    totalPracticed,
    totalWrong,
    dueQuestionIds.length,
    fastWrongQuestionIds.length,
    slowRecallQuestionIds.length,
    totalBookmarks,
    topBookmarkTag || "none",
    latestTestId,
    todayStr,
  ].join(":");

  return {
    studentName,
    targetExam,
    streakDays,
    dailyGoalQuestions,
    practicedTodayCount,
    dailyGoalRemaining,
    totalPracticed,
    totalCorrect,
    totalWrong,
    overallAccuracy,
    negativeMarksLost,
    avgTimeSeconds,
    dueTodayCount: dueQuestionIds.length,
    dueQuestionIds,
    fastWrongCount: fastWrongQuestionIds.length,
    fastWrongQuestionIds,
    slowRecallCount: slowRecallQuestionIds.length,
    slowRecallQuestionIds,
    repeatWrongCount: repeatWrongQuestionIds.length,
    repeatWrongQuestionIds,
    recentWrongQuestions: wrongSummaries.slice(0, 5),
    totalBookmarks,
    bookmarkTagCounts,
    topBookmarkTag,
    criticalWeakTopics,
    borderlineTopics,
    strongTopics,
    unattemptedRecommendedSubjects,
    latestTest,
    recentTests,
    recentAccuracyTrendDelta,
    recommendedNextAction,
    dataSignature,
  };
}

/**
 * Formats the snapshot into a compact, high-signal Hindi prompt block
 * kept under ~220-260 tokens so first-token latency stays snappy.
 */
export function formatSnapshotForPrompt(
  snapshot: DishaUserSnapshot,
  mode: "full" | "light" = "full"
): string {
  if (mode === "light") {
    const bits: string[] = [`लक्ष्य परीक्षा: ${snapshot.targetExam}`];
    if (snapshot.totalPracticed > 0) {
      bits.push(`सटीकता: ${snapshot.overallAccuracy}% (${snapshot.totalPracticed} Qs)`);
    }
    if (snapshot.criticalWeakTopics.length > 0) {
      bits.push(`प्रमुख कमज़ोरी: ${snapshot.criticalWeakTopics[0].name}`);
    }
    return `\n[${bits.join(" | ")}]`;
  }

  const parts: string[] = [
    `लक्ष्य परीक्षा: ${snapshot.targetExam}`,
    snapshot.streakDays > 0 ? `स्ट्रीक: ${snapshot.streakDays} दिन` : "",
    snapshot.totalPracticed > 0
      ? `कुल अभ्यास: ${snapshot.totalPracticed} प्रश्न (सही: ${snapshot.totalCorrect}, गलत: ${snapshot.totalWrong}, सटीकता: ${snapshot.overallAccuracy}%, नेगेटिव नुकसान: -${snapshot.negativeMarksLost} अंक, बुकमार्क: ${snapshot.totalBookmarks})`
      : "अभी तक कोई MCQ अभ्यास डेटा दर्ज नहीं है",
    snapshot.totalPracticed > 0
      ? `आज का लक्ष्य: ${snapshot.practicedTodayCount}/${snapshot.dailyGoalQuestions} प्रश्न (${snapshot.dailyGoalRemaining > 0 ? `${snapshot.dailyGoalRemaining} बाकी` : "पूर्ण"})`
      : "",
    snapshot.avgTimeSeconds > 0 ? `औसत गति: ${snapshot.avgTimeSeconds}s/प्रश्न` : "",
    snapshot.dueTodayCount > 0 ? `आज ड्यू रिवीज़न: ${snapshot.dueTodayCount} प्रश्न` : "",
    snapshot.fastWrongCount > 0
      ? `जल्दबाज़ी गलतियाँ (<10s): ${snapshot.fastWrongCount} प्रश्न`
      : "",
    snapshot.slowRecallCount > 0
      ? `स्लो रिकॉल (>45s सही): ${snapshot.slowRecallCount} प्रश्न`
      : "",
    snapshot.repeatWrongCount > 0
      ? `बार-बार गलत प्रश्न (2+ बार): ${snapshot.repeatWrongCount}`
      : "",
    (() => {
      const tagBits: string[] = [];
      if (snapshot.bookmarkTagCounts.confusing > 0)
        tagBits.push(`कन्फ्यूजिंग: ${snapshot.bookmarkTagCounts.confusing}`);
      if (snapshot.bookmarkTagCounts.silly_mistake > 0)
        tagBits.push(`सिल्ली मिस्टेक: ${snapshot.bookmarkTagCounts.silly_mistake}`);
      if (snapshot.bookmarkTagCounts.mug_up > 0)
        tagBits.push(`रटना है: ${snapshot.bookmarkTagCounts.mug_up}`);
      if (snapshot.bookmarkTagCounts.high_yield > 0)
        tagBits.push(`हाई-यील्ड PYQ: ${snapshot.bookmarkTagCounts.high_yield}`);
      return tagBits.length > 0 ? `बुकमार्क टैग: ${tagBits.join(", ")}` : "";
    })(),
    snapshot.criticalWeakTopics.length > 0
      ? `कमज़ोर टॉपिक्स (गंभीर): ${snapshot.criticalWeakTopics
          .slice(0, 3)
          .map((t) => `${t.name} (${t.accuracy}%, ${t.wrong} गलत${t.avgTimeSeconds > 0 ? `, ${t.avgTimeSeconds}s` : ""})`)
          .join(", ")}`
      : "",
    snapshot.borderlineTopics.length > 0
      ? `मध्यम टॉपिक्स: ${snapshot.borderlineTopics
          .slice(0, 2)
          .map((t) => `${t.name} (${t.accuracy}%)`)
          .join(", ")}`
      : "",
    snapshot.strongTopics.length > 0
      ? `मज़बूत टॉपिक्स: ${snapshot.strongTopics
          .slice(0, 3)
          .map((t) => `${t.name} (${t.accuracy}%)`)
          .join(", ")}`
      : "",
    snapshot.unattemptedRecommendedSubjects.length > 0
      ? `अभी अनछुए ज़रूरी विषय: ${snapshot.unattemptedRecommendedSubjects.join(", ")}`
      : "",
    snapshot.recentTests.length > 0
      ? `हाल के टेस्ट (नए से पुराने): ${snapshot.recentTests
          .map(
            (t) =>
              `${t.title || t.type} -> स्कोर ${t.score ?? 0}${t.maxScore ? `/${t.maxScore}` : ""}, सटीकता ${Math.round(t.accuracy || 0)}%${t.wrongAnswers !== undefined ? `, गलत ${t.wrongAnswers}` : ""}`
          )
          .join(" | ")}${snapshot.recentAccuracyTrendDelta !== null ? ` (ट्रेंड: ${snapshot.recentAccuracyTrendDelta >= 0 ? "+" : ""}${snapshot.recentAccuracyTrendDelta}%)` : ""}`
      : "",
    snapshot.recentWrongQuestions.length > 0
      ? `हाल के गलत प्रश्न: ${snapshot.recentWrongQuestions
          .slice(0, 4)
          .map(
            (w) =>
              `"${w.text}"${w.wrongCount >= 2 ? ` [${w.wrongCount}x गलत]` : ""}${w.isFastWrong ? " [जल्दबाज़ी]" : ""} (सही: ${w.correctOption || "N/A"})`
          )
          .join(" | ")}`
      : "",
  ].filter(Boolean);

  return `\n[छात्र का लाइव ऐप डेटा — ${parts.join(" ; ")}। यदि प्रश्न छात्र की परफॉर्मेंस, टेस्ट, कमज़ोरी, गति, रिवीज़न या स्टडी प्लान से जुड़ा है, तो इसी वास्तविक डेटा का हवाला देकर सटीक व्यक्तिगत सलाह दें।]`;
}
