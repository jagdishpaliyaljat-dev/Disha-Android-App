import { Question, Chapter, Subject, ProgressStore, PerformanceStore, MCQSession, BookmarkReasonTag } from "../types";
import { getActiveAICredentials } from "../utils/aiTutorService";
import { executeAICompletion } from "../utils/aiProviderService";
import { recordAIUsage } from "../utils/aiUsageTracker";
import {
  FAST_WRONG_THRESHOLD_SECONDS,
  SLOW_RECALL_THRESHOLD_SECONDS,
  type DishaUserSnapshot,
} from "./dishaUserContextEngine";
import { getBookmarkTagMeta } from "../utils/bookmarkTags";

export interface WeakTopicDiagnosis {
  id: string;
  name: string;
  chapterName: string;
  subjectName: string;
  attempted: number;
  correct: number;
  wrong: number;
  accuracy: number;
  status: "critical" | "borderline" | "mastered";
  negativeMarksLost: number;
  wrongQuestions: Question[];
  allQuestions: Question[];
  primaryErrorPattern: string;
}

export interface StudentWeaknessDiagnosis {
  totalPracticed: number;
  totalCorrect: number;
  totalWrong: number;
  overallAccuracy: number;
  negativeMarksLost: number;
  impulseMistakesCount: number; // Questions answered < 10s and wrong (aligned with smartPriority.ts)
  impulseQuestions: Question[];
  slowRecallCount: number; // Questions answered > 45s and correct
  slowRecallQuestions: Question[];
  criticalWeakTopics: WeakTopicDiagnosis[];
  borderlineTopics: WeakTopicDiagnosis[];
  masteredTopics: WeakTopicDiagnosis[];
  vulnerablePatterns: {
    pattern: string;
    description: string;
    count: number;
  }[];
  primaryDiagnosis: string;
  assessedAt: string;
}

export interface PrescriptionStep {
  stepNumber: number;
  title: string;
  actionItem: string;
  mnemonicOrTip?: string;
  highYieldFact?: string;
}

export interface StudentAIPrescription {
  diagnosisSummary: string;
  rootCauseAnalysis: string;
  negativeMarksImpactAdvice: string;
  dailySteps: PrescriptionStep[];
  targetRemedialQuestionsCount: number;
  estimatedScoreGain: string;
  officialSourcesCitations: string[];
  generatedAt: string;
}

const PRESCRIPTION_CACHE_KEY = "disha2020_ai_weakness_prescription_cache_v1";

/**
 * Diagnoses all student weaknesses, negative marking bleed, and error patterns
 */
