import React, { useState } from "react";
import { AppIcon } from "./ui/AppIcon";
import { motion } from "motion/react";
import { staggerContainer, staggerItem } from "../utils/motionPresets";
import { AnimatedCount } from "./motion/AnimatedCount";
import { Chapter, MCQSession, Topic, Question } from "../types";
import { useQuestions } from "../context/QuestionsContext";
import { useProgress } from "../context/ProgressContext";
import { CHAPTERS_MAP } from "../data/questions";
import { isDueToday, getTodayDateString } from "../utils/revision";
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  BookOpen,
  Sprout,
  CheckCircle2,
  Clock,
  Layers,
  Zap,
  Share2,
  Lock,
} from "lucide-react";
import { AddTopicModal } from "./AddTopicModal";
import ShareModal, { ShareData } from "./ShareModal";
import { buildChapterShareData } from "../utils/shareService";
import { showAppToast } from "../utils/adminToast";
import { TopicInteractionModal } from "./TopicInteractionModal";
import {
  getChapterDisplayName,
  getTopicDisplayName,
  getSubTopicDisplayName,
} from "../utils/curriculumUtils";
import { getCombinedSubjects } from "../utils/questionsStorage";
import { canAccess, isUserActivePremium, trackFeatureUsage } from "../services/payment/featureAccessService";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { loadUserProfile } from "../utils/userProfileStorage";
import { triggerHaptic } from "../utils/audioFeedback";
import { useBackHandler } from "../hooks/useBackHandler";

interface ChapterDetailViewProps {
  chapterId: string;
  chaptersMap?: Record<string, Chapter>;
  selectedTopicId?: string | null;
  onSelectTopic?: (topicId: string | null) => void;
  onBack: () => void;
  onStartSession: (session: MCQSession) => void;
  onAddTopic: (chapterId: string, newTopic: Topic) => void;
  onEditTopic: (topic: Topic) => void;
  onRemoveTopic: (topicId: string) => void;
  onAddQuestions: (chapterId: string, topicId?: string) => void;
  isAdmin?: boolean;
}

