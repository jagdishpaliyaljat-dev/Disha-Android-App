import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { AppIcon } from "./ui/AppIcon";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowUp,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
  RotateCcw,
  ArrowRight,
  ArrowDown,
  Crown,
  Video,
  TrendingUp,
  Target,
  ClipboardCheck,
  Calendar,
  Copy,
  Check,
  Square,
  BarChart3,
  Lightbulb,
  BookOpen,
  Compass,
  Award,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import { DishaAIIcon } from "./DishaAIIcon";
import { Question, Chapter, Subject, ProgressStore, MCQSession } from "../types";
import {
  ChatMessage,
  ChatSuggestedAction,
  askDishaAITutor,
  explainQuestionWithAI,
  formatFriendlyAIError,
  loadTutorChatHistory,
  saveTutorChatHistory,
  clearTutorChatHistory,
  classifyTutorIntent,
  isPersonalizedTutorQuery,
  buildSuggestedFollowUps,
  consumePendingAITutorPrompt,
} from "../utils/aiTutorService";
import {
  diagnoseStudentWeaknesses,
  generateAIWeaknessPrescription,
  createRemedialTestSession,
  createTargetedAISession,
} from "../services/aiWeaknessPrescriptionService";
import { buildDishaUserSnapshot } from "../services/dishaUserContextEngine";
import { AIMessageRenderer } from "./AIMessageRenderer";
import { triggerHaptic } from "../utils/audioFeedback";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { canAccess, trackFeatureUsage, isUserActivePremium } from "../services/payment/featureAccessService";
import { loadUserProfile } from "../utils/userProfileStorage";
import { loadProgressFromStorage } from "../utils/storage";
import { loadSmartTestHistory, loadPerformanceStore } from "../utils/performanceStorage";
import { showAppToast } from "../utils/adminToast";
import { warmupAIGateway } from "../utils/aiProviderService";
import { loadAdMobConfig, getRewardDailyCount, isNonVideoNotesRewardedSuppressed } from "../utils/admobService";
import {
  getAIFeedback,
  getAIFeedbackEntry,
  setAIFeedback,
  type AIFeedbackRating,
  type AIFeedbackReason,
} from "../utils/aiFeedbackStorage";
import { motionGate, motionTokens } from "../lib/motion-tokens";
import { pressSpring, staggerItemCapped } from "../utils/motionPresets";

function buildDailyLimitChoice(): {
  suggestedAction?: ChatMessage["suggestedAction"];
  secondaryAction?: ChatMessage["suggestedAction"];
  hasRewardOption: boolean;
} {
  const cfg = loadAdMobConfig();
  const rewardCfg = cfg.rewardedConfig?.rewards?.ai_doubts;
  const rewardAmount = rewardCfg?.amount ?? 5;
  const dailyLimit = rewardCfg?.dailyLimit;
  const underCap = dailyLimit === undefined || dailyLimit < 0 || getRewardDailyCount("ai_doubts") < dailyLimit;
  const canWatchAd =
    !cfg.emergencyKillSwitch &&
    cfg.enabled &&
    cfg.formats?.rewarded?.enabled !== false &&
    cfg.rewarded?.enabled !== false &&
    !isNonVideoNotesRewardedSuppressed(cfg) &&
    underCap;
  const vipEnabled = isVipProgramEnabled();

  if (canWatchAd && vipEnabled) {
    return {
      suggestedAction: {
        label: `Short Ad dekhein (+${rewardAmount})`,
        action: "watch_ad_reward",
      },
      secondaryAction: {
        label: "Disha VIP (Ad-Free)",
        action: "open_premium_modal",
      },
      hasRewardOption: true,
    };
  }
  if (canWatchAd) {
    return {
      suggestedAction: {
        label: `Short Ad dekhein (+${rewardAmount})`,
        action: "watch_ad_reward",
      },
      hasRewardOption: true,
    };
  }
  if (vipEnabled) {
    return {
      suggestedAction: {
        label: "Disha VIP (Ad-Free)",
        action: "open_premium_modal",
      },
      hasRewardOption: false,
    };
  }
  return { hasRewardOption: false };
}

interface DishaAITutorModalProps {
  isOpen: boolean;
  onClose: () => void;
  contextQuestion?: Question | null;
  onClearContextQuestion?: () => void;
  onOpenApiSettings?: () => void;
  onNavigateTab?: (tab: string) => void;
  progressStore?: ProgressStore;
  chapters?: Chapter[];
  subjects?: Subject[];
  questions?: Question[];
  onStartSession?: (session: MCQSession) => void;
}

const FEEDBACK_REASON_OPTIONS: { id: AIFeedbackReason; label: string }[] = [
  { id: "too_short", label: "Too Short" },
  { id: "wrong_fact", label: "Wrong Fact" },
  { id: "need_trick", label: "Need Trick" },
  { id: "need_hindi", label: "More Hindi" },
];

const QUICK_MODE_PILLS = [
  {
    label: "My Performance",
    icon: BarChart3,
    prompt: "मेरे अब तक के अभ्यास और टेस्ट डेटा के आधार पर मेरी परफॉर्मेंस का पूरा विश्लेषण बताएं और बताएं कि मैं कहाँ सुधार करूँ?",
  },
  {
    label: "Weak Topics",
    icon: Target,
    prompt: "मेरे कमज़ोर टॉपिक्स कौन-कौन से हैं और उन्हें जल्दी कैसे सुधारूँ?",
  },
  {
    label: "Last Test",
    icon: ClipboardCheck,
    prompt: "मेरे पिछले टेस्ट के स्कोर और गलतियों की समीक्षा करें और अगली रणनीति बताएं।" ,
  },
  {
    label: "Study Tricks",
    icon: Lightbulb,
    prompt: "मेरे कमज़ोर टॉपिक्स को याद रखने के लिए 3 आसान ट्रिक्स बताएं।",
  },
];

const NEW_USER_MODE_PILLS = [
  {
    label: "7-Day Start Plan",
    icon: Calendar,
    prompt: "मैं अभी अपनी परीक्षा तैयारी शुरू कर रहा हूँ। पहले 7 दिन का स्मार्ट स्टडी प्लान बताएं।",
  },
  {
    label: "Negative Marking",
    icon: TrendingUp,
    prompt: "RPSC और RSMSSB परीक्षाओं में 1/3 नेगेटिव मार्किंग और Option E को कैसे स्मार्टली हैंडल करें?",
  },
  {
    label: "PYQ Method",
    icon: BookOpen,
    prompt: "Previous Year Questions (PYQs) को सबसे प्रभावी तरीके से रिवाइज़ करने की रणनीति बताइए।",
  },
  {
    label: "GK Tricks",
    icon: Lightbulb,
    prompt: "राजस्थान के प्रमुख किलों, झीलों और लोक देवताओं को याद रखने की 5 आसान ट्रिक्स हिंदी में बताइए।",
  },
];

const STARTER_TOPIC_CHIPS = [
  {
    label: "Rajasthan GK Tricks",
    prompt: "राजस्थान के प्रमुख किलों, झीलों और लोक देवताओं को याद रखने की 5 आसान ट्रिक्स हिंदी में बताइए।",
  },
  {
    label: "Negative Marking Strategy",
    prompt: "RPSC और RSMSSB परीक्षाओं में 1/3 नेगेटिव मार्किंग और Option E को कैसे स्मार्टली हैंडल करें?",
  },
  {
    label: "PYQ Revision Method",
    prompt: "Previous Year Questions (PYQs) को सबसे प्रभावी तरीके से रिवाइज़ करने की 30-60-90 रणनीति बताइए।",
  },
];

const THINKING_PHRASES = [
  "Reading your question…",
  "Searching syllabus & progress…",
  "Drafting answer…",
];

function buildAIErrorSuggestedAction(_isApiKeyIssue: boolean, isAuthIssue?: boolean): ChatMessage["suggestedAction"] {
  if (isAuthIssue) {
    return { label: "Sign In on Profile", tab: "profile" };
  }
  return undefined;
}

/** Tiny GPU-composited audio equalizer indicator shown while TTS is speaking. */
const SpeakingBars: React.FC<{ animate: boolean }> = ({ animate }) => (
  <span className="inline-flex items-end gap-[2px] h-3.5 w-3.5 justify-center" aria-hidden="true">
    {[0, 1, 2].map((bar) => (
      <motion.span
        key={bar}
        initial={{ scaleY: 0.4 }}
        animate={animate ? { scaleY: [0.35, 1, 0.45, 0.9, 0.35] } : { scaleY: 0.7 }}
        transition={
          animate
            ? { duration: 0.9, repeat: Infinity, delay: bar * 0.16, ease: "easeInOut" }
            : undefined
        }
        className="w-[2.5px] h-full rounded-full bg-disha-purple dark:bg-disha-purple-light origin-bottom"
      />
    ))}
  </span>
);