export function diagnoseStudentWeaknesses(
  questions: Question[],
  chapters: Chapter[],
  subjects: Subject[],
  progressStore: ProgressStore,
  perfStore?: PerformanceStore
): StudentWeaknessDiagnosis {
  const subjectMap = new Map<string, string>();
  subjects.forEach((s) => {
    if (s && s.id) {
      subjectMap.set(s.id.toLowerCase().replace(/[-_]/g, ""), (s as any).hindiName || s.name || "General");
    }
  });

  const topicBucket = new Map<
    string,
    {
      name: string;
      chapterName: string;
      subjectName: string;
      questions: Question[];
    }
  >();

  chapters.forEach((ch) => {
    if (!ch) return;
    const subNorm = (ch.subjectId || "").toLowerCase().replace(/[-_]/g, "");
    const sName = subjectMap.get(subNorm) || ch.subjectId || "General";
    const chName = (ch as any).hindiTitle || ch.title || "अध्याय";

    if (ch.id && !topicBucket.has(ch.id)) {
      topicBucket.set(ch.id, {
        name: chName,
        chapterName: chName,
        subjectName: sName,
        questions: [],
      });
    }

    (ch.topics || []).forEach((t) => {
      if (t && t.id) {
        topicBucket.set(t.id, {
          name: (t as any).hindiTitle || t.title || (t as any).hindiName || (t as any).name || chName,
          chapterName: chName,
          subjectName: sName,
          questions: [],
        });
      }
    });
  });

  // Assign unique questions to buckets (prevent double-counting duplicate IDs)
  const assignedQuestionIds = new Set<string>();
  questions.forEach((q) => {
    if (!q || !q.id || assignedQuestionIds.has(q.id)) return;
    if (q.topicId && topicBucket.has(q.topicId)) {
      assignedQuestionIds.add(q.id);
      topicBucket.get(q.topicId)!.questions.push(q);
    } else if (q.chapterId && topicBucket.has(q.chapterId)) {
      assignedQuestionIds.add(q.id);
      topicBucket.get(q.chapterId)!.questions.push(q);
    }
  });

  let totalPracticed = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let impulseMistakesCount = 0;
  const impulseQuestions: Question[] = [];
  let slowRecallCount = 0;
  const slowRecallQuestions: Question[] = [];
  const wrongQuestionsAll: Question[] = [];

  const topicDiagnoses: WeakTopicDiagnosis[] = [];

  const seenQuestionIds = new Set<string>();

  topicBucket.forEach((val, id) => {
    if (val.questions.length === 0) return;

    let attempted = 0;
    let correct = 0;
    let wrong = 0;
    const wrongQs: Question[] = [];

    val.questions.forEach((q) => {
      if (q?.id) seenQuestionIds.add(q.id);
      const p = progressStore[q.id];
      if (p && p.status !== "unattempted") {
        attempted++;
        totalPracticed++;
        const perf = perfStore ? perfStore[q.id] : undefined;
        const timeTaken = perf?.lastTimeTakenSeconds || perf?.averageTimeSeconds || 0;
        if (p.status === "correct" || p.status === "mastered") {
          correct++;
          totalCorrect++;
          if (
            perf?.specialTag === "slow_recall" ||
            (timeTaken > SLOW_RECALL_THRESHOLD_SECONDS)
          ) {
            slowRecallCount++;
            slowRecallQuestions.push(q);
          }
        } else if (p.status === "wrong") {
          wrong++;
          totalWrong++;
          wrongQs.push(q);
          wrongQuestionsAll.push(q);

          // Check impulse / hasty guess mistake (< 10s, aligned with smartPriority.ts)
          if (
            perf?.specialTag === "fast_wrong" ||
            (timeTaken > 0 && timeTaken < FAST_WRONG_THRESHOLD_SECONDS)
          ) {
            impulseMistakesCount++;
            impulseQuestions.push(q);
          }
        }
      }
    });

    if (attempted === 0) return;

    const totalAttempts = correct + wrong;
    const accuracy = totalAttempts > 0 ? Math.round((correct / totalAttempts) * 100) : 0;
    const negativeMarksLost = Number((wrong * 0.33).toFixed(2));

    let status: "critical" | "borderline" | "mastered" = "mastered";
    let primaryErrorPattern = "मजबूत अवधारणात्मक पकड़ (Strong Concept)";

    if (accuracy < 45 || wrong >= 3) {
      status = "critical";
      if (accuracy < 30) {
        primaryErrorPattern = "गंभीर अवधारणात्मक गैप (Severe Concept Gap • Core Revision Required)";
      } else if (wrong >= 4) {
        primaryErrorPattern = "अत्यधिक नकारात्मक अंकन व भ्रम (High Negative Marking Risk)";
      } else {
        primaryErrorPattern = "निकटवर्ती विकल्पों में भ्रम (Option Elimination Trap)";
      }
    } else if (accuracy < 75) {
      status = "borderline";
      primaryErrorPattern = "मध्यम सटीकता (Uncertainty on deeper PYQ nuances)";
    }

    topicDiagnoses.push({
      id,
      name: val.name,
      chapterName: val.chapterName,
      subjectName: val.subjectName,
      attempted,
      correct,
      wrong,
      accuracy,
      status,
      negativeMarksLost,
      wrongQuestions: wrongQs,
      allQuestions: val.questions,
      primaryErrorPattern,
    });
  });

  // Include practiced questions not mapped to any loaded chapter/topic bucket
  // so overall stats match buildDishaUserSnapshot().
  Object.entries(progressStore || {}).forEach(([qId, p]) => {
    if (!p || typeof p !== "object" || seenQuestionIds.has(qId)) return;
    if (p.status === "correct" || p.status === "mastered" || p.status === "wrong") {
      totalPracticed++;
      const perf = perfStore ? perfStore[qId] : undefined;
      const timeTaken = perf?.lastTimeTakenSeconds || perf?.averageTimeSeconds || 0;
      if (p.status === "correct" || p.status === "mastered") {
        totalCorrect++;
        if (perf?.specialTag === "slow_recall" || timeTaken > SLOW_RECALL_THRESHOLD_SECONDS) {
          slowRecallCount++;
        }
      } else {
        totalWrong++;
        if (
          perf?.specialTag === "fast_wrong" ||
          (timeTaken > 0 && timeTaken < FAST_WRONG_THRESHOLD_SECONDS)
        ) {
          impulseMistakesCount++;
        }
      }
    }
  });

  // Sort topic diagnoses by urgency (matches dishaUserContextEngine: lowest accuracy first, then most wrongs)
  topicDiagnoses.sort((a, b) => {
    const order = { critical: 0, borderline: 1, mastered: 2 };
    if (order[a.status] !== order[b.status]) {
      return order[a.status] - order[b.status];
    }
    if (a.accuracy !== b.accuracy) {
      return a.accuracy - b.accuracy;
    }
    return b.wrong - a.wrong;
  });

  const criticalWeakTopics = topicDiagnoses.filter((t) => t.status === "critical");
  const borderlineTopics = topicDiagnoses.filter((t) => t.status === "borderline");
  const masteredTopics = topicDiagnoses.filter((t) => t.status === "mastered" && t.attempted >= 2);

  const totalAnswered = totalCorrect + totalWrong;
  const overallAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
  const totalNegativeMarksLost = Number((totalWrong * 0.33).toFixed(2));

  // Detect vulnerable question patterns across all wrong questions
  const patternMatchCount = {
    matchTheColumn: 0,
    negativeWording: 0,
    assertionReason: 0,
    datesAndChronology: 0,
  };

  wrongQuestionsAll.forEach((q) => {
    const text = `${q.text || q.question || ""} ${q.explanation || ""}`;
    if (/(?:सुमेलित कीजिए|सूची-I|सूची-II|match the following)/i.test(text)) {
      patternMatchCount.matchTheColumn++;
    }
    if (/(?:नहीं है|असत्य कथन|not correct|incorrect)/i.test(text)) {
      patternMatchCount.negativeWording++;
    }
    if (/(?:कथन I|कथन II|कथन और कारण|assertion|reason)/i.test(text)) {
      patternMatchCount.assertionReason++;
    }
    if (/\b(1[0-9]{3}|20[0-2][0-9])\b/.test(text) || /(?:वर्ष|ईस्वी|तारीख|कालानुक्रम)/i.test(text)) {
      patternMatchCount.datesAndChronology++;
    }
  });

  const vulnerablePatterns = [
    {
      pattern: "सुमेलित कीजिए (Match Matrix)",
      description: "सूची-I और सूची-II के मिलान वाले प्रश्नों में गलतियाँ",
      count: patternMatchCount.matchTheColumn,
    },
    {
      pattern: "नकारात्मक वाक्य ('नहीं है' / असत्य)",
      description: "प्रश्न में 'नहीं है' या असत्य कथन ध्यान से न पढ़ने के कारण गलतियाँ",
      count: patternMatchCount.negativeWording,
    },
    {
      pattern: "कथन व कारण (Assertion & Statements)",
      description: "मल्टी-स्टेटमेंट विश्लेषण में 50-50 दुविधा में गलत उत्तर",
      count: patternMatchCount.assertionReason,
    },
    {
      pattern: "वर्ष एवं ऐतिहासिक तिथियां (Dates & Chronology)",
      description: "वर्ष, संवत और कालानुक्रमिक क्रम में भ्रम",
      count: patternMatchCount.datesAndChronology,
    },
  ]
    .filter((p) => p.count > 0)
    .sort((a, b) => b.count - a.count);

  let primaryDiagnosis = "समतुल्य प्रदर्शन (Balanced Practice)";
  if (criticalWeakTopics.length > 0) {
    const top = criticalWeakTopics[0];
    primaryDiagnosis = `${top.subjectName}: ${top.name} (${top.wrong} गलतियाँ • ${top.accuracy}% सटीकता)`;
  } else if (borderlineTopics.length > 0) {
    const top = borderlineTopics[0];
    primaryDiagnosis = `${top.subjectName}: ${top.name} (मध्यम पकड़ • ${top.accuracy}% सटीकता)`;
  } else if (totalPracticed === 0) {
    primaryDiagnosis = "नया अभ्यास सत्र (अभी तक कोई प्रश्न हल नहीं किया गया)";
  }

  return {
    totalPracticed,
    totalCorrect,
    totalWrong,
    overallAccuracy,
    negativeMarksLost: totalNegativeMarksLost,
    impulseMistakesCount,
    impulseQuestions,
    slowRecallCount,
    slowRecallQuestions,
    criticalWeakTopics,
    borderlineTopics,
    masteredTopics,
    vulnerablePatterns,
    primaryDiagnosis,
    assessedAt: new Date().toISOString(),
  };
}

