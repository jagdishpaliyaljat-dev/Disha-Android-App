import React, { useState, useMemo, useEffect, useRef } from "react";
import { AppIcon } from "./ui/AppIcon";
import { SessionTimer, ExamCountdown } from "./ui/SessionTimer";
import { MCQSession, AppSettings, Question, Chapter, UserProfile, BookmarkReasonTag } from "../types";
import { SmartBookmarkButton } from "./SmartBookmarkButton";
import { trackQuizComplete } from "../utils/analytics";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { isNativePlatform } from "../utils/mobileAuthService";
import { getPublicShareOrigin } from "../config/siteConfig";
import { useProgress } from "../context/ProgressContext";
import { useQuestions } from "../context/QuestionsContext";
import { QUESTIONS_MAP, CHAPTERS_MAP, TOPICS_MAP } from "../data/questions";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  XCircle,
  ArrowRight,
  RotateCcw,
  Sparkles,
  BookOpen,
  Layers,
  Award,
  Shuffle,
  Play,
  Clock,
  Check,
  FileText,
  AlertCircle,
  X,
  Flame,
  Target,
  MoreVertical,
  Flag,
  Grid,
  Share2,
  Shield,
  Eye,
  Moon,
  Sun,
  Lock,
} from "lucide-react";
import { canAccess, isAdFreeEntitled } from "../services/payment/featureAccessService";
import { handleSwipeGesture } from "../utils/swipeNavigation";
import { speakHindiQuestion, stopHindiSpeech } from "../utils/hindiSpeechReader";
import { fireSafeConfetti, resetSafeConfetti, shouldUseCanvasConfetti } from "../utils/safeConfetti";
import { GuestLoginPromptModal } from "./GuestLoginPromptModal";
import { ratingReviewService } from "../utils/ratingReviewService";
import { isProfileAuthenticated } from "../utils/userProfileStorage";
import ShareModal, { ShareData } from "./ShareModal";
import { getShareUrl, buildPYQShareData, buildLiveTestShareData } from "../utils/shareService";
import { TestResultView, type ResultQuestionItem } from "./TestResultView";
import {
  recordQuestionAttempt,
  loadPerformanceStore,
  saveSmartTestRecord,
} from "../utils/performanceStorage";
import {
  flushStudentWriteBuffer,
  setAdminPreviewSession,
} from "../utils/studentWriteBuffer";
import { AppSettingsModal } from "./AppSettingsModal";
import { QuestionReportModal } from "./QuestionReportModal";
import { ParsedQuestion } from "./ParsedQuestion";
import { RichText } from "./RichText";
import {
  playCorrectSound,
  playWrongSound,
  playClickSound,
  triggerHaptic,
} from "../utils/audioFeedback";
import {
  calculateNextStreak,
  getStreakBadgeTier,
  getOptionMicroDelightStyles,
} from "../utils/streakManager";
import { apiFetch } from "../utils/api";

// Fisher-Yates shuffle algorithm for reliable randomisation
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = arr[i];
    arr[i] = arr[j];
    arr[j] = temp;
  }
  return arr;
}

function resolveSessionAttemptMode(
  session: MCQSession,
  isLive: boolean
): "practice" | "test" | "pyq" {
  if (session.isPYQ || session.testType === "pyq" || Boolean(session.pyqDetails)) {
    return "pyq";
  }
  if (session.isTestMode || session.isExamSimulation || isLive) {
    return "test";
  }
  return "practice";
}

interface MCQSessionModalProps {
  session: MCQSession;
  settings: AppSettings;
  userProfile?: UserProfile | null;
  questionsMap?: Record<string, Question>;
  chaptersMap?: Record<string, Chapter>;
  onUpdateProgress: (
    questionId: string,
    isCorrect: boolean,
    selectedOption: number
  ) => void;
  onToggleBookmark: (questionId: string, tag?: BookmarkReasonTag | null) => void;
  onClose: () => void;
  onStartNewSession: (newSession: MCQSession) => void;
  onUpdateSettings?: (newSettings: Partial<AppSettings>) => void;
  onOpenLogin?: () => void;
}

