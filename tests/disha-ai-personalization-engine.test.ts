// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, vi } from "vitest";
import * as aiProviderService from "../src/utils/aiProviderService";
import {
  buildDishaUserSnapshot,
  formatSnapshotForPrompt,
} from "../src/services/dishaUserContextEngine";
import {
  diagnoseStudentWeaknesses,
  createTargetedAISession,
  generateAIWeaknessPrescription,
  saveCachedPrescription,
  loadCachedPrescription,
} from "../src/services/aiWeaknessPrescriptionService";
import {
  askDishaAITutor,
  classifyTutorIntent,
  isPersonalizedTutorQuery,
  buildSuggestedFollowUps,
  setPendingAITutorPrompt,
  consumePendingAITutorPrompt,
} from "../src/utils/aiTutorService";
import { saveUserProfile } from "../src/utils/userProfileStorage";
import {
  setAIFeedback,
  getAIFeedbackEntry,
} from "../src/utils/aiFeedbackStorage";
import type { Chapter, Question, Subject, SmartTestRecord, ProgressStore, PerformanceStore } from "../src/types";

const ROOT = path.resolve(__dirname, "..");

const sampleSubjects: Subject[] = [
  { id: "raj-polity", name: "Rajasthan Polity", hindiName: "राजस्थान राजनीति" },
  { id: "raj-history", name: "Rajasthan History", hindiName: "राजस्थान इतिहास" },
];

const sampleChapters: Chapter[] = [
  {
    id: "ch-polity-1",
    subjectId: "raj-polity",
    number: 1,
    title: "Governor",
    hindiTitle: "राज्यपाल",
    topics: [
      { id: "t-gov", chapterId: "ch-polity-1", title: "Governor Powers", hindiTitle: "राज्यपाल शक्तियां", questions: [] },
    ],
  },
  {
    id: "ch-hist-1",
    subjectId: "raj-history",
    number: 1,
    title: "Mewar",
    hindiTitle: "मेवाड़",
    topics: [
      { id: "t-mewar", chapterId: "ch-hist-1", title: "Mewar Rulers", hindiTitle: "मेवाड़ शासक", questions: [] },
    ],
  },
];

const sampleQuestions: Question[] = [
  {
    id: "q1",
    topicId: "t-gov",
    chapterId: "ch-polity-1",
    text: "राज्यपाल की नियुक्ति कौन करता है?",
    options: ["राष्ट्रपति", "प्रधानमंत्री", "मुख्यमंत्री", "मुख्य न्यायाधीश"],
    correctIndex: 0,
    explanation: "अनुच्छेद 155",
  },
  {
    id: "q2",
    topicId: "t-gov",
    chapterId: "ch-polity-1",
    text: "अनुच्छेद 163 संबंधित है?",
    options: ["मंत्रिपरिषद", "विधानसभा", "उच्च न्यायालय", "महाधिवक्ता"],
    correctIndex: 0,
    explanation: "मंत्रिपरिषद",
  },
  {
    id: "q3",
    topicId: "t-mewar",
    chapterId: "ch-hist-1",
    text: "हल्दीघाटी का युद्ध कब हुआ?",
    options: ["1576", "1527", "1544", "1567"],
    correctIndex: 0,
    explanation: "1576",
  },
];