/**
 * Generates an instant, highly-actionable bilingual AI Study Prescription
 */
export async function generateAIWeaknessPrescription(
  diagnosis: StudentWeaknessDiagnosis,
  options?: { forceHeuristic?: boolean; snapshot?: DishaUserSnapshot; userId?: string | null }
): Promise<StudentAIPrescription> {
  const credentials = getActiveAICredentials();
  const cacheScope = options?.snapshot?.dataSignature || `${options?.userId || "guest"}:${diagnosis.totalPracticed}:${diagnosis.totalWrong}`;

  if (!options?.forceHeuristic && diagnosis.totalPracticed > 0) {
    const cached = loadCachedPrescription(cacheScope);
    if (cached) {
      return cached;
    }
  }

  // When there is no practice data yet, return the structured heuristic prescription instantaneously (<5ms)
  if (!options?.forceHeuristic && diagnosis.totalPracticed > 0 && credentials.configured && credentials.apiKey) {
    const topWeak = diagnosis.criticalWeakTopics.slice(0, 3).map((t) => 
      `- ${t.subjectName} > ${t.name}: ${t.wrong} wrong out of ${t.attempted} (Accuracy: ${t.accuracy}%)`
    ).join("\n");
    const borderlineList = diagnosis.borderlineTopics.slice(0, 2).map((t) =>
      `- ${t.subjectName} > ${t.name} (Accuracy: ${t.accuracy}%)`
    ).join("\n");
    const snap = options?.snapshot;
    const sampleWrong = snap?.recentWrongQuestions?.slice(0, 3)
      .map((w) => `- "${w.text}"${w.wrongCount >= 2 ? ` [${w.wrongCount}x wrong]` : ""}${w.isFastWrong ? " [fast wrong]" : ""}`)
      .join("\n") || "";
    const bookmarkSummary = snap
      ? [
          snap.bookmarkTagCounts.confusing > 0 ? `Confusing: ${snap.bookmarkTagCounts.confusing}` : "",
          snap.bookmarkTagCounts.silly_mistake > 0 ? `Silly Mistake: ${snap.bookmarkTagCounts.silly_mistake}` : "",
          snap.bookmarkTagCounts.mug_up > 0 ? `Mug-up: ${snap.bookmarkTagCounts.mug_up}` : "",
          snap.bookmarkTagCounts.high_yield > 0 ? `High-Yield: ${snap.bookmarkTagCounts.high_yield}` : "",
        ].filter(Boolean).join(", ")
      : "";

    const prompt = `You are "Disha AI Chief Academic Physician"—the expert academic mentor for Rajasthan & Indian Competitive Exams (RPSC RAS, REET, CET, Patwar, Police SI).
Analyze this student's real mock test error record and generate a medical-grade "Study Prescription" (अध्ययन नुस्खा).

STUDENT TEST ERROR RECORD:
- Total Questions Practiced: ${diagnosis.totalPracticed}
- Overall Accuracy: ${diagnosis.overallAccuracy}%
- Total Wrong Answers: ${diagnosis.totalWrong}
- Negative Marking Bleed (1/3 penalty): -${diagnosis.negativeMarksLost} marks
- Hasty / Impulse Mistakes (<10s speed): ${diagnosis.impulseMistakesCount} questions
- Slow Recall Correct Answers (>45s): ${diagnosis.slowRecallCount} questions${snap ? `
- Target Exam: ${snap.targetExam}
- Spaced Repetition Due Today: ${snap.dueTodayCount} questions
- Repeat Wrong Questions (2+ misses): ${snap.repeatWrongCount}${bookmarkSummary ? `
- Saved Bookmark Reasons: ${bookmarkSummary}` : ""}` : ""}
- Primary Weakest Topics:
${topWeak || "None (General performance)"}${borderlineList ? `
- Borderline Topics (45-75%):
${borderlineList}` : ""}${sampleWrong ? `
- High-Priority Wrong Question Samples:
${sampleWrong}` : ""}
- Vulnerable Question Types:
${diagnosis.vulnerablePatterns.map((p) => `- ${p.pattern}: ${p.count} errors`).join("\n") || "None identified"}

INSTRUCTIONS:
1. Provide a direct, compassionate, yet strict clinical academic diagnosis strictly in clear Hindi (Devanagari).
2. Formulate exactly 3 concrete, actionable daily steps with memory tips or mnemonics in Hindi.
3. Calculate estimated score gain if 1/3rd negative marking bleed is stopped.
4. Cite official authentic sources (Rajasthan Hindi Granth Academy, NCERT, Economic Survey 2024-25).

Return strictly valid JSON only:
{
  "diagnosisSummary": "<2-3 line detailed clinical diagnosis of primary academic weakness in Hindi>",
  "rootCauseAnalysis": "<Why the student is failing: e.g. option confusion, rushing without reading 'not true', lack of factual revision>",
  "negativeMarksImpactAdvice": "<Exact warning about negative marks lost and how to avoid guessing on 50-50 questions>",
  "dailySteps": [
    {
      "stepNumber": 1,
      "title": "<Short Step 1 Title>",
      "actionItem": "<Specific revision action>",
      "mnemonicOrTip": "<Memory mnemonic or quick formula to remember this easily>"
    },
    {
      "stepNumber": 2,
      "title": "<Short Step 2 Title>",
      "actionItem": "<Elimination strategy>",
      "mnemonicOrTip": "<Quick tip>"
    },
    {
      "stepNumber": 3,
      "title": "<Short Step 3 Title>",
      "actionItem": "<Practice and testing instruction>",
      "mnemonicOrTip": "<Action advice>"
    }
  ],
  "targetRemedialQuestionsCount": 15,
  "estimatedScoreGain": "+8 to +14 Marks (Negative Marking Eliminator)",
  "officialSourcesCitations": [
    "राजस्थान हिंदी ग्रंथ अकादमी (डॉ. जयसिंह नीरज / हुकमचंद जैन)",
    "राजस्थान आर्थिक समीक्षा एवं बजट 2024-25",
    "NCERT कक्षा 11-12 मानक संदर्भ"
  ]
}`;

    const startTime = Date.now();
    let resolvedMeta: { provider?: string; model?: string; usage?: { inputTokens?: number; outputTokens?: number }; serverTelemetryLogged?: boolean; firstTokenMs?: number | null; attempts?: number | null } = {};
    try {
      const completionText = await executeAICompletion({
        provider: credentials.provider,
        apiKey: credentials.apiKey,
        model: credentials.model,
        prompt,
        temperature: 0.2,
        jsonMode: true,
        queryType: "exam_strategy",
        timeoutMs: 22000,
        onMetadata: (m) => {
          resolvedMeta = m;
        },
      });

      const latencyMs = Date.now() - startTime;
      const jsonMatch = completionText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        recordAIUsage({
          provider: resolvedMeta.provider || credentials.provider,
          model: resolvedMeta.model || credentials.model,
          queryType: "exam_strategy",
          prompt: "Student AI Weakness Prescription",
          response: completionText,
          inputTokens: resolvedMeta.usage?.inputTokens,
          outputTokens: resolvedMeta.usage?.outputTokens,
          latencyMs,
          firstTokenMs: resolvedMeta.firstTokenMs ?? null,
          attempts: resolvedMeta.attempts ?? null,
          status: "success",
          skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
        });
        const prescription: StudentAIPrescription = {
          diagnosisSummary: parsed.diagnosisSummary || "कमजोरी विश्लेषण संपन्न",
          rootCauseAnalysis: parsed.rootCauseAnalysis || "प्रश्नों में निकटतम विकल्पों और जल्दबाजी में गलतियाँ अधिक पाई गई हैं।",
          negativeMarksImpactAdvice: parsed.negativeMarksImpactAdvice || `नेगेटिव मार्किंग के कारण आपने -${diagnosis.negativeMarksLost} अंक गंवाए हैं।`,
          dailySteps: Array.isArray(parsed.dailySteps) && parsed.dailySteps.length > 0 ? parsed.dailySteps : generateHeuristicSteps(diagnosis),
          targetRemedialQuestionsCount: Number(parsed.targetRemedialQuestionsCount) || 15,
          estimatedScoreGain: parsed.estimatedScoreGain || `+${Math.max(6, Math.round(diagnosis.negativeMarksLost * 1.5))} अंक`,
          officialSourcesCitations: Array.isArray(parsed.officialSourcesCitations) ? parsed.officialSourcesCitations : [
            "राजस्थान हिंदी ग्रंथ अकादमी",
            "राजस्थान आर्थिक समीक्षा 2024-25"
          ],
          generatedAt: new Date().toISOString(),
        };

        saveCachedPrescription(prescription, cacheScope);
        return prescription;
      }

      recordAIUsage({
        provider: resolvedMeta.provider || credentials.provider,
        model: resolvedMeta.model || credentials.model,
        queryType: "exam_strategy",
        prompt: "Student AI Weakness Prescription",
        latencyMs,
        firstTokenMs: resolvedMeta.firstTokenMs ?? null,
        attempts: resolvedMeta.attempts ?? null,
        status: "error",
        errorMessage: "Invalid JSON prescription response",
        skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
      });
    } catch (err: any) {
      recordAIUsage({
        provider: resolvedMeta.provider || credentials.provider,
        model: resolvedMeta.model || credentials.model,
        queryType: "exam_strategy",
        prompt: "Student AI Weakness Prescription",
        latencyMs: Date.now() - startTime,
        firstTokenMs: resolvedMeta.firstTokenMs ?? null,
        attempts: resolvedMeta.attempts ?? null,
        status: "error",
        errorMessage: err?.message || String(err),
        skipCloudInsert: Boolean(resolvedMeta.serverTelemetryLogged),
      });
      console.warn("AI Prescription query failed or timed out, using heuristic prescription fallback", err);
    }
  }

  // Heuristic rule-based prescription fallback.
  // Do NOT persist into localStorage cache after a transient AI error so users
  // receive a genuine AI prescription once connectivity/gateway recovers.
  const fallback = generateHeuristicPrescription(diagnosis);
  if (options?.forceHeuristic || diagnosis.totalPracticed === 0) {
    saveCachedPrescription(fallback, cacheScope);
  }
  return fallback;
}