export const MCQSessionModal: React.FC<MCQSessionModalProps> = ({
  session,
  settings,
  userProfile,
  questionsMap = QUESTIONS_MAP,
  chaptersMap = CHAPTERS_MAP,
  onUpdateProgress,
  onToggleBookmark,
  onClose,
  onStartNewSession,
  onUpdateSettings,
  onOpenLogin,
}) => {
  const { progressStore, updateProgress, toggleBookmark } = useProgress();
  const { questionsStore } = useQuestions();
  // Practice session vs Official Exam / Test Mode
  // "Practice session ko chodkar baki wale live test, Pyq test as exam hona chahiye, last me result show hona chahiye"
  const isExamMode = session.isTestMode === false ? false : Boolean(
    session.testType === "live" ||
    session.testType === "pyq" ||
    session.testType === "subject" ||
    session.isLiveTest ||
    session.isPYQ ||
    session.isExamSimulation ||
    session.source === "full-exam" ||
    session.isTestMode ||
    session.liveTestDetails ||
    session.pyqDetails ||
    session.source === "all-chapters" ||
    session.source === "chapter"
  );

  const isTestMode = isExamMode;
  const isLiveOrPYQTest = isExamMode;

  // Session setup vs active question view (topic practice opens immediately)
  const [isStarted, setIsStarted] = useState(() => {
    return session.source === "topic" || !isExamMode;
  });

  // Active question ID ordering
  const [activeQuestionIds, setActiveQuestionIds] = useState<string[]>(() => {
    const allIds = session.questionIds && session.questionIds.length > 0 
      ? session.questionIds 
      : [
          ...(session.extraQuestions || []),
          ...(session.liveTestDetails?.questions || []),
          ...(session.pyqDetails?.questions || []),
        ].map((q, idx) => q.id || `embedded_q_${idx}`);
    const uniqueIds = Array.from(new Set(allIds));
    const shouldShuffle = Boolean(session.shuffleQuestions ?? settings.shuffleQuestions ?? false);
    return shouldShuffle ? shuffleArray(uniqueIds) : uniqueIds;
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const prevQuestionIndexRef = useRef(0);
  const slideDirection = currentIndex >= prevQuestionIndexRef.current ? 1 : -1;
  useEffect(() => {
    prevQuestionIndexRef.current = currentIndex;
  }, [currentIndex]);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState<number | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [sessionResults, setSessionResults] = useState<
    Record<string, { selectedIndex: number; isCorrect: boolean; isUnattemptedE?: boolean; isSubmitted: boolean }>
  >({});
  const isLiveTestSession = Boolean(
    session.isLiveTest || session.testType === "live" || session.liveTestDetails
  );
  const resolvedAttemptMode = resolveSessionAttemptMode(session, isLiveTestSession);
  const [serverGradedQuestions, setServerGradedQuestions] = useState<
    Record<string, { correctIndex: number; explanation?: string; importantFact?: string }>
  >({});
  const [serverLiveSubmission, setServerLiveSubmission] = useState<any | null>(null);
  const [liveSubmitError, setLiveSubmitError] = useState<string | null>(null);
  const [isSubmittingLiveTest, setIsSubmittingLiveTest] = useState(false);
  const [showPerfectCelebration, setShowPerfectCelebration] = useState(false);
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const hasTriggered100CelebrationRef = useRef(false);

  // Guest login prompt popup when an unauthenticated user completes practice/test
  const [showGuestLoginPrompt, setShowGuestLoginPrompt] = useState(false);
  const hasPromptedGuestLoginRef = useRef(false);

  // Hindi TTS and touch swipe navigation states
  const [isSpeakingHindi, setIsSpeakingHindi] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const explanationRef = useRef<HTMLDivElement | null>(null);

  // Consecutive correct streak multiplier and max streak tracking
  const [consecutiveStreak, setConsecutiveStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [showReviewPrompt, setShowReviewPrompt] = useState<boolean>(false);
  const hasLoggedCompletionRef = useRef<boolean>(false);
  const confettiIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (confettiIntervalRef.current) {
        clearInterval(confettiIntervalRef.current);
        confettiIntervalRef.current = null;
      }
      resetSafeConfetti();
    };
  }, []);

  useEffect(() => {
    if (isCompleted && !isProfileAuthenticated(userProfile ?? null) && !hasPromptedGuestLoginRef.current) {
      hasPromptedGuestLoginRef.current = true;
      const timer = setTimeout(() => {
        setShowGuestLoginPrompt(true);
      }, 750);
      return () => clearTimeout(timer);
    }
  }, [isCompleted, userProfile]);

  // ASO Booster: Auto trigger 5-star Play Store review prompt on high score completion
  useEffect(() => {
    if (isCompleted) {
      if (isLiveTestSession && isSubmittingLiveTest) return;
      if (hasLoggedCompletionRef.current) return;
      hasLoggedCompletionRef.current = true;

      // Google AdMob: Delay interstitial slightly so score renders smoothly first; never interrupt live exams
      const isPro = isAdFreeEntitled(userProfile);
      if (!isLiveTestSession) {
        import('../utils/admobService').then(({ loadAdMobConfig, recordQuizCompletionAndMaybeShowAd }) => {
          const delayMs = Math.max(0, Number(loadAdMobConfig().frequencyControl?.resultInterstitialDelayMs ?? 1500));
          window.setTimeout(() => {
            recordQuizCompletionAndMaybeShowAd(isPro).catch(() => {});
          }, delayMs);
        }).catch(() => {});
      }

      const resultEntries = Object.values(sessionResults);
      const totalAttempted = resultEntries.filter((r) => r.selectedIndex !== 4).length;
      const totalCorrect = serverLiveSubmission
        ? Number(serverLiveSubmission.correctCount ?? 0)
        : resultEntries.filter((r) => r.isCorrect).length;
      const accuracy = serverLiveSubmission
        ? Number(serverLiveSubmission.accuracy ?? 0)
        : totalAttempted > 0
          ? Math.round((totalCorrect / totalAttempted) * 100)
          : 0;

      // Track quiz_complete in GA4
      trackQuizComplete(
        session.topicId || "practice",
        session.title || "Practice Session",
        totalCorrect,
        questions.length,
        accuracy,
        userProfile?.role === "admin"
      );

      // Persist attempt & activity to Supabase (non-blocking)
      if (isSupabaseConfigured() && userProfile?.id && !userProfile.id.startsWith("guest")) {
        const platform = isNativePlatform() ? "android" : "web";
        const wrongCount = serverLiveSubmission
          ? Number(serverLiveSubmission.wrongCount ?? 0)
          : Math.max(0, totalAttempted - totalCorrect);
        const skippedCount = serverLiveSubmission
          ? Number(serverLiveSubmission.unattemptedCount ?? 0)
          : Math.max(0, questions.length - totalAttempted);
        supabase
          .from("quiz_attempts")
          .insert({
            user_id: userProfile.id,
            topic_id: session.topicId || null,
            topic_name: session.title || "Practice Session",
            subject: (session as any).subject || null,
            exam_type: (session as any).examType || resolvedAttemptMode,
            total_q: questions.length,
            correct_q: totalCorrect,
            wrong_q: wrongCount,
            skipped_q: skippedCount,
            score_pct: accuracy,
            duration_sec: elapsedSeconds || 0,
            platform,
          })
          .then(() => {});
        supabase
          .from("user_activity_log")
          .insert({
            user_id: userProfile.id,
            event_name: "quiz_complete",
            properties: {
              topic_id: session.topicId || "practice",
              topic_title: session.title || "Practice Session",
              score: totalCorrect,
              total_questions: questions.length,
              accuracy_pct: accuracy,
            },
            platform,
          })
          .then(() => {});
      }

      ratingReviewService.recordTestCompletion();
      if (ratingReviewService.shouldTriggerReviewPrompt(accuracy)) {
        const timer = setTimeout(() => {
          setShowReviewPrompt(true);
        }, 1500);
        return () => clearTimeout(timer);
      }
    }
  }, [isCompleted, isLiveTestSession, isSubmittingLiveTest, serverLiveSubmission]);

  // Auto-advance state for Test Mode
  const [isAdvancing, setIsAdvancing] = useState(false);
  const autoAdvanceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const hasRecordedAnswersRef = useRef(false);
  const latestSessionMetaRef = useRef({
    userProfile,
    session,
    getElapsedSeconds: (() => 0) as () => number,
  });

  useEffect(() => {
    setAdminPreviewSession(Boolean(session.isAdminPreview));
    return () => {
      setAdminPreviewSession(false);
    };
  }, [session.isAdminPreview]);

  useEffect(() => {
    return () => {
      if (hasRecordedAnswersRef.current) {
        const snap = latestSessionMetaRef.current;
        flushStudentWriteBuffer({
          trigger: "session_close",
          userProfile: snap.userProfile,
          sessionMeta: {
            testId: snap.session.testId,
            testTitle: snap.session.title,
            testType: snap.session.testType || (snap.session.source as string),
            timeSpentSeconds: snap.getElapsedSeconds(),
            isAdminPreview: snap.session.isAdminPreview,
          },
        }).catch(() => {});
      }
    };
  }, []);

  // Test Timer with single source of truth & timestamp calculation (ticking lives in SessionTimer / ExamCountdown leaf components)
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const sessionStartTimeRef = useRef<number | null>(null);
  const elapsedFrozenRef = useRef<number | null>(null);
  const getLiveElapsedSeconds = () => {
    if (elapsedFrozenRef.current !== null) return elapsedFrozenRef.current;
    if (sessionStartTimeRef.current === null) return 0;
    return Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000));
  };
  latestSessionMetaRef.current = {
    userProfile,
    session,
    getElapsedSeconds: getLiveElapsedSeconds,
  };
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasSubmittedRef = useRef<boolean>(false);
  const isNavigatingRef = useRef<boolean>(false);

  // Per-question timing tracking (seconds)
  const questionStartTimeRef = useRef<number>(Date.now());
  const questionElapsedBeforeInactiveRef = useRef<number>(0);
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>({});

  // Confirmation dialogs in Test Mode
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  // Review & Visited states for Live / PYQ tests
  const [reviewStates, setReviewStates] = useState<Record<string, boolean>>({});
  const [visitedStates, setVisitedStates] = useState<Record<string, boolean>>({});

  // Shuffle questions toggle state
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(() =>
    Boolean(session.shuffleQuestions ?? settings.shuffleQuestions ?? false)
  );

  // Results screen filter in Test Mode
  const [analyticsFilter, setAnalyticsFilter] = useState<"all" | "correct" | "wrong" | "skipped">("all");

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportingQuestion, setReportingQuestion] = useState<Question | null>(null);

  // Shuffled options order map: questionId -> array of original indices
  const [shuffledOptionsOrder, setShuffledOptionsOrder] = useState<Record<string, number[]>>({});

  // Effective combined questions map resolving embedded Live Test & PYQ questions
  const effectiveQuestionsMap = useMemo(() => {
    const map: Record<string, Question> = {
      ...QUESTIONS_MAP,
      ...(questionsMap || {}),
    };

    // Include any questions from cloudCacheQuestions & customQuestions in local storage
    try {
      const storeRaw = localStorage.getItem("economic_survey_user_questions_v2");
      if (storeRaw) {
        const store = JSON.parse(storeRaw);
        const storeQs = [...(store.customQuestions || []), ...(store.cloudCacheQuestions || [])];
        storeQs.forEach((q: any) => {
          if (q && q.id && !map[q.id] && (q.text || q.question) && Array.isArray(q.options) && q.options.length >= 2) {
            map[q.id] = q;
          }
        });
      }
    } catch {}

    const embedded = [
      ...(session.extraQuestions || []),
      ...(session.liveTestDetails?.questions || []),
      ...(session.pyqDetails?.questions || []),
    ];

    embedded.forEach((q, idx) => {
      if (q && (q.text || (q as any).question) && Array.isArray(q.options) && q.options.length >= 2) {
        const id = q.id || `embedded_q_${idx}`;
        map[id] = { ...q, id };
      }
    });

    if (Object.keys(serverGradedQuestions).length > 0) {
      Object.entries(serverGradedQuestions).forEach(([qId, graded]) => {
        if (map[qId]) {
          map[qId] = {
            ...map[qId],
            correctIndex: graded.correctIndex,
            ...(graded.explanation ? { explanation: graded.explanation } : {}),
            ...(graded.importantFact ? { importantFact: graded.importantFact } : {}),
          };
        }
      });
    }

    return map;
  }, [questionsMap, session.extraQuestions, session.liveTestDetails, session.pyqDetails, serverGradedQuestions]);

  const allSessionQuestionIds = useMemo(() => {
    let ids: string[] = [];
    if (session.questionIds && session.questionIds.length > 0) {
      ids = session.questionIds;
    } else {
      const embedded = [
        ...(session.extraQuestions || []),
        ...(session.liveTestDetails?.questions || []),
        ...(session.pyqDetails?.questions || []),
      ];
      ids = embedded.map((q, idx) => q.id || `embedded_q_${idx}`);
    }

    // Fallback: If still empty, search questionsMap for matching topicId or chapterId
    if (ids.length === 0 && (session.topicId || session.chapterId)) {
      const allQs = Object.values(questionsMap || {});
      const matched = allQs.filter(
        q => (session.topicId && (q.topicId === session.topicId || (q as any).topic === session.topicId)) ||
             (session.chapterId && (q.chapterId === session.chapterId || (q as any).chapter === session.chapterId))
      );
      if (matched.length > 0) {
        ids = matched.map((q, idx) => q.id || `fallback_q_${idx}`);
      }
    }

    return ids;
  }, [session.questionIds, session.extraQuestions, session.liveTestDetails, session.pyqDetails, session.topicId, session.chapterId, questionsMap]);

  // Helper to shuffle options while keeping "All of the above" type options at the bottom
  const getShuffledOptionIndices = (options: string[], q?: Question | any) => {
    if (!Array.isArray(options) || options.length === 0) {
      return [0, 1, 2, 3];
    }
    const indices = options.map((_, i) => i);

    if (q) {
      const qType = ((q.questionType || q.type) as string || "").toLowerCase();
      const textLower = (q.text || "").toLowerCase();

      // Rule 5: Option shuffling MUST be OFF for assertion_reason, match_list, and statement_based questions
      const isNonShufflableType = 
        qType.includes("assertion") || 
        qType.includes("match") || 
        qType.includes("statement") || 
        qType.includes("sequence") ||
        qType.includes("pair") ||
        /(?:कथन|अभिकथन|assertion|सुमेलित|मिलान|स्तम्भ|स्तंभ|match\s+list|(?:सूची|list|column)\s*[-–—]?\s*(?:i|1)\b)/i.test(textLower);

      if (isNonShufflableType) {
        return indices;
      }
    }
    
    // Check if any option refers to other options by label (e.g. "Both A and B", "Only 1 and 2")
    const refersToOtherOptions = options.some(text => 
      /\b[Oo]ption\s+[A-D]\b/.test(text) || 
      /\b[Aa]\s+and\s+[Bb]\b/.test(text) || 
      /\b[Bb]\s+and\s+[Cc]\b/.test(text) ||
      /\b[Aa],\s*[Bb]\s+and\s*[Cc]\b/.test(text) ||
      /(?:^|\s)विकल्प\s+[A-Dक-घ1-4](?:\s|$|[.,)])/.test(text) ||
      /(?:^|\s)क\s+और\s+ख(?:\s|$|[.,)])/.test(text)
    );

    if (refersToOtherOptions) {
      return indices;
    }

    const bottomKeywords = [
      "all of the above", "none of the above", "above mentioned",
      "उपरोक्त सभी", "इनमें से कोई नहीं", "उपरोक्त में से कोई नहीं",
      "अनुत्तरित प्रश्न", "question not attempted"
    ];
    
    const bottomIndices: number[] = [];
    const shufflableIndices: number[] = [];
    
    indices.forEach(i => {
      const text = options[i].toLowerCase();
      if (bottomKeywords.some(kw => text.includes(kw))) {
        bottomIndices.push(i);
      } else {
        shufflableIndices.push(i);
      }
    });
    
    return [...shuffleArray(shufflableIndices), ...bottomIndices];
  };

  // Format time utility (Supports HH:MM:SS and MM:SS without string concatenation)
  const formatTime = (totalSeconds: number) => {
    const safeSecs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hrs = Math.floor(safeSecs / 3600);
    const mins = Math.floor((safeSecs % 3600) / 60);
    const secs = safeSecs % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  // Initialize session start timestamp once; 1s ticking lives inside SessionTimer / ExamCountdown leaf components (F5).
  useEffect(() => {
    if (!isStarted || isCompleted || hasSubmittedRef.current) {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      return;
    }
    if (sessionStartTimeRef.current === null) {
      sessionStartTimeRef.current = Date.now();
    }
    elapsedFrozenRef.current = null;
  }, [isStarted, isCompleted]);

  // Tab visibility listener for accurate per-question active time tracking
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        questionElapsedBeforeInactiveRef.current += Math.max(
          0,
          (Date.now() - questionStartTimeRef.current) / 1000
        );
      } else {
        questionStartTimeRef.current = Date.now();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isStarted, isCompleted]);

  // Reset per-question timing timer when currentIndex or session start changes
  useEffect(() => {
    questionStartTimeRef.current = Date.now();
    questionElapsedBeforeInactiveRef.current = 0;
  }, [currentIndex, isStarted]);

  const calculateQuestionElapsedSeconds = (): number => {
    const activeElapsed = (Date.now() - questionStartTimeRef.current) / 1000;
    const total = questionElapsedBeforeInactiveRef.current + activeElapsed;
    // Bound reasonably between 1s and 120s
    return Math.max(1, Math.min(120, Math.round(total)));
  };

  // Clean up auto-advance timer on unmount
  useEffect(() => {
    return () => {
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current);
      }
    };
  }, []);

  const sentinelPushedRef = useRef(false);

  // Stable unique session identity key.
  // Audit P2: questionIds + subTopicId are part of the identity — a NEW
  // session prop (e.g. AI remedial test from the completed screen) must
  // reset even when source/chapter/topic/title happen to match the old one.
  const sessionQuestionIdsKey = (session.questionIds || []).join(",");
  const sessionKey = useMemo(() => {
    return (
      session.testId ||
      session.liveTestDetails?.id ||
      session.pyqDetails?.id ||
      `${session.source}_${session.chapterId || ""}_${session.topicId || ""}_${session.subtopicId || ""}_${session.title}_${session.isTestMode ? "test" : "practice"}_${sessionQuestionIdsKey}`
    );
  }, [
    session.testId,
    session.liveTestDetails?.id,
    session.pyqDetails?.id,
    session.source,
    session.chapterId,
    session.topicId,
    session.subtopicId,
    session.title,
    session.isTestMode,
    sessionQuestionIdsKey,
  ]);

  const activeSessionKeyRef = useRef<string | null>(null);

  // Reset when session changes (guarded strictly by sessionKey to prevent mid-session re-shuffle or index/timer reset)
  useEffect(() => {
    if (activeSessionKeyRef.current === sessionKey) {
      // Session has not changed; do not reset mid-session state
      return;
    }
    activeSessionKeyRef.current = sessionKey;

    const initialShuffle = Boolean(session.shuffleQuestions ?? settings.shuffleQuestions ?? false);
    setShuffleQuestions(initialShuffle);

    const candidateIds = allSessionQuestionIds && allSessionQuestionIds.length > 0
      ? allSessionQuestionIds
      : (session.questionIds || []);
    const uniqueIds = Array.from(new Set(candidateIds.filter(Boolean)));
    const newQuestionIds = initialShuffle ? shuffleArray([...uniqueIds]) : [...uniqueIds];
    setActiveQuestionIds(newQuestionIds);

    // Pre-shuffle options for all questions in the session
    const newShuffledOptions: Record<string, number[]> = {};
    uniqueIds.forEach((id) => {
      const q = effectiveQuestionsMap[id] || questionsMap[id] || QUESTIONS_MAP[id];
      if (q && Array.isArray(q.options) && q.options.length > 0) {
        newShuffledOptions[id] = getShuffledOptionIndices(q.options, q);
      }
    });
    setShuffledOptionsOrder(newShuffledOptions);

    const willStart = session.source === "topic" || !isExamMode;
    setIsStarted(willStart);
    setCurrentIndex(0);
    setSelectedOptionIndex(null);
    setIsSubmitted(false);
    setIsCompleted(false);
    setSessionResults({});
    setReviewStates({});
    setVisitedStates({});
    setElapsedSeconds(0);
    elapsedFrozenRef.current = null;
    setIsAdvancing(false);
    setShowExitConfirm(false);
    setShowSubmitConfirm(false);
    setAnalyticsFilter("all");
    hasSubmittedRef.current = false;
    sentinelPushedRef.current = false;
    sessionStartTimeRef.current = willStart ? Date.now() : null;
    questionStartTimeRef.current = Date.now();
    questionElapsedBeforeInactiveRef.current = 0;
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
      autoAdvanceTimeoutRef.current = null;
    }
  }, [sessionKey]);

  // Handle late-loading questions for the current session
  useEffect(() => {
    if (!isStarted && !isCompleted) return;
    
    let hasUpdates = false;
    const nextShuffledOptions = { ...shuffledOptionsOrder };
    
    allSessionQuestionIds.forEach(id => {
      if (!nextShuffledOptions[id]) {
        const q = effectiveQuestionsMap[id] || questionsMap[id] || QUESTIONS_MAP[id];
        if (q && Array.isArray(q.options) && q.options.length > 0) {
          nextShuffledOptions[id] = getShuffledOptionIndices(q.options, q);
          hasUpdates = true;
        }
      }
    });
    
    if (hasUpdates) {
      setShuffledOptionsOrder(nextShuffledOptions);
    }
  }, [effectiveQuestionsMap, allSessionQuestionIds, questionsMap]);

  // Base raw questions from session
  const baseQuestions: Question[] = useMemo(() => {
    const raw = allSessionQuestionIds
      .map((id) => effectiveQuestionsMap[id] || questionsMap[id] || QUESTIONS_MAP[id])
      .filter((q): q is Question => Boolean(q));
    const deduped = new Map<string, Question>();
    raw.forEach(q => deduped.set(q.id, q));
    return Array.from(deduped.values());
  }, [allSessionQuestionIds, effectiveQuestionsMap, questionsMap]);

  // Active ordered questions (guaranteed fully valid, non-blank questions)
  const questions: Question[] = useMemo(() => {
    const isFullQ = (q: any): boolean =>
      Boolean(q && (q.text || (q as any).question) && Array.isArray(q.options) && q.options.length >= 2);

    const list: Question[] = [];
    activeQuestionIds.forEach((id) => {
      const q = effectiveQuestionsMap[id] || questionsMap[id] || QUESTIONS_MAP[id];
      if (isFullQ(q)) {
        list.push({ ...q, id: q.id || id });
      }
    });

    if (list.length > 0) {
      return list;
    }

    if (session.extraQuestions && session.extraQuestions.length > 0) {
      const validExtras = session.extraQuestions
        .filter(isFullQ)
        .map((q, idx) => ({ ...q, id: q.id || `extra_q_${idx}` }));
      if (validExtras.length > 0) {
        return validExtras;
      }
    }

    return [];
  }, [activeQuestionIds, effectiveQuestionsMap, questionsMap, session.extraQuestions]);

  // Keep latest modal/overlay state in a ref so hardware-back and popstate handlers
  // never re-register or push duplicate history sentinel entries on every state toggle.
  const backStateRef = useRef({
    isExamMode,
    isStarted,
    isCompleted,
    hasQuestions: questions.length > 0,
    showExitConfirm,
    showPalette,
    showSettingsModal,
    showSubmitConfirm,
    showMoreMenu,
    showReportModal,
    onClose,
  });
  backStateRef.current = {
    isExamMode,
    isStarted,
    isCompleted,
    hasQuestions: questions.length > 0,
    showExitConfirm,
    showPalette,
    showSettingsModal,
    showSubmitConfirm,
    showMoreMenu,
    showReportModal,
    onClose,
  };

  // Unified Back Navigation handler (Android hardware Back + Mobile browser popstate)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const pushSentinelOnce = () => {
      try {
        const sentinelUrl = new URL(window.location.href);
        sentinelUrl.searchParams.set("session", "1");
        window.history.pushState(
          { dishaTestActive: true, quizProTestActive: true, timestamp: Date.now() },
          "",
          sentinelUrl.toString()
        );
        sentinelPushedRef.current = true;
      } catch {}
    };

    let sentinelTimer: ReturnType<typeof setTimeout> | null = null;
    const shouldGuardBack = isStarted && !isCompleted && questions.length > 0;
    if (shouldGuardBack && !sentinelPushedRef.current) {
      // Schedule after parent App URL-sync pushState so ?session=1 entry sits cleanly underneath the sentinel.
      sentinelTimer = setTimeout(() => {
        if (!sentinelPushedRef.current && backStateRef.current.isStarted && !backStateRef.current.isCompleted && backStateRef.current.hasQuestions) {
          pushSentinelOnce();
        }
      }, 0);
    }

    const handleSessionBack = (isPopStateEvent: boolean) => {
      const s = backStateRef.current;
      const isActiveGuard = s.isStarted && !s.isCompleted && s.hasQuestions;

      // 1. Close internal drawers/modals first
      if (s.showReportModal) {
        setShowReportModal(false);
        setReportingQuestion(null);
        if (isPopStateEvent && isActiveGuard) pushSentinelOnce();
        return;
      }
      if (s.showPalette) {
        setShowPalette(false);
        if (isPopStateEvent && isActiveGuard) pushSentinelOnce();
        return;
      }
      if (s.showSettingsModal) {
        setShowSettingsModal(false);
        if (isPopStateEvent && isActiveGuard) pushSentinelOnce();
        return;
      }
      if (s.showSubmitConfirm) {
        setShowSubmitConfirm(false);
        if (isPopStateEvent && isActiveGuard) pushSentinelOnce();
        return;
      }
      if (s.showMoreMenu) {
        setShowMoreMenu(false);
        if (isPopStateEvent && isActiveGuard) pushSentinelOnce();
        return;
      }

      // 2. Active session guard
      if (isActiveGuard) {
        if (s.isExamMode) {
          // Active timed test/exam mode: 1st back asks confirmation, 2nd back exits cleanly
          if (s.showExitConfirm) {
            setShowExitConfirm(false);
            sentinelPushedRef.current = false;
            s.onClose();
            return;
          }
          setShowExitConfirm(true);
          if (isPopStateEvent) pushSentinelOnce();
          return;
        }

        // Active Practice mode: require Submit before exiting (Back opens/toggles Submit prompt, never exits unsubmitted)
        if (s.showExitConfirm) {
          setShowExitConfirm(false);
          if (isPopStateEvent) pushSentinelOnce();
          return;
        }
        setShowExitConfirm(true);
        if (isPopStateEvent) pushSentinelOnce();
        return;
      }

      // 3. Completed Result screen, Setup view, or empty session: exit cleanly on Back
      sentinelPushedRef.current = false;
      s.onClose();
    };

    const onHardwareBack = () => handleSessionBack(false);
    const onPopState = () => {
      const s = backStateRef.current;
      if (s.isStarted && !s.isCompleted && s.hasQuestions) {
        handleSessionBack(true);
      } else if (s.isCompleted) {
        sentinelPushedRef.current = false;
        s.onClose();
      }
    };

    window.addEventListener("disha:sessionHardwareBack", onHardwareBack);
    window.addEventListener("popstate", onPopState);
    return () => {
      if (sentinelTimer) clearTimeout(sentinelTimer);
      window.removeEventListener("disha:sessionHardwareBack", onHardwareBack);
      window.removeEventListener("popstate", onPopState);
    };
  }, [isExamMode, isStarted, isCompleted, questions.length]);

  // Trigger Framer-Motion Confetti celebration when a student completes a full MCQ session with 100% accuracy
  useEffect(() => {
    if (isCompleted && !hasTriggered100CelebrationRef.current) {
      const totalAttempted = Object.keys(sessionResults).length;
      const totalCorrect = Object.values(sessionResults).filter((r) => r.isCorrect).length;
      const isFullSession = questions.length > 0 && totalAttempted === questions.length;
      const is100Accuracy = isFullSession && totalCorrect === questions.length;

      if (is100Accuracy) {
        hasTriggered100CelebrationRef.current = true;
        setShowPerfectCelebration(true);
        // Canvas confetti burst runs only on non-native web browsers (avoids Android WebView white flash)
        if (shouldUseCanvasConfetti()) {
          const colors = ["#6D28D9", "#B497FF", "#F59E0B", "#10B981"];
          fireSafeConfetti({ particleCount: 90, spread: 75, origin: { y: 0.7 }, colors, zIndex: 9999 });
          fireSafeConfetti({ particleCount: 50, angle: 60, spread: 60, origin: { x: 0, y: 0.8 }, colors, zIndex: 9999 });
          fireSafeConfetti({ particleCount: 50, angle: 120, spread: 60, origin: { x: 1, y: 0.8 }, colors, zIndex: 9999 });
        }
      }
    }
  }, [isCompleted, sessionResults, questions.length]);

  const safeCurrentIndex = (questions && questions.length > 0)
    ? Math.max(0, Math.min(currentIndex, questions.length - 1))
    : 0;
  const currentQuestion = (questions && questions.length > 0)
    ? questions[safeCurrentIndex]
    : undefined;
  const currentProgress = currentQuestion && currentQuestion.id
    ? progressStore[currentQuestion.id]
    : undefined;
  const isBookmarked = Boolean(currentProgress?.bookmarked);

  // Derived titles
  const chapter = session.chapterId ? chaptersMap[session.chapterId] || CHAPTERS_MAP[session.chapterId] : null;
  const displayTitle = chapter ? chapter.title : session.title;

  // Derived question metadata for per-question analysis
  const currentChapter = useMemo(() => {
    if (!currentQuestion) return null;
    const chapId = currentQuestion.chapterId || session.chapterId;
    return chapId ? chaptersMap[chapId] || CHAPTERS_MAP[chapId] || null : null;
  }, [currentQuestion, session.chapterId, chaptersMap]);

  const currentTopic = useMemo(() => {
    if (!currentQuestion) return null;
    const topId = currentQuestion.topicId;
    if (topId && TOPICS_MAP[topId]) return TOPICS_MAP[topId];
    if (currentChapter && topId) {
      return (currentChapter.topics || []).find((t: any) => t.id === topId) || null;
    }
    return null;
  }, [currentChapter, currentQuestion]);

  const chapterDisplay = (currentQuestion as any)?.chapterName || currentChapter?.title || "";
  const topicDisplay = (currentQuestion as any)?.topicName || currentTopic?.title || "";
  const examDisplay = (currentQuestion as any)?.exam || (currentQuestion as any)?.examName || "";
  const yearDisplay = (currentQuestion as any)?.year || (currentQuestion as any)?.examYear;

  // Auto-scroll to top when question index changes (both Practice & Live Test containers)
  useEffect(() => {
    const scrollEl = document.getElementById("mcq-content-scroll");
    if (scrollEl) {
      scrollEl.scrollTop = 0;
    }
    const testScrollEl = document.getElementById("mcq-test-content-scroll");
    if (testScrollEl) {
      testScrollEl.scrollTop = 0;
    }
  }, [currentIndex]);

  // NOTE (2026-12-12): submitting an answer must NOT auto-scroll. The
  // previous effect scrolled the container so Mastery Keys (explanation)
  // entered the viewport, which pushed the question itself up/off-screen —
  // reported by users as a bug. The question now stays exactly where it
  // was; the explanation simply renders below the options and the student
  // scrolls manually only if they want to read it.

  // Options letter labels (Supports RPSC 5-option standard)
  const optionLabels = ["A", "B", "C", "D", "E"];

  // Option list respecting shuffleOptions setting and RPSC 5th Option
  const displayedOptions = useMemo(() => {
    if (!currentQuestion) return [];
    
    let baseOptions: string[] = Array.isArray(currentQuestion.options) && currentQuestion.options.length > 0
      ? [...currentQuestion.options]
      : ["(A)", "(B)", "(C)", "(D)"];

    // For match-the-following, sometimes the raw options array includes the list items themselves.
    const qType = currentQuestion.questionType?.toLowerCase() || "";
    const isMatch = qType === "match_following" || qType === "match_column" || qType === "match" || qType === "pair_based" || qType === "pairs";
    
    if (isMatch) {
      const looksLikePairing = (text: string) => /[-–—]/.test(text) || /\([a-z]\)/i.test(text) || /,\s*\d+/.test(text);
      const pairings = baseOptions.filter(looksLikePairing);
      if (pairings.length >= 2) {
        baseOptions = pairings;
      } else if (baseOptions.length > 4) {
        baseOptions = baseOptions.slice(-4);
      }
    }

    // RPSC 5th Option standard: append Option E if question has 4 options
    if (baseOptions.length === 4) {
      baseOptions.push("Question not attempted");
    }

    // Map to objects with original index
    const base = baseOptions.map((text, idx) => ({
      text,
      originalIndex: idx,
    }));

    // Apply shuffled order if available for this question, keeping Option E at the end
    const order = shuffledOptionsOrder[currentQuestion.id];
    if (order && order.length === base.length) {
      return order.map(originalIdx => base[originalIdx]);
    }
    if (order && base.length === 5 && order.length === 4) {
      return [...order.map(originalIdx => base[originalIdx]), base[4]];
    }

    return base;
  }, [currentQuestion?.id, currentQuestion?.options, shuffledOptionsOrder]);

  // Filter questions for the detailed analytics section
  const filteredAnalyticsQuestions = useMemo(() => {
    const list = questions.filter((q) => {
      const res = sessionResults[q.id];
      if (analyticsFilter === "correct") return res?.isCorrect === true;
      if (analyticsFilter === "wrong") return res && !res.isCorrect && !res.isUnattemptedE && res.selectedIndex !== 4;
      if (analyticsFilter === "skipped") return !res || Boolean(res.isUnattemptedE || res.selectedIndex === 4);
      return true;
    });
    const deduped = new Map<string, Question>();
    list.forEach(q => deduped.set(q.id, q));
    return Array.from(deduped.values());
  }, [questions, sessionResults, analyticsFilter]);

  // Toggle shuffle questions in setup view
  const handleToggleShuffleQuestions = () => {
    const nextVal = !shuffleQuestions;
    setShuffleQuestions(nextVal);
    onUpdateSettings?.({ shuffleQuestions: nextVal });
  };

  // Start the session with current setup preferences
  const handleStartSession = () => {
    setIsCompleted(false);
    setSessionResults({});
    setReviewStates({});
    setVisitedStates({});
    setQuestionTimes({});
    setCurrentIndex(0);
    const candidateIds = allSessionQuestionIds && allSessionQuestionIds.length > 0 
      ? allSessionQuestionIds 
      : (session.questionIds || []);
    const uniqueIds = Array.from(new Set(candidateIds));
    if (shuffleQuestions) {
      setActiveQuestionIds(shuffleArray(uniqueIds));
    } else {
      setActiveQuestionIds(uniqueIds);
    }

    // Fresh shuffle for options at every explicit session start
    const newShuffledOptions: Record<string, number[]> = {};
    uniqueIds.forEach(id => {
      const q = effectiveQuestionsMap[id] || questionsMap[id] || QUESTIONS_MAP[id];
      if (q && Array.isArray(q.options) && q.options.length > 0) {
        newShuffledOptions[id] = getShuffledOptionIndices(q.options, q);
      }
    });
    setShuffledOptionsOrder(newShuffledOptions);

    setCurrentIndex(0);
    setSelectedOptionIndex(null);
    setIsSubmitted(false);
    setShowExitConfirm(false);
    setShowSubmitConfirm(false);
    hasSubmittedRef.current = false;
    sentinelPushedRef.current = false;
    sessionStartTimeRef.current = Date.now();
    questionStartTimeRef.current = Date.now();
    questionElapsedBeforeInactiveRef.current = 0;
    setElapsedSeconds(0);
    elapsedFrozenRef.current = null;
    setIsStarted(true);
  };

  // Allow toggling shuffle mid-session or re-shuffling remaining (for non-test mode)
  const handleInSessionShuffleToggle = () => {
    const nextShuffle = !shuffleQuestions;
    setShuffleQuestions(nextShuffle);
    onUpdateSettings?.({ shuffleQuestions: nextShuffle });
    if (nextShuffle) {
      const answered = activeQuestionIds.slice(0, currentIndex + 1);
      const remaining = activeQuestionIds.slice(currentIndex + 1);
      const shuffledRemaining = shuffleArray(remaining);
      setActiveQuestionIds([...answered, ...shuffledRemaining]);
    } else {
      const answeredSet = new Set(activeQuestionIds.slice(0, currentIndex + 1));
      const remainingOriginal = session.questionIds.filter((id) => !answeredSet.has(id));
      setActiveQuestionIds([...activeQuestionIds.slice(0, currentIndex + 1), ...remainingOriginal]);
    }
  };

  // Typography sizing classes from settings. Hindi/Devanagari needs relaxed
  // leading (1.625) so matras/conjuncts never clip; weight comes from the
  // ParsedQuestion / option base classes (semibold) — no duplicate weights.
  const questionFontSizeClass =
    settings.textSize === "S"
      ? "text-base sm:text-[1.03rem] leading-relaxed"
      : settings.textSize === "L"
      ? "text-[1.24rem] sm:text-xl leading-relaxed"
      : "text-[1.10rem] sm:text-[1.22rem] leading-relaxed";

  const optionFontSizeClass =
    settings.textSize === "S"
      ? "text-[0.87rem] sm:text-sm leading-relaxed font-semibold"
      : settings.textSize === "L"
      ? "text-[1.03rem] sm:text-[1.15rem] leading-relaxed font-semibold"
      : "text-base sm:text-[1.03rem] leading-relaxed font-semibold";

  // Progress percentage
  const totalQuestions = questions.length;
  const answeredCountInTest = Object.keys(sessionResults).length;
  const progressPercent = Math.round(
    isTestMode
      ? ((currentIndex + 1) / Math.max(1, totalQuestions)) * 100
      : ((currentIndex + (isSubmitted ? 1 : 0)) / Math.max(1, totalQuestions)) * 100
  );

  // ────────────────── TEST MODE: SELECT OPTION & AUTO ADVANCE ──────────────────
  // "question attend krte hi next Q Ana chahiye acotamtic"
  const handleOptionSelectTestMode = (selectedOriginalIndex: number) => {
    if (isAdvancing || !currentQuestion) return;

    setSelectedOptionIndex(selectedOriginalIndex);
    const isUnattemptedE = selectedOriginalIndex === 4;
    const isCorrect = isLiveTestSession
      ? false
      : (!isUnattemptedE && selectedOriginalIndex === currentQuestion.correctIndex);

    const timeSpent = calculateQuestionElapsedSeconds();
    setQuestionTimes((prev) => ({
      ...prev,
      [currentQuestion.id]: timeSpent,
    }));

    // Record in session results
    const nextEntry = {
      selectedIndex: selectedOriginalIndex,
      isCorrect,
      isUnattemptedE,
      isSubmitted: true,
    };
    const nextResultsSnapshot = {
      ...sessionResults,
      [currentQuestion.id]: nextEntry,
    };
    setSessionResults(nextResultsSnapshot);

    // Record attempt immediately only for non-live tests (Live Tests grade server-side on submit)
    hasRecordedAnswersRef.current = true;
    if (!isLiveTestSession) {
      recordQuestionAttempt(
        {
          questionId: currentQuestion.id,
          testId: session.testId,
          subjectId: session.subjectId,
          chapterId: currentQuestion.chapterId,
          topicId: currentQuestion.topicId,
          mode: resolvedAttemptMode,
          timeTakenSeconds: timeSpent,
          isCorrect,
          selectedOption: optionLabels[selectedOriginalIndex] || String(selectedOriginalIndex),
          correctOption: optionLabels[currentQuestion.correctIndex] || String(currentQuestion.correctIndex),
        },
        { isAdminPreview: session.isAdminPreview }
      );

      // Update progress store only if candidate actually answered (not unattempted Option E)
      if (!isUnattemptedE) {
        onUpdateProgress(currentQuestion.id, isCorrect, selectedOriginalIndex);
      }
    }

    // Play neutral click sound in Exam Mode (DO NOT reveal correct/wrong audio during exam)
    playClickSound(settings.soundEffects !== false);
    triggerHaptic("light", settings.hapticFeedback !== false);

    setIsAdvancing(true);

    // Auto-advance after 260ms for smooth tactile confirmation
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
    }

    autoAdvanceTimeoutRef.current = setTimeout(() => {
      setIsAdvancing(false);
      if (currentIndex < questions.length - 1) {
        const nextIdx = currentIndex + 1;
        setCurrentIndex(nextIdx);
        // Pre-load answered choice if revisiting
        const nextQ = questions[nextIdx];
        const prevAnswer = nextResultsSnapshot[nextQ?.id]?.selectedIndex;
        setSelectedOptionIndex(prevAnswer !== undefined ? prevAnswer : null);
      } else {
        // Last question answered - Check if any previous questions were skipped
        const unansweredIdx = questions.findIndex(q => !nextResultsSnapshot[q.id]);
        if (unansweredIdx !== -1) {
          handleNavigateQuestionTestMode(unansweredIdx);
        } else {
          // Route ALL test/exam auto-advance completions through handleConfirmSubmitTest
          // so PYQ/Smart records are saved cleanly without triggering window.history.back().
          handleConfirmSubmitTest(nextResultsSnapshot);
        }
      }
    }, 260);
  };

  // Jump/Navigate between questions in Test Mode
  const handleNavigateQuestionTestMode = (targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= questions.length) return;
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
      autoAdvanceTimeoutRef.current = null;
    }
    setIsAdvancing(false);
    setCurrentIndex(targetIndex);
    const targetQ = questions[targetIndex];
    const prevAnswer = sessionResults[targetQ?.id]?.selectedIndex;
    setSelectedOptionIndex(prevAnswer !== undefined ? prevAnswer : null);
  };

  // Skip current question in Test Mode
  const handleSkipQuestionTestMode = () => {
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
      autoAdvanceTimeoutRef.current = null;
    }
    setIsAdvancing(false);
    if (currentIndex < questions.length - 1) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      const nextQ = questions[nextIdx];
      const prevAnswer = sessionResults[nextQ?.id]?.selectedIndex;
      setSelectedOptionIndex(prevAnswer !== undefined ? prevAnswer : null);
    } else {
      // Trying to skip/finish on last question - check for unanswered
      const unansweredIdx = questions.findIndex(q => !sessionResults[q.id]);
      if (unansweredIdx !== -1 && unansweredIdx !== currentIndex) {
        handleNavigateQuestionTestMode(unansweredIdx);
      } else {
        setShowSubmitConfirm(true);
      }
    }
  };

  // Finish/Submit Test Mode immediately
  const handleConfirmSubmitTest = async (
    overrideResults?: Record<string, { selectedIndex: number; isCorrect: boolean; isSubmitted: boolean }>
  ) => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }

    // 1. Immediately hide dialogs and show results screen via state
    setShowSubmitConfirm(false);
    setShowExitConfirm(false);
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
      autoAdvanceTimeoutRef.current = null;
    }
    setIsAdvancing(false);
    const finalElapsed = getLiveElapsedSeconds();
    elapsedFrozenRef.current = finalElapsed;
    setElapsedSeconds(finalElapsed);
    setIsCompleted(true);
    if (!isLiveTestSession) {
      flushStudentWriteBuffer({
        trigger: "test_submission",
        userProfile,
        sessionMeta: {
          testId: session.testId,
          testTitle: session.title,
          testType: session.testType || (session.source as string),
          timeSpentSeconds: finalElapsed,
          isAdminPreview: session.isAdminPreview,
        },
      }).catch(() => {});
    }

    if (typeof window !== "undefined" && window.history.state && (window.history.state.dishaTestActive || window.history.state.quizProTestActive)) {
      window.history.replaceState({ dishaTestCompleted: true, quizProTestCompleted: true }, "", window.location.href);
    }

    // 2. Local state capture for the submission payload
    const currentResults = { ...(overrideResults || sessionResults) };
    if (currentQuestion && selectedOptionIndex !== null && !currentResults[currentQuestion.id]) {
      const isCorrect = isLiveTestSession
        ? false
        : selectedOptionIndex === currentQuestion.correctIndex;
      currentResults[currentQuestion.id] = {
        selectedIndex: selectedOptionIndex,
        isCorrect,
        isSubmitted: true,
      };
      setSessionResults((prev) => ({ ...prev, [currentQuestion.id]: currentResults[currentQuestion.id] }));
    }

    const resultEntries = Object.values(currentResults);
    const totalAttempted = resultEntries.filter((r) => r.selectedIndex !== 4).length;
    const totalCorrect = resultEntries.filter((r) => r.isCorrect).length;
    const totalWrong = resultEntries.filter((r) => !r.isCorrect && r.selectedIndex !== 4).length;
    const totalSkipped = Math.max(0, questions.length - totalAttempted);
    const sessionAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

    // 3. Initiate authoritative server grading / cloud sync
    try {
      if (isLiveTestSession) {
        const testId = session.testId || session.liveTestDetails?.id || session.title;
        const subId = `sub_${userProfile?.id || 'guest'}_${testId}_${Date.now()}`;
        const answersMap: Record<string, number> = {};
        Object.entries(currentResults).forEach(([qId, res]) => {
          if (res && typeof res.selectedIndex === "number" && res.selectedIndex >= 0) {
            answersMap[qId] = res.selectedIndex;
          }
        });

        setIsSubmittingLiveTest(true);
        setLiveSubmitError(null);
        try {
          let data: any = null;
          try {
            const response = await apiFetch(`/api/live-tests/${encodeURIComponent(testId)}/submit`, {
              method: "POST",
              body: JSON.stringify({
                submissionId: subId,
                answers: answersMap,
                timeSpentSeconds: finalElapsed,
                userName: userProfile?.name || "Aspirant",
              }),
            });
            if (response.ok) {
              data = await response.json().catch(() => null);
            }
          } catch {}

          if (!data || !data.success) {
            const { gradeAndSubmitLiveTestDirectly } = await import("../utils/liveTestStorage");
            data = await gradeAndSubmitLiveTestDirectly({
              submissionId: subId,
              testId,
              answers: answersMap,
              timeSpentSeconds: finalElapsed,
              userProfile,
              sessionDetails: session.liveTestDetails,
              fallbackQuestions: session.extraQuestions || questions,
            });
          }

          if (!data?.success) {
            setLiveSubmitError(data?.error || "Server grading failed.");
          } else {
            if (data.submission) {
              setServerLiveSubmission(data.submission);
              const { loadLocalLiveSubmissions, saveLocalLiveSubmissions } = await import("../utils/liveTestStorage");
              const existingLocal = loadLocalLiveSubmissions().filter(
                (s) => s.submissionId !== data.submission.submissionId
              );
              saveLocalLiveSubmissions([data.submission, ...existingLocal]);
            }

            if (data.results && typeof data.results === "object") {
              const gradedSessionResults: Record<string, { selectedIndex: number; isCorrect: boolean; isUnattemptedE?: boolean; isSubmitted: boolean }> = {};
              const gradedQMeta: Record<string, { correctIndex: number; explanation?: string; importantFact?: string }> = {};

              Object.entries(data.results as Record<string, any>).forEach(([qId, r]) => {
                if (typeof r?.correctIndex === "number") {
                  gradedQMeta[qId] = {
                    correctIndex: r.correctIndex,
                    ...(r.explanation ? { explanation: r.explanation } : {}),
                    ...(r.importantFact ? { importantFact: r.importantFact } : {}),
                  };
                }
                if (typeof r?.selectedIndex === "number" && r.selectedIndex >= 0) {
                  const isUnattemptedE = r.selectedIndex === 4;
                  const wasCorrect = !isUnattemptedE && Boolean(r.isCorrect);
                  gradedSessionResults[qId] = {
                    selectedIndex: r.selectedIndex,
                    isCorrect: wasCorrect,
                    isUnattemptedE,
                    isSubmitted: true,
                  };
                  if (!isUnattemptedE) {
                    const qObj = questions.find((item) => item.id === qId);
                    recordQuestionAttempt(
                      {
                        questionId: qId,
                        testId: session.testId,
                        subjectId: session.subjectId,
                        chapterId: qObj?.chapterId || session.chapterId || "",
                        topicId: qObj?.topicId || session.topicId || "",
                        mode: resolvedAttemptMode,
                        timeTakenSeconds: questionTimes[qId] || 1,
                        isCorrect: wasCorrect,
                        selectedOption: optionLabels[r.selectedIndex] || String(r.selectedIndex),
                        correctOption: optionLabels[r.correctIndex] || String(r.correctIndex),
                      },
                      { isAdminPreview: session.isAdminPreview }
                    );
                    onUpdateProgress(qId, wasCorrect, r.selectedIndex);
                  }
                }
              });

              setServerGradedQuestions(gradedQMeta);
              setSessionResults((prev) => ({ ...prev, ...gradedSessionResults }));
              flushStudentWriteBuffer({
                trigger: "test_submission",
                userProfile,
                sessionMeta: {
                  testId: session.testId,
                  testTitle: session.title,
                  testType: session.testType || (session.source as string),
                  timeSpentSeconds: finalElapsed,
                  isAdminPreview: session.isAdminPreview,
                },
              }).catch(() => {});
            }
          }
        } finally {
          setIsSubmittingLiveTest(false);
        }
      }

      const totalUnattemptedE = resultEntries.filter((r) => r.selectedIndex === 4).length;
      const totalCompletelyBlank = Math.max(0, questions.length - totalAttempted - totalUnattemptedE);

      if (session.isPYQ || session.pyqDetails || (session.source as any) === "pyq" || session.testType === "pyq") {
        const marksPerQ = session.marksPerQuestion || 1;
        const negMarksPerQ = session.negativeMarking ?? Number((marksPerQ / 3).toFixed(2));
        const blankPenaltyPerQ = Number((marksPerQ / 3).toFixed(2));
        const blankPenalty = Number((totalCompletelyBlank * blankPenaltyPerQ).toFixed(2));
        const rawScore = totalCorrect * marksPerQ - totalWrong * negMarksPerQ - blankPenalty;
        const finalScore = Number(rawScore.toFixed(2));
        const paperId = session.pyqDetails?.id || session.testId || session.title;
        const paperTitle = session.pyqDetails?.title || session.title;
        const totalMarks = session.pyqDetails?.totalMarks || questions.length * marksPerQ;
        const attemptId = `pyq_att_${userProfile?.id || 'guest'}_${paperId}_${Date.now()}`;
        
        const selectedAnswers: Record<string, number> = {};
        Object.entries(currentResults).forEach(([qId, res]) => {
          if (res && res.selectedIndex !== undefined && res.selectedIndex !== null) {
            selectedAnswers[qId] = res.selectedIndex;
          }
        });

        const attempt = {
          attemptId,
          userId: userProfile?.id || 'guest_user',
          paperId,
          paperTitle,
          score: finalScore,
          totalMarks,
          correctCount: totalCorrect,
          wrongCount: totalWrong,
          unattemptedCount: totalSkipped,
          accuracy: sessionAccuracy,
          timeSpentSeconds: finalElapsed,
          attemptedAt: new Date().toISOString(),
          selectedAnswers,
        };

        const { recordPYQAttempt } = await import("../utils/pyqStorage");
        await recordPYQAttempt(attempt);
      }
      // Save unified Smart Test Result and Study Session Log locally
      const smartMarksPerQ = session.marksPerQuestion || (isLiveTestSession ? 2 : 1);
      const smartNegMarksPerQ = session.negativeMarking ?? (isLiveTestSession ? 0.66 : Number((smartMarksPerQ / 3).toFixed(2)));
      const smartBlankPenaltyPerQ = Number((smartMarksPerQ / 3).toFixed(2));
      const smartBlankPenalty = Number((totalCompletelyBlank * smartBlankPenaltyPerQ).toFixed(2));
      const rawSmartScore = totalCorrect * smartMarksPerQ - totalWrong * smartNegMarksPerQ - smartBlankPenalty;
      const finalSmartScore = Number(rawSmartScore.toFixed(2));

      const smartRecord: any = {
        testId: session.testId || `test_${Date.now()}`,
        title: session.title,
        testType: session.testType || (session.source as string) || "practice",
        totalQuestions: questions.length,
        attemptedQuestions: totalAttempted,
        correctAnswers: totalCorrect,
        wrongAnswers: totalWrong,
        skippedQuestions: totalSkipped,
        accuracy: sessionAccuracy,
        timeSpentSeconds: finalElapsed,
        completedAt: new Date().toISOString(),
        score: finalSmartScore,
        maxScore: Number((questions.length * smartMarksPerQ).toFixed(2)),
      };
      saveSmartTestRecord(smartRecord);


      import("../utils/localDatabaseEngine").then(({ recordLocalStudySession }) => {
        const uid = userProfile?.id || "guest";
        recordLocalStudySession({
          sessionId: `study_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          userId: uid,
          date: new Date().toISOString().slice(0, 10),
          subjectId: session.subjectId,
          topicId: session.topicId,
          durationMinutes: Math.max(1, Math.round(finalElapsed / 60)),
          timestamp: Date.now(),
          syncStatus: "pending",
        }).catch(() => {});
      }).catch(() => {});
    } catch (syncErr: any) {
      console.warn("[MCQSession] Submission background sync failed:", syncErr);
      if (isLiveTestSession) {
        setLiveSubmitError(syncErr?.message || "Failed to contact live test grading server.");
        setIsSubmittingLiveTest(false);
      }
    }
    
    // 4. Celebration Sequence (web-only — full-screen canvas-confetti causes 2-4s white flash on Android WebView)
    if (shouldUseCanvasConfetti()) {
      const duration = 3 * 1000;
      const animationEnd = Date.now() + duration;
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };
      const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

      if (confettiIntervalRef.current) clearInterval(confettiIntervalRef.current);
      const interval: any = setInterval(function() {
        const timeLeft = animationEnd - Date.now();
        if (timeLeft <= 0) {
          clearInterval(interval);
          if (confettiIntervalRef.current === interval) confettiIntervalRef.current = null;
          return;
        }
        const particleCount = 50 * (timeLeft / duration);
        fireSafeConfetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
        fireSafeConfetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
      }, 250);
      confettiIntervalRef.current = interval;
    }
  };

  // ────────────────── STANDARD PRACTICE MODE HANDLERS ──────────────────
  // Exactly: Question → Answer (select option) → Result → Full Analysis → Next Question
  const handleSelectOptionPractice = (
    selectedOriginalIndex: number
  ) => {
    if (isSubmitted || !currentQuestion) return;

    setSelectedOptionIndex(selectedOriginalIndex);
    setIsSubmitted(true);
    const isUnattemptedE = selectedOriginalIndex === 4;
    const isCorrect = !isUnattemptedE && selectedOriginalIndex === currentQuestion.correctIndex;

    const timeSpent = calculateQuestionElapsedSeconds();
    setQuestionTimes((prev) => ({
      ...prev,
      [currentQuestion.id]: timeSpent,
    }));

    setSessionResults((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        selectedIndex: selectedOriginalIndex,
        isCorrect,
        isUnattemptedE,
        isSubmitted: true,
      },
    }));

    // Record attempt for smart performance analytics
    hasRecordedAnswersRef.current = true;
    recordQuestionAttempt(
      {
        questionId: currentQuestion.id,
        testId: session.testId,
        subjectId: session.subjectId,
        chapterId: currentQuestion.chapterId,
        topicId: currentQuestion.topicId,
        timeTakenSeconds: timeSpent,
        isCorrect,
        selectedOption: optionLabels[selectedOriginalIndex] || String(selectedOriginalIndex),
        correctOption: optionLabels[currentQuestion.correctIndex] || String(currentQuestion.correctIndex),
      },
      { isAdminPreview: session.isAdminPreview }
    );

    // Update consecutive streak multiplier
    const nextStreak = calculateNextStreak(consecutiveStreak, isCorrect, isUnattemptedE);
    setConsecutiveStreak(nextStreak);
    setMaxStreak((prev) => Math.max(prev, nextStreak));

    if (isUnattemptedE) {
      triggerHaptic("light", settings.hapticFeedback !== false);
    } else if (isCorrect) {
      playCorrectSound(settings.soundEffects !== false);
      triggerHaptic("success", settings.hapticFeedback !== false);
      // Visual delight uses lightweight inline Framer-Motion pulse ring on the option badge
      // (zero full-screen <canvas> overlay, eliminating Android WebView blank white flashes).
    } else {
      playWrongSound(settings.soundEffects !== false);
      triggerHaptic("warning", settings.hapticFeedback !== false);
    }

    if (!isUnattemptedE) {
      onUpdateProgress(currentQuestion.id, isCorrect, selectedOriginalIndex);
    }
  };

  // Finish/Submit Practice Mode and show Analysis Report
  const handleConfirmSubmitPractice = () => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (autoAdvanceTimeoutRef.current) {
      clearTimeout(autoAdvanceTimeoutRef.current);
      autoAdvanceTimeoutRef.current = null;
    }

    setShowSubmitConfirm(false);
    setShowExitConfirm(false);
    setShowPalette(false);
    setShowMoreMenu(false);
    const finalElapsed = getLiveElapsedSeconds();
    elapsedFrozenRef.current = finalElapsed;
    setElapsedSeconds(finalElapsed);
    setIsCompleted(true);
    sentinelPushedRef.current = false;

    if (
      typeof window !== "undefined" &&
      window.history.state &&
      (window.history.state.dishaTestActive || window.history.state.quizProTestActive)
    ) {
      window.history.replaceState(
        { dishaTestCompleted: true, quizProTestCompleted: true },
        "",
        window.location.href
      );
    }

    flushStudentWriteBuffer({
      trigger: "session_complete",
      userProfile,
      sessionMeta: {
        testId: session.testId,
        testTitle: session.title,
        testType: session.testType || (session.source as string),
        timeSpentSeconds: finalElapsed,
        isAdminPreview: session.isAdminPreview,
      },
    }).catch(() => {});
  };

  const handleNextQuestionPractice = () => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    setTimeout(() => {
      isNavigatingRef.current = false;
    }, 120);

    if (currentIndex < questions.length - 1) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      
      // Restore state for next question if already visited
      const nextQ = questions[nextIdx];
      const prevResult = sessionResults[nextQ?.id];
      if (prevResult) {
        setSelectedOptionIndex(prevResult.selectedIndex);
        setIsSubmitted(prevResult.isSubmitted);
      } else {
        setSelectedOptionIndex(null);
        setIsSubmitted(false);
      }

      setTimeout(() => {
        const scrollEl = document.getElementById("mcq-content-scroll");
        if (scrollEl) {
          scrollEl.scrollTo({ top: 0, behavior: "smooth" });
        }
      }, 30);
    } else {
      handleConfirmSubmitPractice();
    }
  };

  const handlePrevQuestionPractice = () => {
    if (isNavigatingRef.current) return;
    isNavigatingRef.current = true;
    setTimeout(() => {
      isNavigatingRef.current = false;
    }, 120);

    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      setCurrentIndex(prevIdx);
      
      const prevQ = questions[prevIdx];
      const prevResult = sessionResults[prevQ?.id];
      if (prevResult) {
        setSelectedOptionIndex(prevResult.selectedIndex);
        setIsSubmitted(prevResult.isSubmitted);
      } else {
        setSelectedOptionIndex(null);
        setIsSubmitted(false);
      }

      setTimeout(() => {
        const scrollEl = document.getElementById("mcq-content-scroll");
        if (scrollEl) {
          scrollEl.scrollTo({ top: 0, behavior: "smooth" });
        }
      }, 30);
    }
  };

  // Stop Hindi speech when moving between questions
  useEffect(() => {
    stopHindiSpeech();
    setIsSpeakingHindi(false);
  }, [currentIndex]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;

    handleSwipeGesture({
      startX: touchStartRef.current.x,
      startY: touchStartRef.current.y,
      endX: touch.clientX,
      endY: touch.clientY,
      onSwipeLeft: () => {
        if (isTestMode) {
          if (currentIndex < questions.length - 1) handleNavigateQuestionTestMode(currentIndex + 1);
        } else {
          handleNextQuestionPractice();
        }
      },
      onSwipeRight: () => {
        if (isTestMode) {
          if (currentIndex > 0) handleNavigateQuestionTestMode(currentIndex - 1);
        } else {
          handlePrevQuestionPractice();
        }
      },
    });

    touchStartRef.current = null;
  };

  const handleToggleHindiTTS = () => {
    if (isSpeakingHindi) {
      stopHindiSpeech();
      setIsSpeakingHindi(false);
    } else if (currentQuestion) {
      setIsSpeakingHindi(true);
      speakHindiQuestion({
        questionText: currentQuestion.text || currentQuestion.question || "",
        options: displayedOptions.map(o => o.text),
        explanation: isSubmitted ? currentQuestion.explanation : undefined,
        onEnd: () => setIsSpeakingHindi(false),
        onError: () => setIsSpeakingHindi(false),
      });
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (targetTag === "input" || targetTag === "textarea") return;

      if (e.key === "Escape") {
        e.preventDefault();
        if (showReportModal) {
          setShowReportModal(false);
          setReportingQuestion(null);
        } else if (showPalette) {
          setShowPalette(false);
        } else if (showSettingsModal) {
          setShowSettingsModal(false);
        } else if (showSubmitConfirm) {
          setShowSubmitConfirm(false);
        } else if (showMoreMenu) {
          setShowMoreMenu(false);
        } else if (isStarted && !isCompleted && questions.length > 0) {
          if (isTestMode) {
            if (showExitConfirm) {
              onClose();
            } else {
              setShowExitConfirm(true);
            }
          } else {
            setShowExitConfirm((prev) => !prev);
          }
        } else {
          onClose();
        }
        return;
      }

      // RedesignedLiveAndPYQTestView attaches its own navigation/option keydown handler
      if (isLiveOrPYQTest) {
        return;
      }

      // If in setup view: Enter/Space starts session
      if (!isStarted) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleStartSession();
          return;
        }
        return;
      }

      const key = e.key.toLowerCase();

      // Optional Bookmark shortcut via Ctrl+B / Cmd+B
      if ((e.ctrlKey || e.metaKey) && key === "b") {
        if (currentQuestion) {
          e.preventDefault();
          onToggleBookmark(currentQuestion.id);
        }
        return;
      }

      // Keys '1'-'5' or 'a'-'e' (case-insensitive) select option 0..4
      let optIdx: number | null = null;
      if (key === "1" || key === "a") optIdx = 0;
      else if (key === "2" || key === "b") optIdx = 1;
      else if (key === "3" || key === "c") optIdx = 2;
      else if (key === "4" || key === "d") optIdx = 3;
      else if (key === "5" || key === "e") optIdx = 4;

      if (optIdx !== null && optIdx < displayedOptions.length) {
        e.preventDefault();
        if (isTestMode) {
          handleOptionSelectTestMode(displayedOptions[optIdx].originalIndex);
        } else if (!isSubmitted) {
          handleSelectOptionPractice(displayedOptions[optIdx].originalIndex);
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isTestMode) {
          handleSkipQuestionTestMode();
        } else if (isSubmitted || currentIndex < questions.length - 1) {
          handleNextQuestionPractice();
        }
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (isTestMode) {
          handleNavigateQuestionTestMode(currentIndex - 1);
        } else if (currentIndex > 0) {
          handlePrevQuestionPractice();
        }
        return;
      }

      // Space / Enter advances in practice mode after submission
      if (!isTestMode && isSubmitted && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        handleNextQuestionPractice();
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isStarted,
    isCompleted,
    isTestMode,
    isLiveOrPYQTest,
    isSubmitted,
    selectedOptionIndex,
    currentIndex,
    questions.length,
    displayedOptions,
    currentQuestion,
    showReportModal,
    showPalette,
    showSettingsModal,
    showSubmitConfirm,
    showMoreMenu,
    showExitConfirm,
  ]);

  // Web safety: Prevent accidental page reload or tab closure during active test session
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isStarted || isCompleted) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Your test session is in progress. Are you sure you want to leave?";
      return e.returnValue;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isStarted, isCompleted]);

  // If questions empty
  if (questions.length === 0) {
    return (
      <div className="fixed inset-0 z-[100] bg-slate-50 dark:bg-ink-900 flex items-center justify-center p-6">
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl p-6 text-center max-w-sm w-full space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isLiveOrPYQTest ? "Live Test questions are being prepared" : "No MCQs currently available for this topic."}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isLiveOrPYQTest ? "Questions are syncing. Click Retry to reload questions." : "No MCQs available for this topic yet."}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <button
              onClick={() => {
                if (onStartNewSession && session) {
                  onStartNewSession(session);
                } else {
                  window.location.reload();
                }
              }}
              className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-ui"
            >
              Retry
            </button>
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-ink-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer transition-ui"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SCREEN: RESULTS & EACH QUESTION DETAILED ANALYTICS
  // "last me result, each question ANALYTICS daital me"
  // ──────────────────────────────────────────────────────────────────────────
  if (isCompleted) {
    if (isLiveOrPYQTest) {
      const totalAttemptedLive = Object.keys(sessionResults).length;
      const totalCorrectLive = Object.values(sessionResults).filter((r) => r.isCorrect).length;
      const liveAccuracy = totalAttemptedLive > 0 ? Math.round((totalCorrectLive / totalAttemptedLive) * 100) : 0;

      // Live/PYQ result calculations — unchanged from the previous result view.
      const isLive = session.testType === "live" || session.isLiveTest;
      const totalQuestionsLive = questions.length;
      let lcCorrect = 0;
      let lcWrong = 0;
      let lcUnattemptedE = 0;
      let lcCompletelyBlank = 0;
      questions.forEach((q) => {
        const res = sessionResults[q.id];
        if (!res || res.selectedIndex === undefined || res.selectedIndex === null || res.selectedIndex === -1) {
          lcCompletelyBlank++;
        } else if (res.selectedIndex === 4) {
          lcUnattemptedE++;
        } else if (res.isCorrect) {
          lcCorrect++;
        } else {
          lcWrong++;
        }
      });
      const liveCorrect = serverLiveSubmission ? Number(serverLiveSubmission.correctCount ?? lcCorrect) : lcCorrect;
      const liveWrong = serverLiveSubmission ? Number(serverLiveSubmission.wrongCount ?? lcWrong) : lcWrong;
      const liveUnattemptedE = serverLiveSubmission ? Number(serverLiveSubmission.unattemptedECount ?? lcUnattemptedE) : lcUnattemptedE;
      const liveBlank = serverLiveSubmission ? Number(serverLiveSubmission.completelyBlankCount ?? lcCompletelyBlank) : lcCompletelyBlank;
      const liveSkipped = liveUnattemptedE + liveBlank;
      const liveAttempted = liveCorrect + liveWrong;
      const liveMarksPerQ = session.marksPerQuestion || (isLive ? 2 : 1);
      const liveNegPerQ = session.negativeMarking ?? (isLive ? 0.66 : Number((liveMarksPerQ / 3).toFixed(2)));
      const liveBlankPenaltyPerQ = Number((liveMarksPerQ / 3).toFixed(2));
      const liveBlankPenalty = Number((liveBlank * liveBlankPenaltyPerQ).toFixed(2));
      const liveRawScore = liveCorrect * liveMarksPerQ - liveWrong * liveNegPerQ - liveBlankPenalty;
      const liveObtainedMarks = serverLiveSubmission ? Number(serverLiveSubmission.score ?? Number(liveRawScore.toFixed(2))) : Number(liveRawScore.toFixed(2));
      const liveMaxMarks = serverLiveSubmission ? Number(serverLiveSubmission.totalMarks ?? totalQuestionsLive * liveMarksPerQ) : totalQuestionsLive * liveMarksPerQ;
      const liveScorePercent = liveMaxMarks > 0 ? Math.round((liveObtainedMarks / liveMaxMarks) * 100) : 0;
      const liveAccuracyPct = serverLiveSubmission ? Number(serverLiveSubmission.accuracy ?? (liveAttempted > 0 ? Math.round((liveCorrect / liveAttempted) * 100) : 0)) : (liveAttempted > 0 ? Math.round((liveCorrect / liveAttempted) * 100) : 0);
      const liveRpscDisqualified = serverLiveSubmission ? Boolean(serverLiveSubmission.isRpscDisqualified) : (totalQuestionsLive > 0 && liveBlank > totalQuestionsLive * 0.10);
      const liveAvgPerQ = liveAttempted > 0 ? (elapsedSeconds / liveAttempted).toFixed(1) : "0";
      const liveWrongIds = questions.filter((q) => {
        const r = sessionResults[q.id];
        return r && !r.isCorrect && r.selectedIndex !== 4;
      }).map((q) => q.id);
      const dedupedLiveQuestions = Array.from(new Map(questions.map((q) => [q.id, q])).values());
      const liveResultItems: ResultQuestionItem[] = dedupedLiveQuestions.map((q) => {
        const res = sessionResults[q.id];
        const isSkippedItem = !res || res.selectedIndex === undefined || res.selectedIndex === null || res.selectedIndex === -1 || res.selectedIndex === 4;
        return {
          id: q.id,
          number: questions.findIndex((item) => item.id === q.id) + 1,
          text: q.text,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          importantFact: q.importantFact,
          questionType: q.questionType,
          status: isSkippedItem ? ("skipped" as const) : res.isCorrect ? ("correct" as const) : ("wrong" as const),
          selectedIndex: res?.selectedIndex ?? null,
          displayOrder: shuffledOptionsOrder[q.id],
          timeSeconds: questionTimes[q.id],
          isBookmarked: Boolean(progressStore[q.id]?.bookmarked),
          bookmarkTag: progressStore[q.id]?.bookmarkTag,
        };
      });

      return (
        <>
          <TestResultView
            id="test-result-screen"
            headerTitle={session.title}
            headerSubtitle="Scorecard & Analysis"
            statusLabel="Examination Complete"
            title={session.title}
            subtitle={isLive ? "Official Live Examination Results" : "Official Past Paper Results"}
            scoreValue={liveObtainedMarks}
            scoreMax={liveMaxMarks}
            scoreLabel="Marks"
            scorePercentLabel={`${liveScorePercent}%`}
            accuracyPercent={liveAccuracyPct}
            correct={liveCorrect}
            wrong={liveWrong}
            skipped={liveSkipped}
            total={totalQuestionsLive}
            elapsedLabel={formatTime(elapsedSeconds)}
            avgPerQuestionLabel={liveAvgPerQ}
            gainedLabel={`${Number((liveCorrect * liveMarksPerQ).toFixed(2))}`}
            lostLabel={`${Number((liveWrong * liveNegPerQ).toFixed(2))}`}
            blankPenaltyLabel={liveBlankPenalty > 0 ? `${liveBlankPenalty}` : null}
            insight={
              liveScorePercent >= 70
                ? "Merit Level Performance! You have scored comfortably above competitive exam cutoffs. Focus on speed drills."
                : liveScorePercent >= 40
                  ? `Qualified! You secured ${liveObtainedMarks} marks. Reducing negative marking (-${Number((liveWrong * liveNegPerQ).toFixed(2))}) will elevate your rank significantly.`
                  : liveRpscDisqualified
                    ? "Attention: High blank question count triggered RPSC disqualification threshold. Always bubble Option E for unattempted questions."
                    : "Score below 40% threshold. Analyze question-by-question explanations in the solutions below to bridge subject gaps."
            }
            alerts={
              <>
                {isLive && (isSubmittingLiveTest || liveSubmitError) && (
                  <div
                    className={`rounded-2xl p-3.5 border text-xs font-bold flex items-center gap-2.5 ${
                      liveSubmitError
                        ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                        : "bg-slate-100 dark:bg-ink-700 border-disha-purple-light/40 text-disha-purple dark:text-disha-purple-light"
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {liveSubmitError
                        ? liveSubmitError
                        : "Evaluating live test answers securely on server..."}
                    </span>
                  </div>
                )}
                {liveRpscDisqualified && (
                  <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-200 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-rose-600 dark:text-rose-400">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>RPSC Rule Notice: Disqualified!</span>
                    </div>
                    <p className="text-xs leading-relaxed text-rose-700 dark:text-rose-300">
                      You left <strong>{liveBlank} question(s)</strong> completely blank without filling Option E ({((liveBlank / Math.max(1, totalQuestionsLive)) * 100).toFixed(1)}%). Under official RPSC guidelines, leaving over 10% questions blank leads to disqualification.
                    </p>
                  </div>
                )}
              </>
            }
            guestSignIn={!isProfileAuthenticated(userProfile ?? null) ? { onSignIn: () => onOpenLogin?.() } : null}
            questions={liveResultItems}
            onClose={onClose}
            onShare={() => {
              const title = `I scored ${liveScorePercent}% (${liveObtainedMarks}/${liveMaxMarks}) in "${session.title}" on Disha PYQ!`;
              const text = `Accuracy: ${liveAccuracyPct}% | Correct: ${liveCorrect}/${totalQuestionsLive} | Option E: ${liveUnattemptedE} | Time: ${formatTime(elapsedSeconds)}.\nPractice this quiz and official PYQs with explanations on Disha PYQ:`;
              setShareData({
                title,
                text,
                url: getPublicShareOrigin(),
                category: "Quiz Scorecard",
              });
            }}
            primaryAction={
              liveWrongIds.length > 0
                ? {
                    label: `Review Wrong (${liveWrongIds.length})`,
                    onClick: () =>
                      onStartNewSession({
                        title: `Review Mistakes (${liveWrongIds.length})`,
                        subtitle: session.title,
                        questionIds: liveWrongIds,
                        source: "all-wrong",
                        shuffleQuestions: true,
                      }),
                  }
                : { label: "Retake Test", onClick: handleStartSession }
            }
            onToggleBookmark={onToggleBookmark}
            onReportQuestion={(item) => {
              const q = questions.find((qq) => qq.id === item.id);
              if (q) {
                setReportingQuestion(q);
                setShowReportModal(true);
              }
            }}
            onAskAIAboutTest={() => {
              window.dispatchEvent(
                new CustomEvent("disha2020_open_ai_tutor", {
                  detail: {
                    initialPrompt: `मेरे अभी पूरे हुए टेस्ट "${session.title}" (स्कोर: ${liveObtainedMarks}/${liveMaxMarks}, सटीकता: ${liveAccuracyPct}%, सही: ${liveCorrect}, गलत: ${liveWrong}, छोड़े गए: ${liveSkipped}, समय: ${formatTime(elapsedSeconds)}) का व्यक्तिगत विश्लेषण करें और बताएं कि अगली बार स्कोर कैसे बढ़ाऊँ?`,
                  },
                })
              );
            }}
            onExplainQuestionWithAI={(item) => {
              const q = questions.find((qq) => qq.id === item.id);
              if (q) {
                window.dispatchEvent(
                  new CustomEvent("disha2020_open_ai_tutor", { detail: { question: q } })
                );
              }
            }}
          />
          {shareData && (
            <ShareModal
              isOpen={!!shareData}
              onClose={() => setShareData(null)}
              data={shareData}
            />
          )}
          <QuestionReportModal
            isOpen={showReportModal}
            onClose={() => {
              setShowReportModal(false);
              setReportingQuestion(null);
            }}
            question={reportingQuestion}
            userProfile={userProfile}
            subjectName={session.subjectName || session.title}
            chapterName={session.chapterName || session.subtitle}
            topicName={session.topicName}
          />
          <GuestLoginPromptModal
            isOpen={showGuestLoginPrompt}
            onClose={() => setShowGuestLoginPrompt(false)}
            onLogin={() => {
              setShowGuestLoginPrompt(false);
              onOpenLogin?.();
            }}
            testTitle={session.title}
            scoreSummary={{
              correct: totalCorrectLive,
              total: questions.length,
              accuracy: liveAccuracy,
            }}
          />
        </>
      );
    }

    const totalAttempted = Object.keys(sessionResults).length;
    const totalCorrect = Object.values(sessionResults).filter(
      (r) => r.isCorrect
    ).length;
    const totalWrong = totalAttempted - totalCorrect;
    const totalSkipped = questions.length - totalAttempted;
    const sessionAccuracy =
      totalAttempted > 0
        ? Math.round((totalCorrect / totalAttempted) * 100)
        : 0;
    const avgTimePerQuestion =
      totalAttempted > 0 ? (elapsedSeconds / totalAttempted).toFixed(1) : "0";

    const wrongQuestionIds = questions
      .filter((q) => sessionResults[q.id] && !sessionResults[q.id].isCorrect)
      .map((q) => q.id);

    const perfStore = loadPerformanceStore(progressStore);

    // Categorize performance insights
    const needPracticeQuestions = questions.filter((q) => {
      const res = sessionResults[q.id];
      if (res && !res.isCorrect) return true;
      const perf = perfStore[q.id];
      return (perf?.smartPriorityScore || 0) >= 60;
    });

    const slowRecallQuestions = questions.filter((q) => {
      const res = sessionResults[q.id];
      const time = questionTimes[q.id] || 0;
      return res?.isCorrect && time >= 35;
    });

    const performingWellQuestions = questions.filter((q) => {
      const res = sessionResults[q.id];
      const time = questionTimes[q.id] || 0;
      return res?.isCorrect && time < 25;
    });

    const priorityQuestionIds = Array.from(
      new Set([
        ...needPracticeQuestions.map((q) => q.id),
        ...slowRecallQuestions.map((q) => q.id),
      ])
    );

    // Filter questions for the detailed analytics section (uses top-level filteredAnalyticsQuestions)
    const is100Accuracy =
      totalAttempted > 0 &&
      totalAttempted === questions.length &&
      totalCorrect === questions.length;

    const practiceResultItems: ResultQuestionItem[] = questions.map((q, idx) => {
      const res = sessionResults[q.id];
      return {
        id: q.id,
        number: idx + 1,
        text: q.text,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        importantFact: q.importantFact,
        questionType: q.questionType,
        status: !res ? ("skipped" as const) : res.isCorrect ? ("correct" as const) : ("wrong" as const),
        selectedIndex: res?.selectedIndex ?? null,
        displayOrder: shuffledOptionsOrder[q.id],
        timeSeconds: questionTimes[q.id],
        isBookmarked: Boolean(progressStore[q.id]?.bookmarked),
        bookmarkTag: progressStore[q.id]?.bookmarkTag,
      };
    });

    return (
      <>
        <TestResultView
          id="session-summary-screen"
          headerTitle="Analysis Report"
          headerSubtitle="Performance Summary"
          statusLabel={session.isSmartTest ? "Mastery Achieved" : isTestMode ? "Exam Finalized" : "Practice Completed"}
          title={
            // Accuracy praise must be gated on attempt volume — 1/1 correct
            // with 14 skipped is not "Outstanding Mastery".
            questions.length > 0 && (totalCorrect + totalWrong) / questions.length < 0.5
              ? "Session Started — Keep Going!"
              : sessionAccuracy >= 80
                ? "Outstanding Mastery!"
                : sessionAccuracy >= 50
                  ? "Solid Progress!"
                  : "Keep Pushing Forward!"
          }
          subtitle={`${session.title}${session.subtitle ? ` \u2022 ${session.subtitle}` : ""}`}
          scoreValue={totalCorrect}
          scoreMax={questions.length}
          scoreLabel="Score"
          scorePercentLabel={`${Math.round((totalCorrect / Math.max(1, questions.length)) * 100)}%`}
          accuracyPercent={sessionAccuracy}
          correct={totalCorrect}
          wrong={totalWrong}
          skipped={totalSkipped}
          total={questions.length}
          elapsedLabel={formatTime(elapsedSeconds)}
          avgPerQuestionLabel={avgTimePerQuestion}
          insight={
            questions.length > 0 && (totalCorrect + totalWrong) / questions.length < 0.5
              ? `You attempted ${totalCorrect + totalWrong} of ${questions.length} questions. Accuracy here only counts attempted questions — try answering more to see your real level.`
              : sessionAccuracy >= 85
                ? "Excellent accuracy and strong conceptual clarity. Keep this precision across full-length tests."
                : sessionAccuracy >= 65
                  ? `Strong baseline (${sessionAccuracy}%). Reviewing the ${totalWrong} incorrect questions will help eliminate negative marks.`
                  : totalSkipped > questions.length * 0.35
                    ? `High unattempted rate (${totalSkipped} skipped). Revisit syllabus topics to increase attempt volume.`
                    : `Prioritize targeted revision: ${totalWrong} questions need review.`
          }
          guestSignIn={!isProfileAuthenticated(userProfile ?? null) ? { onSignIn: () => onOpenLogin?.() } : null}
          questions={practiceResultItems}
          onClose={onClose}
          onShare={() => {
            const title = `I scored ${sessionAccuracy}% in "${session.title}" on Disha PYQ!`;
            const text = `Score: ${totalCorrect}/${questions.length} | Accuracy: ${sessionAccuracy}% | Time: ${formatTime(elapsedSeconds)}.\nPractice with me on Disha PYQ:`;
            setShareData({
              title,
              text,
              url: getPublicShareOrigin(),
              category: "Quiz Scorecard",
            });
          }}
          primaryAction={
            wrongQuestionIds.length > 0
              ? {
                  label: `Review Wrong (${wrongQuestionIds.length})`,
                  onClick: () =>
                    onStartNewSession({
                      title: `Review Mistakes (${wrongQuestionIds.length})`,
                      subtitle: session.title,
                      questionIds: wrongQuestionIds,
                      source: "all-wrong",
                      shuffleQuestions: true,
                    }),
                }
              : { label: "Retake Test", onClick: handleStartSession }
          }
          onToggleBookmark={onToggleBookmark}
          onReportQuestion={(item) => {
            const q = questions.find((qq) => qq.id === item.id);
            if (q) {
              setReportingQuestion(q);
              setShowReportModal(true);
            }
          }}
          onAskAIAboutTest={() => {
            window.dispatchEvent(
              new CustomEvent("disha2020_open_ai_tutor", {
                detail: {
                  initialPrompt: `मेरे अभी पूरे हुए अभ्यास सत्र "${session.title}" (स्कोर: ${totalCorrect}/${questions.length}, सटीकता: ${sessionAccuracy}%, गलत: ${totalWrong}, छोड़े गए: ${totalSkipped}, समय: ${formatTime(elapsedSeconds)}) की समीक्षा करें और सुधार के लिए सटीक सुझाव दें।`,
                },
              })
            );
          }}
          onExplainQuestionWithAI={(item) => {
            const q = questions.find((qq) => qq.id === item.id);
            if (q) {
              window.dispatchEvent(
                new CustomEvent("disha2020_open_ai_tutor", { detail: { question: q } })
              );
            }
          }}
        />
        {shareData && (
          <ShareModal
            isOpen={!!shareData}
            onClose={() => setShareData(null)}
            data={shareData}
          />
        )}
        <QuestionReportModal
          isOpen={showReportModal}
          onClose={() => {
            setShowReportModal(false);
            setReportingQuestion(null);
          }}
          question={reportingQuestion}
          userProfile={userProfile}
          subjectName={session.subjectName || session.title}
          chapterName={session.chapterName || session.subtitle}
          topicName={session.topicName}
        />
        <GuestLoginPromptModal
          isOpen={showGuestLoginPrompt}
          onClose={() => setShowGuestLoginPrompt(false)}
          onLogin={() => {
            setShowGuestLoginPrompt(false);
            onOpenLogin?.();
          }}
          testTitle={session.title}
          scoreSummary={{
            correct: totalCorrect,
            total: questions.length,
            accuracy: sessionAccuracy,
          }}
        />
      </>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // SCREEN: SESSION SETUP VIEW (shown before starting questions)
  // ──────────────────────────────────────────────────────────────────────────
  if (!isStarted) {
    if (isLiveOrPYQTest) {
      return (
        <RedesignedTestInstructionsView
          session={session}
          questions={questions}
          onStartSession={handleStartSession}
          onClose={onClose}
        />
      );
    }

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 6 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] flex flex-col w-full"
        id="mcq-setup-screen"
      >
        <header className="sticky top-0 z-20 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 pt-[env(safe-area-inset-top,0px)]">
          <div className="px-4 py-2.5 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit setup"
            className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 flex items-center justify-center transition-ui active:scale-90 cursor-pointer border border-slate-200 dark:border-ink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 px-4 text-center min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
              Session Setup
            </h2>
            <p className="text-xs font-bold text-disha-purple dark:text-disha-purple-light ">{isTestMode ? "Exam Mode" : "Practice Mode"}</p>
          </div>
          <div className="w-11" />
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="max-w-2xl mx-auto p-5 space-y-6">
            {/* Hero Card */}
            <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[32px] p-6 shadow-sm text-center space-y-4 relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <div className="w-14 h-14 rounded-[22px] bg-disha-purple text-white flex items-center justify-center shadow-sm">
                  <BookOpen className="w-7 h-7" />
                </div>
                <button
                  onClick={() => {
                    triggerHaptic("light", settings.hapticFeedback !== false);
                    let sharePayload: ShareData;
                    if (session.topicId) {
                      sharePayload = {
                        title: session.title,
                        text: `Solve MCQ practice on ${session.title} on Disha PYQ!`,
                        url: getShareUrl("topic", session.topicId),
                        category: "Topic Practice",
                      };
                    } else if (session.isPYQ && session.pyqDetails) {
                      sharePayload = buildPYQShareData(session.pyqDetails);
                    } else if (session.isLiveTest && session.liveTestDetails) {
                      sharePayload = buildLiveTestShareData(session.liveTestDetails);
                    } else {
                      sharePayload = {
                        title: session.title,
                        text: "Practice this test on Disha PYQ!",
                        url: getShareUrl("test", session.testId || session.title),
                        category: "Mock Test",
                      };
                    }
                    setShareData(sharePayload);
                  }}
                  className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light flex items-center justify-center active:scale-90 transition-ui cursor-pointer border border-slate-200 dark:border-ink-600 shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  title="Share Test"
                >
                  <Share2 className="w-5 h-5" />
                </button>
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  {displayTitle}
                </h3>
                {session.subtitle && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium italic">
                    "{session.subtitle}"
                  </p>
                )}
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-3 gap-2 pt-4 border-t border-slate-100 dark:border-ink-600">
                <div className="flex flex-col items-center">
                  <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">{baseQuestions.length}</span>
                  <span className="text-xs font-bold text-[var(--disha-text-muted)] ">Questions</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-xl font-bold text-disha-purple dark:text-disha-purple-light tabular-nums">{isTestMode ? "Off" : "On"}</span>
                  <span className="text-xs font-bold text-[var(--disha-text-muted)] ">Feedback</span>
                </div>
                <div className="flex flex-col items-center">
                  <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">24/7</span>
                  <span className="text-xs font-bold text-[var(--disha-text-muted)] ">Support</span>
                </div>
              </div>
            </div>

            {/* Config Section */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold text-[var(--disha-text-muted)] px-1">Environment Config</h4>
              
              {/* Shuffle Toggle */}
              <button 
                onClick={handleToggleShuffleQuestions}
                className={`w-full p-5 rounded-[24px] border-2 transition-ui flex items-center justify-between text-left ${
 shuffleQuestions 
 ? "bg-white dark:bg-ink-900 border-disha-purple shadow-sm"
 : "bg-slate-50 dark:bg-ink-900/40 border-slate-200 dark:border-ink-600"
 }`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center transition-ui ${
 shuffleQuestions ? "bg-disha-purple text-white rotate-12" : "bg-slate-200 dark:bg-ink-800 text-slate-500"
 }`}>
                    <Shuffle className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white block tracking-tight">Shuffle Content</span>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 block">Randomize question order</span>
                  </div>
                </div>
                <div className={`w-12 h-6 rounded-full relative p-1 transition-colors ${shuffleQuestions ? "bg-disha-purple" : "bg-slate-300 dark:bg-slate-700"}`}>
                  <div className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${shuffleQuestions ? "translate-x-6" : "translate-x-0"}`} />
                </div>
              </button>

              {/* Mode Description */}
              <div className="p-5 rounded-[24px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white ">
                  <AppIcon name="star-badge" size={16} />
                  <span>Session Type: {isTestMode ? "Examination" : "Practice"}</span>
                </div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 leading-relaxed">
                  {isTestMode 
                    ? "Timed session with real exam constraints. No instant feedback. Detailed analysis only after submission."
                    : "Flexible session with instant correct/incorrect feedback and detailed explanations after every response."}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Start Button */}
        <footer className="p-4 bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
          <div className="max-w-2xl mx-auto">
            <button
              id="btn-start-mcq-session"
              onClick={handleStartSession}
              className="w-full h-14 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-2xl font-bold text-base shadow-sm flex items-center justify-between px-6 group transition-ui active:scale-95 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Play className="w-5 h-5 fill-current text-current" />
                <span>Start session</span>
              </div>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </footer>
      </motion.div>
    );
  }

  // Empty questions fallback screen
  if (!currentQuestion || questions.length === 0) {
    return (
      <div className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-700 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
          No Questions Available in This Session
        </h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mb-6">
          Please select another chapter or topic, or contact an administrator.
        </p>
        <button
          onClick={onClose}
          className="px-6 py-2.5 rounded-xl bg-disha-purple text-white font-bold text-sm shadow-md active:scale-95 transition-transform cursor-pointer"
        >
          Go Back
        </button>
      </div>
    );
  }

  // Active Live Exam / PYQ Test View
  if (isLiveOrPYQTest) {
    return (
      <>
        <RedesignedLiveAndPYQTestView
          session={session}
          questions={questions}
          currentIndex={currentIndex}
          setCurrentIndex={setCurrentIndex}
          selectedOptionIndex={selectedOptionIndex}
          setSelectedOptionIndex={setSelectedOptionIndex}
          sessionResults={sessionResults}
          setSessionResults={setSessionResults}
          reviewStates={reviewStates}
          setReviewStates={setReviewStates}
          visitedStates={visitedStates}
          setVisitedStates={setVisitedStates}
          sessionStartTimeRef={sessionStartTimeRef}
          onUpdateProgress={onUpdateProgress}
          onToggleBookmark={onToggleBookmark}
          isBookmarked={Boolean(currentQuestion && progressStore[currentQuestion.id]?.bookmarked)}
          onClose={onClose}
          showSubmitConfirm={showSubmitConfirm}
          setShowSubmitConfirm={setShowSubmitConfirm}
          showExitConfirm={showExitConfirm}
          setShowExitConfirm={setShowExitConfirm}
          onConfirmSubmit={handleConfirmSubmitTest}
          settings={settings}
          displayedOptions={displayedOptions}
          optionLabels={optionLabels}
          calculateQuestionElapsedSeconds={calculateQuestionElapsedSeconds}
          setQuestionTimes={setQuestionTimes}
          onUpdateSettings={onUpdateSettings}
          onOpenReport={(q) => {
            setReportingQuestion(q);
            setShowReportModal(true);
          }}
          onMarkAnswerRecorded={() => {
            hasRecordedAnswersRef.current = true;
          }}
        />
        <QuestionReportModal
          isOpen={showReportModal}
          onClose={() => {
            setShowReportModal(false);
            setReportingQuestion(null);
          }}
          question={reportingQuestion || currentQuestion}
          userProfile={userProfile}
          subjectName={session.subjectName || session.title}
          chapterName={session.chapterName || session.subtitle}
          topicName={session.topicName}
        />
      </>
    );
  }

  const isCurrentCorrect =
    isSubmitted && currentQuestion && selectedOptionIndex === currentQuestion.correctIndex;
  return (
    <>
        <div
          className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] flex flex-col items-center justify-start overflow-hidden w-full"
          id="mcq-screen-container"
        >
      <div className="w-full max-w-3xl mx-auto flex flex-col h-full relative overflow-hidden bg-[var(--disha-bg-canvas)]">
        <header className="sticky top-0 z-50 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 shrink-0 pt-[env(safe-area-inset-top,0px)]">
          <div className="px-2.5 sm:px-3 py-1.5 min-h-[54px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1 mr-1">
            <button
              type="button"
              onClick={() => {
                if (!isCompleted) {
                  setShowExitConfirm(true);
                } else {
                  onClose();
                }
              }}
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 flex items-center justify-center shrink-0 active:scale-90 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Submit & Exit Practice"
              aria-label="Submit & Exit Practice"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="flex flex-col min-w-0 flex-1">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate leading-tight font-hindi">
                {displayTitle}
              </h2>
              <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light whitespace-nowrap truncate mt-0.5">
                {isTestMode ? "Exam Session" : "Disha PYQ Practice"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="min-h-[44px] flex items-center gap-1 px-2.5 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600">
              <Clock className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
              <SessionTimer
                startTimeRef={sessionStartTimeRef}
                active={isStarted && !isCompleted}
                className="text-xs font-bold text-slate-900 dark:text-slate-50  tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitConfirm(true)}
              className="min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              title="Submit Practice"
              aria-label="Submit Practice"
            >
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Submit</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPalette(!showPalette)}
              className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-ui active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 showPalette
 ? "bg-disha-purple border-disha-purple text-white shadow-sm"
 : "bg-white dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300"
 }`}
              title="Question Palette"
              aria-label="Toggle Question Palette"
              aria-expanded={showPalette}
            >
              <Grid className="w-4.5 h-4.5" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowMoreMenu((prev) => !prev)}
                className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-ui active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 showMoreMenu
 ? "bg-disha-purple border-disha-purple text-white shadow-md"
 : "bg-white dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300"
 }`}
                title="More Options"
                aria-label="More session options"
                aria-expanded={showMoreMenu}
              >
                <MoreVertical className="w-4.5 h-4.5" />
              </button>

              <AnimatePresence>
                {showMoreMenu && (
                  <>
                    <motion.div
                      key="mcq-more-backdrop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="fixed inset-0 z-40"
                      onClick={() => setShowMoreMenu(false)}
                      aria-hidden="true"
                    />
                    <motion.div
                      key="mcq-more-popover"
                      initial={{ opacity: 0, scale: 0.95, y: -6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute right-0 top-full mt-2 z-50 w-56 origin-top-right rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xl p-1.5 space-y-1"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          triggerHaptic("light", settings.hapticFeedback !== false);
                          let sharePayload: ShareData;
                          if (session.topicId) {
                            sharePayload = {
                              title: session.title,
                              text: `Attempt specialized MCQ practice on ${session.title} with bilingual explanations and conceptual notes on Disha PYQ.`,
                              url: getShareUrl("topic", session.topicId),
                              category: "Topic Practice",
                            };
                          } else if (session.chapterId) {
                            sharePayload = {
                              title: session.title,
                              text: `Master ${session.title} with bilingual MCQ practice on Disha PYQ.`,
                              url: getShareUrl("chapter", session.chapterId),
                              category: "Chapter Practice",
                            };
                          } else {
                            sharePayload = {
                              title: session.title,
                              text: "Practice these bilingual MCQs on Disha PYQ!",
                              url: getShareUrl("practice", session.title),
                              category: "Practice Set",
                            };
                          }
                          setShareData(sharePayload);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
                        <span>Share Practice</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          if (currentQuestion) {
                            playClickSound();
                            setReportingQuestion(currentQuestion);
                            setShowReportModal(true);
                          }
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors cursor-pointer"
                      >
                        <Flag className="w-4 h-4" />
                        <span>Report Question</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          triggerHaptic("light", settings.hapticFeedback !== false);
                          onUpdateSettings?.({ eyeComfort: !settings.eyeComfort });
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3">
                          <Eye className={`w-4 h-4 ${settings.eyeComfort ? "text-amber-700" : "text-slate-500 dark:text-slate-400"}`} />
                          <span>Eye Comfort Shield</span>
                        </span>
                        <span className={`px-2 py-0.5 rounded text-xs font-bold ${settings.eyeComfort ? "bg-amber-500 text-slate-950" : "bg-slate-200 dark:bg-ink-600 text-slate-700 dark:text-slate-200"}`}>
                          {settings.eyeComfort ? "ON" : "OFF"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          triggerHaptic("light", settings.hapticFeedback !== false);
                          onUpdateSettings?.({ darkMode: !settings.darkMode });
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-3">
                          {!settings.darkMode ? (
                            <Moon className="w-4 h-4 text-disha-purple" />
                          ) : (
                            <Sun className="w-4 h-4 text-amber-400" />
                          )}
                          <span>Display Theme</span>
                        </span>
                        <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                          {!settings.darkMode ? "Light" : "Dark"}
                        </span>
                      </button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
          </div>
        </header>

        {/* Progress Tracker */}
        <div className="w-full h-2 bg-[var(--disha-bg-subtle)] dark:bg-ink-700 relative shrink-0 overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progressPercent / 100 }}
            transition={{ type: "spring", stiffness: 220, damping: 28 }}
            className="absolute top-0 left-0 h-full w-full origin-left rounded-r-full bg-gradient-to-r from-disha-purple via-indigo-500 to-emerald-500"
          />
        </div>

        {/* Question Canvas with stable Android WebView scrolling */}
        <div 
          id="mcq-content-scroll"
          ref={scrollRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-4 pt-4 pb-8 sm:pb-10 space-y-4 touch-pan-y"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-lg bg-disha-purple-deep text-white text-xs font-bold  tabular-nums shadow-2xs">
              Q{currentIndex + 1} of {totalQuestions}
            </span>

            {/* Streak Combo Multiplier Badge */}
            <AnimatePresence>
              {consecutiveStreak >= 3 && (() => {
                const badge = getStreakBadgeTier(consecutiveStreak);
                if (!badge) return null;
                return (
                  <motion.div
                    key={`streak-${consecutiveStreak}`}
                    initial={{ scale: 0.75, opacity: 0, x: -8 }}
                    animate={{ scale: [1, 1.08, 1], opacity: 1, x: 0 }}
                    exit={{ scale: 0.75, opacity: 0 }}
                    transition={{ duration: 0.3 }}
                    className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold text-white shadow-md border ${badge.borderClass} ${badge.shadowClass} ${badge.gradientClass} select-none bg-disha-purple`}
                  >
                    <span className="text-xs">{badge.icon}</span>
                    <span className="">{badge.label}</span>
                    <span className="text-xs font-hindi font-bold opacity-90 hidden xs:inline">{badge.subLabel}</span>
                  </motion.div>
                );
              })()}
            </AnimatePresence>
            <div className="h-[2px] flex-1 min-w-[20px] bg-slate-200 dark:bg-ink-600" />
          </div>

          <motion.div
            key={currentQuestion?.id || currentIndex}
            initial={{ opacity: 0, x: slideDirection * 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div className="bg-white dark:bg-ink-800 p-[0.85rem] sm:p-[1.19rem] rounded-[21px] border border-slate-200 dark:border-ink-600 shadow-2xs">
              <ParsedQuestion 
                text={currentQuestion?.text || ""} 
                fontSizeClass={questionFontSizeClass} 
                question={currentQuestion}
              />
            </div>

            <div className="space-y-2.5">
              {displayedOptions.map((opt, idx) => {
                const isSelected = selectedOptionIndex === opt.originalIndex;
                const isCorrectOption = currentQuestion ? opt.originalIndex === currentQuestion.correctIndex : false;
                const isUnattemptedOption = opt.originalIndex === 4;

                const optDelight = getOptionMicroDelightStyles({
                  isSubmitted,
                  isCorrectOption,
                  isSelected,
                  isTestMode,
                  isUnattemptedOption,
                });

                const shouldPopCorrect = !isTestMode && isSubmitted && isCorrectOption;
                const shouldShakeWrong = !isTestMode && isSubmitted && isSelected && !isCorrectOption;

                return (
                  <motion.button
                    key={`${currentQuestion?.id || 'q'}-opt-${opt.originalIndex}`}
                    type="button"
                    disabled={!isTestMode && isSubmitted}
                    whileTap={{ scale: 0.985 }}
                    animate={
                      shouldShakeWrong
                        ? { x: [0, -5, 5, -2.5, 0], scale: 1 }
                        : shouldPopCorrect
                        ? { x: 0, scale: [1, 1.022, 1] }
                        : { x: 0, scale: 1 }
                    }
                    transition={
                      shouldShakeWrong
                        ? { duration: 0.28, ease: "easeOut" }
                        : shouldPopCorrect
                        ? { duration: 0.26, ease: [0.22, 1, 0.36, 1] }
                        : { type: "spring", stiffness: 500, damping: 32 }
                    }
                    onClick={() => {
                      if (isTestMode) {
                        handleOptionSelectTestMode(opt.originalIndex);
                      } else {
                        handleSelectOptionPractice(opt.originalIndex);
                      }
                    }}
                    className={`w-full text-left p-[0.68rem] sm:p-[0.85rem] rounded-2xl border-2 flex items-center justify-between gap-3.5 cursor-pointer relative transition-colors duration-150 ${optDelight.cardClass}`}
                  >
                    <div className="flex items-start gap-2.5 sm:gap-3 flex-1 min-w-0 relative z-10">
                      <span className={`shrink-0 w-[1.53rem] h-[1.53rem] sm:w-[1.72rem] sm:h-[1.72rem] rounded-lg sm:rounded-xl flex items-center justify-center font-bold text-xs sm:text-sm tabular-nums transition-colors ${optDelight.labelClass}`}>
                        {optionLabels[idx]}
                      </span>
                      <div className={`flex-1 pt-0.5 font-hindi leading-relaxed font-semibold min-w-0 break-words [overflow-wrap:anywhere] ${optDelight.textClass} ${optionFontSizeClass}`}>
                        <RichText text={opt.text} enablePronunciation={true} />
                      </div>
                    </div>

                    {/* Feedback Badge Icon only in Practice Mode */}
                    {shouldPopCorrect && (
                      <motion.div
                        initial={{ scale: 0, rotate: -30 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 22 }}
                        className="relative shrink-0 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-sm z-10"
                      >
                        <motion.span
                          aria-hidden="true"
                          initial={{ scale: 0.9, opacity: 0.65 }}
                          animate={{ scale: 1.95, opacity: 0 }}
                          transition={{ duration: 0.45, ease: "easeOut" }}
                          className="absolute inset-0 rounded-full border-2 border-emerald-400 pointer-events-none"
                        />
                        <CheckCircle2 size={18} className="relative z-10" />
                      </motion.div>
                    )}
                    {shouldShakeWrong && (
                      <motion.div
                        initial={{ scale: 0, rotate: 30 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 22 }}
                        className="shrink-0 w-7 h-7 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-sm z-10"
                      >
                        <XCircle size={18} />
                      </motion.div>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>

          {/* Explanation Section only in Practice Mode */}
          {!isTestMode && isSubmitted && (
            <motion.div
              ref={explanationRef}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4 pt-3"
            >
                <div className="bg-white dark:bg-ink-800 border border-disha-purple/25 dark:border-disha-purple-light/25 rounded-[20px] p-4 sm:p-6 shadow-card">
                  <div className="flex items-center gap-2.5 mb-3.5">
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/14 dark:bg-disha-purple-light/20 border border-disha-purple/25 flex items-center justify-center text-disha-purple dark:text-disha-purple-light">
                      <FileText size={20} />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">Mastery Keys</h3>
                  </div>
                  <div className="text-base text-slate-800 dark:text-slate-100 font-hindi leading-relaxed font-semibold">
                    {canAccess("pyq_solutions", userProfile).allowed ? (
                      <RichText text={currentQuestion?.explanation || "Explanation not available."} enablePronunciation={true} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "pyq_solutions" } }));
                        }}
                        className="w-full text-left p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                      >
                        <div className="flex items-center gap-2.5">
                          <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                          <span className="text-sm font-semibold">Detailed explanation aur short tricks VIP Pass mein available hain.</span>
                        </div>
                        <span className="text-xs font-bold text-amber-700 dark:text-amber-400 underline shrink-0">Unlock</span>
                      </button>
                    )}
                  </div>
                  <div className="pt-3.5 mt-3.5 border-t border-slate-200 dark:border-ink-600 flex items-center justify-end flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (currentQuestion) {
                          playClickSound();
                          setReportingQuestion(currentQuestion);
                          setShowReportModal(true);
                        }
                      }}
                      className="inline-flex items-center min-h-[44px] px-2.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 gap-1.5 transition-ui cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <Flag className="w-3.5 h-3.5 fill-current" />
                      <span>Found an error or typo? Report Question</span>
                    </button>
                  </div>
                </div>
            </motion.div>
          )}
        </div>

            {/* Floating Action Footer */}
        <footer className="w-full bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 px-4 py-3 shrink-0 z-40 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
          <div className="max-w-3xl mx-auto flex gap-3">
            <button
              onClick={handlePrevQuestionPractice}
              disabled={currentIndex === 0}
              className="h-12 sm:h-14 w-12 sm:w-14 rounded-2xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 flex items-center justify-center disabled:opacity-30 active:scale-90 transition-transform cursor-pointer shrink-0"
              title="Previous Question"
            >
              <ArrowLeft size={22} />
            </button>

            {isTestMode ? (
              <div className="flex-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const nextReview = !reviewStates[currentQuestion.id];
                    setReviewStates((prev) => ({ ...prev, [currentQuestion.id]: nextReview }));
                  }}
                  className={`px-3 sm:px-4 h-12 sm:h-14 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
 reviewStates[currentQuestion.id]
 ? "bg-disha-purple-deep text-white shadow-xs"
 : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-ink-600"
 }`}
                >
                  <Bookmark className={`w-4 h-4 ${reviewStates[currentQuestion.id] ? "fill-current" : ""}`} />
                  <span className="hidden sm:inline">{reviewStates[currentQuestion.id] ? "Marked" : "Mark Review"}</span>
                </button>

                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = currentIndex + 1;
                      setCurrentIndex(nextIdx);
                      const nextQ = questions[nextIdx];
                      const prevAnswer = sessionResults[nextQ?.id]?.selectedIndex;
                      setSelectedOptionIndex(prevAnswer !== undefined ? prevAnswer : null);
                    }}
                    className="flex-1 h-12 sm:h-14 disha-btn-gradient text-white rounded-2xl font-bold text-xs sm:text-sm shadow-card flex items-center justify-center gap-2 active:scale-95 transition-ui cursor-pointer"
                  >
                    <span>Next Question</span>
                    <ArrowRight size={18} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSubmitConfirm(true)}
                    className="flex-1 h-12 sm:h-14 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold text-xs sm:text-sm shadow-card flex items-center justify-center gap-2 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <CheckCircle2 size={18} />
                    <span>Submit examination</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Ergonomic Mobile Thumb Zone Quick Actions */}
                {currentQuestion && (
                  <div className="shrink-0 flex items-center">
                    <SmartBookmarkButton
                      questionId={currentQuestion.id}
                      isBookmarked={isBookmarked}
                      currentTag={currentProgress?.bookmarkTag}
                      onToggleBookmark={onToggleBookmark}
                      size="md"
                    />
                  </div>
                )}

                {!isSubmitted ? (
                  <div className="flex-1 h-12 sm:h-14 flex items-center justify-center bg-[var(--disha-bg-canvas)] rounded-2xl border-2 border-dashed border-slate-200 dark:border-ink-600 min-w-0 px-2 select-none">
                    <span className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400 truncate">
                      Select an Answer
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleNextQuestionPractice}
                    className="flex-1 h-12 sm:h-14 disha-btn-gradient text-white rounded-2xl font-bold text-xs sm:text-sm shadow-card flex items-center justify-center gap-2 active:scale-95 transition-ui cursor-pointer min-w-0 px-3"
                  >
                    <span className="truncate">{currentIndex < questions.length - 1 ? "Next Question" : "View Final Result"}</span>
                    <ArrowRight size={18} className="shrink-0" />
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      </div>


        {/* 8. QUESTION PALETTE OVERLAY */}
        {showPalette && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center bg-black/40 animate-in fade-in duration-300">
            <div className="bg-white dark:bg-ink-800 w-full max-w-2xl rounded-t-[32px] sm:rounded-[32px] overflow-hidden shadow-2xl animate-in slide-in-from-bottom-10 duration-300 max-h-[80dvh] flex flex-col">
              <div className="p-5 border-b border-slate-100 dark:border-ink-600 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white ">Question Navigator</h3>
                    <p className="text-xs font-bold text-slate-500 ">Jump to any question</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowPalette(false)}
                  className="w-11 h-11 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <X className="w-5 h-5 text-[var(--disha-text-muted)]" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 scrollbar-hide">
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-3">
                  {questions.map((q, idx) => {
                    const qid = q.id;
                    const result = sessionResults[qid];
                    const isBookmarked = progressStore[qid]?.bookmarked;
                    const isCurrent = idx === currentIndex;
                    
                    let bgClass = "bg-slate-50 dark:bg-ink-900 border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-400";
                    if (isCurrent) bgClass = "bg-disha-purple border-disha-purple text-white ring-4 ring-disha-purple/20";
                    else if (result?.isSubmitted) {
                      if (isTestMode) bgClass = "bg-slate-800 border-slate-800 text-white";
                      else bgClass = result.isCorrect ? "bg-emerald-600 border-emerald-500 text-white" : "bg-rose-500 border-rose-500 text-white";
                    }

                    return (
                      <button
                        key={`pal-${qid}`}
                        onClick={() => {
                          if (isTestMode) handleNavigateQuestionTestMode(idx);
                          else {
                            setCurrentIndex(idx);
                            const res = sessionResults[qid];
                            if (res) {
                              setSelectedOptionIndex(res.selectedIndex);
                              setIsSubmitted(res.isSubmitted);
                            } else {
                              setSelectedOptionIndex(null);
                              setIsSubmitted(false);
                            }
                          }
                          setShowPalette(false);
                        }}
                        className={`aspect-square rounded-2xl border-2 flex items-center justify-center text-xs font-bold tabular-nums transition-ui relative cursor-pointer active:scale-90 ${bgClass}`}
                      >
                        {idx + 1}
                        {isBookmarked && (
                          <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full ring-2 ring-white dark:ring-[#111A2E]" />
                        )}
                      </button>
                    );
                  })}
                </div>
                
                {/* Legend */}
                <div className="mt-8 grid grid-cols-2 gap-4 pt-6 border-t border-slate-100 dark:border-ink-600">
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded bg-disha-purple" />
                    <span className="text-xs font-bold text-slate-500 ">Current</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded bg-slate-800 dark:bg-slate-700" />
                    <span className="text-xs font-bold text-slate-500 ">Answered</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded bg-emerald-600" />
                    <span className="text-xs font-bold text-slate-500 ">Correct</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded bg-rose-500" />
                    <span className="text-xs font-bold text-slate-500 ">Incorrect</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CONFIRM EXIT / SUBMIT BEFORE EXIT MODAL */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[200] bg-[#0F172A]/80 flex items-center justify-center p-6">
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-[#D97706]/10 text-[#D97706] flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div>
              <h4 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                {isTestMode ? "Quit Test?" : "Submit Practice?"}
              </h4>
              <p className="text-sm text-[#687386] dark:text-slate-300 mt-1">
                {isTestMode
                  ? `You have answered ${answeredCountInTest} of ${totalQuestions} questions. Progress will be saved.`
                  : `You have answered ${answeredCountInTest} of ${totalQuestions} questions. Please submit your practice session to view your result before exiting.`}
              </p>
            </div>
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => (isTestMode ? handleConfirmSubmitTest() : handleConfirmSubmitPractice())}
                className="w-full py-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-bold rounded-2xl active:scale-95 transition-ui shadow-sm cursor-pointer"
              >
                {isTestMode ? "Submit & Exit" : "Submit & View Result"}
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full py-3.5 bg-slate-50 dark:bg-ink-700 text-slate-900 dark:text-slate-100 text-sm font-bold rounded-2xl active:scale-95 transition-ui cursor-pointer"
              >
                {isTestMode ? "Continue Answering" : "Continue Practice"}
              </button>
              {isTestMode && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full min-h-[44px] py-2.5 text-[#DC2626] text-xs font-bold cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  Discard & Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM SUBMIT TEST / PRACTICE MODAL */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[200] bg-[#0F172A]/80 flex items-center justify-center p-6">
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-[#15803D]/10 text-[#15803D] dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h4 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                {isTestMode ? "Final Submission" : "Submit Practice?"}
              </h4>
              <p className="text-sm text-[#687386] dark:text-slate-300 mt-1">
                Ready to submit? You have answered {answeredCountInTest} out of {totalQuestions} questions.
              </p>
            </div>
            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => (isTestMode ? handleConfirmSubmitTest() : handleConfirmSubmitPractice())}
                className="w-full py-3.5 bg-[#15803D] hover:bg-emerald-700 text-white text-sm font-bold rounded-2xl active:scale-95 transition-ui shadow-md shadow-emerald-500/20 cursor-pointer"
              >
                Yes, Submit Now
              </button>
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="w-full py-3.5 bg-slate-50 dark:bg-ink-700 text-slate-900 dark:text-slate-100 text-sm font-bold rounded-2xl active:scale-95 transition-ui cursor-pointer"
              >
                {isTestMode ? "Go Back" : "Continue Practice"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* App Settings Modal */}
      {showSettingsModal && onUpdateSettings && (
        <AppSettingsModal
          settings={settings}
          onUpdateSettings={onUpdateSettings}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
      {/* 9. REPORT MODAL */}
      <QuestionReportModal
        isOpen={showReportModal}
        onClose={() => {
          setShowReportModal(false);
          setReportingQuestion(null);
        }}
        question={reportingQuestion || currentQuestion}
        userProfile={userProfile}
        subjectName={session.subjectName || session.title}
        chapterName={session.chapterName || session.subtitle}
        topicName={session.topicName}
      />
    </>
  );
};

interface RedesignedLiveAndPYQTestViewProps {
  session: MCQSession;
  questions: Question[];
  currentIndex: number;
  setCurrentIndex: (idx: number) => void;
  selectedOptionIndex: number | null;
  setSelectedOptionIndex: (idx: number | null) => void;
  sessionResults: Record<string, { selectedIndex: number; isCorrect: boolean; isUnattemptedE?: boolean; isSubmitted: boolean }>;
  setSessionResults: React.Dispatch<React.SetStateAction<Record<string, { selectedIndex: number; isCorrect: boolean; isUnattemptedE?: boolean; isSubmitted: boolean }>>>;
  reviewStates: Record<string, boolean>;
  setReviewStates: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  visitedStates: Record<string, boolean>;
  setVisitedStates: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  sessionStartTimeRef: React.MutableRefObject<number | null>;
  onUpdateProgress: (questionId: string, isCorrect: boolean, selectedOption: number) => void;
  onToggleBookmark: (questionId: string, tag?: BookmarkReasonTag | null) => void;
  isBookmarked: boolean;
  onClose: () => void;
  showSubmitConfirm: boolean;
  setShowSubmitConfirm: (val: boolean) => void;
  showExitConfirm: boolean;
  setShowExitConfirm: (val: boolean) => void;
  onConfirmSubmit: () => void;
  settings: AppSettings;
  displayedOptions: { text: string; originalIndex: number }[];
  optionLabels: string[];
  calculateQuestionElapsedSeconds: () => number;
  setQuestionTimes: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  onUpdateSettings?: (newSettings: Partial<AppSettings>) => void;
  onMarkAnswerRecorded?: () => void;
  onOpenReport?: (q: Question) => void;
}

function RedesignedLiveAndPYQTestView({
  session,
  questions,
  currentIndex,
  setCurrentIndex,
  selectedOptionIndex,
  setSelectedOptionIndex,
  sessionResults,
  setSessionResults,
  reviewStates,
  setReviewStates,
  visitedStates,
  setVisitedStates,
  sessionStartTimeRef,
  onUpdateProgress,
  onToggleBookmark: _onToggleBookmark,
  isBookmarked: _isBookmarked,
  onClose,
  showSubmitConfirm,
  setShowSubmitConfirm,
  showExitConfirm,
  setShowExitConfirm,
  onConfirmSubmit,
  settings: _settings,
  displayedOptions,
  optionLabels,
  calculateQuestionElapsedSeconds,
  setQuestionTimes,
  onUpdateSettings: _onUpdateSettings,
  onMarkAnswerRecorded,
  onOpenReport,
}: RedesignedLiveAndPYQTestViewProps) {
  const liveAutoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (liveAutoAdvanceTimerRef.current) {
        clearTimeout(liveAutoAdvanceTimerRef.current);
        liveAutoAdvanceTimerRef.current = null;
      }
    };
  }, []);
  useEffect(() => {
    if (liveAutoAdvanceTimerRef.current) {
      clearTimeout(liveAutoAdvanceTimerRef.current);
      liveAutoAdvanceTimerRef.current = null;
    }
  }, [currentIndex]);
  const prevTestIndexRef = useRef(currentIndex);
  const testSlideDirection = currentIndex >= prevTestIndexRef.current ? 1 : -1;
  useEffect(() => {
    prevTestIndexRef.current = currentIndex;
  }, [currentIndex]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showPaletteDrawer, setShowPaletteDrawer] = useState(false);
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [paletteChunkIndex, setPaletteChunkIndex] = useState(0);
  const CHUNK_SIZE = 50;
  const totalChunks = Math.ceil((questions?.length || 0) / CHUNK_SIZE);

  // Debounce duplicate taps on Prev/Next navigation buttons.
  const isNavigatingRef = useRef<boolean>(false);

  const safeCurrentIndex = (questions && questions.length > 0)
    ? Math.max(0, Math.min(currentIndex, questions.length - 1))
    : 0;

  useEffect(() => {
    if (questions && questions.length > CHUNK_SIZE) {
      setPaletteChunkIndex(Math.floor(safeCurrentIndex / CHUNK_SIZE));
    }
  }, [safeCurrentIndex, questions?.length]);
  const currentQuestion = (questions && questions.length > 0)
    ? questions[safeCurrentIndex]
    : undefined;
  const totalQuestions = questions.length;
  const isLive = session.testType === "live" || Boolean(session.isLiveTest);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [isSpeakingHindi, setIsSpeakingHindi] = useState(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (touch) {
      touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;

    handleSwipeGesture({
      startX: touchStartRef.current.x,
      startY: touchStartRef.current.y,
      endX: touch.clientX,
      endY: touch.clientY,
      onSwipeLeft: () => {
        if (safeCurrentIndex < totalQuestions - 1) setCurrentIndex(safeCurrentIndex + 1);
      },
      onSwipeRight: () => {
        if (safeCurrentIndex > 0) setCurrentIndex(safeCurrentIndex - 1);
      },
    });

    touchStartRef.current = null;
  };

  const handleToggleHindiTTS = () => {
    if (isSpeakingHindi) {
      stopHindiSpeech();
      setIsSpeakingHindi(false);
    } else if (currentQuestion) {
      setIsSpeakingHindi(true);
      speakHindiQuestion({
        questionText: currentQuestion.text || currentQuestion.question || "",
        options: currentQuestion.options,
        explanation: currentQuestion.explanation,
        onEnd: () => setIsSpeakingHindi(false),
        onError: () => setIsSpeakingHindi(false),
      });
    }
  };

  // Stats calculation for palette
  const answeredCount = Object.keys(sessionResults).filter(
    (id) => sessionResults[id]?.selectedIndex !== null && sessionResults[id]?.selectedIndex !== undefined
  ).length;
  const reviewCount = Object.keys(reviewStates).filter((id) => reviewStates[id]).length;
  const visitedCount = Object.keys(visitedStates).filter((id) => visitedStates[id]).length;
  const notAnsweredCount = Math.max(0, visitedCount - answeredCount);
  const notVisitedCount = Math.max(0, totalQuestions - visitedCount);

  // Time Limit and Countdown Timer (ticking & auto-submit live inside ExamCountdown leaf component)
  const timeLimitMinutes = session.timeLimitMinutes || (isLive ? 120 : 180);
  const totalLimitSecs = timeLimitMinutes * 60;
  const hasAutoSubmittedRef = useRef(false);
  const handleAutoSubmit = () => {
    if (!hasAutoSubmittedRef.current) {
      hasAutoSubmittedRef.current = true;
      onConfirmSubmit();
    }
  };

  // Mark current question visited
  useEffect(() => {
    if (currentQuestion) {
      setVisitedStates((prev) => ({ ...prev, [currentQuestion.id]: true }));
      const existingRes = sessionResults[currentQuestion.id];
      setSelectedOptionIndex(existingRes?.selectedIndex !== undefined ? existingRes.selectedIndex : null);
    }
  }, [currentIndex, currentQuestion?.id]);

  // Fullscreen Handler
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Option selection
  const handleSelectOption = (originalOptIdx: number) => {
    if (!currentQuestion) return;
    setSelectedOptionIndex(originalOptIdx);
    const isUnattemptedE = originalOptIdx === 4;
    const isCorrect = isLive
      ? false
      : (!isUnattemptedE && originalOptIdx === currentQuestion.correctIndex);
    const timeSpent = calculateQuestionElapsedSeconds();

    setQuestionTimes((prev) => ({
      ...prev,
      [currentQuestion.id]: timeSpent,
    }));

    setSessionResults((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        selectedIndex: originalOptIdx,
        isCorrect,
        isUnattemptedE,
        isSubmitted: true,
      },
    }));

    onMarkAnswerRecorded?.();
    // Auto-advance to next question in Test Mode after a brief visual confirmation
    if (currentIndex < totalQuestions - 1) {
      const targetIdx = currentIndex + 1;
      if (liveAutoAdvanceTimerRef.current) clearTimeout(liveAutoAdvanceTimerRef.current);
      liveAutoAdvanceTimerRef.current = setTimeout(() => {
        liveAutoAdvanceTimerRef.current = null;
        setCurrentIndex(targetIdx);
      }, 280);
    }
    // For Live Tests, authoritative grading + progress recording happens server-side on submission
    if (!isLive) {
      recordQuestionAttempt(
        {
          questionId: currentQuestion.id,
          testId: session.testId,
          subjectId: session.subjectId,
          chapterId: currentQuestion.chapterId,
          topicId: currentQuestion.topicId,
          mode: resolveSessionAttemptMode(session, isLive),
          timeTakenSeconds: timeSpent,
          isCorrect,
          selectedOption: optionLabels[originalOptIdx] || String(originalOptIdx),
          correctOption: optionLabels[currentQuestion.correctIndex] || String(currentQuestion.correctIndex),
        },
        { isAdminPreview: session.isAdminPreview }
      );

      if (!isUnattemptedE) {
        onUpdateProgress(currentQuestion.id, isCorrect, originalOptIdx);
      }
    }
  };

  // Clear Response
  const handleClearResponse = () => {
    if (!currentQuestion) return;
    setSelectedOptionIndex(null);
    setSessionResults((prev) => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  };

  // Toggle Review Status
  const handleToggleReview = () => {
    if (!currentQuestion) return;
    setReviewStates((prev) => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id],
    }));
  };

  const isCurrentMarkedForReview = Boolean(currentQuestion && reviewStates[currentQuestion.id]);

  // Keyboard Shortcuts for CBT Exam Mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const targetTag = target?.tagName?.toLowerCase();
      if (targetTag === "input" || targetTag === "textarea" || target?.isContentEditable) return;

      const key = e.key.toLowerCase();
      let optIdx: number | null = null;
      if (key === "1" || key === "a") optIdx = 0;
      else if (key === "2" || key === "b") optIdx = 1;
      else if (key === "3" || key === "c") optIdx = 2;
      else if (key === "4" || key === "d") optIdx = 3;
      else if (key === "5" || key === "e") optIdx = 4;

      if (optIdx !== null && optIdx < displayedOptions.length) {
        e.preventDefault();
        handleSelectOption(displayedOptions[optIdx].originalIndex);
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (currentIndex < totalQuestions - 1) {
          setCurrentIndex(currentIndex + 1);
        }
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (currentIndex > 0) {
          setCurrentIndex(currentIndex - 1);
        }
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, totalQuestions, displayedOptions, handleSelectOption, setCurrentIndex]);

  return (
    <div
      className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] flex flex-col w-full h-[100dvh] overflow-hidden select-none"
      id="live-pyq-test-viewport"
    >
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 shrink-0 shadow-2xs pt-[env(safe-area-inset-top,0px)]">
        <div className="px-3 sm:px-4 py-2 min-h-[60px] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            aria-label="Exit examination"
            className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 flex items-center justify-center shrink-0 active:scale-90 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex flex-col min-w-0">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate max-w-[120px] sm:max-w-xs leading-snug font-hindi">
              {session.title}
            </h1>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${isLive ? 'bg-amber-500 text-slate-950' : 'bg-disha-purple-deep text-white'}`}>
                {isLive ? 'Live Exam' : 'Official PYQ'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Timer with Warning State */}
          <ExamCountdown
            startTimeRef={sessionStartTimeRef}
            totalLimitSecs={totalLimitSecs}
            active={true}
            onExpire={handleAutoSubmit}
            variant="live-header"
          />

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light", _settings.hapticFeedback !== false);
              let sharePayload: ShareData;
              if (session.isPYQ && session.pyqDetails) {
                sharePayload = buildPYQShareData(session.pyqDetails);
              } else if (session.isLiveTest && session.liveTestDetails) {
                sharePayload = buildLiveTestShareData(session.liveTestDetails);
              } else if (session.chapterId) {
                sharePayload = {
                  title: session.title,
                  text: "Practice this chapter test on Disha PYQ!",
                  url: getShareUrl("chapter", session.chapterId),
                  category: "Chapter Practice",
                };
              } else {
                sharePayload = {
                  title: session.title,
                  text: "Practice this test on Disha PYQ!",
                  url: getShareUrl("test", session.testId || session.title),
                  category: "Mock Test",
                };
              }
              setShareData(sharePayload);
            }}
            className="hidden sm:flex w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 items-center justify-center active:scale-90 transition-transform cursor-pointer border border-slate-200 dark:border-ink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            title="Share Test"
            aria-label="Share test"
          >
            <Share2 size={18} className="text-disha-purple dark:text-disha-purple-light" />
          </button>

          {onOpenReport && currentQuestion && (
            <button
              type="button"
              onClick={() => {
                playClickSound();
                onOpenReport(currentQuestion);
              }}
              className="hidden sm:flex w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-amber-700 dark:text-amber-400 items-center justify-center active:scale-90 transition-transform cursor-pointer border border-slate-200 dark:border-ink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Report Question / Raise Objection"
              aria-label="Report Question"
            >
              <Flag size={18} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPaletteDrawer(true)}
            className="w-11 h-11 rounded-xl bg-disha-purple text-white flex lg:hidden items-center justify-center shadow-md active:scale-90 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            title="Question Palette"
            aria-label="Question Palette"
          >
            <Grid size={20} />
          </button>

          <button
            type="button"
            onClick={() => setShowSubmitConfirm(true)}
            className="min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            title="Submit Examination"
          >
            <CheckCircle2 size={16} />
            <span className="hidden xs:inline">Submit</span>
          </button>
        </div>
        </div>
      </header>

      {/* 2. PROGRESS BAR */}
      <div className="w-full bg-slate-200 dark:bg-ink-700 h-1.5 shrink-0 overflow-hidden">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: (currentIndex + 1) / totalQuestions }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="h-full w-full origin-left rounded-r-full bg-disha-purple dark:bg-disha-purple-light"
        />
      </div>

      {/* 3. QUESTION CANVAS & CBT SPLIT-SCREEN LAYOUT with smooth scrolling & ample bottom clearance */}
      <div 
        id="mcq-test-content-scroll"
        role="region"
        aria-label="Test question canvas"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-y-auto overscroll-contain bg-[var(--disha-bg-canvas)] px-3 sm:px-4 py-4 pb-36 sm:pb-44 touch-pan-y [overflow-scrolling:touch]"
      >
        <div className="max-w-3xl lg:max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {/* Left Column: Question Text & Options */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400  tabular-nums">Question {currentIndex + 1} / {totalQuestions}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-md text-xs font-bold  tabular-nums">+{session.marksPerQuestion || (isLive ? 2 : 1)}.0</span>
                <span className="bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 px-2 py-0.5 rounded-md text-xs font-bold  tabular-nums">-{session.negativeMarking ?? (isLive ? 0.66 : 0.33)}</span>
              </div>
            </div>

            <motion.div
              key={currentQuestion?.id || currentIndex}
              initial={{ opacity: 0, x: testSlideDirection * 18 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              <div className="bg-white dark:bg-ink-800 p-[1.06rem] sm:p-[1.7rem] rounded-[26px] border border-slate-200 dark:border-ink-600 shadow-2xs">
                <div className="text-[1.10rem] sm:text-[1.22rem] font-semibold text-slate-900 dark:text-slate-50 leading-relaxed font-hindi">
                  <ParsedQuestion text={currentQuestion?.text || ""} fontSizeClass="text-[1.10rem] sm:text-[1.22rem] leading-relaxed font-semibold" question={currentQuestion} />
                </div>
              </div>

              <div className="space-y-2.5">
                {displayedOptions.map((opt, idx) => {
                  const isSelected = selectedOptionIndex === opt.originalIndex;
                  return (
                    <motion.button
                      key={`${currentQuestion?.id}-opt-${opt.originalIndex}`}
                      onClick={() => handleSelectOption(opt.originalIndex)}
                      whileTap={{ scale: 0.985 }}
                      transition={{ type: "spring", stiffness: 500, damping: 32 }}
                      className={`w-full p-[0.85rem] sm:p-[1.06rem] rounded-[18px] border-2 text-left flex items-start gap-3.5 transition-ui duration-200 cursor-pointer ${
 isSelected
 ? "bg-disha-purple dark:bg-disha-purple border-disha-purple dark:border-disha-purple-light shadow-sm"
 : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 shadow-2xs"
 }`}
                    >
                      <span className={`shrink-0 w-[1.53rem] h-[1.53rem] sm:w-[1.72rem] sm:h-[1.72rem] rounded-lg sm:rounded-xl flex items-center justify-center font-bold text-xs sm:text-sm tabular-nums transition-ui ${
 isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300'
 }`}>
                        {optionLabels[idx]}
                      </span>
                      <div className={`flex-1 pt-0.5 font-hindi font-semibold min-w-0 break-words [overflow-wrap:anywhere] text-base sm:text-[1.03rem] leading-relaxed ${
 isSelected ? 'text-white' : 'text-slate-900 dark:text-slate-50'
 }`}>
                        <RichText text={opt.text} enablePronunciation={true} />
                      </div>
                      {isSelected && (
                        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 450, damping: 24 }} className="mt-1">
                          <div className="w-6 h-6 rounded-full bg-white flex items-center justify-center">
                            <Check size={14} className="text-disha-purple dark:text-disha-purple-light" strokeWidth={4} />
                          </div>
                        </motion.div>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </div>

          {/* Right Column: CBT Sticky Question Palette (Desktop lg+ screens) */}
          <aside className="hidden lg:flex lg:col-span-4 flex-col gap-3.5 sticky top-2 bg-white dark:bg-ink-800 p-5 rounded-[26px] border border-slate-200 dark:border-ink-600 shadow-2xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-ink-600">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center">
                  <Grid size={18} />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-50">Question Palette</h3>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{answeredCount} / {totalQuestions} Answered</p>
                </div>
              </div>
            </div>

            {/* Status Legend */}
            <div className="grid grid-cols-2 gap-2 text-xs font-bold text-slate-600 dark:text-slate-300 pb-3 border-b border-[var(--disha-border-subtle)] dark:border-ink-600/60">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-emerald-600 shrink-0" />
                <span>Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-amber-500 shrink-0" />
                <span>Review ({reviewCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-rose-600 shrink-0" />
                <span>Unanswered ({notAnsweredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-md bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 shrink-0" />
                <span>Not Visited ({notVisitedCount})</span>
              </div>
            </div>

            {/* 1..N Question Grid with Chunking */}
            {totalChunks > 1 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1 mb-2 no-scrollbar">
                {Array.from({ length: totalChunks }).map((_, cIdx) => (
                  <button
                    key={`chunk-tab-${cIdx}`}
                    type="button"
                    onClick={() => setPaletteChunkIndex(cIdx)}
                    className={`min-h-[44px] px-3 py-2 text-xs font-bold rounded-xl transition-ui shrink-0 cursor-pointer ${
 paletteChunkIndex === cIdx
 ? "bg-disha-purple text-white shadow-xs"
 : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
 }`}
                  >
                    {cIdx * CHUNK_SIZE + 1}-{Math.min((cIdx + 1) * CHUNK_SIZE, totalQuestions)}
                  </button>
                ))}
              </div>
            )}
            <div className="max-h-[calc(100dvh-340px)] min-h-[180px] overflow-y-auto pr-1">
              <div className="grid grid-cols-5 gap-2">
                {(totalChunks > 1
                  ? questions.slice(paletteChunkIndex * CHUNK_SIZE, (paletteChunkIndex + 1) * CHUNK_SIZE)
                  : questions
                ).map((q, localIdx) => {
                  const idx = totalChunks > 1 ? paletteChunkIndex * CHUNK_SIZE + localIdx : localIdx;
                  const isAns = Boolean(sessionResults[q.id]);
                  const isRev = Boolean(reviewStates[q.id]);
                  const isVis = Boolean(visitedStates[q.id]);
                  const isCurr = idx === currentIndex;

                  let bg = "bg-slate-100 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300";
                  if (isRev) bg = "bg-amber-500 border-amber-500 text-slate-950 shadow-2xs";
                  else if (isAns) bg = "bg-emerald-700 border-emerald-700 text-white shadow-2xs";
                  else if (isVis) bg = "bg-rose-600 border-rose-600 text-white shadow-2xs";

                  return (
                    <button
                      key={`cbt-${q.id}`}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-11 rounded-xl flex items-center justify-center font-bold text-xs tabular-nums border-2 transition-ui cursor-pointer active:scale-95 ${bg} ${
 isCurr ? 'ring-2 ring-disha-purple dark:ring-disha-purple-light scale-105 z-10 !border-disha-purple dark:!border-disha-purple' : ''
 }`}
                      title={`Jump to Question ${idx + 1}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Submit */}
            <div className="pt-2 border-t border-slate-200 dark:border-ink-600">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(true)}
                className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-ui cursor-pointer"
              >
                <CheckCircle2 size={16} />
                <span>Submit Exam</span>
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* 4. SMART BOTTOM NAVIGATION */}
      <footer className="sticky bottom-0 z-30 px-4 py-3 bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 shadow-[0_-4px_20px_rgba(0,0,0,0.03)] pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-3xl lg:max-w-7xl mx-auto flex items-center justify-between gap-3">
          <button
            onClick={() => {
              if (isNavigatingRef.current) return;
              isNavigatingRef.current = true;
              setTimeout(() => {
                isNavigatingRef.current = false;
              }, 120);
              if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
            }}
            disabled={currentIndex === 0}
            className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 flex items-center justify-center disabled:opacity-30 active:scale-90 transition-transform cursor-pointer shrink-0"
            title="Previous Question"
          >
            <ArrowLeft size={24} />
          </button>
          
          <button
            type="button"
            onClick={handleToggleReview}
            className={`flex-1 h-12 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-0.5 transition-ui active:scale-95 border-2 ${
 isCurrentMarkedForReview
 ? "bg-disha-purple-deep border-disha-purple-deep text-white shadow-xs"
 : "bg-white dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-amber-700 dark:text-amber-400"
 }`}
          >
            <Flag size={14} fill={isCurrentMarkedForReview ? "white" : "none"} />
            <span>Review</span>
          </button>

          <button
            onClick={handleClearResponse}
            disabled={selectedOptionIndex === null}
            className="flex-1 h-12 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600 font-bold text-xs disabled:opacity-30 active:scale-95 transition-ui flex flex-col items-center justify-center gap-0.5"
          >
            <RotateCcw size={14} />
            <span>Clear</span>
          </button>

          <button
            onClick={() => {
              if (isNavigatingRef.current) return;
              isNavigatingRef.current = true;
              setTimeout(() => {
                isNavigatingRef.current = false;
              }, 120);
              if (currentIndex < totalQuestions - 1) {
                setCurrentIndex(currentIndex + 1);
              } else {
                setShowSubmitConfirm(true);
              }
            }}
            className="flex-[2] h-12 rounded-xl bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white font-bold text-xs shadow-sm active:scale-95 transition-ui flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{currentIndex === totalQuestions - 1 ? "Submit Test" : "Save & Next"}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </footer>

      {/* 5. QUESTION PALETTE DRAWER */}
      <AnimatePresence>
        {showPaletteDrawer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/80 flex items-end justify-center sm:items-center sm:p-5"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-white dark:bg-ink-800 w-full max-w-lg h-[85dvh] sm:rounded-[40px] rounded-t-[40px] flex flex-col overflow-hidden shadow-2xl"
            >
              {/* Drawer Handle */}
              <div className="flex justify-center pt-3 pb-1 shrink-0">
                <div className="w-12 h-1.5 bg-slate-200 dark:bg-ink-800 rounded-full" />
              </div>

              <div className="px-6 py-4 border-b border-slate-100 dark:border-ink-600 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="bg-disha-purple/10 p-2.5 rounded-2xl text-disha-purple dark:text-disha-purple-light">
                    <Grid size={22} />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white text-sm">Exam Navigator</h3>
                    <p className="text-xs font-bold text-slate-500 ">Global Question Status</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowPaletteDrawer(false)}
                  className="w-11 h-11 rounded-full bg-slate-100 dark:bg-ink-800 text-slate-500 dark:text-slate-400 flex items-center justify-center active:scale-90 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Status Stats */}
              <div className="p-5 bg-slate-50/50 dark:bg-ink-900/50 border-b border-slate-100 dark:border-ink-600 shrink-0 grid grid-cols-2 gap-3">
                {[
                  { label: "Answered", count: answeredCount, dotClass: "bg-emerald-600" },
                  { label: "Review", count: reviewCount, dotClass: "bg-amber-500" },
                  { label: "Unanswered", count: notAnsweredCount, dotClass: "bg-rose-600" },
                  { label: "Not Visited", count: notVisitedCount, dotClass: "bg-slate-400" }
                ].map((item) => (
                  <div key={item.label} className="bg-white dark:bg-ink-800 p-3 rounded-2xl border border-slate-200 dark:border-ink-600 flex items-center gap-3 shadow-xs">
                    <div className={`w-3 h-3 rounded-full ${item.dotClass}`} />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      {item.label}: <span className="text-slate-900 dark:text-white tabular-nums">{item.count}</span>
                    </span>
                  </div>
                ))}
              </div>

              {/* Grid of Numbers with Chunking */}
              {totalChunks > 1 && (
                <div className="px-6 pt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                  {Array.from({ length: totalChunks }).map((_, cIdx) => (
                    <button
                      key={`drawer-chunk-${cIdx}`}
                      onClick={() => setPaletteChunkIndex(cIdx)}
                      className={`inline-flex items-center min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-xl transition-ui shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 paletteChunkIndex === cIdx
 ? "bg-disha-purple text-white shadow-xs"
 : "bg-slate-100 dark:bg-ink-800 text-slate-600 dark:text-slate-300"
 }`}
                    >
                      {cIdx * CHUNK_SIZE + 1}-{Math.min((cIdx + 1) * CHUNK_SIZE, totalQuestions)}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
                <div className="grid grid-cols-5 gap-4">
                  {(totalChunks > 1
                    ? questions.slice(paletteChunkIndex * CHUNK_SIZE, (paletteChunkIndex + 1) * CHUNK_SIZE)
                    : questions
                  ).map((q, localIdx) => {
                    const idx = totalChunks > 1 ? paletteChunkIndex * CHUNK_SIZE + localIdx : localIdx;
                    const isAns = Boolean(sessionResults[q.id]);
                    const isRev = Boolean(reviewStates[q.id]);
                    const isVis = Boolean(visitedStates[q.id]);
                    const isCurr = idx === currentIndex;

                    let bg = "bg-white dark:bg-ink-900 border-slate-200 dark:border-ink-600 text-slate-500 dark:text-slate-400";
                    if (isRev) bg = "bg-amber-500 border-amber-500 text-slate-950 shadow-2xs";
                    else if (isAns) bg = "bg-emerald-700 border-emerald-700 text-white shadow-2xs";
                    else if (isVis) bg = "bg-rose-600 border-rose-600 text-white shadow-2xs";

                    return (
                      <button
                        key={`drawer-${q.id}`}
                        onClick={() => {
                          setCurrentIndex(idx);
                          setShowPaletteDrawer(false);
                        }}
                        className={`h-11 rounded-2xl flex items-center justify-center font-bold text-sm tabular-nums border-2 transition-ui active:scale-90 ${bg} ${isCurr ? 'ring-4 ring-disha-purple/30 scale-110 z-10 !border-disha-purple' : ''}`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Submit CTA */}
              <div className="p-6 border-t border-slate-100 dark:border-ink-600 bg-white dark:bg-ink-800 space-y-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
                <div className="flex justify-between items-center px-1">
                  <span className="text-slate-500 dark:text-slate-400 font-bold text-xs">Submission Progress</span>
                  <span className="text-slate-900 dark:text-white font-bold tabular-nums">{answeredCount} / {totalQuestions} Answered</span>
                </div>
                <button
                  onClick={() => {
                    setShowPaletteDrawer(false);
                    setShowSubmitConfirm(true);
                  }}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-14 rounded-2xl font-bold text-base flex items-center justify-center gap-3 shadow-xl shadow-emerald-600/25 active:scale-95 transition-ui cursor-pointer"
                >
                  <CheckCircle2 size={22} />
                  SUBMIT EXAMINATION
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Share Modal */}
      {shareData && (
        <ShareModal
          isOpen={!!shareData}
          onClose={() => setShareData(null)}
          data={shareData}
        />
      )}

      {/* CONFIRM SUBMIT TEST MODAL FOR LIVE & PYQ */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-ink-800 rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-5 shadow-2xl border border-slate-200 dark:border-ink-600 animate-in zoom-in-95">
            <div className="w-14 h-14 rounded-2xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white">Final Submission</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                Are you ready to submit? You have answered {answeredCount} out of {totalQuestions} questions.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <button
                onClick={() => {
                  setShowSubmitConfirm(false);
                  onConfirmSubmit();
                }}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-2xl transition-ui shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 size={16} />
                Yes, Submit Examination
              </button>
              <button
                onClick={() => setShowSubmitConfirm(false)}
                className="w-full py-3.5 bg-slate-100 dark:bg-ink-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-2xl transition-ui cursor-pointer"
              >
                Continue Answering
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM EXIT TEST MODAL FOR LIVE & PYQ */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-ink-800 rounded-3xl p-6 sm:p-8 max-w-sm w-full text-center space-y-5 shadow-2xl border border-slate-200 dark:border-ink-600 animate-in zoom-in-95">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertCircle size={32} />
            </div>
            <div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white">Quit Test?</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
                You have answered {answeredCount} of {totalQuestions} questions. Your progress will be submitted.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <button
                onClick={() => {
                  setShowExitConfirm(false);
                  onConfirmSubmit();
                }}
                className="w-full py-4 bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white text-xs font-bold rounded-2xl transition-ui shadow-sm cursor-pointer"
              >
                Submit & View Results
              </button>
              <button
                onClick={() => setShowExitConfirm(false)}
                className="w-full py-3.5 bg-slate-100 dark:bg-ink-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-2xl transition-ui cursor-pointer"
              >
                Continue Test
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[44px] py-2.5 text-rose-600 dark:text-rose-400 text-xs font-bold hover:underline cursor-pointer rounded-xl"
              >
                Discard & Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface RedesignedTestInstructionsViewProps {
  session: MCQSession;
  questions: Question[];
  onStartSession: () => void;
  onClose: () => void;
}

const RedesignedTestInstructionsView: React.FC<RedesignedTestInstructionsViewProps> = ({
  session,
  questions,
  onStartSession,
  onClose,
}) => {
  const [confirmed, setConfirmed] = useState(true);

  const isLive = session.testType === "live" || session.isLiveTest;
  const isPYQ = session.testType === "pyq" || session.isPYQ;

  const liveDetails = session.liveTestDetails;
  const pyqDetails = session.pyqDetails;

  const totalQuestions = questions.length;
  const marksPerQ = session.marksPerQuestion || (isLive ? 2 : 1);
  const totalMarks = totalQuestions * marksPerQ;
  const durationMins = session.timeLimitMinutes || (isLive ? 120 : 180);
  const negMarking = session.negativeMarking ?? (isLive ? 0.66 : 0.33);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] flex flex-col w-full"
      id="test-instructions-screen"
    >
      {/* Sticky Header */}
      <header className="sticky top-0 z-20 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 pt-[env(safe-area-inset-top,0px)]">
        <div className="px-4 py-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 flex items-center justify-center transition-ui active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 px-4 text-center min-w-0">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
            {session.title}
          </h1>
          <p className="text-xs font-bold text-disha-purple dark:text-disha-purple-light ">Disha PYQ Examination</p>
        </div>
        <div className="w-11" />
        </div>
      </header>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-2xl mx-auto p-5 space-y-6">
          {/* Badge Section */}
          <div className="flex justify-center">
            {isLive ? (
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 shadow-md">
                <Flame className="w-4 h-4 fill-current" /> LIVE MOCK TEST
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold bg-disha-purple text-white shadow-md">
                <FileText className="w-4 h-4" /> OFFICIAL PYQ PAPER
              </span>
            )}
          </div>

          {/* Paper Context Card */}
          {(pyqDetails || liveDetails) && (
            <div className="p-4 rounded-[24px] text-white shadow-xl border border-disha-purple-light/30 bg-disha-purple">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center border border-white/25">
                  <Award className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-tight">
                    {pyqDetails ? `${pyqDetails.examBoard} ${pyqDetails.paperYear}` : "Live Exam Session"}
                  </h3>
                  <p className="text-xs text-white/80 font-bold mt-0.5">
                    {pyqDetails?.category || liveDetails?.examCategory || "Official Content"}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Highlights Grid */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Questions", value: `${totalQuestions} Qs`, icon: Layers },
              { label: "Total Marks", value: `${totalMarks}`, icon: Target },
              { label: "Duration", value: `${durationMins} Mins`, icon: Clock },
              { label: "Marking", value: `+${marksPerQ} / -${negMarking}`, icon: Sparkles },
            ].map((item, i) => (
              <div key={i} className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-4 rounded-[24px] shadow-2xs flex flex-col items-center text-center gap-1.5">
                <div className="w-8 h-8 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-0.5">
                  <item.icon className="w-4.5 h-4.5" />
                </div>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 ">{item.label}</span>
                <span className="text-sm font-bold text-slate-900 dark:text-slate-50  tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>

          {/* Rules Section */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[28px] p-5 space-y-4">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
              <Shield className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
              Examination Protocol
            </h3>
            <div className="space-y-4">
              {[
                "Paper contains bilingual questions (Hindi & English).",
                `Correct choice awards ${marksPerQ} mark(s).`,
                `Wrong response incurs -${negMarking} negative mark.`,
                "Paper will auto-submit when timer hits 00:00.",
                "Results with detailed analysis shown instantly after submission."
              ].map((text, i) => (
                <div key={i} className="flex gap-3">
                  <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light font-bold text-xs flex items-center justify-center shrink-0 mt-0.5  tabular-nums border border-slate-200 dark:border-ink-600">
                    {i + 1}
                  </div>
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-snug">{text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Confirmation */}
          <button 
            onClick={() => setConfirmed(!confirmed)}
            className={`w-full p-4 rounded-[24px] border-2 transition-ui flex items-start gap-3 text-left ${
 confirmed 
 ? "bg-disha-purple/5 dark:bg-disha-purple/10 border-disha-purple dark:border-disha-purple-light"
 : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600"
 }`}
          >
            <div className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border-2 transition-colors ${
 confirmed ? "bg-disha-purple dark:bg-disha-purple border-disha-purple dark:border-disha-purple-light text-white" : "border-slate-200 dark:border-ink-600"
 }`}>
              {confirmed && <Check className="w-4 h-4" strokeWidth={4} />}
            </div>
            <div className="flex-1">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block">Ready to Begin?</span>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 block mt-0.5">I have read and understood all the test rules and guidelines.</span>
            </div>
          </button>
        </div>
      </div>

      {/* Start Button */}
      <footer className="p-4 bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 pb-[calc(16px+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-2xl mx-auto">
          <button
            id="btn-start-test-action"
            disabled={!confirmed}
            onClick={onStartSession}
            className={`w-full h-14 rounded-2xl font-bold text-base flex items-center justify-center gap-3 transition-ui ${
 confirmed
 ? "bg-disha-purple hover:bg-disha-purple-deep text-white shadow-sm active:scale-95 cursor-pointer"
 : "bg-slate-100 dark:bg-ink-700 text-slate-500 cursor-not-allowed opacity-70"
 }`}
          >
            <Play className="w-5 h-5 fill-current text-current" />
            <span>Start examination</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </footer>
    </motion.div>
  );
};
