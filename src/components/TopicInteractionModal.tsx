import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  X, Sparkles, BookOpen, Play, Award,
  Layers, HelpCircle, ArrowRight, Timer, Lock, Check
} from "lucide-react";
import { Topic, Chapter, SubTopic } from "../types";
import { getLocalMCQsByTopic, getLocalMCQsBySubTopic } from "../utils/localDatabaseEngine";
import { getTopicDisplayName, getSubTopicDisplayName } from "../utils/curriculumUtils";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { loadUserProfile, isUserAdmin } from "../utils/userProfileStorage";

const UNASSIGNED_SUBTOPIC_KEY = "__unassigned__";

interface TopicInteractionModalProps {
  isOpen: boolean;
  topic: Topic | null;
  activeChapter: Chapter | null;
  onClose: () => void;
  onStartPractice: (isTestMode?: boolean, subtopicId?: string | null) => void;
  isAdmin?: boolean;
  isPremiumUser?: boolean;
  onOpenPremium?: () => void;
}

export const TopicInteractionModal: React.FC<TopicInteractionModalProps> = ({
  isOpen,
  topic,
  activeChapter,
  onClose,
  onStartPractice,
  isAdmin: isAdminProp,
  isPremiumUser: isPremiumProp,
  onOpenPremium,
}) => {
  const [questionCount, setQuestionCount] = useState<number>(0);
  const [selectedSubTopicId, setSelectedSubTopicId] = useState<string | null>(null);

  const vipEnabled = isVipProgramEnabled();
  const profile = useMemo(() => loadUserProfile(), [isOpen]);
  const isAdmin = isAdminProp ?? isUserAdmin(profile);
  const isPremiumUser = isPremiumProp ?? Boolean(profile?.isPremium);

  const sortedSubTopics: SubTopic[] = useMemo(() => {
    if (!topic || !Array.isArray(topic.subTopics) || topic.subTopics.length === 0) return [];
    return [...topic.subTopics].sort(
      (a, b) => (a.number || 0) - (b.number || 0) || (a.title || "").localeCompare(b.title || "")
    );
  }, [topic]);

  const hasSubTopics = sortedSubTopics.length > 0;

  const unassignedCount = useMemo(() => {
    if (!topic || !hasSubTopics) return 0;
    const topicQs = Array.isArray(topic.questions) ? topic.questions : [];
    const subIds = new Set(sortedSubTopics.map((st) => st.id.toLowerCase()));
    if (topicQs.length > 0) {
      return topicQs.filter(
        (q) => q && (!q.subtopicId || !subIds.has(String(q.subtopicId).toLowerCase()))
      ).length;
    }
    const subSum = sortedSubTopics.reduce(
      (sum, st) =>
        sum +
        (Array.isArray(st.questions) && st.questions.length > 0
          ? st.questions.length
          : st.questionCount || 0),
      0
    );
    return typeof topic.questionCount === "number"
      ? Math.max(0, topic.questionCount - subSum)
      : 0;
  }, [topic, hasSubTopics, sortedSubTopics]);

  const isParentLocked = Boolean(
    topic && vipEnabled && Boolean(topic.isPremium) && !isPremiumUser && !isAdmin
  );

  const triggerPremiumModal = () => {
    if (onOpenPremium) {
      onOpenPremium();
      return;
    }
    window.dispatchEvent(
      new CustomEvent("disha_open_premium_modal", {
        detail: {
          trigger: "mcq_practice",
          message: "Upgrade to VIP Pass to unlock Premium Topics and Sub-Topics.",
        },
      })
    );
  };

  useEffect(() => {
    if (!isOpen || !topic) {
      setSelectedSubTopicId(null);
      return;
    }
    if (!hasSubTopics) {
      setSelectedSubTopicId(null);
      return;
    }
    setSelectedSubTopicId((prev) => {
      if (prev === UNASSIGNED_SUBTOPIC_KEY) {
        if (unassignedCount > 0 && !isParentLocked) return prev;
      } else if (prev) {
        const existing = sortedSubTopics.find((st) => st.id === prev);
        const existingLocked = Boolean(
          vipEnabled &&
          (Boolean(topic.isPremium) || Boolean(existing?.isPremium)) &&
          !isPremiumUser &&
          !isAdmin
        );
        if (existing && !existingLocked) return prev;
      }
      const firstUnlocked = sortedSubTopics.find(
        (st) =>
          !(vipEnabled && (Boolean(topic.isPremium) || Boolean(st.isPremium)) && !isPremiumUser && !isAdmin)
      );
      if (firstUnlocked) return firstUnlocked.id;
      if (unassignedCount > 0 && !isParentLocked) return UNASSIGNED_SUBTOPIC_KEY;
      return null;
    });
  }, [isOpen, topic?.id, hasSubTopics, sortedSubTopics, unassignedCount, vipEnabled, isPremiumUser, isAdmin, isParentLocked]);

  useEffect(() => {
    let isMounted = true;
    async function checkCount() {
      if (!topic) return;

      if (hasSubTopics) {
        if (selectedSubTopicId === UNASSIGNED_SUBTOPIC_KEY) {
          if (isMounted) setQuestionCount(unassignedCount);
          return;
        }
        const activeSub = sortedSubTopics.find((st) => st.id === selectedSubTopicId);
        if (activeSub) {
          if (Array.isArray(activeSub.questions) && activeSub.questions.length > 0) {
            if (isMounted) setQuestionCount(activeSub.questions.length);
            return;
          }
          if (typeof activeSub.questionCount === "number" && activeSub.questionCount > 0) {
            if (isMounted) setQuestionCount(activeSub.questionCount);
            return;
          }
          try {
            const subMcqs = await getLocalMCQsBySubTopic(activeSub.id);
            if (subMcqs && subMcqs.length > 0) {
              if (isMounted) setQuestionCount(subMcqs.length);
              return;
            }
            const { fetchSubTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
            const onDemandSub = await fetchSubTopicQuestionsOnDemand(activeSub.id);
            if (isMounted) setQuestionCount(onDemandSub ? onDemandSub.length : 0);
          } catch {
            if (isMounted) setQuestionCount(0);
          }
          return;
        }

        const subSum = sortedSubTopics.reduce(
          (sum, st) =>
            sum +
            (Array.isArray(st.questions) && st.questions.length > 0
              ? st.questions.length
              : st.questionCount || 0),
          0
        );
        const aggregateCount =
          Array.isArray(topic.questions) && topic.questions.length > 0
            ? topic.questions.length
            : typeof topic.questionCount === "number" && topic.questionCount > 0
            ? topic.questionCount
            : subSum;
        if (isMounted) setQuestionCount(aggregateCount);
        return;
      }

      if (Array.isArray(topic.questions) && topic.questions.length > 0) {
        if (isMounted) setQuestionCount(topic.questions.length);
        return;
      }
      try {
        const mcqs = await getLocalMCQsByTopic(topic.id);
        if (mcqs && mcqs.length > 0) {
          if (isMounted) setQuestionCount(mcqs.length);
          return;
        }
        const { fetchTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
        const onDemand = await fetchTopicQuestionsOnDemand(topic.id);
        if (isMounted) {
          setQuestionCount(onDemand ? onDemand.length : 0);
        }
      } catch {
        if (isMounted) setQuestionCount(0);
      }
    }
    if (isOpen && topic) {
      checkCount();
    }
    return () => {
      isMounted = false;
    };
  }, [isOpen, topic, hasSubTopics, selectedSubTopicId, sortedSubTopics, unassignedCount]);

  if (!isOpen || !topic) return null;

  const handleStart = (isTestMode: boolean) => {
    if (hasSubTopics) {
      if (!selectedSubTopicId) {
        triggerPremiumModal();
        return;
      }
      if (selectedSubTopicId === UNASSIGNED_SUBTOPIC_KEY) {
        if (isParentLocked) {
          triggerPremiumModal();
          return;
        }
      } else {
        const chosen = sortedSubTopics.find((st) => st.id === selectedSubTopicId);
        const chosenLocked = Boolean(
          vipEnabled &&
          (Boolean(topic.isPremium) || Boolean(chosen?.isPremium)) &&
          !isPremiumUser &&
          !isAdmin
        );
        if (chosenLocked) {
          triggerPremiumModal();
          return;
        }
      }
    } else if (isParentLocked) {
      triggerPremiumModal();
      return;
    }

    onClose();
    onStartPractice(isTestMode, hasSubTopics ? selectedSubTopicId : null);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/70 backdrop-blur-sm animate-in fade-in">
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 20 }}
          className="w-full max-w-lg bg-[#F8FAFC] dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="relative p-6 sm:p-7 bg-disha-purple text-white">
            <div className="flex items-center justify-between mb-3.5 relative z-10">
              <span className="text-[12px] font-semibold uppercase tracking-wider text-amber-500">
                {activeChapter?.title || "Topic Interaction"}
              </span>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-ui cursor-pointer active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 relative z-10">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight font-hindi leading-snug">
                {topic.title || topic.hindiTitle}
              </h2>
              {topic.hindiTitle && topic.title && topic.hindiTitle !== topic.title && (
                <p className="text-xs text-white/80 font-medium font-hindi">
                  {topic.hindiTitle}
                </p>
              )}
            </div>
          </div>

          {/* Body Content */}
          <div className="p-6 sm:p-7 space-y-5 overflow-y-auto flex-1">
            {/* Stats Overview */}
            <div className="grid grid-cols-2 gap-3.5">
              <div className="p-4 rounded-[20px] bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-disha-purple text-white flex items-center justify-center shrink-0">
                  <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Available</p>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50 tabular-nums">{questionCount} MCQs</p>
                </div>
              </div>

              <div className="p-4 rounded-[20px] bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-disha-purple text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Weightage</p>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-50">High Yield</p>
                </div>
              </div>
            </div>

            {/* Sub-Topics Picker (rendered only when topic has 1+ Sub-Topics) */}
            {hasSubTopics && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-disha-purple dark:text-disha-purple-light">
                    Select Sub-Topic ({sortedSubTopics.length})
                  </span>
                  {isParentLocked && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[12px] font-semibold uppercase tracking-wider">
                      <Lock className="w-3 h-3" />
                      Premium Topic
                    </span>
                  )}
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                  {sortedSubTopics.map((st, idx) => {
                    const isSubLocked = Boolean(
                      vipEnabled &&
                      (Boolean(topic.isPremium) || Boolean(st.isPremium)) &&
                      !isPremiumUser &&
                      !isAdmin
                    );
                    const isSelected = selectedSubTopicId === st.id && !isSubLocked;
                    const stCount =
                      Array.isArray(st.questions) && st.questions.length > 0
                        ? st.questions.length
                        : st.questionCount || 0;

                    return (
                      <button
                        key={st.id || `modal-st-${idx}`}
                        type="button"
                        onClick={() => {
                          if (isSubLocked) {
                            triggerPremiumModal();
                          } else {
                            setSelectedSubTopicId(st.id);
                          }
                        }}
                        className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-ui cursor-pointer ${
                          isSubLocked
                            ? "bg-white dark:bg-ink-700 border-amber-300 dark:border-amber-700/60 opacity-80"
                            : isSelected
                            ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple dark:border-disha-purple-light"
                            : "bg-white dark:bg-ink-700 border-slate-200 dark:border-ink-600 hover:border-disha-purple/50"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {isSubLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                              {getSubTopicDisplayName(st)}
                            </span>
                            {isSubLocked && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[12px] font-semibold uppercase tracking-wider shrink-0">
                                Premium
                              </span>
                            )}
                          </div>
                          <span className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            {stCount} {stCount === 1 ? "Question" : "Questions"}
                          </span>
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-disha-purple text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {unassignedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isParentLocked) {
                          triggerPremiumModal();
                        } else {
                          setSelectedSubTopicId(UNASSIGNED_SUBTOPIC_KEY);
                        }
                      }}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-ui cursor-pointer ${
                        isParentLocked
                          ? "bg-white dark:bg-ink-700 border-amber-300 dark:border-amber-700/60 opacity-80"
                          : selectedSubTopicId === UNASSIGNED_SUBTOPIC_KEY
                          ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple dark:border-disha-purple-light"
                          : "bg-white dark:bg-ink-700 border-slate-200 dark:border-ink-600 hover:border-disha-purple/50"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {isParentLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                          <Layers className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                            General / Unassigned MCQs
                          </span>
                        </div>
                        <span className="text-[12px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {unassignedCount} {unassignedCount === 1 ? "Question" : "Questions"}
                        </span>
                      </div>
                      {selectedSubTopicId === UNASSIGNED_SUBTOPIC_KEY && !isParentLocked && (
                        <span className="w-5 h-5 rounded-full bg-disha-purple text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quick Notes / Summary Section */}
            <div className="p-5 rounded-[20px] bg-slate-100/70 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-disha-purple dark:text-disha-purple-light">
                <Sparkles className="w-4 h-4 text-disha-purple" />
                <span>Topic Overview & Key Objectives</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-hindi">
                {topic.introText || topic.seoDescription || `Master all core concepts, important previous year questions, and high-yield facts for ${getTopicDisplayName(topic)}. Practice active recall and test your preparation level.`}
              </p>
            </div>

            {/* Action Buttons: Compact Institutional Textbook Cards (Practice vs Live Test) */}
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* 1. Practice Mode (Compact Academic Card) */}
                <button
                  type="button"
                  data-testid="modal-practice-mode-btn"
                  onClick={() => handleStart(false)}
                  className="group w-full min-h-[68px] p-3 rounded-xl bg-slate-50/80 dark:bg-[#150F2E] hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 border border-slate-200 dark:border-ink-600 border-l-4 border-l-emerald-600 shadow-2xs active:scale-[0.98] flex items-center justify-between gap-2 transition-ui cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white block leading-tight truncate">
                        Practice Mode
                      </span>
                      <span className="text-[12px] text-slate-600 dark:text-slate-300 font-medium block truncate">
                        No Negative · Instant Explanation
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 group-hover:bg-emerald-700 text-white text-[12px] font-bold shrink-0 transition-colors">
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>Start</span>
                  </span>
                </button>

                {/* 2. Test Mode (Compact Academic Card) */}
                <button
                  type="button"
                  data-testid="modal-test-mode-btn"
                  onClick={() => handleStart(true)}
                  className="group w-full min-h-[68px] p-3 rounded-xl bg-slate-50/80 dark:bg-[#150F2E] hover:bg-purple-50/50 dark:hover:bg-ink-700/60 border border-slate-200 dark:border-ink-600 border-l-4 border-l-disha-purple shadow-2xs active:scale-[0.98] flex items-center justify-between gap-2 transition-ui cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-disha-purple/10 border border-disha-purple/25 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <Timer className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white block leading-tight truncate">
                        Live Test Mode
                      </span>
                      <span className="text-[12px] text-slate-600 dark:text-slate-300 font-medium block truncate">
                        Timer + 1/3 Negative Marking
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-disha-purple group-hover:bg-disha-purple-deep text-white text-[12px] font-bold shrink-0 transition-colors">
                    <span>Take Test</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              </div>

              <button
                onClick={onClose}
                className="w-full py-2 px-4 rounded-xl bg-slate-100/80 dark:bg-ink-700/60 hover:bg-slate-200/60 dark:hover:bg-ink-600 text-slate-600 dark:text-slate-400 font-semibold text-xs border border-slate-200 dark:border-ink-600 transition-ui duration-150 active:scale-95 cursor-pointer text-center"
              >
                Back to Chapters
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