/**
 * Generates an instant heuristic prescription without external network dependencies
 */
function generateHeuristicPrescription(diagnosis: StudentWeaknessDiagnosis): StudentAIPrescription {
  const top = diagnosis.criticalWeakTopics[0] || diagnosis.borderlineTopics[0];
  const weakName = top ? `${top.subjectName}: ${top.name}` : "सामान्य अध्ययन एवं राजस्थान ज्ञान";
  const bleed = diagnosis.negativeMarksLost;

  return {
    diagnosisSummary: `आपकी मुख्य कमजोरी "${weakName}" में पाई गई है। कुल ${diagnosis.totalWrong} गलतियों के कारण आपने -${bleed} अंक 1/3 नेगेटिव मार्किंग में गंवाए हैं।`,
    rootCauseAnalysis: diagnosis.impulseMistakesCount > 0
      ? `आपके परीक्षण में ${diagnosis.impulseMistakesCount} प्रश्न ${FAST_WRONG_THRESHOLD_SECONDS} सेकंड से कम में बिना विकल्पों को पूरे पढ़े जल्दबाजी में गलत किए गए हैं।${diagnosis.slowRecallCount > 0 ? ` साथ ही ${diagnosis.slowRecallCount} सही प्रश्नों में ${SLOW_RECALL_THRESHOLD_SECONDS}+ सेकंड लगे (स्लो रिकॉल)।` : " साथ ही 2 विकल्पों में 50-50 की स्थिति में गलत विकल्प चुनने की प्रवृत्ति अधिक है।"}`
      : diagnosis.slowRecallCount > 0
        ? `आपकी अवधारणाएँ सही हैं लेकिन ${diagnosis.slowRecallCount} प्रश्नों में ${SLOW_RECALL_THRESHOLD_SECONDS}+ सेकंड लगे — नियमित टाइमर अभ्यास से गति सुधरेगी।`
        : `अवधारणात्मक तथ्यों के बारीक अंतरों (खनिज, कालानुक्रम, 'नहीं है' वाले प्रश्न) में पुनरावृत्ति की कमी है।`,
    negativeMarksImpactAdvice: `यदि आप उन प्रश्नों में अंधाधुंध तुक्का लगाना बंद कर दें जहाँ आप 2 विकल्पों में भी आश्वस्त नहीं हैं, तो आपकी नेट मेरिट में तुरंत +${Math.round(bleed + 4)} अंकों का सीधा उछाल आएगा।`,
    dailySteps: generateHeuristicSteps(diagnosis),
    targetRemedialQuestionsCount: Math.min(20, Math.max(10, diagnosis.totalWrong)),
    estimatedScoreGain: `+${Math.max(6, Math.round(bleed + 6))} अंक (सीधा मेरिट बूस्टर)`,
    officialSourcesCitations: [
      "राजस्थान हिंदी ग्रंथ अकादमी (प्रामाणिक संस्करण)",
      "राजस्थान आर्थिक समीक्षा एवं बजट 2024-25",
      "NCERT एवं पूर्व-वर्षीय आधिकारिक परीक्षा आंसर-की"
    ],
    generatedAt: new Date().toISOString(),
  };
}

