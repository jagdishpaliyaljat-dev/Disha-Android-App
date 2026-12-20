import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion } from "motion/react";
import { 
  Bot, 
  Sparkles, 
  Send, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  X, 
  RotateCcw, 
  ArrowRight, 
  Loader2, 
  Crown,
  Video,
  TrendingUp,
  Target,
  ClipboardCheck,
  Calendar,
  Copy,
  Check,
  Square,
} from "lucide-react";
import { DishaAIIcon } from "./DishaAIIcon";
import { Question, Chapter, Subject, ProgressStore, PerformanceStore, MCQSession } from "../types";
import { 
  ChatMessage, 
  askDishaAITutor, 
  explainQuestionWithAI, 
  formatFriendlyAIError,
  loadTutorChatHistory,
  saveTutorChatHistory,
  clearTutorChatHistory,
} from "../utils/aiTutorService";
import {
  diagnoseStudentWeaknesses,
  generateAIWeaknessPrescription,
  createRemedialTestSession,
} from "../services/aiWeaknessPrescriptionService";
import { AIMessageRenderer } from "./AIMessageRenderer";
import { triggerHaptic } from "../utils/audioFeedback";
import { InlineSpinner } from "./ui/LoadingScreen";
import { isFeatureVipLocked, isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { canAccess, trackFeatureUsage } from "../services/payment/featureAccessService";
import { loadUserProfile } from "../utils/userProfileStorage";
import { loadProgressFromStorage } from "../utils/storage";
import { loadSmartTestHistory, loadPerformanceStore } from "../utils/performanceStorage";
import { showAppToast } from "../utils/adminToast";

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

const QUICK_MODE_PILLS = [
  { label: "My Performance", prompt: "मेरे अब तक के अभ्यास और टेस्ट डेटा के आधार पर मेरी परफॉर्मेंस का पूरा विश्लेषण बताएं और बताएं कि मैं कहाँ सुधार करूँ?" },
  { label: "Weak Topics", prompt: "मेरे कमज़ोर टॉपिक्स कौन-कौन से हैं और उन्हें जल्दी कैसे सुधारूँ?" },
  { label: "Last Test", prompt: "मेरे पिछले टेस्ट के स्कोर और गलतियों की समीक्षा करें और अगली रणनीति बताएं।" },
  { label: "Study Tricks", prompt: "मेरे कमज़ोर टॉपिक्स को याद रखने के लिए 3 आसान ट्रिक्स बताएं।" },
];

function buildAIErrorSuggestedAction(_isApiKeyIssue: boolean, isAuthIssue?: boolean): ChatMessage["suggestedAction"] {
  if (isAuthIssue) {
    return { label: "Sign In on Profile", tab: "profile" };
  }
  return undefined;
}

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
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const activeTypeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const streamErrNoteShownRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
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
    }
  }, [isOpen]);

  // Hydrate persisted chat history when opening without a specific context question
  useEffect(() => {
    if (isOpen && !contextQuestion) {
      const profile = loadUserProfile();
      const uid = profile?.id || (profile as any)?.uid || "guest";
      const saved = loadTutorChatHistory(uid);
      if (saved.length > 0 && messages.length === 0) {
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

  // Live personalized student snapshot from app progress & test history
  const liveSummary = useMemo(() => {
    const profile = loadUserProfile();
    const rawTargetExam = (profile?.targetExam || "RPSC / RSMSSB").trim();
    const targetExam = rawTargetExam
      .replace(/राजस्थान प्रतियोगी परीक्षाएं/g, "Rajasthan Competitive Exams")
      .trim() || "RPSC / RSMSSB";
    const effectiveProgress = progressStore || loadProgressFromStorage() || {};
    const perfStore = loadPerformanceStore();
    const diagnosis = diagnoseStudentWeaknesses(questions, chapters, subjects, effectiveProgress, perfStore);
    const testHistory = loadSmartTestHistory().filter((t) => t && t.status === "completed");
    const lastTest = testHistory.length > 0 ? testHistory[testHistory.length - 1] : null;
    const weakTopics = [...diagnosis.criticalWeakTopics, ...diagnosis.borderlineTopics].slice(0, 3);
    const weakest = weakTopics[0] || null;
    return {
      targetExam,
      totalPracticed: diagnosis.totalPracticed,
      totalWrong: diagnosis.totalWrong,
      overallAccuracy: diagnosis.overallAccuracy,
      lastTest,
      weakTopics,
      weakest,
    };
  }, [isOpen, progressStore, questions, chapters, subjects]);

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
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      if (!access.allowed) {
        const isLimit = access.reason === "daily_limit_exceeded";
        setMessages([
          initialUserMsg,
          {
            id: `ai_${Date.now()}`,
            role: "assistant",
            content: isLimit
              ? `Daily free AI doubt limit reached (${access.usedToday}/${access.freeDailyLimit}). Unlock **Disha VIP Pass** for unlimited 24x7 AI doubt solving.`
              : `**Disha AI Tutor is a VIP Pass feature.** Unlock VIP Pass for unlimited AI doubt solving and personalized mentorship.`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            suggestedAction: isVipProgramEnabled()
              ? {
                  label: "Unlock VIP Pass (from ₹10)",
                  action: "open_premium_modal",
                }
              : undefined,
          },
        ]);
        setIsLoading(false);
        return;
      }

      setMessages([initialUserMsg]);
      setIsLoading(true);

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
            setMessages((prev) => [
              ...prev,
              {
                id: aiMsgId,
                role: "assistant",
                content: accumulated,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              }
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
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              }
            ]);
          }
          if (!profile?.isPremium) {
            trackFeatureUsage("ai_tutor", profile?.id || (profile as any)?.uid);
          }
        })
        .catch((err) => {
          if (isCancelled) return;
          const { message, isApiKeyIssue, isAuthIssue } = formatFriendlyAIError(err);
          const errorMsg: ChatMessage = {
            id: `ai_err_${Date.now()}`,
            role: "assistant",
            content: message,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            suggestedAction: buildAIErrorSuggestedAction(isApiKeyIssue, isAuthIssue),
          };
          setMessages((prev) => [...prev, errorMsg]);
        })
        .finally(() => {
          if (activeAbortRef.current === abortController) {
            activeAbortRef.current = null;
          }
          if (!isCancelled) setIsLoading(false);
        });

      return () => {
        isCancelled = true;
        try {
          abortController.abort();
        } catch {}
      };
    }
  }, [isOpen, contextQuestion]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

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

    // Clean markdown symbols, bullets, brackets, urls for smooth uninterrupted speech
    const cleanText = text
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[*#_`>~-]/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 800);

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "hi-IN";
    // 1.18x speed: Crisp, snappy speech eliminating sluggish mobile TTS lag
    utterance.rate = 1.18;
    utterance.pitch = 1.0;

    try {
      const voices = window.speechSynthesis.getVoices();
      const bestVoice = voices.find((v) => v.lang === "hi-IN" || v.lang === "hi_IN")
        || voices.find((v) => v.lang.startsWith("hi"))
        || voices.find((v) => v.lang === "en-IN" || v.lang.startsWith("en-IN"));
      if (bestVoice) {
        utterance.voice = bestVoice;
      }
    } catch (_) {}

    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);

    setSpeakingId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const rawQuery = (textToSend || inputText).trim();
    if (!rawQuery || isLoading) return;

    // Check if triggering Watch Rewarded Ad Action BEFORE daily quota gate
    if (rawQuery === "ACTION_WATCH_AD_REWARD") {
      triggerHaptic("medium");
      try {
        const { triggerRewardedAd, fetchAdMobConfigFromCloud } = await import("../utils/admobService");
        const { isAdFreeEntitled } = await import("../services/payment/featureAccessService");
        const profile = loadUserProfile();
        const isPro = isAdFreeEntitled(profile);
        const cfg = await fetchAdMobConfigFromCloud();
        if (
          cfg.emergencyKillSwitch ||
          !cfg.enabled ||
          cfg.formats?.rewarded?.enabled === false ||
          cfg.rewarded?.enabled === false
        ) {
          showAppToast("Rewarded video ads are currently disabled by admin.", "info", "AdMob");
          return;
        }
        await triggerRewardedAd('ai_doubts', async (amount) => {
          const { grantBonusDailyQuota } = await import("../services/payment/featureAccessService");
          grantBonusDailyQuota("ai_tutor", amount);
          showAppToast(` +${amount} Free AI Doubts credited!`, "success", "Reward Unlocked");
          setMessages((prev) => [
            ...prev,
            {
              id: `ai_${Date.now()}`,
              role: "assistant",
              content: ` **Reward Unlocked!** You watched a video ad and earned **+${amount} Free AI Doubts**. Ask your questions now!`,
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
        }, isPro, profile?.id || (profile as any)?.uid);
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
      setMessages((prev) => [
        ...prev,
        {
          id: `ai_${Date.now()}`,
          role: "assistant",
          content: isLimit
            ? `Daily free AI doubt limit reached (${access.usedToday}/${access.freeDailyLimit}). Unlock **Disha VIP Pass** for unlimited 24x7 AI doubt solving.`
            : `**Disha AI Tutor is a VIP Pass feature.** Unlock VIP Pass for unlimited AI doubt solving and personalized mentorship.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          suggestedAction: isVipProgramEnabled()
            ? {
                label: "Unlock VIP Pass (from ₹10)",
                action: "open_premium_modal",
              }
            : undefined,
        },
      ]);
      return;
    }

    // Check if triggering AI Weakness Postmortem Action
    if (rawQuery === "ACTION_WEAKNESS_POSTMORTEM" || rawQuery.includes("पोस्टमॉर्टम") || rawQuery.includes("weakness postmortem")) {
      triggerHaptic("medium");
      setInputText("");
      if (speakingId) {
        window.speechSynthesis.cancel();
        setSpeakingId(null);
      }

      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: "user",
        content: " मेरा AI कमजोरी पोस्टमॉर्टम करो और अध्ययन नुस्खा (Study Prescription) बताओ।",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      const aiMsgId = `ai_${Date.now()}`;

      try {
        const perfStore = loadPerformanceStore();
        const diag = diagnoseStudentWeaknesses(
          questions,
          chapters,
          subjects,
          progressStore || {},
          perfStore
        );

        const prescription = await generateAIWeaknessPrescription(diag);

        const stepsMarkdown = prescription.dailySteps
          .map(
            (s) =>
              `### कदम ${s.stepNumber}: ${s.title}\n- **कार्रवाई**: ${s.actionItem}\n- **स्मार्ट टिप/निमोनिक**: *${s.mnemonicOrTip || "सटीक रिवीजन करें"}*`
          )
          .join("\n\n");

        const postmortemContent = `##  Disha AI कमजोरी पोस्टमॉर्टम व अध्ययन नुस्खा
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

###  प्राथमिक निदान (Primary Diagnosis)
> **${prescription.diagnosisSummary}**

###  विफलता का मूल कारण (Root Cause Analysis)
${prescription.rootCauseAnalysis}

###  नेगेटिव मार्किंग का प्रभाव (Negative Marking Bleed)
${prescription.negativeMarksImpactAdvice}

---

###  दैनिक 3-चरणीय उपचार (3-Step Daily Treatment)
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
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          suggestedAction: onStartSession && remedialSession.questionIds.length > 0 ? {
            label: `Start 15-MCQ Remedial Test (${remedialSession.questionIds.length} Qs)`,
            action: "start_remedial_session",
          } : {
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
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            suggestedAction: buildAIErrorSuggestedAction(isApiKeyIssue, isAuthIssue),
          },
        ]);
      } finally {
        setIsLoading(false);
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
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    const aiMsgId = `ai_${Date.now()}`;
    streamErrNoteShownRef.current = false;
    let isAppended = false;
    let targetText = "";
    let displayedLen = 0;
    let streamDone = false;
    let pendingSuggestedAction: ChatMessage["suggestedAction"] | undefined = undefined;
    let typeTimer: ReturnType<typeof setInterval> | null = null;
    if (activeTypeTimerRef.current) {
      clearInterval(activeTypeTimerRef.current);
      activeTypeTimerRef.current = null;
    }

    const ensureMessageAppended = (initialText: string) => {
      if (!isAppended) {
        isAppended = true;
        setIsLoading(false);
        setMessages((prev) => [
          ...prev,
          {
            id: aiMsgId,
            role: "assistant",
            content: initialText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            ...(pendingSuggestedAction ? { suggestedAction: pendingSuggestedAction } : {}),
          }
        ]);
      }
    };

    const startSmoothWriter = () => {
      if (typeTimer) return;
      // Fast reveal: flush immediately on completion or step briskly in 3 frames (<50ms) instead of slow multi-second typing
      typeTimer = setInterval(() => {
        if (displayedLen < targetText.length) {
          const remaining = targetText.length - displayedLen;
          const step = streamDone ? remaining : Math.max(48, Math.ceil(remaining / 3));
          displayedLen = Math.min(targetText.length, displayedLen + step);
          const slice = targetText.slice(0, displayedLen);
          ensureMessageAppended(slice);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId
                ? { ...m, content: slice, ...(pendingSuggestedAction ? { suggestedAction: pendingSuggestedAction } : {}) }
                : m
            )
          );
        } else if (streamDone) {
          if (pendingSuggestedAction) {
            setMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, suggestedAction: pendingSuggestedAction } : m))
            );
          }
          if (typeTimer) {
            clearInterval(typeTimer);
            if (activeTypeTimerRef.current === typeTimer) activeTypeTimerRef.current = null;
            typeTimer = null;
          }
        }
      }, 16);
      activeTypeTimerRef.current = typeTimer;
    };

    const abortController = new AbortController();
    activeAbortRef.current = abortController;

    try {
      const history = messages.slice(-6).filter((m) => m && !m.id.startsWith("ai_err_")).map((m) => ({ role: m.role, content: m.content }));
      const response = await askDishaAITutor(
        query,
        history,
        (_chunk, accumulated) => {
          targetText = accumulated;
          startSmoothWriter();
        },
        { questions, chapters, subjects, progressStore },
        abortController.signal
      );

      const isDataQuery =
        /(मेरा|मेरी|मेरे|परफॉर्मेंस|कमज़ोर|कमजोर|टेस्ट|स्कोर|गलत|डेटा|प्रगति|रिवीजन|प्लान|performance|score|weak|test|mistake|progress|plan)/i.test(
          query
        );
      const canOfferRemedial = isDataQuery && liveSummary.totalWrong > 0 && Boolean(onStartSession);

      targetText = response || targetText;
      // If the reply ends mid-sentence (stream cut / output limit), tell the
      // student instead of silently leaving a half-finished answer.
      const trimmedTarget = targetText.trim();
      if (
        trimmedTarget.length > 120 &&
        !/[।.?!"'”’)\]}…]$/.test(trimmedTarget) &&
        !streamErrNoteShownRef.current
      ) {
        streamErrNoteShownRef.current = true;
        targetText =
          trimmedTarget +
          "\n\n—\n*(जवाब लंबा था और बीच में कट गया लग रहा है — \"continue\" लिखकर फिर पूछें, बाकी हिस्सा मिल जाएगा।)*";
      }
      streamDone = true;
      if (canOfferRemedial) {
        pendingSuggestedAction = {
          label: "Start 15-MCQ Weak Topics Test",
          action: "start_remedial_session",
        };
      }
      if (targetText) {
        startSmoothWriter();
        if (canOfferRemedial && isAppended) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId
                ? {
                    ...m,
                    suggestedAction: pendingSuggestedAction,
                  }
                : m
            )
          );
        }
      } else if (!isAppended) {
        const aiMsg: ChatMessage = {
          id: aiMsgId,
          role: "assistant",
          content: response,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          ...(canOfferRemedial
            ? {
                suggestedAction: {
                  label: "Start 15-MCQ Weak Topics Test",
                  action: "start_remedial_session",
                },
              }
            : {}),
        };
        setMessages((prev) => [...prev, aiMsg]);
      }

      if (!profile?.isPremium) {
        trackFeatureUsage("ai_tutor", profile?.id || (profile as any)?.uid);
      }
    } catch (err: any) {
      streamDone = true;
      if (typeTimer) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
      if (abortController.signal.aborted) {
        // User pressed Stop: end silently. Any partial streamed text stays
        // on screen; appending a "generation was stopped" error bubble
        // (audit P2) only adds noise. The finally block resets loading.
        return;
      }
      const { message, isApiKeyIssue, isAuthIssue } = formatFriendlyAIError(err);
      const errorMsg: ChatMessage = {
        id: `ai_err_${Date.now()}`,
        role: "assistant",
        content: message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        suggestedAction: buildAIErrorSuggestedAction(isApiKeyIssue, isAuthIssue),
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
    if (activeAbortRef.current) {
      try {
        activeAbortRef.current.abort();
      } catch {}
      activeAbortRef.current = null;
    }
    if (speakingId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    const profile = loadUserProfile();
    const uid = profile?.id || (profile as any)?.uid || "guest";
    clearTutorChatHistory(uid);
    setMessages([]);
    onClearContextQuestion?.();
  };

  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[250] bg-slate-50 dark:bg-ink-900 flex flex-col w-full h-full overflow-hidden"
    >
      <div className="w-full max-w-3xl mx-auto h-full flex flex-col overflow-hidden bg-slate-50 dark:bg-ink-900 md:border-x md:border-slate-200/80 dark:md:border-ink-600">
        {/* Header */}
        <div className="px-4 pt-[calc(12px+env(safe-area-inset-top,0px))] pb-3 bg-white dark:bg-ink-800 flex items-center justify-between gap-2 shrink-0 border-b border-slate-200 dark:border-ink-600">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="relative shrink-0">
              <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 border border-disha-purple/20 dark:border-disha-purple-light/25 flex items-center justify-center">
                <DishaAIIcon size={22} />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-ink-800 rounded-full" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-50 truncate">
                Disha AI Tutor
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                24×7 Rajasthan Exam AI Mentor
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              title="Reset Chat"
              aria-label="Reset chat"
              className="w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={async () => {
                triggerHaptic("light");
                try {
                  const { triggerRewardedAd } = await import("../utils/admobService");
                  const { isAdFreeEntitled } = await import("../services/payment/featureAccessService");
                  const profile = loadUserProfile();
                  const isPro = isAdFreeEntitled(profile);
                  const adStarted = await triggerRewardedAd('ai_doubts', async (amount) => {
                    const { grantBonusDailyQuota } = await import("../services/payment/featureAccessService");
                    grantBonusDailyQuota("ai_tutor", amount);
                    showAppToast(` +${amount} Free AI Doubts credited!`, "success", "Reward Unlocked");
                  }, isPro, profile?.id || (profile as any)?.uid);
                  if (!adStarted) {
                    showAppToast("Rewarded video ads are currently disabled by admin.", "info", "AdMob");
                  }
                } catch {}
              }}
              title="Watch Video Ad for Free Doubts"
              aria-label="Watch video ad for free doubts"
              className="min-h-[44px] px-3 rounded-xl text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-ui cursor-pointer flex items-center gap-1.5 text-xs font-semibold border border-amber-500/40 dark:border-amber-300/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Video className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">+Doubts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onClose();
              }}
              title="Close"
              aria-label="Close Disha AI Tutor"
              className="w-11 h-11 rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Chat Message Area */}
        <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-white/70 dark:bg-ink-900">
          {messages.length === 0 ? (
            <div className="py-3 space-y-4 animate-in fade-in duration-300">
              {/* Live Personalized Student Data Dashboard Card */}
              <div className="p-4 rounded-3xl bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-2xs space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light font-semibold text-xs">
                    <Sparkles className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0" />
                    <span>Hello Aspirant! Welcome to Disha AI · {liveSummary.targetExam}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light text-xs font-semibold">
                    Personalized AI
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-2xl bg-white dark:bg-ink-900 border border-slate-200/80 dark:border-ink-600">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Practice</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {liveSummary.totalPracticed > 0 ? `${liveSummary.totalPracticed} Qs` : "New Session"}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white dark:bg-ink-900 border border-slate-200/80 dark:border-ink-600">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Accuracy</p>
                    <p className="text-sm font-semibold text-disha-purple dark:text-disha-purple-light mt-0.5">
                      {liveSummary.totalPracticed > 0 ? `${liveSummary.overallAccuracy}%` : "--"}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white dark:bg-ink-900 border border-slate-200/80 dark:border-ink-600">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Last Test</p>
                    <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                      {liveSummary.lastTest
                        ? `${Math.round(liveSummary.lastTest.accuracy || 0)}% (${liveSummary.lastTest.score ?? 0})`
                        : "No Tests Yet"}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white dark:bg-ink-900 border border-slate-200/80 dark:border-ink-600">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Weak Topic</p>
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mt-0.5 truncate">
                      {liveSummary.weakest
                        ? `${liveSummary.weakest.name} (${liveSummary.weakest.accuracy}%)`
                        : "No Data Yet"}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2-Column Smart Personal Action Grid */}
              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block px-1">
                  Smart Suggestions Based on Your Data
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSendMessage("ACTION_WEAKNESS_POSTMORTEM")}
                    className="text-left p-3.5 bg-white dark:bg-ink-800 hover:bg-slate-50 dark:hover:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-[20px] hover:border-disha-purple dark:hover:border-disha-purple-light transition-[border-color,background-color,box-shadow] flex items-start gap-3 group shadow-card cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/12 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <Target className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50">
                        AI Weakness Diagnosis
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {liveSummary.weakest
                          ? `Analyze ${liveSummary.weakest.name} & key gaps`
                          : "Full breakdown of your practice data"}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 mt-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSendMessage(
                        liveSummary.lastTest
                          ? `मेरे पिछले टेस्ट "${liveSummary.lastTest.title || liveSummary.lastTest.type}" (स्कोर: ${liveSummary.lastTest.score ?? 0}, सटीकता: ${Math.round(liveSummary.lastTest.accuracy || 0)}%) का विश्लेषण करें और बताएं कि मैं अगली बार स्कोर कैसे बढ़ाऊँ?`
                          : "मेरी अब तक की टेस्ट व अभ्यास परफॉर्मेंस का विश्लेषण करें और स्कोर बढ़ाने के लिए सटीक सुझाव दें।"
                      )
                    }
                    className="text-left p-3.5 bg-white dark:bg-ink-800 hover:bg-slate-50 dark:hover:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-[20px] hover:border-disha-purple dark:hover:border-disha-purple-light transition-[border-color,background-color,box-shadow] flex items-start gap-3 group shadow-card cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-emerald-600/12 dark:bg-emerald-600/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <ClipboardCheck className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50">
                        Review Last Test
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {liveSummary.lastTest
                          ? `Score ${liveSummary.lastTest.score ?? 0} · ${Math.round(liveSummary.lastTest.accuracy || 0)}% accuracy`
                          : "Test score & accuracy improvement tips"}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 mt-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSendMessage(
                        `मेरे गलत हुए ${liveSummary.totalWrong} प्रश्नों और कमज़ोर टॉपिक्स को ध्यान में रखते हुए, नेगेटिव मार्किंग कम करने और सही उत्तर चुनने की मेरी व्यक्तिगत रणनीति बताएं।`
                      )
                    }
                    className="text-left p-3.5 bg-white dark:bg-ink-800 hover:bg-slate-50 dark:hover:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-[20px] hover:border-disha-purple dark:hover:border-disha-purple-light transition-[border-color,background-color,box-shadow] flex items-start gap-3 group shadow-card cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-amber-500/12 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <TrendingUp className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50">
                        Wrong Questions Fix Plan
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {liveSummary.totalWrong > 0
                          ? `Strategy for ${liveSummary.totalWrong} wrong questions`
                          : "1/3 Negative Marking & Option E Strategy"}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 mt-0.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSendMessage(
                        `मेरी लक्ष्य परीक्षा ${liveSummary.targetExam} है। मेरे अभी तक के अभ्यास डेटा और कमजोर टॉपिक्स के आधार पर अगले 7 दिन का स्मार्ट रिवीजन टाइम-टेबल बनाइए।`
                      )
                    }
                    className="text-left p-3.5 bg-white dark:bg-ink-800 hover:bg-slate-50 dark:hover:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-[20px] hover:border-disha-purple dark:hover:border-disha-purple-light transition-[border-color,background-color,box-shadow] flex items-start gap-3 group shadow-card cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                      <Calendar className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50">
                        My 7-Day Revision Plan
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        Daily study schedule for {liveSummary.targetExam}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 mt-0.5" />
                  </button>
                </div>
              </div>

              {/* Dynamic Weak Topic Chips */}
              {liveSummary.weakTopics.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block px-1">
                    Instant Help on Weak Topics
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {liveSummary.weakTopics.map((topic) => (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() =>
                          handleSendMessage(
                            `मेरा "${topic.name}" टॉपिक कमज़ोर है (सटीकता ${topic.accuracy}%, ${topic.wrong} प्रश्न गलत)। मुझे इसके सबसे महत्वपूर्ण परीक्षा तथ्य और याद करने की आसान ट्रिक हिंदी में समझाएं।`
                          )
                        }
                        className="inline-flex items-center min-h-[44px] px-3.5 py-2 rounded-full bg-disha-purple/10 hover:bg-disha-purple/20 dark:bg-ink-700 dark:hover:bg-ink-600 border border-disha-purple/25 dark:border-disha-purple-light/30 text-xs font-medium text-disha-purple-deep dark:text-disha-purple-light cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                         {topic.name} ({topic.accuracy}%)
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-[20px] p-4 text-[13.5px] sm:text-[15.5px] leading-relaxed ${
 msg.role === "user"
 ? "bg-disha-purple text-white rounded-br-md shadow-card"
 : "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-slate-50 rounded-bl-md shadow-card"
 }`}
                >
                  {msg.role === "assistant" ? (
                    <div className="space-y-2.5">
                      <AIMessageRenderer content={msg.content} />

                      {/* Action Button inside Assistant Bubble if needed */}
                      {msg.suggestedAction && (
                        <div className="pt-2 border-t border-slate-200 dark:border-ink-600 mt-2">
                          <button
                            onClick={() => {
                              triggerHaptic("light");
                              if (msg.suggestedAction?.action === "start_remedial_session" && onStartSession) {
                                const diag = diagnoseStudentWeaknesses(questions, chapters, subjects, progressStore || {});
                                const session = createRemedialTestSession(diag, 15);
                                if (session.questionIds.length > 0) {
                                  onStartSession(session);
                                  onClose();
                                }
                              } else if (msg.suggestedAction?.action === "open_premium_modal") {
                                window.dispatchEvent(
                                  new CustomEvent("open_premium_modal", { detail: { trigger: "ai_tutor" } })
                                );
                                onClose();
                              } else if (msg.suggestedAction?.tab && onNavigateTab) {
                                onNavigateTab(msg.suggestedAction.tab);
                                onClose();
                              }
                            }}
                            className="min-h-[44px] px-3.5 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold rounded-xl text-sm flex items-center gap-1.5 transition-ui cursor-pointer shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                          >
                            <span>{msg.suggestedAction.label}</span>
                            <ArrowRight className="w-4 h-4 text-white/70 shrink-0" />
                          </button>
                        </div>
                      )}

                      {/* Audio Read-Aloud & Copy Buttons */}
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-ink-600/60 text-[11.5px] text-slate-400">
                        <span>{msg.timestamp}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            className="flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-ink-700 text-slate-500 dark:text-slate-200 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                            title="Copy answer"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                <span className="text-emerald-700 dark:text-emerald-400 font-medium">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSpeak(msg.id, msg.content)}
                            className={`flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-ink-700 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 speakingId === msg.id ? "text-disha-purple dark:text-disha-purple-light font-semibold" : "text-slate-500 dark:text-slate-200"
 }`}
                          >
                            {speakingId === msg.id ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Listen</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <p className="whitespace-pre-wrap text-[13.5px] sm:text-[15.5px] leading-relaxed font-medium">{msg.content}</p>
                      <span className="text-xs text-slate-200 block text-right mt-1.5">
                        {msg.timestamp}
                      </span>
                    </div>
                  )}
                </div>
              </motion.div>
            ))
          )}

          {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className="flex items-start gap-2.5"
            >
              <div className="w-8 h-8 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 border border-disha-purple/20 dark:border-disha-purple-light/25 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
              </div>
              <div className="p-3.5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl rounded-bl-md shadow-card space-y-1.5">
                <div className="flex items-center gap-2 text-[13.5px] font-semibold text-disha-purple dark:text-disha-purple-light">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{ y: [0, -4, 0] }}
                        transition={{ duration: 0.65, repeat: Infinity, delay: dot * 0.14, ease: "easeInOut" }}
                        className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light"
                      />
                    ))}
                  </span>
                  <span>Disha AI is preparing your answer...</span>
                </div>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                  Analyzing exam facts &amp; concepts...
                </p>
              </div>
            </motion.div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Bottom Input Box with Quick Mode Pills */}
        <div className="px-3 pt-2 pb-[calc(12px+env(safe-area-inset-bottom,0px))] bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 shrink-0 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {QUICK_MODE_PILLS.map((pill, idx) => (
              <button
                key={idx}
                type="button"
                disabled={isLoading}
                onClick={() => handleSendMessage(pill.prompt)}
                className="inline-flex items-center min-h-[40px] px-3 py-2 rounded-full bg-slate-100 hover:bg-disha-purple/10 dark:bg-ink-700 dark:hover:bg-ink-600 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer transition-ui disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                {pill.label}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleSpeechRecognition}
              aria-label={isListening ? "Stop Microphone" : "Voice Input"}
              title={isListening ? "Stop Microphone" : "Voice Input"}
              className={`w-11 h-11 rounded-xl border flex items-center justify-center transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 isListening
 ? "bg-rose-600 text-white border-rose-700"
 : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-100 border-slate-200 dark:border-ink-600 hover:bg-slate-200 dark:hover:bg-ink-700"
 }`}
            >
              {isListening ? <MicOff className="w-4.5 h-4.5" /> : <Mic className="w-4.5 h-4.5" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={isListening ? "Listening... speak now" : "Ask your exam doubt or question..."}
              disabled={isLoading}
              className="flex-1 min-w-0 min-h-[48px] px-4 py-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-base sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-disha-purple-light transition-ui"
            />

            {isLoading ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                aria-label="Stop generating"
                title="Stop generating"
                className="w-11 h-11 bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs flex items-center justify-center transition-ui active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputText.trim() || isLoading}
                aria-label="Send message"
                className="w-11 h-11 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl shadow-xs disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-ui active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <Send className="w-4.5 h-4.5" />
              </button>
            )}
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