describe("Disha AI Personalization Engine", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("handles empty/new user data gracefully with zero NaN and starter action", () => {
    const snap = buildDishaUserSnapshot({ todayStr: "2026-12-30" });
    expect(snap.totalPracticed).toBe(0);
    expect(snap.overallAccuracy).toBe(0);
    expect(snap.latestTest).toBeNull();
    expect(snap.recentAccuracyTrendDelta).toBeNull();
    expect(snap.dueTodayCount).toBe(0);
    expect(snap.fastWrongCount).toBe(0);
    expect(snap.recommendedNextAction.kind).toBe("start_new_plan");
  });

  it("reads newest completed test first and computes trend, due items, fast_wrong, slow_recall, and bookmark tags", () => {
    const progressStore: ProgressStore = {
      q1: {
        status: "wrong",
        stage: 0,
        nextReviewAt: "2026-12-29",
        wrongCount: 2,
        bookmarked: true,
        bookmarkTag: "confusing",
        lastAnsweredAt: "2026-12-30",
      },
      q2: {
        status: "wrong",
        stage: 0,
        nextReviewAt: "2026-12-30",
        wrongCount: 1,
        bookmarked: true,
        bookmarkTag: "confusing",
        lastAnsweredAt: "2026-12-30",
      },
      q3: {
        status: "correct",
        stage: 1,
        nextReviewAt: "2026-12-30",
        wrongCount: 0,
        bookmarked: true,
        bookmarkTag: "mug_up",
        lastAnsweredAt: "2026-12-29",
      },
    };

    const perfStore: PerformanceStore = {
      q1: {
        questionId: "q1",
        chapterId: "ch-polity-1",
        topicId: "t-gov",
        attemptCount: 2,
        correctCount: 0,
        wrongCount: 2,
        totalTimeSeconds: 12,
        averageTimeSeconds: 6,
        lastTimeTakenSeconds: 5,
        fastestTimeSeconds: 5,
        slowestTimeSeconds: 7,
        lastResult: "wrong",
        lastAttemptAt: "2026-12-30T10:00:00Z",
        recentAttempts: [],
        accuracy: 0,
        smartPriorityScore: 85,
        priorityLevel: "high",
        specialTag: "fast_wrong",
      },
      q3: {
        questionId: "q3",
        chapterId: "ch-hist-1",
        topicId: "t-mewar",
        attemptCount: 1,
        correctCount: 1,
        wrongCount: 0,
        totalTimeSeconds: 55,
        averageTimeSeconds: 55,
        lastTimeTakenSeconds: 55,
        fastestTimeSeconds: 55,
        slowestTimeSeconds: 55,
        lastResult: "correct",
        lastAttemptAt: "2026-12-29T10:00:00Z",
        recentAttempts: [],
        accuracy: 100,
        smartPriorityScore: 55,
        priorityLevel: "attention",
        specialTag: "slow_recall",
      },
    };

    // loadSmartTestHistory() saves newest first via unshift
    const smartTestHistory: SmartTestRecord[] = [
      {
        testId: "newest",
        type: "custom_smart",
        title: "Newest Test",
        questionCount: 10,
        smartPriorityEnabled: true,
        createdAt: "2026-12-30T10:00:00Z",
        status: "completed",
        score: 8,
        accuracy: 80,
        averageTimeSeconds: 20,
      },
      {
        testId: "oldest",
        type: "custom_smart",
        title: "Oldest Test",
        questionCount: 10,
        smartPriorityEnabled: true,
        createdAt: "2026-12-20T10:00:00Z",
        status: "completed",
        score: 6,
        accuracy: 60,
        averageTimeSeconds: 25,
      },
    ];

    const snap = buildDishaUserSnapshot({
      questions: sampleQuestions,
      chapters: sampleChapters,
      subjects: sampleSubjects,
      progressStore,
      performanceStore: perfStore,
      smartTestHistory,
      profile: {
        id: "u1",
        name: "Ramesh Kumar",
        role: "student",
        targetExam: "RPSC RAS",
        dailyGoalQuestions: 20,
        streakDays: 5,
      },
      todayStr: "2026-12-30",
    });

    expect(snap.studentName).toBe("Ramesh");
    expect(snap.latestTest?.testId).toBe("newest");
    expect(snap.recentAccuracyTrendDelta).toBe(20);
    expect(snap.dueTodayCount).toBe(3);
    expect(snap.fastWrongCount).toBe(1);
    expect(snap.slowRecallCount).toBe(1);
    expect(snap.repeatWrongCount).toBe(1);
    expect(snap.practicedTodayCount).toBe(2);
    expect(snap.dailyGoalRemaining).toBe(18);
    expect(snap.bookmarkTagCounts.confusing).toBe(2);
    expect(snap.bookmarkTagCounts.mug_up).toBe(1);
    expect(snap.topBookmarkTag).toBe("confusing");
    expect(snap.criticalWeakTopics[0]?.name).toBe("राज्यपाल शक्तियां");
    expect(snap.recentWrongQuestions[0]?.id).toBe("q1");
    expect(snap.recommendedNextAction.kind).toBe("due_revision");

    const fullCtx = formatSnapshotForPrompt(snap, "full");
    expect(fullCtx).toContain("लक्ष्य परीक्षा: RPSC RAS");
    expect(fullCtx).toContain("जल्दबाज़ी गलतियाँ (<10s): 1");
    expect(fullCtx).toContain("स्लो रिकॉल (>45s सही): 1");
    expect(fullCtx).toContain("आज ड्यू रिवीज़न: 3");
    expect(fullCtx).toContain("कन्फ्यूजिंग: 2");
    expect(fullCtx).toContain("ट्रेंड: +20%");
    expect(fullCtx).toContain("हाल के गलत प्रश्न:");

    const lightCtx = formatSnapshotForPrompt(snap, "light");
    expect(lightCtx).toContain("RPSC RAS");
    expect(lightCtx).toContain("राज्यपाल शक्तियां");
    expect(lightCtx.length).toBeLessThan(fullCtx.length);

    // Aligned diagnosis thresholds (<10s fast_wrong and >45s slow_recall)
    const diag = diagnoseStudentWeaknesses(sampleQuestions, sampleChapters, sampleSubjects, progressStore, perfStore);
    expect(diag.impulseMistakesCount).toBe(1);
    expect(diag.slowRecallCount).toBe(1);

    // Targeted sessions
    expect(
      createTargetedAISession("due_revision", { questions: sampleQuestions, progressStore, snapshot: snap })?.questionIds
    ).toEqual(["q1", "q2", "q3"]);
    expect(
      createTargetedAISession("fast_wrong", { questions: sampleQuestions, progressStore, snapshot: snap })?.questionIds
    ).toEqual(["q1"]);
    expect(
      createTargetedAISession("bookmark_tag", { questions: sampleQuestions, progressStore, snapshot: snap, bookmarkTag: "confusing" })?.questionIds
    ).toEqual(["q1", "q2"]);
    expect(
      createTargetedAISession("weak_topic", { questions: sampleQuestions, progressStore, snapshot: snap, topicId: "t-gov" })?.questionIds
    ).toEqual(["q1", "q2"]);
  });

  it("classifies Hindi, Hinglish, and English intents and generates zero-cost follow-up chips", () => {
    expect(classifyTutorIntent("continue")).toBe("follow_up");
    expect(classifyTutorIntent("aaj kya padhu")).toBe("study_plan");
    expect(classifyTutorIntent("mera score kaisa hai")).toBe("performance_review");
    expect(classifyTutorIntent("due revision kitne hain")).toBe("revision_due");
    expect(classifyTutorIntent("meri fast mistakes sudharo")).toBe("weakness_fix");
    expect(classifyTutorIntent("मेवाड़ का इतिहास बताओ")).toBe("doubt");

    expect(isPersonalizedTutorQuery("aaj kya padhu?")).toBe(true);
    expect(isPersonalizedTutorQuery("mera bookmark confusing")).toBe(true);
    expect(isPersonalizedTutorQuery("राजस्थान का क्षेत्रफल")).toBe(false);

    const chips = buildSuggestedFollowUps("doubt", null, "मेवाड़ का इतिहास");
    expect(chips.length).toBeGreaterThanOrEqual(2);
    expect(chips.some((c) => /In English/i.test(c.label))).toBe(true);
  });

  it("scopes prescription cache by user/data signature and stores downvote reason metadata", () => {
    const rx = {
      diagnosisSummary: "test",
      rootCauseAnalysis: "test",
      negativeMarksImpactAdvice: "test",
      dailySteps: [],
      targetRemedialQuestionsCount: 10,
      estimatedScoreGain: "+8",
      officialSourcesCitations: [],
      generatedAt: "2026-12-30T10:00:00Z",
    };
    saveCachedPrescription(rx, "u1:10:4");
    expect(loadCachedPrescription("u1:10:4")?.diagnosisSummary).toBe("test");
    expect(loadCachedPrescription("u2:10:4")).toBeNull();
    expect(loadCachedPrescription("u1:12:4")).toBeNull();

    setAIFeedback("ai_tutor", "ai_msg_1", "down", { reason: "need_trick", intent: "weakness_fix" });
    const entry = getAIFeedbackEntry("ai_tutor", "ai_msg_1");
    expect(entry?.rating).toBe("down");
    expect(entry?.reason).toBe("need_trick");
    expect(entry?.intent).toBe("weakness_fix");
  });

  it("supports pending prompt handoff and fixes oldest-test bug in DishaAITutorModal", () => {
    setPendingAITutorPrompt("Analyze my mock test");
    expect(consumePendingAITutorPrompt()).toBe("Analyze my mock test");
    expect(consumePendingAITutorPrompt()).toBeNull();

    const modalSrc = fs.readFileSync(path.join(ROOT, "src/components/DishaAITutorModal.tsx"), "utf8");
    expect(modalSrc).not.toContain("testHistory[testHistory.length - 1]");
    expect(modalSrc).not.toContain("\\p{Extended_Pictographic}");
    expect(modalSrc).not.toContain(".slice(0, 14)");
    expect(modalSrc).toContain("buildDishaUserSnapshot");
    expect(modalSrc).toContain("activeQuickPills");
    expect(modalSrc).toContain("retry_last_prompt");
    expect(modalSrc).toContain("FEEDBACK_REASON_OPTIONS");
    expect(modalSrc).toContain("followUpChips");
  });

  it("prevents substring false positives in personal query detection and intent classification", () => {
    const nonPersonal = [
      "Give me an explanation of Article 21",
      "atomic test in Rajasthan",
      "centimeter definition",
      "overdue bill meaning",
      "अनुच्छेद 370 को संक्षेप में समझाओ",
    ];
    for (const q of nonPersonal) {
      expect(isPersonalizedTutorQuery(q), `should not be personal: ${q}`).toBe(false);
      expect(classifyTutorIntent(q), `should be doubt: ${q}`).toBe("doubt");
    }
    expect(classifyTutorIntent("संक्षेप में")).toBe("follow_up");
    expect(classifyTutorIntent("इसी टॉपिक की ट्रिक बताओ")).toBe("follow_up");
  });

  it("isolates non-personal doubt cache by targetExam and omits per-user accuracy/weakness stats", async () => {
    vi.restoreAllMocks();
    const execSpy = vi
      .spyOn(aiProviderService, "executeAICompletion")
      .mockResolvedValueOnce("REET answer")
      .mockResolvedValueOnce("RAS answer");

    saveUserProfile({ id: "u_reet", name: "A", role: "student", targetExam: "REET" });
    const a = await askDishaAITutor("राजस्थान की जलवायु");
    expect(a).toBe("REET answer");
    expect(execSpy.mock.calls[0][0].prompt).toContain("लक्ष्य परीक्षा: REET");
    expect(execSpy.mock.calls[0][0].prompt).not.toContain("सटीकता:");

    saveUserProfile({ id: "u_ras", name: "B", role: "student", targetExam: "RPSC RAS" });
    const b = await askDishaAITutor("राजस्थान की जलवायु");
    expect(b).toBe("RAS answer");
    expect(execSpy).toHaveBeenCalledTimes(2);
    expect(execSpy.mock.calls[1][0].prompt).toContain("लक्ष्य परीक्षा: RPSC RAS");
    vi.restoreAllMocks();
  });

  it("does not permanently cache heuristic fallback prescriptions after transient AI errors", async () => {
    vi.restoreAllMocks();
    vi.spyOn(aiProviderService, "executeAICompletion").mockRejectedValueOnce(new Error("network timeout"));
    const diag = diagnoseStudentWeaknesses(sampleQuestions, sampleChapters, sampleSubjects, {
      q1: { status: "wrong", stage: 0, nextReviewAt: "2026-12-30", wrongCount: 1, bookmarked: false, lastAnsweredAt: "2026-12-30" },
    });
    const res = await generateAIWeaknessPrescription(diag, { userId: "u_transient" });
    expect(res.diagnosisSummary).toContain("कमजोरी");
    expect(loadCachedPrescription("u_transient:1:1")).toBeNull();
    vi.restoreAllMocks();
  });

  it("handles ISO nextReviewAt, letter correct_answer, duplicate IDs, unmapped mastered, and dataSignature invalidation", () => {
    const progressStore: ProgressStore = {
      q1: {
        status: "wrong",
        stage: 0,
        nextReviewAt: "2026-12-30T10:00:00Z",
        wrongCount: 1,
        bookmarked: true,
        bookmarkTag: "confusing",
        lastAnsweredAt: "2026-12-30",
      },
      orphan_m: {
        status: "mastered",
        stage: 4,
        nextReviewAt: "2027-02-01",
        wrongCount: 0,
        bookmarked: false,
        lastAnsweredAt: "2026-12-30",
      },
    };
    const qLetter = {
      ...sampleQuestions[0],
      correctIndex: undefined as unknown as number,
      correct_answer: "B" as unknown as number,
    };
    const dupQuestions = [qLetter, qLetter];

    const snap = buildDishaUserSnapshot({
      questions: dupQuestions,
      chapters: sampleChapters,
      subjects: sampleSubjects,
      progressStore,
      smartTestHistory: [
        { testId: "older", type: "custom_smart", questionCount: 5, smartPriorityEnabled: true, createdAt: "2026-12-10T00:00:00Z", status: "completed", score: 2, accuracy: 40, averageTimeSeconds: 20 },
        { testId: "newer", type: "custom_smart", questionCount: 5, smartPriorityEnabled: true, createdAt: "2026-12-25T00:00:00Z", status: "completed", score: 4, accuracy: 80, averageTimeSeconds: 20 },
      ],
      profile: { id: "u1", name: "Test", role: "student", targetExam: "CET" },
      todayStr: "2026-12-30",
    });

    expect(snap.dueTodayCount).toBe(1);
    expect(snap.latestTest?.testId).toBe("newer");
    expect(snap.recentWrongQuestions[0]?.correctOption).toBe("प्रधानमंत्री");
    expect(snap.totalPracticed).toBe(2);
    expect(snap.dataSignature).toContain("CET");
    expect(snap.dataSignature).toContain("confusing");

    // Parity with diagnoseStudentWeaknesses (deduped + unmapped mastered counted + Hindi topic name)
    const diag = diagnoseStudentWeaknesses(dupQuestions, sampleChapters, sampleSubjects, progressStore);
    expect(diag.totalPracticed).toBe(2);
    expect(diag.totalCorrect).toBe(1);
    expect(diag.totalWrong).toBe(1);
    expect(diag.criticalWeakTopics[0]?.name).toBe("राज्यपाल शक्तियां");
    expect(diag.masteredTopics).toHaveLength(0);

    // Empty targeted session returns null safely
    expect(createTargetedAISession("fast_wrong", { questions: dupQuestions, progressStore, snapshot: snap })).toBeNull();
  });

  it("checks isAITutorOpen before activeSession and isFullExamOpen in useAppBackNavigation", () => {
    const navSrc = fs.readFileSync(path.join(ROOT, "src/hooks/app/useAppBackNavigation.ts"), "utf8");
    const popstateAi = navSrc.indexOf("if (s.isAITutorOpen)");
    const popstateSession = navSrc.indexOf("if (s.activeSession && hasSessionParam)");
    const popstateFullExam = navSrc.indexOf("if (s.isFullExamOpen)");
    expect(popstateAi).toBeGreaterThan(0);
    expect(popstateAi).toBeLessThan(popstateSession);
    expect(popstateAi).toBeLessThan(popstateFullExam);

    const hwAi = navSrc.indexOf("else if (isAITutorOpen) activeModal = 'isAITutorOpen'");
    const hwSession = navSrc.indexOf("else if (activeSession) activeModal = 'activeSession'");
    const hwFullExam = navSrc.indexOf("else if (isFullExamOpen) activeModal = 'isFullExamOpen'");
    expect(hwAi).toBeGreaterThan(0);
    expect(hwAi).toBeLessThan(hwSession);
    expect(hwAi).toBeLessThan(hwFullExam);
  });
});