function generateHeuristicSteps(diagnosis: StudentWeaknessDiagnosis): PrescriptionStep[] {
  const top = diagnosis.criticalWeakTopics[0] || diagnosis.borderlineTopics[0];
  const topicName = top?.name || "प्रमुख कमजोर टॉपिक";

  return [
    {
      stepNumber: 1,
      title: `"${topicName}" का 15 मिनट का गहन री-रीडिंग`,
      actionItem: `आज ही राजस्थान हिंदी ग्रंथ अकादमी या मानक नोट्स से ${topicName} के केवल मुख्य तथ्यों, तालिकाओं और अपवादों को एक बार सरसरी निगाह से दोहराएँ।`,
      mnemonicOrTip: "स्मार्ट ट्रिक: हमेशा पहले 'नहीं है' और 'केवल' शब्दों को पेन से गोला करें।",
    },
    {
      stepNumber: 2,
      title: "50-50 एलिमिनेशन स्ट्राइक रूल",
      actionItem: "जिस प्रश्न में 2 विकल्प कट जाएं, केवल उसी में रिस्क लें। 3 या 4 अनजाने विकल्पों वाले प्रश्नों में अनिवार्य रूप से 5वां विकल्प (E) भरें।",
      mnemonicOrTip: "नियम: परीक्षा में प्रश्न छोड़ना भी मेरिट बनाने का एक सक्रिय हथियार है।",
    },
    {
      stepNumber: 3,
      title: "15 प्रश्नों का उपचारात्मक री-टेस्ट (Remedial Booster)",
      actionItem: "नीचे दिए गए 'उपचारात्मक टेस्ट' बटन पर क्लिक करके ठीक अपनी गलतियों वाले 15 प्रश्नों को दोबारा हल करें और 100% स्कोर हासिल करें।",
      mnemonicOrTip: "जब तक किसी गलत प्रश्न को 2 बार सही न कर लें, आगे न बढ़ें।",
    },
  ];
}