export const ChapterDetailView: React.FC<ChapterDetailViewProps> = ({
  chapterId,
  chaptersMap,
  selectedTopicId,
  onSelectTopic,
  onBack,
  onStartSession,
  onAddTopic,
  onEditTopic,
  onRemoveTopic,
  onAddQuestions,
  isAdmin = false,
}) => {
  const { progressStore } = useProgress();
  const { questionsStore } = useQuestions();
  const chapter = chaptersMap?.[chapterId] || CHAPTERS_MAP[chapterId];
  const [activeTab, setActiveTab] = useState<"topics" | "about">("topics");
  const [showAddTopicModal, setShowAddTopicModal] = useState(false);
  const [localTopicForModal, setLocalTopicForModal] = useState<Topic | null>(null);

  const selectedTopicForModal = React.useMemo(() => {
    if (selectedTopicId && chapter) {
      return (chapter.topics || []).find((t) => t.id === selectedTopicId) || null;
    }
    return localTopicForModal;
  }, [selectedTopicId, chapter, localTopicForModal]);

  const [shareModalConfig, setShareModalConfig] = useState<{ isOpen: boolean; data: ShareData }>({
    isOpen: false,
    data: { title: "", url: "" },
  });

  useBackHandler(showAddTopicModal, () => setShowAddTopicModal(false));
  useBackHandler(Boolean(localTopicForModal), () => setLocalTopicForModal(null));
  useBackHandler(shareModalConfig.isOpen, () =>
    setShareModalConfig((prev) => ({ ...prev, isOpen: false }))
  );

  if (!chapter) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm text-slate-500">Chapter not found</p>
        <button
          onClick={onBack}
          className="mt-3 text-xs text-disha-purple dark:text-disha-purple-light font-bold"
        >
          Go Back
        </button>
      </div>
    );
  }

  // Real question counts for the chapter
  const allChapterQuestions = (chapter.topics || []).flatMap((t) => (t && Array.isArray(t.questions)) ? t.questions : []).filter((q): q is Question => Boolean(q && q.id));
  
  // Real mastery calculation
  const correctInChapter = allChapterQuestions.filter(
    (q) => progressStore && q && q.id && progressStore[q.id]?.status === "correct"
  ).length;
  const mastery = allChapterQuestions.length > 0 
    ? Math.round((correctInChapter / allChapterQuestions.length) * 100) 
    : 0;

  const wrongInChapter = allChapterQuestions.filter(
    (q) => progressStore && q && q.id && progressStore[q.id]?.status === "wrong"
  ).length;

  const handleShareChapter = () => {
    if (!chapter) return;
    setShareModalConfig({
      isOpen: true,
      data: buildChapterShareData(chapter),
    });
  };

  const handleStartTopic = async (
    topic: Topic,
    isTestMode: boolean = false,
    subtopicId?: string | null
  ) => {
    const userProfile = loadUserProfile();
    const vipEnabled = isVipProgramEnabled();
    const isUnassigned = subtopicId === "__unassigned__";
    const activeSubTopic =
      subtopicId && !isUnassigned
        ? (topic.subTopics || []).find((st) => st.id === subtopicId) || null
        : null;

    if (
      vipEnabled &&
      (Boolean(topic.isPremium) || Boolean(activeSubTopic?.isPremium)) &&
      !isAdmin &&
      !isUserActivePremium(userProfile)
    ) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: {
            trigger: isTestMode ? "topic_tests" : "mcq_practice",
            message: "Upgrade to VIP Pass to unlock Premium Topics and Sub-Topics.",
          },
        })
      );
      return;
    }

    // Check topic test vs MCQ practice access
    const featureKey = isTestMode ? "topic_tests" : "mcq_practice";
    const access = canAccess(featureKey, userProfile);
    if (!access.allowed && !isAdmin) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: {
            trigger: featureKey,
            message: access.message || "Daily limit reached. Upgrade to VIP Pass for unlimited practice.",
          },
        })
      );
      return;
    }
    if (!isAdmin) {
      trackFeatureUsage(featureKey, userProfile?.id).catch(() => {});
    }

    let extraQs: Question[] = [];
    const validSubIds = new Set((topic.subTopics || []).map((st) => st.id.toLowerCase()));
    const scopeFilter = (qs: Question[]): Question[] => {
      if (activeSubTopic) {
        const target = activeSubTopic.id.toLowerCase();
        return (qs || []).filter((q) => q && q.subtopicId && q.subtopicId.toLowerCase() === target);
      }
      if (isUnassigned) {
        return (qs || []).filter(
          (q) => q && (!q.subtopicId || !validSubIds.has(String(q.subtopicId).toLowerCase()))
        );
      }
      return qs || [];
    };

    if (activeSubTopic) {
      if (Array.isArray(activeSubTopic.questions) && activeSubTopic.questions.length > 0) {
        extraQs = activeSubTopic.questions;
      } else if (Array.isArray(topic.questions) && topic.questions.length > 0) {
        extraQs = scopeFilter(topic.questions);
      }

      if (extraQs.length === 0) {
        try {
          const { getLocalMCQsBySubTopic } = await import("../utils/localDatabaseEngine");
          const local = await getLocalMCQsBySubTopic(activeSubTopic.id);
          if (local && local.length > 0) {
            extraQs = local as any as Question[];
          }
        } catch (e) {
          console.error("Failed to fetch local MCQs for sub-topic in chapter detail view", e);
        }
      }

      if (extraQs.length === 0) {
        try {
          const { fetchSubTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
          const onDemand = await fetchSubTopicQuestionsOnDemand(activeSubTopic.id);
          if (onDemand && onDemand.length > 0) {
            extraQs = onDemand;
          }
        } catch (e) {
          console.error("Failed to fetch on-demand questions for sub-topic in chapter detail view", e);
        }
      }

      if (extraQs.length === 0) {
        try {
          const [{ fetchR2QuestionsBySubTopic }, { normalizeR2QuestionRow }] = await Promise.all([
            import("../utils/r2CurriculumLoader"),
            import("../utils/questionsStorage"),
          ]);
          const fromR2 = await fetchR2QuestionsBySubTopic(activeSubTopic.id);
          if (fromR2 && fromR2.length > 0) {
            extraQs = scopeFilter(fromR2.map(normalizeR2QuestionRow));
          }
        } catch (e) {
          console.error("Failed to fetch R2 questions for sub-topic in chapter detail view", e);
        }
      }

      if (extraQs.length === 0) {
        extraQs = scopeFilter(allChapterQuestions.filter((q) => q.topicId === topic.id));
      }
    } else {
      if (Array.isArray(topic.questions) && topic.questions.length > 0) {
        extraQs = scopeFilter(topic.questions);
      } else {
        try {
          const { getLocalMCQsByTopic } = await import("../utils/localDatabaseEngine");
          const local = await getLocalMCQsByTopic(topic.id);
          if (local && local.length > 0) {
            extraQs = scopeFilter(local as any as Question[]);
          }
        } catch (e) {
          console.error("Failed to fetch local MCQs for topic in chapter detail view", e);
        }
      }

      if (extraQs.length === 0) {
        try {
          const { fetchTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
          const onDemand = await fetchTopicQuestionsOnDemand(topic.id);
          if (onDemand && onDemand.length > 0) {
            extraQs = scopeFilter(onDemand);
          }
        } catch (e) {
          console.error("Failed to fetch on-demand questions for topic in chapter detail view", e);
        }
      }

      const expectedTopicCount = !isUnassigned && typeof topic.questionCount === "number" ? topic.questionCount : 0;
      if (extraQs.length === 0 || expectedTopicCount > extraQs.length) {
        try {
          const [{ fetchR2TopicQuestions }, { normalizeR2QuestionRow, mergeQuestionsIntoStore }] = await Promise.all([
            import("../utils/r2CurriculumLoader"),
            import("../utils/questionsStorage"),
          ]);
          const fromR2 = await fetchR2TopicQuestions(topic.id);
          if (fromR2 && fromR2.length > 0) {
            const normalizedR2 = fromR2.map(normalizeR2QuestionRow);
            const scopedR2 = scopeFilter(normalizedR2);
            if (scopedR2.length > extraQs.length) {
              extraQs = scopedR2;
              mergeQuestionsIntoStore(normalizedR2.filter((q) => q && q.id));
            }
          }
        } catch (e) {
          console.error("Failed to fetch R2 questions for topic in chapter detail view", e);
        }
      }

      if (extraQs.length === 0) {
        extraQs = scopeFilter(allChapterQuestions.filter((q) => q.topicId === topic.id));
      }
    }

    if (extraQs.length === 0) {
      showAppToast(
        "Local content is currently unavailable. Connect to the internet during your sync cycle to download this topic.",
        "info",
        "Topic Content Unavailable"
      );
      return;
    }

    const questionIds = extraQs.map((q, qIdx) => q.id || `topic_${topic.id}_q_${qIdx}`);

    onStartSession({
      title: activeSubTopic
        ? getSubTopicDisplayName(activeSubTopic)
        : isUnassigned
        ? "General / Unassigned MCQs"
        : topic.title || topic.hindiTitle || "Topic Practice",
      subtitle: activeSubTopic || isUnassigned
        ? `${getTopicDisplayName(topic)} • ${isTestMode ? "Real Test Mode" : "Sub-Topic Practice"}`
        : isTestMode
        ? `${topic.hindiTitle || chapter.title || "Chapter"} • Real Test Mode`
        : topic.hindiTitle || chapter.title || "Chapter",
      questionIds: questionIds,
      extraQuestions: extraQs,
      source: "topic",
      topicId: topic.id,
      ...(activeSubTopic ? { subtopicId: activeSubTopic.id } : {}),
      chapterId: chapter.id,
      isTestMode: isTestMode,
      negativeMarking: isTestMode ? 0.33 : 0,
      marksPerQuestion: 1,
      timeLimitMinutes: isTestMode ? Math.max(5, Math.ceil(extraQs.length * 0.8)) : undefined,
    });
  };

  return (
    <div id="chapter-detail-screen" className="fixed inset-0 z-50 flex flex-col h-full bg-disha-bg-light dark:bg-ink-900 text-slate-900 dark:text-slate-50 overflow-y-auto pb-24 select-none">
      {/* Header */}
      <div className="bg-white/95 dark:bg-ink-800/95 md:backdrop-blur-xs px-5 pt-4 pb-4 border-b border-slate-200 dark:border-ink-600 sticky top-0 z-10 shadow-xs">
        <div className="flex items-center justify-between max-w-5xl mx-auto w-full">
          <button
            onClick={() => {
              if (selectedTopicForModal) {
                if (onSelectTopic) onSelectTopic(null);
                setLocalTopicForModal(null);
                return;
              }
              if (typeof onBack === "function") {
                onBack();
              } else if (typeof window !== "undefined" && window.history.length > 1) {
                window.history.back();
              }
            }}
            className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-transform cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="flex flex-col items-center min-w-0 px-2">
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate max-w-[200px] sm:max-w-md font-hindi">
              {getChapterDisplayName(chapter)}
            </h1>
            <p className="text-xs font-bold text-disha-purple dark:text-disha-purple-light mt-0.5 tabular-nums">
              Chapter {chapter.number}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleShareChapter}
              className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple/15 active:scale-95 transition-transform cursor-pointer"
              title="Share Chapter"
              aria-label="Share chapter"
            >
              <Share2 size={18} />
            </button>
          </div>
        </div>
      </div>

      <motion.main className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 max-w-5xl mx-auto w-full" variants={staggerContainer} initial="hidden" animate="show">
        {(chapter.topics || []).length === 0 && (
          <div className="col-span-full rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/20 p-6 shadow-xs flex flex-col items-center text-center gap-2">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-300/50 dark:border-amber-700/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <AppIcon name="subjects" size={24} />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white font-hindi">
              इस चैप्टर के टॉपिक्स जल्द आ रहे हैं
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs">
              हम इस चैप्टर के टॉपिक्स और सवाल जोड़ रहे हैं। तब तक बाकी चैप्टर्स से अभ्यास जारी रखें।
            </p>
            <span className="shrink-0 px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-semibold">
              Coming Soon
            </span>
          </div>
        )}
        {[...(chapter.topics || [])]
          .sort((a, b) => (a.number || 0) - (b.number || 0) || (a.title || "").localeCompare(b.title || ""))
          .map((topic, index) => {
            if (!topic) return null;
            const topicNum = index + 1;
            const subTopicsCount = Array.isArray(topic.subTopics) ? topic.subTopics.length : 0;
            const subTopicsSum = Array.isArray(topic.subTopics)
              ? topic.subTopics.reduce(
                  (s, st) => s + Math.max(st?.questions?.length || 0, st?.questionCount || 0),
                  0
                )
              : 0;
            const qCount = Math.max(
              Array.isArray(topic.questions) ? topic.questions.length : 0,
              typeof topic.questionCount === "number" ? topic.questionCount : 0,
              subTopicsSum
            );

          return (
            <motion.div
              key={`${topic.id || 'topic'}-${index}`}
              variants={staggerItem}
              whileTap={{ scale: 0.99 }}
              onClick={() => {
                if (onSelectTopic && topic.id) {
                  onSelectTopic(topic.id);
                } else {
                  setLocalTopicForModal(topic);
                }
              }}
              className="w-full bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl p-3.5 shadow-xs hover:border-disha-purple/50 dark:hover:border-disha-purple-light/60 active:scale-[0.99] transition-ui flex items-center justify-between group cursor-pointer min-h-[56px]"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0  tabular-nums">
                  {topicNum}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors truncate font-hindi flex items-center gap-1.5">
                    {topic.isPremium && isVipProgramEnabled() && !isAdmin && !isUserActivePremium(loadUserProfile()) && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                    <span className="truncate">{getTopicDisplayName(topic)}</span>
                  </h4>
                  <p className={`text-xs font-bold mt-0.5 tabular-nums ${qCount === 0 ?"text-amber-600 dark:text-amber-400":"text-slate-600 dark:text-slate-300"}`}>
                    {qCount === 0
                      ? subTopicsCount > 0
                        ? `${subTopicsCount} ${subTopicsCount === 1 ? "Sub-Topic" : "Sub-Topics"} · Coming Soon`
                        : "Coming Soon"
                      : subTopicsCount > 0
                      ? (<>{subTopicsCount} {subTopicsCount === 1 ? "Sub-Topic" : "Sub-Topics"} · <AnimatedCount value={qCount} /> {qCount === 1 ? "Question" : "Questions"}</>)
                      : (<><AnimatedCount value={qCount} /> {qCount === 1 ? "Question" : "Questions"}</>)}
                  </p>
                </div>
              </div>

              <ChevronRight size={18} className="text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple group-hover:translate-x-0.5 transition-ui shrink-0" />
            </motion.div>
          );
        })}
      </motion.main>

      {/* Modals */}
      {selectedTopicForModal && (
        <TopicInteractionModal
          isOpen={Boolean(selectedTopicForModal)}
          topic={selectedTopicForModal}
          activeChapter={chapter}
          isAdmin={isAdmin}
          onClose={() => {
            if (onSelectTopic) {
              onSelectTopic(null);
            } else {
              setLocalTopicForModal(null);
            }
          }}
          onStartPractice={(isTestMode?: boolean, subtopicId?: string | null) => {
            const t = selectedTopicForModal;
            if (onSelectTopic) {
              onSelectTopic(null);
            } else {
              setLocalTopicForModal(null);
            }
            if (t) handleStartTopic(t, Boolean(isTestMode), subtopicId);
          }}
        />
      )}
      {showAddTopicModal && (
        <AddTopicModal
          subjects={getCombinedSubjects(questionsStore)}
          chapters={Object.values(chaptersMap || {})}
          onClose={() => setShowAddTopicModal(false)}
          onAddTopic={(id, topic) => {
            onAddTopic(id, topic);
            setShowAddTopicModal(false);
          }}
          initialSubjectId={chapter.subjectId}
          initialChapterId={chapter.id}
        />
      )}

      {/* Share Modal */}
      <ShareModal
        isOpen={shareModalConfig.isOpen}
        onClose={() => setShareModalConfig((prev) => ({ ...prev, isOpen: false }))}
        data={shareModalConfig.data}
      />
    </div>
  );
};