export const DishaAITutorModal: React.FC<DishaAITutorModalProps> = ({
  isOpen,
  onClose,
  contextQuestion,
  onClearContextQuestion,
  onNavigateTab,
  progressStore,
  chapters = [],
  subjects = [],
  questions = [],
  onStartSession,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isStreamingActive, setIsStreamingActive] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [thinkingPhraseIdx, setThinkingPhraseIdx] = useState(0);
  const [quotaRefreshTick, setQuotaRefreshTick] = useState(0);
  const [feedbackById, setFeedbackById] = useState<Record<string, AIFeedbackRating>>({});
  const [feedbackReasonById, setFeedbackReasonById] = useState<Record<string, AIFeedbackReason>>({});
  const pendingPromptHandledRef = useRef(false);
  const latestSendRef = useRef<((textToSend?: string) => Promise<void>) | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<any>(null);
  const activeTypeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const activeRafRef = useRef<number | null>(null);
  const prevHadContextQuestionRef = useRef(false);
  const streamErrNoteShownRef = useRef(false);
  const isNearBottomRef = useRef(true);

  const richMotion = motionGate.shouldAnimateRich();

  // Keyboard Escape closes modal cleanly
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Cycle helpful status phrases while AI is preparing the first chunk
  useEffect(() => {
    if (!isLoading) {
      setThinkingPhraseIdx(0);
      return;
    }
    const id = setInterval(() => {
      setThinkingPhraseIdx((prev) => (prev + 1) % THINKING_PHRASES.length);
    }, 2400);
    return () => clearInterval(id);
  }, [isLoading]);

  // Auto-resize composer textarea up to 6 comfortable lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [inputText, isOpen]);

  useEffect(() => {
    if (isOpen) {
      warmupAIGateway();
    } else {
      if (activeRafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(activeRafRef.current);
        activeRafRef.current = null;
      }
      if (activeTypeTimerRef.current) {
        clearInterval(activeTypeTimerRef.current);
        activeTypeTimerRef.current = null;
      }
      if (activeAbortRef.current) {
        try {
          activeAbortRef.current.abort();
        } catch {}
        activeAbortRef.current = null;
      }
      setIsStreamingActive(false);
      setContextExpanded(false);
    }
  }, [isOpen]);

  // Hydrate persisted chat history when opening without a specific context question
  useEffect(() => {
    const hadContext = prevHadContextQuestionRef.current;
    prevHadContextQuestionRef.current = Boolean(contextQuestion);
    if (isOpen && !contextQuestion) {
      const profile = loadUserProfile();
      const uid = profile?.id || (profile as any)?.uid || "guest";
      const saved = loadTutorChatHistory(uid);
      if (hadContext) {
        setMessages(saved);
      } else if (saved.length > 0 && messages.length === 0) {
        setMessages(saved);
      }
    }
  }, [isOpen, contextQuestion]);

  // Persist chat history whenever messages change (skip standalone contextQuestion sessions)
  useEffect(() => {
    if (!contextQuestion && messages.length > 0) {
      const profile = loadUserProfile();
      const uid = profile?.id || (profile as any)?.uid || "guest";
      saveTutorChatHistory(messages, uid);
    }
  }, [messages, contextQuestion]);

  useEffect(() => {
    return () => {
      if (activeRafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(activeRafRef.current);
        activeRafRef.current = null;
      }
      if (activeTypeTimerRef.current) {
        clearInterval(activeTypeTimerRef.current);
        activeTypeTimerRef.current = null;
      }
      if (activeAbortRef.current) {
        try {
          activeAbortRef.current.abort();
        } catch {}
        activeAbortRef.current = null;
      }
    };
  }, []);

  // Live personalized student snapshot from app progress, speed/accuracy perf & test history
  const liveSummary = useMemo(() => {
    const profile = loadUserProfile();
    const rawTargetExam = (profile?.targetExam || "RPSC / RSMSSB").trim();
    const targetExam =
      rawTargetExam
        .replace(/राजस्थान प्रतियोगी परीक्षाएं/g, "Rajasthan Competitive Exams")
        .trim() || "RPSC / RSMSSB";
    const effectiveProgress = progressStore || loadProgressFromStorage() || {};
    const perfStore = loadPerformanceStore();
    const testHistory = loadSmartTestHistory();
    const snapshot = buildDishaUserSnapshot({
      questions,
      chapters,
      subjects,
      progressStore: effectiveProgress,
      performanceStore: perfStore,
      smartTestHistory: testHistory,
      profile,
    });
    const weakTopics = [...snapshot.criticalWeakTopics, ...snapshot.borderlineTopics].slice(0, 3);
    const weakest = weakTopics[0] || null;

    const vipEnabled = isVipProgramEnabled();
    const isVip = isUserActivePremium(profile);
    const access = canAccess("ai_tutor", profile);
    const remainingToday =
      typeof access.remainingToday === "number" ? Math.max(0, access.remainingToday) : null;

    return {
      snapshot,
      studentName: snapshot.studentName,
      targetExam,
      streakDays: snapshot.streakDays,
      dailyGoalQuestions: snapshot.dailyGoalQuestions,
      practicedTodayCount: snapshot.practicedTodayCount,
      dailyGoalRemaining: snapshot.dailyGoalRemaining,
      totalPracticed: snapshot.totalPracticed,
      totalWrong: snapshot.totalWrong,
      overallAccuracy: snapshot.overallAccuracy,
      dueTodayCount: snapshot.dueTodayCount,
      fastWrongCount: snapshot.fastWrongCount,
      slowRecallCount: snapshot.slowRecallCount,
      repeatWrongCount: snapshot.repeatWrongCount,
      bookmarkTagCounts: snapshot.bookmarkTagCounts,
      topBookmarkTag: snapshot.topBookmarkTag,
      lastTest: snapshot.latestTest,
      recentAccuracyTrendDelta: snapshot.recentAccuracyTrendDelta,
      weakTopics,
      weakest,
      recommendedNextAction: snapshot.recommendedNextAction,
      vipEnabled,
      isVip,
      hasRewardOption: buildDailyLimitChoice().hasRewardOption,
      remainingToday,
      isUnlimited: Boolean(access.isUnlimited || isVip || !vipEnabled),
    };
  }, [isOpen, progressStore, questions, chapters, subjects, quotaRefreshTick]);

  // Hydrate persisted feedback entries once when messages list changes (avoids per-frame localStorage reads during streaming)
  useEffect(() => {
    if (!isOpen || messages.length === 0) return;
    const nextRatings: Record<string, AIFeedbackRating> = {};
    const nextReasons: Record<string, AIFeedbackReason> = {};
    for (const m of messages) {
      if (m.role !== "assistant" || m.id.startsWith("ai_err_") || m.id.startsWith("ai_limit_")) continue;
      const entry = getAIFeedbackEntry("ai_tutor", m.id);
      if (entry?.rating) nextRatings[m.id] = entry.rating;
      if (entry?.reason) nextReasons[m.id] = entry.reason;
    }
    setFeedbackById((prev) => ({ ...nextRatings, ...prev }));
    setFeedbackReasonById((prev) => ({ ...nextReasons, ...prev }));
  }, [isOpen, messages.length]);

  // Cancel TTS when modal closes or unmounts
  useEffect(() => {
    if (!isOpen && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isOpen]);

  // Handle Question Context explanation automatically
  useEffect(() => {
    if (isOpen && contextQuestion) {
      let isCancelled = false;
      const profile = loadUserProfile();
      const access = canAccess("ai_tutor", profile);
      const qText = contextQuestion.text || contextQuestion.question || "";
      const initialUserMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: "user",
        content: `कृपया इस प्रश्न का विस्तृत विश्लेषण और व्याख्या हिंदी में समझाइए:\n\n"${qText}"`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      if (!access.allowed) {
        const isLimit = access.reason === "daily_limit_exceeded";
        const choice = isLimit
          ? buildDailyLimitChoice()
          : {
              suggestedAction: isVipProgramEnabled()
                ? { label: "Disha VIP (Ad-Free)", action: "open_premium_modal" as const }
                : undefined,
              secondaryAction: undefined,
              hasRewardOption: false,
            };
        setMessages([
          initialUserMsg,
          {
            id: `ai_limit_${Date.now()}`,
            role: "assistant",
            content: isLimit
              ? choice.hasRewardOption
                ? `Aaj ke free AI doubts poore ho gaye (${access.usedToday}/${access.freeDailyLimit}). Continue karne ke liye option chuno:`
                : `Aaj ke free AI doubts poore ho gaye (${access.usedToday}/${access.freeDailyLimit}). Unlimited 24×7 AI doubts ke liye **Disha VIP (Ad-Free)** unlock karo.`
              : `**Disha AI Tutor** abhi VIP Pass ke saath unlocked hai. Unlimited AI doubt solving ke liye upgrade karo.`,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            suggestedAction: choice.suggestedAction,
            secondaryAction: choice.secondaryAction,
          },
        ]);
        setIsLoading(false);
        return;
      }

      setMessages([initialUserMsg]);
      setIsLoading(true);
      setIsStreamingActive(false);

      const abortController = new AbortController();
      activeAbortRef.current = abortController;
      const aiMsgId = `ai_${Date.now()}`;
      let isAppended = false;

      explainQuestionWithAI(
        contextQuestion,
        (_chunk, accumulated) => {
          if (isCancelled) return;
          if (!isAppended) {
            isAppended = true;
            setIsLoading(false);
            setIsStreamingActive(true);
            setMessages((prev) => [
              ...prev,
              {
                id: aiMsgId,
                role: "assistant",
                content: accumulated,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, content: accumulated } : m))
            );
          }
        },
        abortController.signal
      )
        .then((explanation) => {
          if (isCancelled) return;
          if (!isAppended) {
            setMessages((prev) => [
              ...prev,
              {
                id: aiMsgId,
                role: "assistant",
                content: explanation,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              },
            ]);
          } else if (explanation) {
            setMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, content: explanation } : m))
            );
          }
          if (!isUserActivePremium(profile)) {
            trackFeatureUsage("ai_tutor", profile?.id || (profile as any)?.uid, 1, undefined, { skipServerRpc: true });
            setQuotaRefreshTick((t) => t + 1);
          }
        })
        .catch((err) => {
          if (isCancelled) return;
          if (err?.streamInterrupted && isAppended) {
            const note = '\n\n---\n*(जवाब बीच में रुक गया — दोबारा पूछने पर पूरा उत्तर मिल जाएगा।)*';
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId ? { ...m, content: `${String(err.partialText || m.content).trim()}${note}` } : m
              )
            );
            return;
          }
          const { message, isApiKeyIssue, isAuthIssue } = formatFriendlyAIError(err);
          const errorMsg: ChatMessage = {
            id: `ai_err_${Date.now()}`,
            role: "assistant",
            content: message,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            suggestedAction: buildAIErrorSuggestedAction(isApiKeyIssue, isAuthIssue),
          };
          setMessages((prev) => [...prev, errorMsg]);
        })
        .finally(() => {
          if (activeAbortRef.current === abortController) {
            activeAbortRef.current = null;
          }
          if (!isCancelled) {
            setIsLoading(false);
            setIsStreamingActive(false);
          }
        });

      return () => {
        isCancelled = true;
        try {
          abortController.abort();
        } catch {}
      };
    }
  }, [isOpen, contextQuestion]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
  }, []);

  const handleChatScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 140;
    isNearBottomRef.current = nearBottom;
    setShowScrollBottom(distanceFromBottom > 180 && messages.length > 0);
  }, [messages.length]);

  // Smart auto-scroll: instant pin during streaming (zero animation thrash), smooth otherwise
  useEffect(() => {
    if (!isNearBottomRef.current) return;
    const el = scrollContainerRef.current;
    if (el && isStreamingActive) {
      el.scrollTop = el.scrollHeight;
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, isStreamingActive]);

  // Speech-to-Text Setup
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.lang = "hi-IN";
        recognition.interimResults = false;

        recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          if (transcript) {
            setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
          }
          setIsListening(false);
        };

        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);
        recognitionRef.current = recognition;
      }
    }
  }, []);

  const toggleSpeechRecognition = () => {
    triggerHaptic("light");
    if (!recognitionRef.current) {
      showAppToast("Voice input is not supported in this browser.", "info", "Voice Input");
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  // Text-to-Speech playback in Hindi with natural, snappy playback rate
  const handleToggleSpeak = (msgId: string, text: string) => {
    triggerHaptic("light");
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    if (speakingId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const cleanText = text
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[*#_`>~-]/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 800);

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "hi-IN";
    utterance.rate = 1.18;
    utterance.pitch = 1.0;

    try {
      const voices = window.speechSynthesis.getVoices();
      const bestVoice =
        voices.find((v) => v.lang === "hi-IN" || v.lang === "hi_IN") ||
        voices.find((v) => v.lang.startsWith("hi")) ||
        voices.find((v) => v.lang === "en-IN" || v.lang.startsWith("en-IN"));
      if (bestVoice) {
        utterance.voice = bestVoice;
      }
    } catch {}

    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);

    setSpeakingId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawQuery = (textToSend || inputText).trim();
    if (!rawQuery || isLoading || isStreamingActive) return;

    // Check if triggering Watch Rewarded Ad Action BEFORE daily quota gate
    if (rawQuery === "ACTION_WATCH_AD_REWARD") {
      triggerHaptic("medium");
      try {
        const { triggerRewardedAd, loadAdMobConfig, getRewardDailyCount } = await import("../utils/admobService");
        const { isAdFreeEntitled } = await import("../services/payment/featureAccessService");
        const profile = loadUserProfile();
        const isPro = isAdFreeEntitled(profile);
        const cfg = loadAdMobConfig();
        if (
          cfg.emergencyKillSwitch ||
          !cfg.enabled ||
          cfg.formats?.rewarded?.enabled === false ||
          cfg.rewarded?.enabled === false ||
          isNonVideoNotesRewardedSuppressed(cfg)
        ) {
          showAppToast("Rewarded video ads abhi admin dwara band hain.", "info", "AdMob");
          return;
        }
        const dailyLimit = cfg.rewardedConfig?.rewards?.ai_doubts?.dailyLimit;
        if (dailyLimit !== undefined && dailyLimit >= 0 && getRewardDailyCount("ai_doubts") >= dailyLimit) {
          showAppToast(`Aaj ki AI Doubt ad limit (${dailyLimit}/${dailyLimit}) puri ho gayi. Kal dobara try karo.`, "info", "Daily Limit");
          return;
        }
        const userId = profile?.id || (profile as any)?.uid;
        const started = await triggerRewardedAd(
          "ai_doubts",
          async (amount) => {
            const { grantBonusDailyQuota } = await import("../services/payment/featureAccessService");
            grantBonusDailyQuota("ai_tutor", amount, userId);
            setQuotaRefreshTick((t) => t + 1);
            showAppToast(`+${amount} Free AI Doubts credited!`, "success", "Reward Unlocked");
            setMessages((prev) => [
              ...prev,
              {
                id: `ai_${Date.now()}`,
                role: "assistant",
                content: `**Reward Unlocked!** You watched a video ad and earned **+${amount} Free AI Doubts**. Ask your questions now!`,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              },
            ]);
          },
          isPro,
          profile?.id || (profile as any)?.uid
        );
        if (!started) {
          showAppToast("Abhi video ad available nahi hai ya daily limit puri ho gayi.", "info", "AdMob");
        }
      } catch (err) {
        console.warn("Rewarded ad trigger failed:", err);
      }
      return;
    }

    // Check feature access gate for AI Tutor
    const profile = loadUserProfile();
    const access = canAccess("ai_tutor", profile);
    if (!access.allowed) {
      triggerHaptic("warning");
      const isLimit = access.reason === "daily_limit_exceeded";
      const choice = isLimit
        ? buildDailyLimitChoice()
        : {
            suggestedAction: isVipProgramEnabled()
              ? { label: "Disha VIP (Ad-Free)", action: "open_premium_modal" as const }
              : undefined,
            secondaryAction: undefined,
            hasRewardOption: false,
          };
      setMessages((prev) => [
        ...prev,
        {
          id: `ai_limit_${Date.now()}`,
          role: "assistant",
          content: isLimit
            ? choice.hasRewardOption
              ? `Aaj ke free AI doubts poore ho gaye (${access.usedToday}/${access.freeDailyLimit}). Continue karne ke liye option chuno:`
              : `Aaj ke free AI doubts poore ho gaye (${access.usedToday}/${access.freeDailyLimit}). Unlimited 24×7 AI doubts ke liye **Disha VIP (Ad-Free)** unlock karo.`
            : `**Disha AI Tutor** abhi VIP Pass ke saath unlocked hai. Unlimited AI doubt solving ke liye upgrade karo.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          suggestedAction: choice.suggestedAction,
          secondaryAction: choice.secondaryAction,
        },
      ]);
      return;
    }

    isNearBottomRef.current = true;

    // Check if triggering AI Weakness Postmortem Action
    if (
      rawQuery === "ACTION_WEAKNESS_POSTMORTEM" ||
      rawQuery.includes("पोस्टमॉर्टम") ||
      rawQuery.includes("weakness postmortem")
    ) {
      triggerHaptic("medium");
      setInputText("");
      if (speakingId) {
        window.speechSynthesis.cancel();
        setSpeakingId(null);
      }

      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: "user",
        content: "मेरा AI कमजोरी पोस्टमॉर्टम करो और अध्ययन नुस्खा (Study Prescription) बताओ।",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);
      setIsStreamingActive(false);

      const aiMsgId = `ai_${Date.now()}`;

      try {
        const perfStore = loadPerformanceStore();
        const effectiveProgress = progressStore || loadProgressFromStorage() || {};
        const diag = diagnoseStudentWeaknesses(questions, chapters, subjects, effectiveProgress, perfStore);
        const prescription = await generateAIWeaknessPrescription(diag, {
          snapshot: liveSummary.snapshot,
          userId: profile?.id || (profile as any)?.uid || "guest",
        });

        const stepsMarkdown = prescription.dailySteps
          .map(
            (s) =>
              `### कदम ${s.stepNumber}: ${s.title}\n- **कार्रवाई**: ${s.actionItem}\n- **स्मार्ट टिप/निमोनिक**: *${s.mnemonicOrTip || "सटीक रिवीजन करें"}*`
          )
          .join("\n\n");

        const postmortemContent = `## Disha AI कमजोरी पोस्टमॉर्टम व अध्ययन नुस्खा

### प्राथमिक निदान (Primary Diagnosis)
> **${prescription.diagnosisSummary}**

### विफलता का मूल कारण (Root Cause Analysis)
${prescription.rootCauseAnalysis}

### नेगेटिव मार्किंग का प्रभाव (Negative Marking Bleed)
${prescription.negativeMarksImpactAdvice}

---

### दैनिक 3-चरणीय उपचार (3-Step Daily Treatment)
${stepsMarkdown}

---
**अनुमानित मेरिट सुधार**: **${prescription.estimatedScoreGain}**
**प्रामाणिक संदर्भ**: ${prescription.officialSourcesCitations.join(" • ")}
`;

        const remedialSession = createRemedialTestSession(diag, 15);

        const aiMsg: ChatMessage = {
          id: aiMsgId,
          role: "assistant",
          content: postmortemContent,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          suggestedAction:
            onStartSession && remedialSession.questionIds.length > 0
              ? {
                  label: `Start 15-MCQ Remedial Test (${remedialSession.questionIds.length} Qs)`,
                  action: "start_remedial_session",
                }
              : {
                  label: "View Detailed Report in Analytics",
                  tab: "analytics",
                },
        };

        setMessages((prev) => [...prev, aiMsg]);
      } catch (err: any) {
        const { message, isApiKeyIssue, isAuthIssue } = formatFriendlyAIError(err);
        setMessages((prev) => [
          ...prev,
          {
            id: aiMsgId,
            role: "assistant",
            content: message,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            suggestedAction: buildAIErrorSuggestedAction(isApiKeyIssue, isAuthIssue),
          },
        ]);
      } finally {
        setIsLoading(false);
        setIsStreamingActive(false);
      }
      return;
    }

    const query = rawQuery;

    triggerHaptic("light");
    setInputText("");
    if (speakingId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);
    setIsStreamingActive(false);

    const aiMsgId = `ai_${Date.now()}`;
    streamErrNoteShownRef.current = false;
    let isAppended = false;
    let targetText = "";
    let displayedLen = 0;
    let streamDone = false;
    let pendingSuggestedAction: ChatMessage["suggestedAction"] | undefined = undefined;
    let pendingFollowUps: ChatMessage["followUpChips"] | undefined = undefined;
    const detectedIntent = classifyTutorIntent(query);
    let typeTimer: ReturnType<typeof setInterval> | null = null;
    if (activeTypeTimerRef.current) {
      clearInterval(activeTypeTimerRef.current);
      activeTypeTimerRef.current = null;
    }

    const flushStreamFrame = () => {
      activeRafRef.current = null;
      if (displayedLen < targetText.length) {
        const remaining = targetText.length - displayedLen;
        // ChatGPT-speed instant streaming: flush full incoming chunk immediately on the next frame
        const step = streamDone ? remaining : remaining;
        displayedLen = Math.min(targetText.length, displayedLen + step);
        const slice = targetText.slice(0, displayedLen);
        if (!isAppended) {
          isAppended = true;
          setIsLoading(false);
          setIsStreamingActive(!streamDone);
          setMessages((prev) => [
            ...prev,
            {
              id: aiMsgId,
              role: "assistant",
              content: slice,
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              intent: detectedIntent,
              ...(pendingSuggestedAction ? { suggestedAction: pendingSuggestedAction } : {}),
              ...(pendingFollowUps ? { followUpChips: pendingFollowUps } : {}),
            },
          ]);
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId
                ? {
                    ...m,
                    content: slice,
                    intent: detectedIntent,
                    ...(pendingSuggestedAction ? { suggestedAction: pendingSuggestedAction } : {}),
                    ...(pendingFollowUps ? { followUpChips: pendingFollowUps } : {}),
                  }
                : m
            )
          );
          if (streamDone) setIsStreamingActive(false);
        }
      } else if (streamDone) {
        if ((pendingSuggestedAction || pendingFollowUps) && isAppended) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId
                ? {
                    ...m,
                    intent: detectedIntent,
                    ...(pendingSuggestedAction ? { suggestedAction: pendingSuggestedAction } : {}),
                    ...(pendingFollowUps ? { followUpChips: pendingFollowUps } : {}),
                  }
                : m
            )
          );
        }
        setIsStreamingActive(false);
      }
      if (typeTimer) {
        clearInterval(typeTimer);
        if (activeTypeTimerRef.current === typeTimer) activeTypeTimerRef.current = null;
        typeTimer = null;
      }
    };

    const startSmoothWriter = () => {
      if (streamDone) {
        if (activeRafRef.current !== null && typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(activeRafRef.current);
          activeRafRef.current = null;
        }
        flushStreamFrame();
        return;
      }
      if (activeRafRef.current !== null) return;
      if (typeof requestAnimationFrame === "function") {
        activeRafRef.current = requestAnimationFrame(flushStreamFrame);
      } else {
        flushStreamFrame();
      }
    };

    const abortController = new AbortController();
    activeAbortRef.current = abortController;

    try {
      const history = messages.slice(-6).filter((m) => m && !m.id.startsWith("ai_err_") && !m.id.startsWith("ai_limit_")).map((m) => ({ role: m.role, content: m.content }));
      const response = await askDishaAITutor(
        query,
        history,
        (_chunk, accumulated) => {
          targetText = accumulated;
          startSmoothWriter();
        },
        { questions, chapters, subjects, progressStore, snapshot: liveSummary.snapshot },
        abortController.signal
      );

      const isDataQuery = isPersonalizedTutorQuery(query) || detectedIntent !== "doubt";
      const pickSmartAction = (): ChatSuggestedAction | undefined => {
        if (!onStartSession) return undefined;
        if (/(due|ड्यू|रिविज़न|रिवीज़न|रिवीजन|revision|revise)/i.test(query) && liveSummary.dueTodayCount > 0) {
          return {
            label: `Practice Due Questions (${liveSummary.dueTodayCount})`,
            action: "start_due_revision_session",
          };
        }
        if (/(fast|जल्दबा|10s|<10|silly\s+mistake|हड़बड़)/i.test(query) && liveSummary.fastWrongCount > 0) {
          return {
            label: `Drill Fast Mistakes (${liveSummary.fastWrongCount})`,
            action: "start_fast_wrong_session",
          };
        }
        if (/(bookmark|बुकमार्क|confusing|कन्फ्यूजिंग|saved|रटना|mug[\s-]?up|high[\s-]?yield|हाई-यील्ड|सिल्ली\s+मिस्टेक)/i.test(query)) {
          const explicitTag = /(confusing|कन्फ्यूजिंग)/i.test(query)
            ? "confusing"
            : /(silly|सिल्ली)/i.test(query)
              ? "silly_mistake"
              : /(mug[\s-]?up|रटना)/i.test(query)
                ? "mug_up"
                : /(high[\s-]?yield|हाई-यील्ड)/i.test(query)
                  ? "high_yield"
                  : liveSummary.topBookmarkTag;
          if (explicitTag) {
            const count = liveSummary.bookmarkTagCounts[explicitTag];
            if (count > 0) {
              return {
                label: `Revise Saved Questions (${count})`,
                action: "start_bookmark_tag_session",
                bookmarkTag: explicitTag,
              };
            }
          }
        }
        const matchedWeak = liveSummary.weakTopics.find((t) => query.includes(t.name));
        if (matchedWeak) {
          return {
            label: `Practice ${matchedWeak.name}`,
            action: "start_weak_topic_session",
            topicId: matchedWeak.id,
          };
        }
        if (isDataQuery && liveSummary.totalWrong > 0) {
          return {
            label: "Start 15-MCQ Weak Topics Test",
            action: "start_remedial_session",
          };
        }
        return undefined;
      };

      targetText = response || targetText;
      const trimmedTarget = targetText.trim();
      const endsWithEmojiOrSymbol = (() => {
        if (!trimmedTarget) return false;
        const lastCode = trimmedTarget.charCodeAt(trimmedTarget.length - 1);
        // UTF-16 surrogate pair tail covers most emojis without Chrome 78+ unicode property escapes
        return lastCode >= 0xdc00 && lastCode <= 0xdfff;
      })();
      const endsCleanly =
        /[।.?!"'”’)\]}…*`|:]$/.test(trimmedTarget) || endsWithEmojiOrSymbol;
      if (trimmedTarget.length > 120 && !endsCleanly && !streamErrNoteShownRef.current) {
        streamErrNoteShownRef.current = true;
        targetText =
          trimmedTarget +
          '\n\n---\n*(जवाब लंबा था और बीच में कट गया लग रहा है — "continue" लिखकर फिर पूछें, बाकी हिस्सा मिल जाएगा।)*';
      }
      streamDone = true;
      pendingSuggestedAction = pickSmartAction();
      pendingFollowUps = buildSuggestedFollowUps(detectedIntent, liveSummary.snapshot, query);
      if (targetText) {
        startSmoothWriter();
      } else if (!isAppended) {
        const aiMsg: ChatMessage = {
          id: aiMsgId,
          role: "assistant",
          content: response,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          intent: detectedIntent,
          ...(pendingSuggestedAction ? { suggestedAction: pendingSuggestedAction } : {}),
          ...(pendingFollowUps ? { followUpChips: pendingFollowUps } : {}),
        };
        setMessages((prev) => [...prev, aiMsg]);
      }

      if (!isUserActivePremium(profile)) {
        trackFeatureUsage("ai_tutor", profile?.id || (profile as any)?.uid, 1, undefined, { skipServerRpc: true });
        setQuotaRefreshTick((t) => t + 1);
      }
    } catch (err: any) {
      streamDone = true;
      setIsStreamingActive(false);
      if (activeRafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(activeRafRef.current);
        activeRafRef.current = null;
      }
      if (typeTimer) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
      if (abortController.signal.aborted) {
        return;
      }
      if (err?.streamInterrupted && isAppended) {
        const note = '\n\n---\n*(जवाब बीच में रुक गया — "continue" लिखकर फिर पूछें।)*';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId ? { ...m, content: `${String(err.partialText || m.content).trim()}${note}` } : m
          )
        );
        return;
      }
      const { message, isApiKeyIssue, isAuthIssue } = formatFriendlyAIError(err);
      const baseAction = buildAIErrorSuggestedAction(isApiKeyIssue, isAuthIssue);
      const errorMsg: ChatMessage = {
        id: `ai_err_${Date.now()}`,
        role: "assistant",
        content: message,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        suggestedAction: baseAction || { label: "Retry Question", action: "retry_last_prompt" },
        retryPrompt: query,
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      if (activeAbortRef.current === abortController) {
        activeAbortRef.current = null;
      }
      streamDone = true;
      setIsLoading(false);
    }
  };

  const handleStopGenerating = () => {
    triggerHaptic("light");
    if (activeRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(activeRafRef.current);
      activeRafRef.current = null;
    }
    if (activeAbortRef.current) {
      try {
        activeAbortRef.current.abort();
      } catch {}
      activeAbortRef.current = null;
    }
    if (activeTypeTimerRef.current) {
      clearInterval(activeTypeTimerRef.current);
      activeTypeTimerRef.current = null;
    }
    setIsLoading(false);
    setIsStreamingActive(false);
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    triggerHaptic("light");
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setCopiedId(msgId);
        setTimeout(() => setCopiedId((prev) => (prev === msgId ? null : prev)), 1800);
      }
    } catch {}
  };

  const handleResetChat = () => {
    triggerHaptic("light");
    if (activeRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(activeRafRef.current);
      activeRafRef.current = null;
    }
    if (activeAbortRef.current) {
      try {
        activeAbortRef.current.abort();
      } catch {}
      activeAbortRef.current = null;
    }
    if (activeTypeTimerRef.current) {
      clearInterval(activeTypeTimerRef.current);
      activeTypeTimerRef.current = null;
    }
    if (speakingId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    const profile = loadUserProfile();
    const uid = profile?.id || (profile as any)?.uid || "guest";
    clearTutorChatHistory(uid);
    setMessages([]);
    setIsStreamingActive(false);
    setIsLoading(false);
    setShowScrollBottom(false);
    onClearContextQuestion?.();
  };

  const handleRewardedAdHeader = async () => {
    triggerHaptic("light");
    try {
      const { triggerRewardedAd, loadAdMobConfig, getRewardDailyCount } = await import("../utils/admobService");
      const { isAdFreeEntitled } = await import("../services/payment/featureAccessService");
      const profile = loadUserProfile();
      const isPro = isAdFreeEntitled(profile);
      const cfg = loadAdMobConfig();
      if (
        cfg.emergencyKillSwitch ||
        !cfg.enabled ||
        cfg.formats?.rewarded?.enabled === false ||
        cfg.rewarded?.enabled === false ||
        isNonVideoNotesRewardedSuppressed(cfg)
      ) {
        showAppToast("Rewarded video ads abhi admin dwara band hain.", "info", "AdMob");
        return;
      }
      const dailyLimit = cfg.rewardedConfig?.rewards?.ai_doubts?.dailyLimit;
      if (dailyLimit !== undefined && dailyLimit >= 0 && getRewardDailyCount("ai_doubts") >= dailyLimit) {
        showAppToast(`Aaj ki AI Doubt ad limit (${dailyLimit}/${dailyLimit}) puri ho gayi. Kal dobara try karo.`, "info", "Daily Limit");
        return;
      }
      const userId = profile?.id || (profile as any)?.uid;
      const adStarted = await triggerRewardedAd(
        "ai_doubts",
        async (amount) => {
          const { grantBonusDailyQuota } = await import("../services/payment/featureAccessService");
          grantBonusDailyQuota("ai_tutor", amount, userId);
          setQuotaRefreshTick((t) => t + 1);
          showAppToast(`+${amount} Free AI Doubts credited!`, "success", "Reward Unlocked");
        },
        isPro,
        userId
      );
      if (!adStarted) {
        showAppToast("Abhi video ad available nahi hai ya daily limit puri ho gayi.", "info", "AdMob");
      }
    } catch {}
  };

  const handleToggleFeedback = (msgId: string, rating: AIFeedbackRating, intent?: string) => {
    triggerHaptic("light");
    const current = feedbackById[msgId] ?? getAIFeedback("ai_tutor", msgId);
    const next = current === rating ? null : rating;
    setAIFeedback("ai_tutor", msgId, next, intent ? { intent } : undefined);
    setFeedbackById((prev) => {
      const updated = { ...prev };
      if (next === null) delete updated[msgId];
      else updated[msgId] = next;
      return updated;
    });
    if (next !== "down") {
      setFeedbackReasonById((prev) => {
        if (!(msgId in prev)) return prev;
        const updated = { ...prev };
        delete updated[msgId];
        return updated;
      });
    }
    if (next === "up") {
      showAppToast("Shukriya! Isse AI answers aur behtar honge.", "success", "Feedback Saved");
    } else if (next === "down") {
      showAppToast("Feedback noted! Reason chuno taaki answer aur improve ho.", "info", "Feedback Saved");
    }
  };

  const handleSelectFeedbackReason = (msgId: string, reason: AIFeedbackReason, intent?: string) => {
    triggerHaptic("light");
    setAIFeedback("ai_tutor", msgId, "down", { reason, intent });
    setFeedbackReasonById((prev) => ({ ...prev, [msgId]: reason }));
    showAppToast("Thanks! Reason save ho gaya.", "success", "Feedback Saved");
  };

  const handleSuggestedAction = (
    actionItem: NonNullable<ChatMessage["suggestedAction"]>,
    msg?: ChatMessage
  ) => {
    triggerHaptic("light");
    if (actionItem.action === "retry_last_prompt") {
      if (msg?.retryPrompt) {
        void handleSendMessage(msg.retryPrompt);
      }
      return;
    }
    if (actionItem.action === "watch_ad_reward") {
      void handleSendMessage("ACTION_WATCH_AD_REWARD");
    } else if (actionItem.action === "start_remedial_session" && onStartSession) {
      const effectiveProgress = progressStore || loadProgressFromStorage() || {};
      const perfStore = loadPerformanceStore();
      const diag = diagnoseStudentWeaknesses(questions, chapters, subjects, effectiveProgress, perfStore);
      const session = createRemedialTestSession(diag, 15);
      if (session.questionIds.length > 0) {
        onStartSession(session);
        onClose();
      }
    } else if (
      (actionItem.action === "start_weak_topic_session" ||
        actionItem.action === "start_due_revision_session" ||
        actionItem.action === "start_fast_wrong_session" ||
        actionItem.action === "start_bookmark_tag_session") &&
      onStartSession
    ) {
      const effectiveProgress = progressStore || loadProgressFromStorage() || {};
      const kind =
        actionItem.action === "start_due_revision_session"
          ? "due_revision"
          : actionItem.action === "start_fast_wrong_session"
            ? "fast_wrong"
            : actionItem.action === "start_bookmark_tag_session"
              ? "bookmark_tag"
              : "weak_topic";
      const session = createTargetedAISession(kind, {
        questions,
        progressStore: effectiveProgress,
        snapshot: liveSummary.snapshot,
        topicId: actionItem.topicId,
        bookmarkTag: actionItem.bookmarkTag,
        maxQuestions: 15,
      });
      if (session && session.questionIds.length > 0) {
        onStartSession(session);
        onClose();
      } else {
        showAppToast("Abhi is drill ke liye sufficient questions available nahi hain.", "info", "Disha AI");
      }
    } else if (actionItem.action === "open_premium_modal") {
      window.dispatchEvent(new CustomEvent("open_premium_modal", { detail: { trigger: "ai_tutor" } }));
      onClose();
    } else if (actionItem.tab && onNavigateTab) {
      onNavigateTab(actionItem.tab);
      onClose();
    }
  };

  // Always point ref at the latest handleSendMessage so deferred effects never read stale messages=[]
  latestSendRef.current = handleSendMessage;

  // Auto-run a pending prompt dispatched from TestResultView ("Analyze with Disha AI").
  // Consume inside the timer callback (not before) so React StrictMode double-effects never drop it.
  useEffect(() => {
    if (!isOpen) {
      pendingPromptHandledRef.current = false;
      return;
    }
    if (contextQuestion || pendingPromptHandledRef.current) return;
    if (typeof sessionStorage === "undefined") return;
    let hasPending = false;
    try {
      hasPending = Boolean(sessionStorage.getItem("disha2020_ai_tutor_pending_prompt_v1"));
    } catch {}
    if (!hasPending) return;
    const timer = setTimeout(() => {
      if (pendingPromptHandledRef.current) return;
      const pending = consumePendingAITutorPrompt();
      if (pending) {
        pendingPromptHandledRef.current = true;
        void latestSendRef.current?.(pending);
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [isOpen, contextQuestion]);

  if (!isOpen) return null;

  const isBusy = isLoading || isStreamingActive;
  const contextQuestionText = contextQuestion ? contextQuestion.text || contextQuestion.question || "" : "";

  const activeQuickPills = (() => {
    if (liveSummary.totalPracticed === 0) {
      return NEW_USER_MODE_PILLS;
    }
    const pills: { label: string; icon: typeof BarChart3; prompt: string }[] = [];
    if (liveSummary.dueTodayCount > 0) {
      pills.push({
        label: `Due Today (${liveSummary.dueTodayCount})`,
        icon: Calendar,
        prompt: `मेरे आज ${liveSummary.dueTodayCount} प्रश्न ड्यू रिवीज़न के लिए बाकी हैं। इन्हें प्राथमिकता के अनुसार कैसे दोहराऊँ?`,
      });
    }
    if (liveSummary.fastWrongCount > 0) {
      pills.push({
        label: `Fast Mistakes (${liveSummary.fastWrongCount})`,
        icon: AlertCircle,
        prompt: `मेरे ${liveSummary.fastWrongCount} प्रश्न 10 सेकंड से कम में गलत हुए हैं। मेरी जल्दबाज़ी सुधारने और नेगेटिव मार्किंग कम करने की रणनीति बताएं।`,
      });
    }
    if (liveSummary.weakest) {
      pills.push({
        label: `Fix ${liveSummary.weakest.name}`,
        icon: Target,
        prompt: `मेरा "${liveSummary.weakest.name}" टॉपिक कमज़ोर है (सटीकता ${liveSummary.weakest.accuracy}%, ${liveSummary.weakest.wrong} प्रश्न गलत)। मुझे इसके सबसे महत्वपूर्ण तथ्य और आसान ट्रिक बताएं।`,
      });
    }
    if (liveSummary.topBookmarkTag) {
      const tagCount = liveSummary.bookmarkTagCounts[liveSummary.topBookmarkTag];
      if (tagCount > 0) {
        const tagMeta =
          liveSummary.topBookmarkTag === "confusing"
            ? { label: `Confusing (${tagCount})`, hi: "कन्फ्यूजिंग पेयर" }
            : liveSummary.topBookmarkTag === "silly_mistake"
              ? { label: `Silly Mistake (${tagCount})`, hi: "सिल्ली मिस्टेक" }
              : liveSummary.topBookmarkTag === "mug_up"
                ? { label: `Mug-Up (${tagCount})`, hi: "रटना है" }
                : { label: `High-Yield (${tagCount})`, hi: "हाई-यील्ड PYQ" };
        pills.push({
          label: tagMeta.label,
          icon: BookOpen,
          prompt: `मैंने ${tagCount} प्रश्न '${tagMeta.hi}' टैग से बुकमार्क किए हैं। इन्हें प्रभावी तरीके से कैसे रिवाइज़ करूँ?`,
        });
      }
    }
    for (const fallback of QUICK_MODE_PILLS) {
      if (pills.length >= 4) break;
      if (!pills.some((p) => p.label === fallback.label)) {
        pills.push(fallback);
      }
    }
    return pills.slice(0, 4);
  })();

  const smartActionCards = liveSummary.totalPracticed === 0
    ? [
        {
          id: "start_plan",
          title: "Start 7-Day Study Plan",
          subtitle: `Step-by-step plan for ${liveSummary.targetExam}`,
          icon: Calendar,
          toneClass:
            "bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light",
          onClick: () =>
            handleSendMessage(
              `मेरी लक्ष्य परीक्षा ${liveSummary.targetExam} है और मैं अभी शुरुआत कर रहा हूँ। पहले 7 दिन का व्यावहारिक स्टडी प्लान बताएं।`
            ),
        },
        {
          id: "neg_mark",
          title: "Negative Marking Mastery",
          subtitle: "Smart 1/3 penalty & Option E rules",
          icon: TrendingUp,
          toneClass:
            "bg-amber-500/12 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300",
          onClick: () =>
            handleSendMessage(
              "RPSC और RSMSSB परीक्षाओं में 1/3 नेगेटिव मार्किंग और Option E को स्मार्टली कैसे हैंडल करें?"
            ),
        },
        {
          id: "pyq_method",
          title: "Best PYQ Revision Method",
          subtitle: "30-60-90 spaced repetition strategy",
          icon: BookOpen,
          toneClass:
            "bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300",
          onClick: () =>
            handleSendMessage(
              "Previous Year Questions (PYQs) को सबसे प्रभावी तरीके से रिवाइज़ करने की 30-60-90 रणनीति बताइए।"
            ),
        },
        {
          id: "gk_tricks",
          title: "High-Yield Memory Tricks",
          subtitle: "Quick Rajasthan GK mnemonics in Hindi",
          icon: Lightbulb,
          toneClass:
            "bg-indigo-500/12 dark:bg-indigo-400/15 text-indigo-700 dark:text-indigo-300",
          onClick: () =>
            handleSendMessage(
              "राजस्थान के प्रमुख किलों, झीलों और लोक देवताओं को याद रखने की 5 आसान ट्रिक्स हिंदी में बताइए।"
            ),
        },
      ]
    : [
        {
          id: "weakness",
          title: "AI Weakness Diagnosis",
          subtitle: liveSummary.weakest
            ? `Fix ${liveSummary.weakest.name} (${liveSummary.weakest.accuracy}%) & key gaps`
            : "Full breakdown of your practice data",
          icon: Target,
          toneClass:
            "bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light",
          onClick: () => handleSendMessage("ACTION_WEAKNESS_POSTMORTEM"),
        },
        {
          id: "last_test",
          title: "Review Last Test",
          subtitle: liveSummary.lastTest
            ? `Score ${liveSummary.lastTest.score ?? 0} · ${Math.round(liveSummary.lastTest.accuracy || 0)}%${liveSummary.recentAccuracyTrendDelta !== null ? ` (${liveSummary.recentAccuracyTrendDelta >= 0 ? "+" : ""}${liveSummary.recentAccuracyTrendDelta}%)` : ""}`
            : "Test score & accuracy improvement tips",
          icon: ClipboardCheck,
          toneClass:
            "bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300",
          onClick: () =>
            handleSendMessage(
              liveSummary.lastTest
                ? `मेरे पिछले टेस्ट "${liveSummary.lastTest.title || liveSummary.lastTest.type}" (स्कोर: ${liveSummary.lastTest.score ?? 0}, सटीकता: ${Math.round(liveSummary.lastTest.accuracy || 0)}%) का विश्लेषण करें और बताएं कि मैं अगली बार स्कोर कैसे बढ़ाऊँ?`
                : "मेरी अब तक की टेस्ट व अभ्यास परफॉर्मेंस का विश्लेषण करें और स्कोर बढ़ाने के लिए सटीक सुझाव दें।"
            ),
        },
        {
          id: "priority_fix",
          title:
            liveSummary.dueTodayCount > 0
              ? `Due Revision (${liveSummary.dueTodayCount})`
              : liveSummary.fastWrongCount > 0
                ? `Fast Mistakes (${liveSummary.fastWrongCount})`
                : "Wrong Questions Fix Plan",
          subtitle:
            liveSummary.dueTodayCount > 0
              ? `${liveSummary.dueTodayCount} questions due today • Smart order`
              : liveSummary.fastWrongCount > 0
                ? `<10s hasty wrongs bleeding negative marks`
                : liveSummary.totalWrong > 0
                  ? `Strategy for ${liveSummary.totalWrong} wrong questions`
                  : "1/3 Negative Marking & Option E Strategy",
          icon: TrendingUp,
          toneClass:
            "bg-amber-500/12 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300",
          onClick: () =>
            handleSendMessage(
              liveSummary.dueTodayCount > 0
                ? `मेरे आज ${liveSummary.dueTodayCount} प्रश्न ड्यू रिवीज़न में हैं। इन्हें किस क्रम में और कैसे रिवाइज़ करूँ?`
                : liveSummary.fastWrongCount > 0
                  ? `मेरे ${liveSummary.fastWrongCount} प्रश्न 10 सेकंड से कम में जल्दबाज़ी से गलत हुए हैं। नेगेटिव मार्किंग कम करने की व्यक्तिगत रणनीति बताएं।`
                  : `मेरे गलत हुए ${liveSummary.totalWrong} प्रश्नों और कमज़ोर टॉपिक्स को ध्यान में रखते हुए, नेगेटिव मार्किंग कम करने और सही उत्तर चुनने की मेरी व्यक्तिगत रणनीति बताएं।`
            ),
        },
        {
          id: "revision_plan",
          title: "My 7-Day Revision Plan",
          subtitle:
            liveSummary.dailyGoalRemaining > 0
              ? `Today: ${liveSummary.practicedTodayCount}/${liveSummary.dailyGoalQuestions} Qs · ${liveSummary.targetExam}`
              : `Daily goal done! Plan next 7 days`,
          icon: Calendar,
          toneClass:
            "bg-indigo-500/12 dark:bg-indigo-400/15 text-indigo-700 dark:text-indigo-300",
          onClick: () =>
            handleSendMessage(
              `मेरी लक्ष्य परीक्षा ${liveSummary.targetExam} है। मेरे अभी तक के अभ्यास डेटा, ड्यू रिवीज़न और कमजोर टॉपिक्स के आधार पर अगले 7 दिन का स्मार्ट रिवीजन टाइम-टेबल बनाइए।`
            ),
        },
      ];

  const lastMessage = messages[messages.length - 1];

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Disha AI Tutor"
      initial={richMotion ? { opacity: 0, y: 18, scale: 0.99 } : { opacity: 0 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
      className="fixed inset-0 z-[250] bg-[var(--disha-bg-canvas)] flex flex-col w-full h-full overflow-hidden"
    >
      <div className="relative w-full max-w-4xl mx-auto h-full flex flex-col overflow-hidden bg-[var(--disha-bg-canvas)] md:border-x md:border-[var(--disha-border-subtle)] md:shadow-pop">
        {/* Institutional Brand Accent Bar */}
        <div
          className="h-[2.5px] w-full disha-hero-gradient shrink-0"
          aria-hidden="true"
        />

        {/* Header */}
        <header className="px-3.5 sm:px-5 pt-[calc(10px+env(safe-area-inset-top,0px))] pb-3 bg-[var(--disha-bg-surface)] flex items-center justify-between gap-2 shrink-0 border-b border-[var(--disha-border-subtle)]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="relative shrink-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl disha-hero-gradient shadow-xs flex items-center justify-center ring-1 ring-white/25">
                <DishaAIIcon size={24} glow />
              </div>
              <span
                className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-[var(--disha-bg-surface)] rounded-full"
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-bold text-base tracking-tight text-[var(--disha-text-primary)] truncate leading-tight">
                  Disha AI Tutor
                </h3>
                {liveSummary.vipEnabled && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 tabular-nums ${
                      liveSummary.isVip
                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                        : "bg-[var(--disha-bg-subtle)] text-[var(--disha-text-secondary)]"
                    }`}
                  >
                    {liveSummary.isVip ? (
                      <>
                        <Crown className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        <span>VIP</span>
                      </>
                    ) : liveSummary.remainingToday !== null ? (
                      <span>{liveSummary.remainingToday} left</span>
                    ) : (
                      <span>Free</span>
                    )}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--disha-text-muted)] font-medium truncate mt-0.5 leading-tight">
                24×7 Rajasthan Exam AI Mentor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={pressSpring}
              onClick={handleResetChat}
              disabled={messages.length === 0 && !isBusy}
              title="Reset Chat"
              aria-label="Reset chat"
              className="w-11 h-11 rounded-xl text-[var(--disha-text-secondary)] hover:text-disha-purple dark:hover:text-disha-purple-light hover:bg-[var(--disha-bg-subtle)] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <RotateCcw className="w-4 h-4" />
            </motion.button>

            {!liveSummary.isVip && liveSummary.hasRewardOption && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                transition={pressSpring}
                onClick={handleRewardedAdHeader}
                title="Watch Video Ad for Free Doubts"
                aria-label="Watch video ad for free doubts"
                className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/18 text-amber-800 dark:text-amber-300 transition-ui cursor-pointer flex items-center gap-1.5 text-xs font-semibold border border-amber-500/35 dark:border-amber-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">+Doubts</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={pressSpring}
              onClick={() => {
                triggerHaptic("light");
                onClose();
              }}
              title="Close"
              aria-label="Close Disha AI Tutor"
              className="w-11 h-11 rounded-xl text-[var(--disha-text-secondary)] hover:text-[var(--disha-text-primary)] hover:bg-[var(--disha-bg-subtle)] flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <X className="w-5 h-5" />
            </motion.button>
          </div>
        </header>

        {/* Active Context Question Pin Bar */}
        <AnimatePresence initial={false}>
          {contextQuestionText && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="px-3.5 sm:px-5 py-2 bg-[var(--disha-bg-subtle)] border-b border-[var(--disha-border-subtle)] shrink-0"
            >
              <button
                type="button"
                onClick={() => setContextExpanded((prev) => !prev)}
                className="w-full min-h-[36px] flex items-center justify-between gap-2.5 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-6 h-6 rounded-lg bg-disha-purple/15 dark:bg-disha-purple-light/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light block leading-snug mb-0.5">
                      Explaining Question
                    </span>
                    <p
                      className={`text-xs text-[var(--disha-text-secondary)] leading-snug ${
                        contextExpanded ? "" : "truncate"
                      }`}
                    >
                      {contextQuestionText}
                    </p>
                  </div>
                </div>
                {contextExpanded ? (
                  <ChevronUp className="w-4 h-4 text-[var(--disha-text-muted)] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--disha-text-muted)] shrink-0" />
                )}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Chat & Welcome Workspace */}
        <div
          ref={scrollContainerRef}
          onScroll={handleChatScroll}
          className="relative flex-1 px-3.5 sm:px-5 py-4 overflow-y-auto space-y-4 bg-[var(--disha-bg-canvas)] no-scrollbar"
        >
          {messages.length === 0 ? (
            <div className="space-y-4 pb-2">
              {/* Institutional Welcome Hero + Live Snapshot Card */}
              <motion.section
                initial={richMotion ? { opacity: 0, y: 12 } : { opacity: 0 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease: motionTokens.easing.smooth }}
                className="rounded-[24px] bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] shadow-card overflow-hidden"
              >
                {/* Royal Purple Hero Band */}
                <div className="relative disha-hero-gradient px-4 sm:px-5 py-4 sm:py-5 text-white overflow-hidden">
                  {/* Subtle flat geometric rings — zero blur cost */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 240 160"
                    className="pointer-events-none absolute -right-8 -top-10 w-52 h-40 opacity-[0.14]"
                    fill="none"
                  >
                    <circle cx="150" cy="70" r="95" stroke="#FFFFFF" strokeWidth="1.5" />
                    <circle cx="150" cy="70" r="64" stroke="#FFFFFF" strokeWidth="1.2" />
                    <circle cx="150" cy="70" r="34" stroke="#FFFFFF" strokeWidth="1" />
                  </svg>

                  <div className="relative flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                        <DishaAIIcon size={28} glow />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0F0B1F]/45 border border-white/20 text-xs font-semibold text-white">
                            <AppIcon name="disha-ai" size={14} className="shrink-0" />
                            <span>Personalized AI</span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0F0B1F]/35 text-xs font-medium text-white/95 truncate max-w-[200px]">
                            <Compass className="w-3 h-3 text-purple-200 shrink-0" />
                            <span className="truncate">{liveSummary.targetExam}</span>
                          </span>
                        </div>
                        <h2 className="text-base sm:text-lg font-bold tracking-tight text-white leading-snug">
                          Hello Aspirant! Welcome to Disha AI
                        </h2>
                        <p className="text-xs sm:text-sm text-white/85 leading-relaxed max-w-xl">
                          {liveSummary.studentName !== "Aspirant"
                            ? `${liveSummary.studentName}, ask doubts in Hindi or Hinglish, analyze mock test mistakes, or get a focused plan from your live data.`
                            : "Ask doubts in Hindi or Hinglish, analyze mock test mistakes, or get a focused revision plan tailored to your data."}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Borderless Tonal Inset Performance Strip (Flat Inset Rule) */}
                <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-2xl bg-[var(--disha-bg-subtle)] px-3 py-2.5 flex flex-col justify-between min-h-[70px]">
                    <div className="flex items-center gap-1.5 text-[var(--disha-text-muted)]">
                      <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span className="text-xs font-medium truncate">Total Practice</span>
                    </div>
                    <p className="text-base font-bold text-[var(--disha-text-primary)] tabular-nums mt-1 leading-tight">
                      {liveSummary.totalPracticed > 0 ? `${liveSummary.totalPracticed} Qs` : "New Session"}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[var(--disha-bg-subtle)] px-3 py-2.5 flex flex-col justify-between min-h-[70px]">
                    <div className="flex items-center gap-1.5 text-[var(--disha-text-muted)]">
                      <Award className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                      <span className="text-xs font-medium truncate">Accuracy</span>
                    </div>
                    <div className="mt-1 space-y-1">
                      <p className="text-base font-bold text-disha-purple-deep dark:text-disha-purple-light tabular-nums leading-tight">
                        {liveSummary.totalPracticed > 0 ? `${liveSummary.overallAccuracy}%` : "--"}
                      </p>
                      <div className="h-1.5 w-full rounded-full bg-disha-purple/15 dark:bg-disha-purple-light/20 overflow-hidden">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{
                            scaleX:
                              liveSummary.totalPracticed > 0
                                ? Math.min(Math.max(liveSummary.overallAccuracy, 4), 100) / 100
                                : 0,
                          }}
                          transition={{ duration: 0.55, ease: motionTokens.easing.smooth }}
                          className="h-full w-full rounded-full bg-disha-purple dark:bg-disha-purple-light origin-left"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[var(--disha-bg-subtle)] px-3 py-2.5 flex flex-col justify-between min-h-[70px]">
                    <div className="flex items-center justify-between gap-1 text-[var(--disha-text-muted)]">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-xs font-medium truncate">Last Test</span>
                      </span>
                      {liveSummary.recentAccuracyTrendDelta !== null && (
                        <span
                          className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-full shrink-0 ${
                            liveSummary.recentAccuracyTrendDelta >= 0
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {liveSummary.recentAccuracyTrendDelta >= 0 ? "+" : ""}
                          {liveSummary.recentAccuracyTrendDelta}%
                        </span>
                      )}
                    </div>
                    <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1 truncate leading-tight">
                      {liveSummary.lastTest
                        ? `${Math.round(liveSummary.lastTest.accuracy || 0)}% (${liveSummary.lastTest.score ?? 0})`
                        : "No Tests Yet"}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!liveSummary.weakest}
                    onClick={() => {
                      if (!liveSummary.weakest) return;
                      handleSendMessage(
                        `मेरा "${liveSummary.weakest.name}" टॉपिक कमज़ोर है (सटीकता ${liveSummary.weakest.accuracy}%, ${liveSummary.weakest.wrong} प्रश्न गलत)। मुझे इसके सबसे महत्वपूर्ण परीक्षा तथ्य और याद करने की आसान ट्रिक हिंदी में समझाएं।`
                      );
                    }}
                    className={`rounded-2xl bg-[var(--disha-bg-subtle)] px-3 py-2.5 flex flex-col justify-between min-h-[70px] text-left transition-ui ${
                      liveSummary.weakest
                        ? "cursor-pointer hover:bg-amber-500/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        : "cursor-default"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[var(--disha-text-muted)]">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span className="text-xs font-medium truncate">Weak Topic</span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-300 mt-1 truncate leading-tight tabular-nums">
                      {liveSummary.weakest
                        ? `${liveSummary.weakest.name} (${liveSummary.weakest.accuracy}%)`
                        : "No Data Yet"}
                    </p>
                  </button>
                </div>

                {/* Live Data Context Transparency Strip */}
                {liveSummary.totalPracticed > 0 && (
                  <div className="px-3.5 sm:px-4 pb-3 flex flex-wrap items-center gap-1.5 text-xs text-[var(--disha-text-muted)]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-disha-purple/8 dark:bg-disha-purple-light/12 text-disha-purple-deep dark:text-disha-purple-light font-medium tabular-nums">
                      Using your data: {liveSummary.totalPracticed} Qs
                      {liveSummary.dueTodayCount > 0 ? ` · ${liveSummary.dueTodayCount} due` : ""}
                      {liveSummary.fastWrongCount > 0 ? ` · ${liveSummary.fastWrongCount} fast-wrong` : ""}
                      {liveSummary.streakDays > 0 ? ` · ${liveSummary.streakDays}d streak` : ""}
                    </span>
                    {liveSummary.dailyGoalRemaining > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--disha-bg-subtle)] text-[var(--disha-text-secondary)] font-medium tabular-nums">
                        Today Goal: {liveSummary.practicedTodayCount}/{liveSummary.dailyGoalQuestions}
                      </span>
                    )}
                  </div>
                )}
              </motion.section>

              {/* 2-Column Smart Personal Action Grid */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold tracking-wide text-[var(--disha-text-secondary)]">
                    Smart Suggestions Based on Your Data
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {smartActionCards.map((card, index) => {
                    const Icon = card.icon;
                    return (
                      <motion.button
                        key={card.id}
                        type="button"
                        custom={index}
                        variants={staggerItemCapped}
                        initial={richMotion ? "hidden" : false}
                        animate="show"
                        whileTap={{ scale: 0.985 }}
                        onClick={card.onClick}
                        className="group min-h-[68px] text-left p-3.5 bg-[var(--disha-bg-surface)] hover:bg-[var(--disha-bg-subtle)]/50 border border-[var(--disha-border-subtle)] hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 rounded-[20px] shadow-card transition-ui flex items-center gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <div
                          className={`w-11 h-11 rounded-xl ${card.toneClass} flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[var(--disha-text-primary)] leading-snug">
                            {card.title}
                          </p>
                          <p className="text-xs text-[var(--disha-text-muted)] mt-0.5 line-clamp-1 leading-snug">
                            {card.subtitle}
                          </p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-[transform,color] shrink-0" />
                      </motion.button>
                    );
                  })}
                </div>
              </section>

              {/* Dynamic Weak Topic Chips OR Starter Exam Chips */}
              {liveSummary.weakTopics.length > 0 ? (
                <section className="space-y-2">
                  <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block px-1">
                    Instant Help on Weak Topics
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {liveSummary.weakTopics.map((topic) => (
                      <motion.button
                        key={topic.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={pressSpring}
                        onClick={() =>
                          handleSendMessage(
                            `मेरा "${topic.name}" टॉपिक कमज़ोर है (सटीकता ${topic.accuracy}%, ${topic.wrong} प्रश्न गलत)। मुझे इसके सबसे महत्वपूर्ण परीक्षा तथ्य और याद करने की आसान ट्रिक हिंदी में समझाएं।`
                          )
                        }
                        className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--disha-bg-surface)] hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/15 border border-[var(--disha-border-subtle)] hover:border-disha-purple/45 text-xs font-semibold text-[var(--disha-text-primary)] cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <span
                          className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{topic.name}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-[var(--disha-bg-subtle)] text-disha-purple-deep dark:text-disha-purple-light tabular-nums font-semibold">
                          {topic.accuracy}%
                        </span>
                      </motion.button>
                    ))}
                  </div>
                </section>
              ) : (
                <section className="space-y-2">
                  <span className="text-xs font-semibold text-[var(--disha-text-secondary)] block px-1">
                    Popular Study Prompts
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {STARTER_TOPIC_CHIPS.map((chip) => (
                      <motion.button
                        key={chip.label}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={pressSpring}
                        onClick={() => handleSendMessage(chip.prompt)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--disha-bg-surface)] hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/15 border border-[var(--disha-border-subtle)] hover:border-disha-purple/45 text-xs font-semibold text-[var(--disha-text-secondary)] hover:text-disha-purple-deep dark:hover:text-disha-purple-light cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <AppIcon name="disha-ai" size={14} className="shrink-0" />
                        <span>{chip.label}</span>
                      </motion.button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isThisStreaming =
                !isUser && isStreamingActive && idx === messages.length - 1;

              return (
                <motion.div
                  key={msg.id}
                  initial={richMotion ? { opacity: 0, y: 10, scale: 0.988 } : { opacity: 0 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2, ease: motionTokens.easing.smooth }}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  {isUser ? (
                    <div className="max-w-[88%] sm:max-w-[78%] rounded-[20px] rounded-br-md disha-btn-gradient text-white px-4 py-3 shadow-card border border-white/15">
                      <p className="whitespace-pre-wrap text-sm sm:text-base leading-[1.6] font-medium break-words">
                        {msg.content}
                      </p>
                      <span className="text-xs text-white/75 block text-right mt-1.5 tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>
                  ) : (
                    <article className="w-full max-w-[96%] sm:max-w-[88%] rounded-[20px] rounded-tl-md bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] shadow-card overflow-hidden">
                      {/* Compact Assistant Meta Header */}
                      <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2 border-b border-[var(--disha-border-subtle)]/60">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-lg disha-hero-gradient flex items-center justify-center shrink-0">
                            <DishaAIIcon size={15} />
                          </span>
                          <span className="text-xs font-bold text-[var(--disha-text-primary)] tracking-tight">
                            Disha AI
                          </span>
                          {isThisStreaming && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple-deep dark:text-disha-purple-light text-xs font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light animate-pulse" />
                              Writing...
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-[var(--disha-text-muted)] tabular-nums shrink-0">
                          {msg.timestamp}
                        </span>
                      </div>

                      {/* Rendered Markdown / Math Content */}
                      <div className="px-4 py-3.5 space-y-3">
                        <AIMessageRenderer content={msg.content} />

                        {isThisStreaming && (
                          <span
                            aria-hidden="true"
                            className="inline-block w-2 h-4 rounded-xs bg-disha-purple dark:bg-disha-purple-light align-middle animate-pulse"
                          />
                        )}

                        {/* Action Buttons inside Assistant Card (supports Soft Choice dual actions) */}
                        {(msg.suggestedAction || msg.secondaryAction) && (
                          <div className="pt-2 flex flex-wrap gap-2">
                            {msg.suggestedAction && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                transition={pressSpring}
                                onClick={() => handleSuggestedAction(msg.suggestedAction!, msg)}
                                className={`min-h-[44px] px-4 py-2 font-semibold rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 transition-ui cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 ${
                                  msg.suggestedAction.action === "watch_ad_reward"
                                    ? "bg-amber-500 hover:bg-amber-600 text-white focus-visible:ring-amber-500"
                                    : "disha-btn-gradient text-white focus-visible:ring-disha-purple"
                                }`}
                              >
                                {msg.suggestedAction.action === "watch_ad_reward" && (
                                  <Video className="w-4 h-4 shrink-0" />
                                )}
                                {msg.suggestedAction.action === "retry_last_prompt" && (
                                  <RotateCcw className="w-4 h-4 shrink-0" />
                                )}
                                <span>{msg.suggestedAction.label}</span>
                                {msg.suggestedAction.action !== "watch_ad_reward" &&
                                  msg.suggestedAction.action !== "retry_last_prompt" && (
                                  <ArrowRight className="w-4 h-4 text-white/80 shrink-0" />
                                )}
                              </motion.button>
                            )}
                            {msg.secondaryAction && (
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                transition={pressSpring}
                                onClick={() => handleSuggestedAction(msg.secondaryAction!, msg)}
                                className="min-h-[44px] px-4 py-2 disha-btn-gradient text-white font-semibold rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 transition-ui cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                              >
                                {msg.secondaryAction.action === "open_premium_modal" && (
                                  <Crown className="w-4 h-4 shrink-0 text-white/90" />
                                )}
                                <span>{msg.secondaryAction.label}</span>
                                <ArrowRight className="w-4 h-4 text-white/80 shrink-0" />
                              </motion.button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Feedback, Copy & Audio Read-Aloud Footer */}
                      {(() => {
                        const rating = feedbackById[msg.id] ?? null;
                        const selectedReason = feedbackReasonById[msg.id];
                        const canRate =
                          !isThisStreaming &&
                          !msg.id.startsWith("ai_err_") &&
                          !msg.id.startsWith("ai_limit_");
                        return (
                          <>
                          <div className="px-3 py-1.5 bg-[var(--disha-bg-subtle)]/45 border-t border-[var(--disha-border-subtle)]/60 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-0.5">
                              {canRate && (
                                <>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.92 }}
                                    onClick={() => handleToggleFeedback(msg.id, "up", msg.intent)}
                                    aria-label="Helpful answer"
                                    aria-pressed={rating === "up"}
                                    title="Helpful answer"
                                    className={`inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                                      rating === "up"
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                        : "text-[var(--disha-text-muted)] hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-[var(--disha-bg-surface)]"
                                    }`}
                                  >
                                    <ThumbsUp className={`w-3.5 h-3.5 ${rating === "up" ? "fill-current" : ""}`} />
                                  </motion.button>
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.92 }}
                                    onClick={() => handleToggleFeedback(msg.id, "down", msg.intent)}
                                    aria-label="Needs improvement"
                                    aria-pressed={rating === "down"}
                                    title="Needs improvement"
                                    className={`inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                                      rating === "down"
                                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                                        : "text-[var(--disha-text-muted)] hover:text-rose-700 dark:hover:text-rose-400 hover:bg-[var(--disha-bg-surface)]"
                                    }`}
                                  >
                                    <ThumbsDown className={`w-3.5 h-3.5 ${rating === "down" ? "fill-current" : ""}`} />
                                  </motion.button>
                                </>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={() => handleCopyMessage(msg.id, msg.content)}
                                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl hover:bg-[var(--disha-bg-surface)] text-xs font-semibold text-[var(--disha-text-secondary)] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                                title="Copy answer"
                              >
                                {copiedId === msg.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span className="text-emerald-700 dark:text-emerald-400">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </motion.button>

                              <motion.button
                                type="button"
                                whileTap={{ scale: 0.94 }}
                                onClick={() => handleToggleSpeak(msg.id, msg.content)}
                                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl hover:bg-[var(--disha-bg-surface)] text-xs font-semibold transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                                  speakingId === msg.id
                                    ? "text-disha-purple dark:text-disha-purple-light bg-[var(--disha-bg-surface)] shadow-xs"
                                    : "text-[var(--disha-text-secondary)]"
                                }`}
                              >
                                {speakingId === msg.id ? (
                                  <>
                                    <SpeakingBars animate={richMotion} />
                                    <span>Stop</span>
                                    <VolumeX className="w-3.5 h-3.5 opacity-75" />
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3.5 h-3.5" />
                                    <span>Listen</span>
                                  </>
                                )}
                              </motion.button>
                            </div>
                          </div>

                          {/* Lightweight Downvote Reason Chips */}
                          {canRate && rating === "down" && (
                            <div className="px-3 py-2 bg-rose-500/5 border-t border-rose-500/15 flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-medium text-[var(--disha-text-muted)] mr-1">
                                Kya kami rahi?
                              </span>
                              {FEEDBACK_REASON_OPTIONS.map((opt) => {
                                const active = selectedReason === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => handleSelectFeedbackReason(msg.id, opt.id, msg.intent)}
                                    className={`min-h-[44px] px-3 py-1.5 rounded-full text-xs font-semibold transition-ui cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                                      active
                                        ? "bg-rose-600 text-white border-rose-600"
                                        : "bg-[var(--disha-bg-surface)] text-[var(--disha-text-secondary)] border-[var(--disha-border-subtle)] hover:border-rose-400/60"
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          </>
                        );
                      })()}
                    </article>
                  )}

                  {/* Contextual Follow-Up Chips below latest completed Assistant reply */}
                  {!isUser &&
                    !isThisStreaming &&
                    idx === messages.length - 1 &&
                    !isBusy &&
                    Array.isArray(msg.followUpChips) &&
                    msg.followUpChips.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 max-w-[96%] sm:max-w-[88%]">
                        {msg.followUpChips.map((chip) => (
                          <motion.button
                            key={chip.label}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            transition={pressSpring}
                            onClick={() => handleSendMessage(chip.prompt)}
                            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--disha-bg-surface)] hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/15 border border-[var(--disha-border-subtle)] hover:border-disha-purple/45 text-xs font-semibold text-[var(--disha-text-secondary)] hover:text-disha-purple-deep dark:hover:text-disha-purple-light cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                          >
                            <AppIcon name="disha-ai" size={13} className="shrink-0" />
                            <span>{chip.label}</span>
                          </motion.button>
                        ))}
                      </div>
                    )}
                </motion.div>
              );
            })
          )}

          {/* Branded Thinking Card */}
          <AnimatePresence>
            {isLoading && lastMessage?.role !== "assistant" && (
              <motion.div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="flex items-start"
              >
                <div className="max-w-[90%] sm:max-w-sm px-4 py-3.5 bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-[20px] rounded-tl-md shadow-card flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl disha-hero-gradient flex items-center justify-center shrink-0">
                    <DishaAIIcon size={20} glow={richMotion} />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-sm font-semibold text-disha-purple-deep dark:text-disha-purple-light">
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        {[0, 1, 2].map((dot) => (
                          <motion.span
                            key={dot}
                            animate={richMotion ? { y: [0, -4, 0], opacity: [0.55, 1, 0.55] } : undefined}
                            transition={
                              richMotion
                                ? {
                                    duration: 0.72,
                                    repeat: Infinity,
                                    delay: dot * 0.14,
                                    ease: "easeInOut",
                                  }
                                : undefined
                            }
                            className={`w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light ${richMotion ? "" : "opacity-80"}`}
                          />
                        ))}
                      </span>
                      <span>Disha AI is preparing your answer…</span>
                    </div>
                    <p className="text-xs text-[var(--disha-text-muted)] transition-opacity duration-200">
                      {THINKING_PHRASES[thinkingPhraseIdx]}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={messagesEndRef} className="h-1" />
        </div>

        {/* Floating Scroll-to-Bottom Pill */}
        <AnimatePresence>
          {showScrollBottom && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.85, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 8 }}
              whileTap={{ scale: 0.92 }}
              transition={pressSpring}
              onClick={() => scrollToBottom("smooth")}
              aria-label="Scroll to latest message"
              className="absolute right-4 bottom-[202px] z-20 w-10 h-10 rounded-full bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] text-disha-purple dark:text-disha-purple-light shadow-pop flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <ArrowDown className="w-4 h-4" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Bottom Composer Dock */}
        <div className="px-3 sm:px-4 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom,0px))] bg-[var(--disha-bg-surface)] border-t border-[var(--disha-border-subtle)] shrink-0 space-y-2.5">
          {/* Quick Mode Pills Strip (Dynamic based on live student data) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {activeQuickPills.map((pill) => {
              const Icon = pill.icon;
              return (
                <motion.button
                  key={pill.label}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={isBusy}
                  onClick={() => handleSendMessage(pill.prompt)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full bg-[var(--disha-bg-subtle)] hover:bg-disha-purple/12 dark:hover:bg-disha-purple-light/18 border border-transparent hover:border-disha-purple/30 text-xs font-semibold text-[var(--disha-text-secondary)] hover:text-disha-purple-deep dark:hover:text-disha-purple-light whitespace-nowrap shrink-0 cursor-pointer transition-ui disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <Icon className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                  <span className="truncate max-w-[160px]">{pill.label}</span>
                </motion.button>
              );
            })}
          </div>

          {/* Voice Recording Status Banner */}
          <AnimatePresence>
            {isListening && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16 }}
                className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold"
              >
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse shrink-0" />
                  <span>Listening in Hindi / Hinglish... speak now</span>
                </div>
                <button
                  type="button"
                  onClick={toggleSpeechRecognition}
                  className="underline font-bold cursor-pointer"
                >
                  Done
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Gemini-Style Ask Bar Card */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="rounded-[28px] bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] shadow-card focus-within:border-disha-purple/70 dark:focus-within:border-disha-purple-light/70 focus-within:ring-2 focus-within:ring-disha-purple/15 transition-ui px-3 pt-2.5 pb-2"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!isBusy) handleSendMessage();
                }
              }}
              placeholder={isListening ? "Listening... speak now" : "Ask your exam doubt or question..."}
              disabled={isLoading}
              aria-label="Ask your exam doubt or question"
              className="w-full min-h-[44px] max-h-[144px] px-2 pt-1 pb-1 bg-transparent text-base sm:text-sm font-medium leading-[1.55] text-[var(--disha-text-primary)] placeholder:text-[var(--disha-text-muted)] focus:outline-none resize-none no-scrollbar"
            />

            <div className="flex items-center justify-end gap-1.5 pt-1">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={pressSpring}
                onClick={toggleSpeechRecognition}
                aria-label={isListening ? "Stop Microphone" : "Voice Input"}
                title={isListening ? "Stop Microphone" : "Voice Input"}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  isListening
                    ? "bg-rose-600 text-white shadow-xs"
                    : "text-[var(--disha-text-secondary)] hover:bg-[var(--disha-bg-subtle)] hover:text-disha-purple dark:hover:text-disha-purple-light"
                }`}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </motion.button>

              {isBusy ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={pressSpring}
                  onClick={handleStopGenerating}
                  aria-label="Stop generating"
                  title="Stop generating"
                  className="w-11 h-11 bg-rose-600 hover:bg-rose-700 text-white rounded-full shadow-xs flex items-center justify-center transition-ui shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <Square className="w-4 h-4 fill-current" />
                </motion.button>
              ) : (
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.92 }}
                  transition={pressSpring}
                  disabled={!inputText.trim() || isLoading}
                  aria-label="Send message"
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-ui shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    inputText.trim() && !isLoading
                      ? "disha-btn-gradient text-white shadow-xs cursor-pointer"
                      : "bg-[var(--disha-bg-subtle)] text-[var(--disha-text-muted)] cursor-not-allowed"
                  }`}
                >
                  <ArrowUp className="w-5 h-5 stroke-[2.25]" />
                </motion.button>
              )}
            </div>
          </form>
        </div>
      </div>
    </motion.div>
  );
};

/**
 * Floating Action Button (FAB) on Bottom-Right
 */
export { FloatingAIAssistant } from "./FloatingAIAssistant";
export type { FloatingAIAssistantProps } from "./FloatingAIAssistant";
export { DishaAIIcon } from "./DishaAIIcon";
export type { DishaAIIconProps } from "./DishaAIIcon";