/**
 * Creates an MCQSession object for 1-click remedial testing of the student's weak questions
 */
export function createRemedialTestSession(
  diagnosis: StudentWeaknessDiagnosis,
  maxQuestions: number = 15
): MCQSession {
  const poolMap = new Map<string, Question>();

  // Priority 1: Impulse mistakes
  diagnosis.impulseQuestions.forEach((q) => poolMap.set(q.id, q));

  // Priority 2: Critical weak topic questions
  diagnosis.criticalWeakTopics.forEach((t) => {
    t.wrongQuestions.forEach((q) => poolMap.set(q.id, q));
  });

  // Priority 3: Borderline topic questions if pool underfilled
  if (poolMap.size < maxQuestions) {
    diagnosis.borderlineTopics.forEach((t) => {
      t.wrongQuestions.forEach((q) => poolMap.set(q.id, q));
    });
  }

  const selected = Array.from(poolMap.values()).slice(0, maxQuestions);

  return {
    title: "🩺 Disha AI उपचारात्मक टेस्ट (Remedial Booster)",
    subtitle: `${selected.length} लक्षित कमजोर प्रश्न • 1/3 नेगेटिव मार्किंग निवारक ड्रिल`,
    questionIds: selected.map((q) => q.id),
    extraQuestions: selected,
    source: "custom-smart",
    testType: "custom_smart",
    isExamSimulation: false,
  };
}

export type TargetedAISessionKind =
  | "weak_topic"
  | "due_revision"
  | "fast_wrong"
  | "bookmark_tag";

/**
 * Builds a focused 1-click MCQSession directly from DishaUserSnapshot signals.
 */
export function createTargetedAISession(
  kind: TargetedAISessionKind,
  options: {
    questions: Question[];
    progressStore: ProgressStore;
    snapshot: DishaUserSnapshot;
    topicId?: string;
    bookmarkTag?: BookmarkReasonTag;
    maxQuestions?: number;
  }
): MCQSession | null {
  const { questions, progressStore, snapshot, topicId, bookmarkTag, maxQuestions = 15 } = options;
  const qMap = new Map<string, Question>();
  for (const q of questions) {
    if (q && q.id) qMap.set(q.id, q);
  }

  const resolveQuestions = (ids: string[]): Question[] => {
    const out: Question[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) continue;
      const q = qMap.get(id);
      if (q) {
        seen.add(id);
        out.push(q);
      }
      if (out.length >= maxQuestions) break;
    }
    return out;
  };

  if (kind === "due_revision") {
    const selected = resolveQuestions(snapshot.dueQuestionIds);
    if (selected.length === 0) return null;
    return {
      title: "Due Today Revision",
      subtitle: `${selected.length} Spaced-Repetition Questions Due`,
      questionIds: selected.map((q) => q.id),
      extraQuestions: selected,
      source: "custom-smart",
      testType: "custom_smart",
      isExamSimulation: false,
    };
  }

  if (kind === "fast_wrong") {
    const selected = resolveQuestions(snapshot.fastWrongQuestionIds);
    if (selected.length === 0) return null;
    return {
      title: "Fast Mistakes Drill (<10s)",
      subtitle: `${selected.length} Hasty Wrong Questions • Read Carefully`,
      questionIds: selected.map((q) => q.id),
      extraQuestions: selected,
      source: "custom-smart",
      testType: "custom_smart",
      isExamSimulation: false,
    };
  }

  if (kind === "bookmark_tag") {
    const targetTag = bookmarkTag || snapshot.topBookmarkTag;
    const matched = questions.filter((q) => {
      const p = progressStore[q.id];
      if (!p?.bookmarked) return false;
      return targetTag ? p.bookmarkTag === targetTag : true;
    });
    const selected = matched.slice(0, maxQuestions);
    if (selected.length === 0) return null;
    const meta = targetTag ? getBookmarkTagMeta(targetTag) : null;
    return {
      title: meta ? `${meta.labelEn} Revision` : "Bookmarked Revision",
      subtitle: `${selected.length} Saved Questions${meta ? ` • ${meta.labelHi}` : ""}`,
      questionIds: selected.map((q) => q.id),
      extraQuestions: selected,
      source: "all-wrong",
      testType: "custom_smart",
      isExamSimulation: false,
    };
  }

  // kind === "weak_topic"
  const targetTopicId =
    topicId ||
    snapshot.criticalWeakTopics[0]?.id ||
    snapshot.borderlineTopics[0]?.id;
  if (!targetTopicId) return null;

  const topicMeta =
    snapshot.criticalWeakTopics.find((t) => t.id === targetTopicId) ||
    snapshot.borderlineTopics.find((t) => t.id === targetTopicId);

  const topicQuestions = questions.filter(
    (q) => q.topicId === targetTopicId || q.chapterId === targetTopicId
  );
  if (topicQuestions.length === 0) return null;

  const ordered = [...topicQuestions].sort((a, b) => {
    const pa = progressStore[a.id];
    const pb = progressStore[b.id];
    const wa = pa?.status === "wrong" ? 0 : 1;
    const wb = pb?.status === "wrong" ? 0 : 1;
    if (wa !== wb) return wa - wb;
    return (pb?.wrongCount || 0) - (pa?.wrongCount || 0);
  });
  const selected = ordered.slice(0, maxQuestions);

  return {
    title: `${topicMeta?.name || "Weak Topic"} • Fix Drill`,
    subtitle: `${selected.length} Priority Questions • Wrong Items First`,
    questionIds: selected.map((q) => q.id),
    extraQuestions: selected,
    source: "topic",
    topicId: targetTopicId,
    testType: "custom_smart",
    isExamSimulation: false,
  };
}

/**
 * Cache persistence (optionally scoped by userId + dataSignature to prevent stale cross-user results)
 */
interface ScopedPrescriptionCache {
  scope?: string;
  prescription: StudentAIPrescription;
}

export function saveCachedPrescription(
  prescription: StudentAIPrescription,
  scope?: string
): void {
  try {
    if (typeof localStorage !== "undefined") {
      const payload: ScopedPrescriptionCache = { scope, prescription };
      localStorage.setItem(PRESCRIPTION_CACHE_KEY, JSON.stringify(payload));
    }
  } catch {}
}

export function loadCachedPrescription(expectedScope?: string): StudentAIPrescription | null {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(PRESCRIPTION_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ScopedPrescriptionCache | StudentAIPrescription;
      if (parsed && typeof parsed === "object" && "prescription" in parsed) {
        if (expectedScope && parsed.scope !== expectedScope) {
          return null;
        }
        return parsed.prescription;
      }
      // Legacy un-scoped cache format
      if (expectedScope) return null;
      return parsed as StudentAIPrescription;
    }
  } catch {}
  return null;
}
