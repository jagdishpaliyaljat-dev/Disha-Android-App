import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { staggerContainer, staggerItem } from "../utils/motionPresets";
import { AnimatedCount } from "./motion/AnimatedCount";
import { NativeInFeedAdCard } from "./ads/NativeInFeedAdCard";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { useBackHandler } from "../hooks/useBackHandler";
import { SeoLandingStrip } from "./seo/SeoLandingStrip";
import {
  Chapter,
  ProgressStore,
  MCQSession,
  UserQuestionsStore,
  Subject,
  Topic,
  SubTopic,
  Question,
} from "../types";
import {
  ChevronRight,
  ArrowLeft,
  TrendingUp,
  Landmark,
  Globe,
  BookOpen,
  Cpu,
  Award,
  Shield,
  Compass,
  FileText,
  Sparkles,
  Layers,
  Play,
  HelpCircle,
  FileDown,
  Download,
  Share2,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Edit3,
  Save,
  X,
  Plus,
  Zap,
  Target,
  Clock,
  Sparkle,
  Lock,
} from "lucide-react";
import ShareModal, { ShareData } from "./ShareModal";
import { buildTopicShareData } from "../utils/shareService";
import { sortSubjectsByTargetExam, isSubjectRecommendedForExam } from "../utils/examPersonalization";
import { loadUserProfile, isUserAdmin, isProfileAuthenticated } from "../utils/userProfileStorage";
import { canAccess, consumeFeatureQuota } from "../services/payment/featureAccessService";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { showAppToast } from "../utils/adminToast";
import {
  getSubjectDisplayName,
  getSubjectSecondaryName,
  getChapterDisplayName,
  getChapterSecondaryTitle,
  getTopicDisplayName,
  getTopicSecondaryTitle,
  getSubTopicDisplayName,
  getSubTopicSecondaryTitle,
} from "../utils/curriculumUtils";

export const UNASSIGNED_SUBTOPIC_KEY = "__unassigned__";

interface TopicsTabProps {
  progressStore: ProgressStore;
  subjects: Subject[];
  chapters: Chapter[];
  questionsStore?: UserQuestionsStore;
  selectedSubjectId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
  selectedChapterId: string | null;
  onSelectChapter: (chapterId: string | null) => void;
  selectedTopicId?: string | null;
  onSelectTopic?: (topicId: string | null) => void;
  selectedSubTopicId?: string | null;
  onSelectSubTopic?: (subTopicId: string | null) => void;
  onStartSession: (session: MCQSession) => void;
  onOpenPDFExport?: (config?: {
    subjectId?: string | null;
    chapterId?: string | null;
    topicId?: string | null;
    filterType?: "all" | "wrong" | "bookmarked";
  }) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  isPremiumUser?: boolean;
  onOpenPremium?: () => void;
  onEditTopic?: (topic: Topic) => void;
  onOpenPYQVault?: () => void;
}

// Icon helper to render subject icon
const renderSubjectIcon = (iconName?: string, className = "w-6 h-6") => {
  switch (iconName) {
    case "TrendingUp":
      return <TrendingUp className={className} />;
    case "Landmark":
      return <Landmark className={className} />;
    case "Globe":
      return <Globe className={className} />;
    case "BookOpen":
      return <BookOpen className={className} />;
    case "Cpu":
      return <Cpu className={className} />;
    case "Award":
      return <Award className={className} />;
    case "Shield":
      return <Shield className={className} />;
    case "Compass":
      return <Compass className={className} />;
    case "FileText":
      return <FileText className={className} />;
    default:
      return <Sparkles className={className} />;
  }
};

export const TopicsTab: React.FC<TopicsTabProps> = ({
  progressStore,
  subjects,
  chapters,
  questionsStore,
  selectedSubjectId,
  onSelectSubject,
  selectedChapterId,
  onSelectChapter,
  selectedTopicId,
  onSelectTopic,
  selectedSubTopicId,
  onSelectSubTopic,
  onStartSession,
  onOpenPDFExport,
  onBack,
  isAdmin = false,
  isPremiumUser = false,
  onOpenPremium,
  onEditTopic,
  onOpenPYQVault,
}) => {
  const [shareData, setShareData] = React.useState<ShareData | null>(null);
  const [internalSelectedTopicId, setInternalSelectedTopicId] = React.useState<string | null>(null);
  const [internalSelectedSubTopicId, setInternalSelectedSubTopicId] = React.useState<string | null>(null);
  const [vipEnabled, setVipEnabled] = React.useState<boolean>(() => isVipProgramEnabled());

  const currentTopicId = selectedTopicId !== undefined ? selectedTopicId : internalSelectedTopicId;
  const currentSubTopicId =
    selectedSubTopicId !== undefined ? selectedSubTopicId : internalSelectedSubTopicId;

  const handleSelectSubTopic = React.useCallback(
    (subTopicId: string | null) => {
      if (onSelectSubTopic) {
        onSelectSubTopic(subTopicId);
      } else {
        setInternalSelectedSubTopicId(subTopicId);
      }
    },
    [onSelectSubTopic]
  );

  const handleSelectTopic = React.useCallback(
    (topicId: string | null) => {
      if (onSelectTopic) {
        onSelectTopic(topicId);
      } else {
        setInternalSelectedTopicId(topicId);
      }
      handleSelectSubTopic(null);
    },
    [onSelectTopic, handleSelectSubTopic]
  );

  React.useEffect(() => {
    if (selectedSubTopicId === undefined) {
      setInternalSelectedSubTopicId(null);
    }
  }, [currentTopicId, selectedSubTopicId]);

  useBackHandler(Boolean(shareData), () => setShareData(null));
  useBackHandler(Boolean(internalSelectedTopicId && selectedTopicId === undefined), () =>
    setInternalSelectedTopicId(null)
  );
  useBackHandler(Boolean(internalSelectedSubTopicId && selectedSubTopicId === undefined), () =>
    setInternalSelectedSubTopicId(null)
  );

  React.useEffect(() => {
    const sync = () => setVipEnabled(isVipProgramEnabled());
    window.addEventListener("disha_monetization_updated", sync);
    return () => window.removeEventListener("disha_monetization_updated", sync);
  }, []);

  const activeSubject = React.useMemo(() => {
    if (!selectedSubjectId) return null;
    return subjects.find((s) => s.id === selectedSubjectId) || null;
  }, [subjects, selectedSubjectId]);

  const subjectChapters = React.useMemo(() => {
    if (!selectedSubjectId) return chapters;
    const sNorm = selectedSubjectId.toLowerCase().replace(/[-_]/g, "").trim();
    const targetSubject = subjects.find(
      (s) => s.id.toLowerCase().replace(/[-_]/g, "").trim() === sNorm ||
             (s.slug && s.slug.toLowerCase().replace(/[-_]/g, "").trim() === sNorm)
    );
    const sSlugNorm = targetSubject?.slug ? targetSubject.slug.toLowerCase().replace(/[-_]/g, "").trim() : "";

    const chs = chapters.filter((c) => {
      const cSubNorm = (c.subjectId || "").toLowerCase().replace(/[-_]/g, "").trim();
      return cSubNorm === sNorm || (sSlugNorm && cSubNorm === sSlugNorm);
    });

    return [...chs].sort(
      (a, b) => (a.number || 0) - (b.number || 0) || (a.title || "").localeCompare(b.title || "")
    );
  }, [chapters, selectedSubjectId, subjects]);

  const activeChapter = React.useMemo(() => {
    if (!selectedChapterId) return null;
    return chapters.find((c) => c.id === selectedChapterId) || null;
  }, [chapters, selectedChapterId]);

  const activeTopic = React.useMemo(() => {
    if (!currentTopicId || !activeChapter) return null;
    return (activeChapter.topics || []).find((t) => t.id === currentTopicId) || null;
  }, [currentTopicId, activeChapter]);

  const activeSubTopics = React.useMemo(() => {
    if (!activeTopic || !Array.isArray(activeTopic.subTopics) || activeTopic.subTopics.length === 0) {
      return [];
    }
    return [...activeTopic.subTopics].sort(
      (a, b) => (a.number || 0) - (b.number || 0) || (a.title || "").localeCompare(b.title || "")
    );
  }, [activeTopic]);

  const activeSubTopic = React.useMemo(() => {
    if (!currentSubTopicId || currentSubTopicId === UNASSIGNED_SUBTOPIC_KEY) return null;
    return activeSubTopics.find((st) => st.id === currentSubTopicId) || null;
  }, [currentSubTopicId, activeSubTopics]);

  const isUnassignedBucketSelected = currentSubTopicId === UNASSIGNED_SUBTOPIC_KEY;

  // Single-pass O(N) memoized stats for all subjects (avoids N full store scans per render)
  const subjectStatsMap = React.useMemo(() => {
    const map = new Map<string, { chaptersCount: number; questionsCount: number; progressPct: number }>();
    const deletedSet = new Set(questionsStore?.deletedQuestionIds || []);
    const slugToId = new Map<string, string>();
    subjects.forEach((s) => {
      const idNorm = (s.id || "").toLowerCase().replace(/[-_]/g, "").trim();
      slugToId.set(idNorm, s.id);
      if (s.slug) {
        slugToId.set(s.slug.toLowerCase().replace(/[-_]/g, "").trim(), s.id);
      }
    });

    const accMap = new Map<string, { chaptersCount: number; questionsCount: number; correctCount: number }>();
    chapters.forEach((ch) => {
      const cSubNorm = (ch.subjectId || "").toLowerCase().replace(/[-_]/g, "").trim();
      const resolvedSubjectId = slugToId.get(cSubNorm) || ch.subjectId || "";
      const prev = accMap.get(resolvedSubjectId) || { chaptersCount: 0, questionsCount: 0, correctCount: 0 };
      let qCount = 0;
      let cCount = 0;
      (ch.topics || []).forEach((t) => {
        if (Array.isArray(t.questions) && t.questions.length > 0) {
          for (let i = 0; i < t.questions.length; i++) {
            const q = t.questions[i] as any;
            if (q && !deletedSet.has(q.id)) {
              qCount++;
              if (progressStore[q.id]?.status === "correct") {
                cCount++;
              }
            }
          }
        } else {
          qCount += t.questionCount || 0;
        }
      });
      if (qCount === 0) qCount = ch.questionCount || 0;
      accMap.set(resolvedSubjectId, {
        chaptersCount: prev.chaptersCount + 1,
        questionsCount: prev.questionsCount + qCount,
        correctCount: prev.correctCount + cCount,
      });
    });

    accMap.forEach((v, k) => {
      map.set(k, {
        chaptersCount: v.chaptersCount,
        questionsCount: v.questionsCount,
        progressPct: v.questionsCount > 0 ? Math.round((v.correctCount / v.questionsCount) * 100) : 0,
      });
    });
    return map;
  }, [subjects, chapters, progressStore, questionsStore?.deletedQuestionIds]);

  // ─────────────────────────────────────────────────────────────
  // LEVEL 4 & 4.5: SUB-TOPICS EXPLORER / SPECIFIC TOPIC OR SUB-TOPIC VIEW
  // ─────────────────────────────────────────────────────────────
  if (activeTopic && activeChapter) {
    if (activeSubTopics.length > 0) {
      const topicQuestions = Array.isArray(activeTopic.questions) ? activeTopic.questions : [];
      const validSubTopicIds = new Set(activeSubTopics.map((st) => st.id.toLowerCase()));
      const unassignedQuestions = topicQuestions.filter(
        (q) => q && (!q.subtopicId || !validSubTopicIds.has(String(q.subtopicId).toLowerCase()))
      );
      const subTopicAssignedSum = activeSubTopics.reduce(
        (sum, st) =>
          sum +
          (Array.isArray(st.questions) && st.questions.length > 0
            ? st.questions.length
            : st.questionCount || 0),
        0
      );
      const fallbackUnassignedCount =
        topicQuestions.length === 0 && typeof activeTopic.questionCount === "number"
          ? Math.max(0, activeTopic.questionCount - subTopicAssignedSum)
          : 0;
      const unassignedQuestionsCount =
        topicQuestions.length > 0 ? unassignedQuestions.length : fallbackUnassignedCount;

      if (activeSubTopic || (isUnassignedBucketSelected && unassignedQuestionsCount > 0)) {
        return (
          <TopicDetailView
            topic={activeTopic}
            subTopic={activeSubTopic}
            isUnassignedBucket={isUnassignedBucketSelected}
            activeChapter={activeChapter}
            activeSubject={activeSubject}
            progressStore={progressStore}
            onBack={() => {
              handleSelectSubTopic(null);
            }}
            onStartSession={onStartSession}
            isAdmin={isAdmin}
            isPremiumUser={isPremiumUser}
            vipEnabled={vipEnabled}
            onOpenPremium={onOpenPremium}
          />
        );
      }

      const isParentLocked =
        vipEnabled && Boolean(activeTopic.isPremium) && !isPremiumUser && !isAdmin;

      return (
        <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900" id="subtopics-explorer">
          <header className="bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200 dark:border-ink-600 sticky top-0 md:top-14 z-30 pt-[env(safe-area-inset-top,0px)] md:pt-0">
            <div className="px-4 lg:px-8 py-2.5 min-h-[60px] flex items-center gap-3 max-w-6xl mx-auto w-full">
              <button
                type="button"
                onClick={() => handleSelectTopic(null)}
                aria-label="Back to topics"
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <ArrowLeft className="w-4.5 h-4.5" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-disha-purple dark:text-disha-purple-light tracking-wider truncate">
                  {getSubjectDisplayName(activeSubject)} · {getChapterDisplayName(activeChapter)}
                </p>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate font-hindi">
                  {getTopicDisplayName(activeTopic)}
                </h2>
              </div>
            </div>
          </header>

          <main className="flex-1 overflow-y-auto px-4 lg:px-8 pt-4 pb-28 md:pb-8 max-w-6xl mx-auto w-full space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400">
                Sub-Topics ({activeSubTopics.length})
              </p>
              {isParentLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
                  <Lock className="w-3 h-3" />
                  Premium Topic
                </span>
              )}
            </div>

            <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5" variants={staggerContainer} initial="hidden" animate="show">
              {activeSubTopics.map((subTopic, idx) => {
                const isSubLocked =
                  vipEnabled &&
                  (Boolean(activeTopic.isPremium) || Boolean(subTopic.isPremium)) &&
                  !isPremiumUser &&
                  !isAdmin;
                return (
                  <SubTopicListItem
                    key={`${subTopic.id || "subtopic"}-${idx}`}
                    subTopic={subTopic}
                    idx={idx}
                    isLocked={isSubLocked}
                    onOpenPremium={vipEnabled ? onOpenPremium : undefined}
                    onClickSubTopic={() => handleSelectSubTopic(subTopic.id)}
                  />
                );
              })}

              {unassignedQuestionsCount > 0 && (
                <motion.div
                  variants={staggerItem}
                  whileTap={{ scale: 0.99 }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      if (isParentLocked) {
                        onOpenPremium?.();
                      } else {
                        handleSelectSubTopic(UNASSIGNED_SUBTOPIC_KEY);
                      }
                    }
                  }}
                  onClick={() => {
                    if (isParentLocked) {
                      onOpenPremium?.();
                    } else {
                      handleSelectSubTopic(UNASSIGNED_SUBTOPIC_KEY);
                    }
                  }}
                  className={`w-full bg-white dark:bg-ink-800 border rounded-[14px] p-3 sm:p-3.5 flex items-center justify-between gap-3 group select-none transition-[border-color,box-shadow] shadow-xs ${
                    isParentLocked
                      ? "border-amber-300 dark:border-amber-700/60 opacity-80 cursor-pointer"
                      : "border-slate-200 dark:border-ink-600 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/60"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-disha-purple dark:text-disha-purple-light shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-medium text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors truncate flex items-center gap-1.5">
                        {isParentLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                        <span>General / Unassigned MCQs</span>
                        {isParentLocked && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
                            Premium
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] font-medium tracking-wider text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        <AnimatedCount value={unassignedQuestionsCount} />{" "}
                        {unassignedQuestionsCount === 1 ? "Question" : "Questions"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui" />
                  </div>
                </motion.div>
              )}
            </motion.div>
          </main>
        </div>
      );
    }

    return (
      <TopicDetailView
        topic={activeTopic}
        activeChapter={activeChapter}
        activeSubject={activeSubject}
        progressStore={progressStore}
        onBack={() => {
          // Robust hierarchical back: Return to topic list (chapter view)
          handleSelectTopic(null);
        }}
        onStartSession={onStartSession}
        isAdmin={isAdmin}
        isPremiumUser={isPremiumUser}
        vipEnabled={vipEnabled}
        onOpenPremium={onOpenPremium}
      />
    );
  }

  // ─────────────────────────────────────────────────────────────
  // LEVEL 3: TOPICS OF A CHAPTER (Topic List)
  // ─────────────────────────────────────────────────────────────
  if (activeChapter) {
    return (
      <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900" id="topics-explorer">
        <header className="bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200 dark:border-ink-600 sticky top-0 md:top-14 z-30 pt-[env(safe-area-inset-top,0px)] md:pt-0">
          <div className="px-4 lg:px-8 py-2.5 min-h-[60px] flex items-center gap-3 max-w-6xl mx-auto w-full">
            <button
              type="button"
              onClick={() => {
                // Return to chapter list (subject view)
                onSelectChapter(null);
              }}
              aria-label="Back to chapters"
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-disha-purple dark:text-disha-purple-light tracking-wider truncate">
                {activeSubject?.name || "Subject"} · Chapter {activeChapter.number || 1}
              </p>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate font-hindi">
                {getChapterDisplayName(activeChapter)}
              </h2>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 lg:px-8 pt-4 pb-28 md:pb-8 max-w-6xl mx-auto w-full">
          <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5" variants={staggerContainer} initial="hidden" animate="show">
            {[...(activeChapter.topics || [])]
              .sort((a, b) => (a.number || 0) - (b.number || 0) || (a.title || "").localeCompare(b.title || ""))
              .map((topic, idx) => (
                <TopicListItem
                  key={`${topic.id || 'topic'}-${idx}`}
                  topic={topic}
                  idx={idx}
                  isLocked={vipEnabled && Boolean(topic.isPremium) && !isPremiumUser && !isAdmin}
                  onOpenPremium={vipEnabled ? onOpenPremium : undefined}
                  onClickTopic={() => handleSelectTopic(topic.id)}
                />
              ))}
          </motion.div>
        </main>

        {shareData && (
          <ShareModal
            isOpen={!!shareData}
            onClose={() => setShareData(null)}
            data={shareData}
          />
        )}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // LEVEL 2: CHAPTERS OF A SUBJECT
  // ─────────────────────────────────────────────────────────────
  if (activeSubject) {
    return (
      <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900" id="subject-chapters">
        <header className="bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200 dark:border-ink-600 sticky top-0 md:top-14 z-30 pt-[env(safe-area-inset-top,0px)] md:pt-0">
          <div className="px-4 lg:px-8 py-2.5 min-h-[60px] flex items-center gap-3 max-w-6xl mx-auto w-full">
            <button
              type="button"
              onClick={() => {
                // Return to subject list (all subjects)
                onSelectSubject(null);
              }}
              aria-label="Back to subjects"
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-disha-purple dark:text-disha-purple-light tracking-wider truncate">
                Disha PYQ Syllabus
              </p>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate font-hindi">
                {getSubjectDisplayName(activeSubject)}
              </h2>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-4 lg:px-8 pt-4 pb-28 md:pb-8 max-w-6xl mx-auto w-full">
          <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5" variants={staggerContainer} initial="hidden" animate="show">
            {subjectChapters.map((chapter, idx) => {
              const chNum = idx + 1;
              const chQuestionCount =
                (chapter.topics || []).reduce(
                  (sum, t) =>
                    sum +
                    (t.questions && t.questions.length > 0
                      ? t.questions.length
                      : t.questionCount || 0),
                  0
                ) ||
                chapter.questionCount ||
                0;

              return (
                <React.Fragment key={`${chapter.id || 'ch'}-${idx}`}>
                  <motion.button
                    type="button"
                    variants={staggerItem}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => {
                      if (vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin) {
                        onOpenPremium?.();
                        return;
                      }
                      onSelectChapter(chapter.id);
                    }}
                    className={`w-full min-h-[64px] bg-white dark:bg-ink-800 border rounded-[14px] p-3.5 flex items-center gap-3.5 group transition-[border-color,box-shadow] text-left shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                      vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin
                        ? "border-amber-300 dark:border-amber-700/60 opacity-80 cursor-pointer"
                        : "border-slate-200 dark:border-ink-600 cursor-pointer hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0 font-mono tabular-nums">
                      {chNum}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-medium text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors font-hindi truncate flex items-center gap-1.5">
                        {vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                        {getChapterDisplayName(chapter)}
                        {vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
                            Premium
                          </span>
                        )}
                        {chQuestionCount === 0 && !(vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin) && <ComingSoonChip />}
                      </h4>
                      <p className={`text-[11px] font-medium tracking-wider mt-0.5 tabular-nums ${chQuestionCount === 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
                        {chQuestionCount === 0
                          ? (chapter.topics || []).length > 0
                            ? `${(chapter.topics || []).length} Topics · Coming Soon`
                            : "Coming Soon"
                          : (<>{(chapter.topics || []).length} Topics · <AnimatedCount value={chQuestionCount} /> {chQuestionCount === 1 ? "Question" : "Questions"}</>)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui shrink-0" />
                  </motion.button>
                  {(idx + 1) % 6 === 0 && vipEnabled && (
                    <div className="col-span-full">
                      <NativeInFeedAdCard />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </motion.div>
        </main>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // LEVEL 1: ALL SUBJECTS
  // ─────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900" id="all-subjects">
      <header className="bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200 dark:border-ink-600 sticky top-0 md:top-14 z-30 select-none shadow-xs pt-[env(safe-area-inset-top,0px)] md:pt-0">
        <div className="max-w-6xl mx-auto w-full px-3.5 sm:px-4 lg:px-8 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                // Priority: clear state/navigate tab via prop
                if (typeof onBack === "function") {
                  onBack();
                } else if (typeof window !== "undefined" && window.history.length > 1) {
                  window.history.back();
                }
              }}
              className="md:hidden w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Back"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="flex-1 text-center md:text-left min-w-0 px-2 md:px-0">
              <h1 className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-none truncate">
                Curriculum &amp; Subjects
              </h1>
              <p className="text-[11px] font-semibold text-disha-purple dark:text-disha-purple-light mt-1 truncate">
                Subject &amp; Chapter-wise Practice
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPDFExport?.()}
              className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 border border-disha-purple/20 dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light flex items-center justify-center active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Download PDF"
              aria-label="Export PDF"
            >
              <FileDown className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 lg:px-8 pt-5 pb-28 md:pb-8 max-w-6xl mx-auto w-full">
        {/* Topic landing intro for /topics/:slug (web only, null otherwise) */}
        <SeoLandingStrip className="mb-3" />
        <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3" variants={staggerContainer} initial="hidden" animate="show">
          {onOpenPYQVault && (
            <motion.button
              type="button"
              variants={staggerItem}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                triggerHaptic("light");
                playClickSound();
                onOpenPYQVault();
              }}
              className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light rounded-[20px] py-3 px-4 flex items-center justify-between gap-3 group transition-ui shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="text-left min-w-0">
                  <h4 className="text-[14.5px] font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors leading-snug">
                    PYQ (Exam Wise)
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium tracking-wider truncate mt-0.5">
                    Official Papers
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4.5 h-4.5 text-slate-400 group-hover:text-disha-purple group-hover:translate-x-0.5 transition-ui shrink-0" />
            </motion.button>
          )}
          {(() => {
            const activeUser = loadUserProfile();
            const isAuthenticated = isProfileAuthenticated(activeUser);
            const targetExam = isAuthenticated ? activeUser?.targetExam : undefined;
            const matchingSubjects = subjects
              .filter(Boolean)
              .sort((a, b) => (a.order || 0) - (b.order || 0) || (a.name || "").localeCompare(b.name || ""));

            const filteredSubjects = sortSubjectsByTargetExam(matchingSubjects, targetExam);

            if (filteredSubjects.length === 0) {
              return (
                <div className="md:col-span-2 py-12 px-4 text-center space-y-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto shadow-xs">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                      No Subjects Available
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                      No subjects available currently. Add subjects from Admin panel.
                    </p>
                  </div>
                </div>
              );
            }

            return filteredSubjects.map((subject, idx) => {
              const stats = subjectStatsMap.get(subject.id) || { chaptersCount: 0, questionsCount: 0, progressPct: 0 };
              return (
                <React.Fragment key={`${subject.id || 'sub'}-${idx}`}>
                  <motion.button
                    type="button"
                    variants={staggerItem}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin) {
                        onOpenPremium?.();
                        return;
                      }
                      onSelectSubject(subject.id);
                    }}
                    className={`bg-white dark:bg-ink-800 border rounded-[20px] py-3.5 px-4 flex items-center justify-between gap-3 sm:gap-4 group transition-[border-color,box-shadow] shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                      vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin
                        ? "border-amber-300 dark:border-amber-700/60 opacity-80 cursor-pointer"
                        : "border-slate-200 dark:border-ink-600 cursor-pointer hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60"
                    }`}
                  >
                    <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-disha-purple dark:text-disha-purple-light font-mono font-semibold text-xs sm:text-sm shrink-0 tabular-nums">
                        {idx + 1}
                      </div>
                      <div className="text-left min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-[14.5px] sm:text-base font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors leading-snug flex items-center gap-1.5">
                            {vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin && <Lock className="w-4 h-4 text-amber-500 shrink-0" />}
                            {getSubjectDisplayName(subject)}
                            {vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin && (
                              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
                                Premium
                              </span>
                            )}
                            
                          </h4>
                          {isAuthenticated && isSubjectRecommendedForExam(subject.name || subject.hindiName || '', targetExam) && (
                            <span className="shrink-0 px-2 py-0.5 rounded-md bg-disha-purple/10 text-disha-purple dark:bg-disha-purple-light/20 dark:text-disha-purple-light text-xs font-semibold tracking-wider">
                              Target
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-medium mt-0.5 tabular-nums text-slate-500 dark:text-slate-400">
                          {stats.questionsCount > 0 ? (<><AnimatedCount value={stats.questionsCount} /> {stats.questionsCount === 1 ? "Question" : "Questions"}</>) : `${stats.chaptersCount} ${stats.chaptersCount === 1 ? "Chapter" : "Chapters"}`}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui shrink-0" />
                  </motion.button>
                </React.Fragment>
              );
            });
          })()}
        </motion.div>
      </main>
    </div>
  );
};

function ComingSoonChip() {
  return (
    <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
      Coming Soon
    </span>
  );
}

interface TopicListItemProps {
  topic: Topic;
  idx: number;
  onClickTopic: () => void;
  isLocked?: boolean;
  onOpenPremium?: () => void;
}

function TopicListItem({
  topic,
  idx,
  onClickTopic,
  isLocked = false,
  onOpenPremium,
}: TopicListItemProps) {
  const topicNum = idx + 1;
  const subTopicsCount = Array.isArray(topic.subTopics) ? topic.subTopics.length : 0;
  const qCount =
    topic.questions && topic.questions.length > 0
      ? topic.questions.length
      : topic.questionCount || 0;

  return (
    <motion.div
      key={`${topic.id || 'topic'}-${idx}`}
      variants={staggerItem}
      whileTap={{ scale: 0.99 }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (isLocked) {
            onOpenPremium?.();
          } else {
            onClickTopic();
          }
        }
      }}
      onClick={isLocked ? (onOpenPremium || (() => {})) : onClickTopic}
      className={`w-full bg-white dark:bg-ink-800 border rounded-[14px] p-3 sm:p-3.5 flex items-center justify-between gap-3 group select-none transition-[border-color,box-shadow] shadow-xs ${
        isLocked
          ? "border-amber-300 dark:border-amber-700/60 opacity-80 cursor-pointer"
          : "border-slate-200 dark:border-ink-600 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/60"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0 font-mono tabular-nums">
          {topicNum}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-medium text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors font-hindi truncate flex items-center gap-1.5">
            {isLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
            {getTopicDisplayName(topic)}
            {isLocked && (
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
                Premium
              </span>
            )}
          </h4>
          <p className={`text-[11px] font-medium tracking-wider mt-0.5 tabular-nums ${qCount === 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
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

      <div className="flex items-center gap-1.5 shrink-0">
        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple group-hover:translate-x-0.5 transition-ui" />
      </div>
    </motion.div>
  );
}

interface SubTopicListItemProps {
  subTopic: SubTopic;
  idx: number;
  onClickSubTopic: () => void;
  isLocked?: boolean;
  onOpenPremium?: () => void;
}

function SubTopicListItem({
  subTopic,
  idx,
  onClickSubTopic,
  isLocked = false,
  onOpenPremium,
}: SubTopicListItemProps) {
  const subNum = subTopic.number || idx + 1;
  const qCount =
    Array.isArray(subTopic.questions) && subTopic.questions.length > 0
      ? subTopic.questions.length
      : subTopic.questionCount || 0;
  const secondary = getSubTopicSecondaryTitle(subTopic);

  return (
    <motion.div
      variants={staggerItem}
      whileTap={{ scale: 0.99 }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (isLocked) {
            onOpenPremium?.();
          } else {
            onClickSubTopic();
          }
        }
      }}
      onClick={isLocked ? (onOpenPremium || (() => {})) : onClickSubTopic}
      className={`w-full bg-white dark:bg-ink-800 border rounded-[14px] p-3 sm:p-3.5 flex items-center justify-between gap-3 group select-none transition-[border-color,box-shadow] shadow-xs ${
        isLocked
          ? "border-amber-300 dark:border-amber-700/60 opacity-80 cursor-pointer"
          : "border-slate-200 dark:border-ink-600 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/60"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0 font-mono tabular-nums">
          {subNum}
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-medium text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors font-hindi truncate flex items-center gap-1.5">
            {isLocked && <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
            <span className="truncate">{getSubTopicDisplayName(subTopic)}</span>
            {isLocked && (
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-semibold tracking-wider">
                Premium
              </span>
            )}
          </h4>
          {secondary && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-hindi">
              {secondary}
            </p>
          )}
          <p className={`text-[11px] font-medium tracking-wider mt-0.5 tabular-nums ${qCount === 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
            {qCount === 0 ? "Coming Soon" : (<><AnimatedCount value={qCount} /> {qCount === 1 ? "Question" : "Questions"}</>)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui" />
      </div>
    </motion.div>
  );
}

interface TopicDetailViewProps {
  topic: Topic;
  subTopic?: SubTopic | null;
  isUnassignedBucket?: boolean;
  activeChapter: Chapter;
  activeSubject: Subject | null;
  progressStore?: ProgressStore;
  onBack: () => void;
  onStartSession: (session: MCQSession) => void;
  isAdmin?: boolean;
  isPremiumUser?: boolean;
  vipEnabled?: boolean;
  onOpenPremium?: () => void;
}

function TopicDetailView({
  topic,
  subTopic = null,
  isUnassignedBucket = false,
  activeChapter,
  activeSubject,
  progressStore,
  onBack,
  onStartSession,
  isAdmin: isAdminProp = false,
  isPremiumUser: isPremiumUserProp = false,
  vipEnabled: vipEnabledProp,
  onOpenPremium,
}: TopicDetailViewProps) {
  const [fetchingMode, setFetchingMode] = React.useState<"practice" | "test" | null>(null);
  const isFetching = fetchingMode !== null;

  const isCompleteQ = (q: any): q is Question =>
    Boolean(q && (q.text || (q as any).question) && Array.isArray(q.options) && q.options.length >= 2);

  const activeSubTopicIdsSet = React.useMemo(
    () => new Set((topic.subTopics || []).map((st) => st.id.toLowerCase())),
    [topic.subTopics]
  );

  const filterQuestionsForScope = React.useCallback(
    (qs: Question[]): Question[] => {
      const complete = (qs || []).filter(isCompleteQ);
      if (subTopic) {
        const targetId = subTopic.id.toLowerCase();
        return complete.filter((q) => q.subtopicId && q.subtopicId.toLowerCase() === targetId);
      }
      if (isUnassignedBucket) {
        return complete.filter(
          (q) => !q.subtopicId || !activeSubTopicIdsSet.has(String(q.subtopicId).toLowerCase())
        );
      }
      return complete;
    },
    [subTopic, isUnassignedBucket, activeSubTopicIdsSet]
  );

  const displayTitle = subTopic
    ? getSubTopicDisplayName(subTopic)
    : isUnassignedBucket
    ? "General / Unassigned MCQs"
    : getTopicDisplayName(topic);
  const displaySecondary = subTopic
    ? getSubTopicSecondaryTitle(subTopic)
    : isUnassignedBucket
    ? getTopicDisplayName(topic)
    : getTopicSecondaryTitle(topic);
  const offlineBundleKey = subTopic ? subTopic.id : topic.id;

  const handleStartTopicMCQ = async (isTestMode: boolean = false) => {
    if (isFetching) return;

    const userProfile = loadUserProfile();
    const adminBypass = isAdminProp || isUserAdmin(userProfile);
    const effectivePremiumUser = isPremiumUserProp || Boolean(userProfile?.isPremium);
    const effectiveVipEnabled = vipEnabledProp ?? isVipProgramEnabled();
    const isEntityPremiumLocked =
      effectiveVipEnabled &&
      (Boolean(topic.isPremium) || Boolean(subTopic?.isPremium)) &&
      !effectivePremiumUser &&
      !adminBypass;

    if (isEntityPremiumLocked) {
      triggerHaptic("warning");
      if (onOpenPremium) {
        onOpenPremium();
      } else {
        window.dispatchEvent(
          new CustomEvent("disha_open_premium_modal", {
            detail: {
              trigger: isTestMode ? "topic_tests" : "mcq_practice",
              message: "Upgrade to VIP Pass to unlock Premium Topics and Sub-Topics.",
            },
          })
        );
      }
      return;
    }

    const featureKey = isTestMode ? "topic_tests" : "mcq_practice";
    const access = canAccess(featureKey, userProfile);
    if (!access.allowed && !adminBypass) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: {
            trigger: featureKey,
            message: access.message || "This feature is limited or unavailable on the free plan. Upgrade to VIP Pass.",
          },
        })
      );
      return;
    }

    setFetchingMode(isTestMode ? "test" : "practice");
    triggerHaptic("medium");
    playClickSound();

    try {
      let validQuestions: Question[] = [];

      if (subTopic) {
        if (Array.isArray(subTopic.questions) && subTopic.questions.length > 0) {
          validQuestions = subTopic.questions.filter(isCompleteQ);
        }

        if (validQuestions.length === 0 && Array.isArray(topic.questions) && topic.questions.length > 0) {
          validQuestions = filterQuestionsForScope(topic.questions);
        }

        if (validQuestions.length === 0) {
          const { loadUserQuestionsStore } = await import("../utils/questionsStorage");
          const store = loadUserQuestionsStore();
          const allStoreQs = [...(store.customQuestions || []), ...(store.cloudCacheQuestions || [])];
          const matchingSub = filterQuestionsForScope(allStoreQs);
          if (matchingSub.length > 0) {
            validQuestions = matchingSub;
          }
        }

        if (validQuestions.length === 0) {
          const { getLocalMCQsBySubTopic } = await import("../utils/localDatabaseEngine");
          const localSubQs = await getLocalMCQsBySubTopic(subTopic.id);
          if (localSubQs && localSubQs.length > 0) {
            validQuestions = localSubQs.filter(isCompleteQ);
          }
        }

        if (validQuestions.length === 0) {
          const { fetchSubTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
          const onDemandSubQs = await fetchSubTopicQuestionsOnDemand(subTopic.id);
          if (onDemandSubQs && onDemandSubQs.length > 0) {
            validQuestions = onDemandSubQs.filter(isCompleteQ);
          }
        }

        if (validQuestions.length === 0) {
          try {
            const [{ fetchR2QuestionsBySubTopic }, { normalizeR2QuestionRow }] = await Promise.all([
              import("../utils/r2CurriculumLoader"),
              import("../utils/questionsStorage"),
            ]);
            const r2SubQs = await fetchR2QuestionsBySubTopic(subTopic.id);
            if (r2SubQs && r2SubQs.length > 0) {
              validQuestions = r2SubQs.map(normalizeR2QuestionRow).filter(isCompleteQ);
            }
          } catch (r2Err) {
            console.warn("[TopicsTab] R2 sub-topic fetch notice:", r2Err);
          }
        }
      } else {
        if (Array.isArray(topic.questions) && topic.questions.length > 0) {
          validQuestions = filterQuestionsForScope(topic.questions);
        }

        if (validQuestions.length === 0) {
          const { loadUserQuestionsStore } = await import("../utils/questionsStorage");
          const store = loadUserQuestionsStore();
          const allStoreQs = [...(store.customQuestions || []), ...(store.cloudCacheQuestions || [])];
          const matchingTopic = filterQuestionsForScope(
            allStoreQs.filter((q) => q.topicId === topic.id || (q as any).topic === topic.id)
          );
          if (matchingTopic.length > 0) {
            validQuestions = matchingTopic;
          }
        }

        if (validQuestions.length === 0) {
          const { getLocalMCQsByTopic } = await import("../utils/localDatabaseEngine");
          const localQs = await getLocalMCQsByTopic(topic.id);
          if (localQs && localQs.length > 0) {
            validQuestions = filterQuestionsForScope(localQs);
          }
        }

        if (validQuestions.length === 0) {
          const { fetchTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
          const onDemandQs = await fetchTopicQuestionsOnDemand(topic.id);
          if (onDemandQs && onDemandQs.length > 0) {
            validQuestions = filterQuestionsForScope(onDemandQs);
          }
        }

        if (validQuestions.length === 0) {
          try {
            const [{ fetchR2TopicQuestions }, { normalizeR2QuestionRow }] = await Promise.all([
              import("../utils/r2CurriculumLoader"),
              import("../utils/questionsStorage"),
            ]);
            const r2Qs = await fetchR2TopicQuestions(topic.id);
            if (r2Qs && r2Qs.length > 0) {
              validQuestions = filterQuestionsForScope(r2Qs.map(normalizeR2QuestionRow));
            }
          } catch (r2Err) {
            console.warn("[TopicsTab] R2 topic fetch notice:", r2Err);
          }
        }
      }

      if (validQuestions.length === 0) {
        showAppToast(
          subTopic
            ? "No questions available for this sub-topic yet."
            : "No questions available for this topic yet.",
          "info",
          subTopic ? "Sub-Topic Empty" : "Topic Empty"
        );
        return;
      }

      const extraQs = validQuestions.map((q, qIdx) => ({
        ...q,
        id: q.id || `topic_${topic.id}_q_${qIdx}`,
        topicId: topic.id,
        chapterId: activeChapter.id,
        ...(subTopic ? { subtopicId: subTopic.id } : {}),
      }));
      const questionIds = extraQs.map((q) => q.id);

      if (!adminBypass) {
        const quotaAmt = isTestMode ? 1 : Math.min(extraQs.length, 50);
        await consumeFeatureQuota(
          isTestMode ? "topic_tests" : "mcq_practice",
          quotaAmt,
          userProfile,
          `${subTopic ? subTopic.id : topic.id}_${isTestMode ? "test" : "mcq"}_${new Date().toISOString().slice(0, 16)}`
        ).catch(() => {});
      }

      onStartSession({
        title: subTopic
          ? getSubTopicDisplayName(subTopic)
          : isUnassignedBucket
          ? "General / Unassigned MCQs"
          : topic.title || topic.hindiTitle || (isTestMode ? "Topic Live Test" : "Topic Practice"),
        subtitle: subTopic || isUnassignedBucket
          ? `${getTopicDisplayName(topic)} • ${isTestMode ? "Real Test Mode (1/3 Negative)" : "Sub-Topic Practice"}`
          : isTestMode
          ? `${activeChapter.title || "Chapter"} • Real Test Mode (1/3 Negative)`
          : `${activeChapter.title || "Chapter"} • Topic Practice`,
        questionIds: questionIds,
        extraQuestions: extraQs,
        source: "topic",
        topicId: topic.id,
        ...(subTopic ? { subtopicId: subTopic.id } : {}),
        chapterId: activeChapter.id,
        isTestMode: isTestMode,
        negativeMarking: isTestMode ? 0.33 : 0,
        marksPerQuestion: 1,
        timeLimitMinutes: isTestMode ? Math.max(5, Math.ceil(extraQs.length * 0.8)) : undefined,
      });
    } catch (e) {
      console.error("Failed to start topic MCQ session:", e);
    } finally {
      setFetchingMode(null);
    }
  };

  const scopedLocalQuestions = React.useMemo(() => {
    if (subTopic) {
      if (Array.isArray(subTopic.questions) && subTopic.questions.length > 0) {
        return subTopic.questions;
      }
      return filterQuestionsForScope(Array.isArray(topic.questions) ? topic.questions : []);
    }
    return filterQuestionsForScope(Array.isArray(topic.questions) ? topic.questions : []);
  }, [subTopic, topic.questions, filterQuestionsForScope]);

  const initialCount = subTopic
    ? scopedLocalQuestions.length > 0
      ? scopedLocalQuestions.length
      : subTopic.questionCount || 0
    : isUnassignedBucket
    ? scopedLocalQuestions.length
    : topic.questions && topic.questions.length > 0
    ? topic.questions.length
    : topic.questionCount || 0;
  const [topicCount, setTopicCount] = React.useState<number>(initialCount);

  React.useEffect(() => {
    let isMounted = true;
    if (subTopic) {
      if (scopedLocalQuestions.length > 0) {
        setTopicCount(scopedLocalQuestions.length);
        return () => { isMounted = false; };
      }
      if (subTopic.questionCount && subTopic.questionCount > 0) {
        setTopicCount(subTopic.questionCount);
      }
      import("../utils/localDatabaseEngine").then(({ getLocalMCQsBySubTopic }) => {
        getLocalMCQsBySubTopic(subTopic.id).then((qs) => {
          if (isMounted && qs && qs.length > 0) {
            setTopicCount(qs.length);
          } else {
            import("../utils/questionsStorage").then(({ fetchSubTopicQuestionsOnDemand }) => {
              fetchSubTopicQuestionsOnDemand(subTopic.id).then((onDemand) => {
                if (isMounted && onDemand && onDemand.length > 0) {
                  setTopicCount(onDemand.length);
                }
              }).catch(() => {});
            }).catch(() => {});
          }
        }).catch(() => {});
      });
      return () => { isMounted = false; };
    }

    if (scopedLocalQuestions.length === 0) {
      if (!isUnassignedBucket && topic.questionCount && topic.questionCount > 0) {
        setTopicCount(topic.questionCount);
      }
      import("../utils/localDatabaseEngine").then(({ getLocalMCQsByTopic }) => {
        getLocalMCQsByTopic(topic.id).then((qs) => {
          const filtered = filterQuestionsForScope(qs || []);
          if (isMounted && filtered.length > 0) {
            setTopicCount(filtered.length);
          } else {
            import("../utils/questionsStorage").then(({ fetchTopicQuestionsOnDemand }) => {
              fetchTopicQuestionsOnDemand(topic.id).then((onDemand) => {
                const filteredOnDemand = filterQuestionsForScope(onDemand || []);
                if (isMounted && filteredOnDemand.length > 0) {
                  setTopicCount(filteredOnDemand.length);
                }
              }).catch(() => {});
            }).catch(() => {});
          }
        }).catch(() => {});
      });
    } else {
      setTopicCount(scopedLocalQuestions.length);
    }
    return () => { isMounted = false; };
  }, [
    topic.id,
    topic.questionCount,
    subTopic,
    isUnassignedBucket,
    scopedLocalQuestions.length,
    filterQuestionsForScope,
  ]);

  const questionCount = topicCount;
  const estimatedMinutes = questionCount > 0 ? Math.max(5, Math.ceil(questionCount * 0.8)) : 10;

  const topicStats = React.useMemo(() => {
    const qs = scopedLocalQuestions;
    if (!progressStore || qs.length === 0) {
      return { attempted: 0, correct: 0, accuracyPct: 0, masteryPct: 0 };
    }
    let attempted = 0;
    let correct = 0;
    for (const q of qs) {
      const entry = progressStore[q.id];
      if (entry && entry.status && entry.status !== "unattempted") {
        attempted += 1;
        if (entry.status === "correct" || entry.status === "mastered") correct += 1;
      }
    }
    return {
      attempted,
      correct,
      accuracyPct: attempted > 0 ? Math.round((correct / attempted) * 100) : 0,
      masteryPct: qs.length > 0 ? Math.round((correct / qs.length) * 100) : 0,
    };
  }, [progressStore, scopedLocalQuestions]);

  // Audit P2: memoize — loadUserProfile() re-parses localStorage on every
  // render of this view. TopicDetailView mounts fresh per topic open, so a
  // mount-time snapshot stays correct.
  const userProfile = React.useMemo(() => loadUserProfile(), []);
  const adminBypass = isAdminProp || isUserAdmin(userProfile);
  const effectivePremiumUser = isPremiumUserProp || Boolean(userProfile?.isPremium);
  const effectiveVipEnabled = vipEnabledProp ?? isVipProgramEnabled();
  const isEntityPremiumLocked =
    effectiveVipEnabled &&
    (Boolean(topic.isPremium) || Boolean(subTopic?.isPremium)) &&
    !effectivePremiumUser &&
    !adminBypass;
  const practiceAccess = canAccess("mcq_practice", userProfile);
  const testAccess = canAccess("topic_tests", userProfile);
  const isPracticeLocked = isEntityPremiumLocked || (!practiceAccess.allowed && !adminBypass);
  const isTestLocked = isEntityPremiumLocked || (!testAccess.allowed && !adminBypass);

  const [isDownloaded, setIsDownloaded] = React.useState(false);
  const [isDownloading, setIsDownloading] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    import("../utils/indexedDbCache").then(({ getCachedQuestionBundle }) => {
      getCachedQuestionBundle(offlineBundleKey).then((cached) => {
        if (active && cached && cached.length > 0) {
          setIsDownloaded(true);
        }
      }).catch(() => {});
    });
    return () => { active = false; };
  }, [offlineBundleKey]);

  const handleOfflineDownload = async () => {
    setIsDownloading(true);
    try {
      const { fetchTopicQuestionsOnDemand, fetchSubTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
      const { saveCachedQuestionBundle } = await import("../utils/indexedDbCache");
      const qs = subTopic
        ? await fetchSubTopicQuestionsOnDemand(subTopic.id)
        : filterQuestionsForScope(await fetchTopicQuestionsOnDemand(topic.id));
      if (qs && qs.length > 0) {
        await saveCachedQuestionBundle(offlineBundleKey, qs);
        setIsDownloaded(true);
      }
    } catch (err) {
      console.warn("Offline download failed:", err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-[#0F0A1E]" id="topic-detail-view">
      {/* Institutional Academic Header */}
      <header className="bg-white/95 dark:bg-ink-900/95 backdrop-blur-xl border-b border-slate-200 dark:border-ink-600 sticky top-0 md:top-14 z-30 pt-[env(safe-area-inset-top,0px)] md:pt-0">
        <div className="px-4 lg:px-8 py-2.5 min-h-[60px] flex items-center justify-between gap-3 max-w-6xl mx-auto w-full">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              className="w-11 h-11 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-ink-800 dark:hover:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-700 dark:text-slate-100 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Go Back"
              aria-label="Go Back"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-disha-purple dark:text-disha-purple-light min-w-0">
                <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light shrink-0" />
                <span className="truncate">{getSubjectDisplayName(activeSubject)}</span>
                <span className="text-slate-300 dark:text-slate-600 shrink-0">/</span>
                <span className="truncate text-slate-500 dark:text-slate-400">{getChapterDisplayName(activeChapter)}</span>
                {(subTopic || isUnassignedBucket) && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600 shrink-0 hidden sm:inline">/</span>
                    <span className="truncate text-slate-500 dark:text-slate-400 hidden sm:inline">{getTopicDisplayName(topic)}</span>
                  </>
                )}
              </div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate font-hindi">
                {displayTitle}
              </h2>
            </div>
          </div>

          {/* Compact Offline Sync Action in Header */}
          <button
            type="button"
            data-testid="offline-download-btn"
            onClick={handleOfflineDownload}
            disabled={isDownloading || isDownloaded}
            className={`offlineDownload shrink-0 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-ui active:scale-95 border ${
              isDownloaded
                ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60"
                : "bg-disha-purple/10 hover:bg-disha-purple/15 dark:bg-disha-purple/20 dark:hover:bg-disha-purple/30 text-disha-purple-deep dark:text-disha-purple-light border-disha-purple/25 cursor-pointer"
            }`}
          >
            {isDownloaded ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Offline Ready</span>
              </>
            ) : isDownloading ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-disha-purple border-t-transparent rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Save Offline</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Institutional Exam Module Canvas */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:px-8 space-y-4 max-w-6xl mx-auto w-full pb-36 md:pb-16">
        {/* 1. INSTITUTIONAL COURSE / TEST SERIES HEADER CARD */}
        <section className="rounded-[20px] overflow-hidden bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-sm">
          {/* Top Institutional Header */}
          <div className="relative p-3.5 sm:p-4 bg-slate-900 dark:bg-ink-900 border-b border-slate-800 dark:border-ink-600 text-white">
            <div className="absolute top-0 right-0 w-44 h-44 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/3 blur-2xl pointer-events-none" />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold tracking-wider bg-white/15 border border-white/20 text-white">
                <Sparkle className="w-3 h-3 text-amber-300 fill-amber-300" />
                RPSC &amp; RSMSSB Test Series
              </span>
            </div>

            <div className="relative z-10">
              <h1 className="text-lg sm:text-xl font-semibold text-white leading-snug tracking-tight font-hindi break-words">
                {displayTitle}
              </h1>
              {displaySecondary && (
                <p className="text-xs sm:text-sm text-purple-100/95 mt-0.5 font-hindi break-words">
                  {displaySecondary}
                </p>
              )}
              <p className="text-xs text-purple-100/80 mt-1 break-words">
                {getSubjectDisplayName(activeSubject)} · {getChapterDisplayName(activeChapter)}
                {(subTopic || isUnassignedBucket) ? ` · ${getTopicDisplayName(topic)}` : ""}
              </p>
            </div>
          </div>

          {/* Structured 3-Column Academic Metadata Strip (Zero Truncation) */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-ink-600 bg-slate-50/80 dark:bg-ink-900/70 border-t border-slate-200 dark:border-ink-600">
            <div className="p-2.5 sm:p-3 text-center min-w-0">
              <div className="flex items-center justify-center gap-1 text-[11px] font-medium tracking-wider text-slate-500 dark:text-slate-400">
                <HelpCircle className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                <span className="truncate">Questions</span>
              </div>
              <p className={`text-sm sm:text-base font-semibold mt-0.5 tabular-nums ${questionCount === 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                {questionCount === 0 ? "Coming Soon" : `${questionCount} MCQs`}
              </p>
            </div>

            <div className="p-2.5 sm:p-3 text-center min-w-0">
              <div className="flex items-center justify-center gap-1 text-[11px] font-medium tracking-wider text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">Live Time</span>
              </div>
              <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {estimatedMinutes} Mins
              </p>
            </div>

            <div className="p-2.5 sm:p-3 text-center min-w-0">
              <div className="flex items-center justify-center gap-1 text-[11px] font-medium tracking-wider text-slate-500 dark:text-slate-400">
                <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">Marking</span>
              </div>
              <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                +1 / -⅓
              </p>
            </div>
          </div>
        </section>

        {questionCount === 0 && (
          <section className="rounded-[20px] border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/20 p-4 shadow-xs flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-300/50 dark:border-amber-700/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white font-hindi">
                इस टॉपिक के सवाल जल्द आ रहे हैं
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                हम लगातार नए सवाल जोड़ रहे हैं। तब तक दूसरे टॉपिक्स से अभ्यास जारी रखें — आपके बाकी टॉपिक्स में ढेर सारे सवाल उपलब्ध हैं।
              </p>
            </div>
          </section>
        )}

        {/* 2. STUDENT READINESS & PROGRESS STRIP (Real Stored Progress) */}
        {topicStats.attempted > 0 && (
          <section className="rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
                <span className="text-xs font-semibold tracking-wider text-slate-700 dark:text-slate-200">
                  {subTopic ? "Your Sub-Topic Readiness" : "Your Topic Readiness"}
                </span>
              </div>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                {topicStats.accuracyPct}% Accuracy
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-ink-900 overflow-hidden">
              <div
                className="h-full rounded-full bg-disha-purple transition-ui duration-500"
                style={{ width: `${Math.min(100, topicStats.masteryPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-medium tabular-nums">
              <span>Attempted: {topicStats.attempted} / {questionCount}</span>
              <span>Mastered: {topicStats.correct}</span>
            </div>
          </section>
        )}

        {/* 3. INSTITUTIONAL DIRECT-ACTION ASSESSMENT BUTTONS (Compact Textbook Style) */}
        <section
          aria-label="Direct Start Actions"
          className="rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-3.5 shadow-xs space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-ink-600">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/20 border border-disha-purple/20 flex items-center justify-center text-disha-purple dark:text-disha-purple-light shrink-0">
                <Target className="w-3.5 h-3.5" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                  Assessment Mode
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  RPSC / RSMSSB 5-Option OMR Standard
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium tracking-wider bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50 shrink-0">
              OMR 5th Option
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
            {/* Direct Action 1: Practice Mode (Compact Academic Textbook Card) */}
            <button
              type="button"
              data-testid="topic-practice-mode-btn"
              onClick={() => handleStartTopicMCQ(false)}
              disabled={isFetching}
              className="group w-full min-h-[76px] text-left p-3 sm:p-3.5 rounded-xl bg-slate-50/70 dark:bg-ink-900 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 border border-slate-200 dark:border-ink-600 border-l-4 border-l-emerald-600 dark:border-l-emerald-500 shadow-2xs hover:shadow-sm active:scale-[0.99] flex items-center justify-between gap-2.5 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                  {fetchingMode === "practice" ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <BookOpen className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight truncate">
                      Practice Mode
                    </span>
                    {isPracticeLocked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-snug line-clamp-2 sm:truncate">
                    No Negative · Instant Explanation
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 group-hover:bg-emerald-700 text-white text-[11px] font-medium shadow-2xs transition-colors shrink-0">
                <span>{fetchingMode === "practice" ? "..." : "Start"}</span>
                <ChevronRight className="w-3 h-3" />
              </span>
            </button>

            {/* Direct Action 2: Live Test Mode (Compact Academic Textbook Card) */}
            <button
              type="button"
              data-testid="topic-test-mode-btn"
              onClick={() => handleStartTopicMCQ(true)}
              disabled={isFetching}
              className="group w-full min-h-[76px] text-left p-3 sm:p-3.5 rounded-xl bg-slate-50/70 dark:bg-ink-900 hover:bg-purple-50/50 dark:hover:bg-ink-700/60 border border-slate-200 dark:border-ink-600 border-l-4 border-l-disha-purple dark:border-l-disha-purple-light shadow-2xs hover:shadow-sm active:scale-[0.99] flex items-center justify-between gap-2.5 transition-ui cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/20 border border-disha-purple/25 flex items-center justify-center text-disha-purple dark:text-disha-purple-light shrink-0">
                  {fetchingMode === "test" ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Target className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight truncate">
                      Live Test Mode
                    </span>
                    {isTestLocked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                  </div>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-snug line-clamp-2 sm:truncate">
                    {estimatedMinutes} Min · -⅓ Negative · Rank Card
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-disha-purple group-hover:bg-disha-purple-deep text-white text-[11px] font-medium shadow-2xs transition-colors shrink-0">
                <span>{fetchingMode === "test" ? "..." : "Take Test"}</span>
                <ChevronRight className="w-3 h-3" />
              </span>
            </button>
          </div>
        </section>

        {/* 4. INSTITUTIONAL EXAM GUIDELINES */}
        <section className="rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-4 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-700 dark:text-slate-200 mb-2.5">
            <Shield className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
            <span>Exam Instructions &amp; Marking Scheme</span>
          </div>
          <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <li className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
              <span><strong>+1.00 Mark</strong> awarded for every correct answer in both modes.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
              <span><strong>-0.33 (1/3) Penalty</strong> applies per wrong answer in Live Test Mode, with 5th OMR option support.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-disha-purple mt-1.5 shrink-0" />
              <span>All questions sync automatically with IndexedDB &amp; Supabase for instant resume and analytics.</span>
            </li>
          </ul>
        </section>

        {/* 5. KEY CONCEPTS & SYLLABUS BRIEF */}
        {(topic.introText || topic.seoDescription) && (
          <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 border-l-4 border-l-disha-purple rounded-[20px] p-4 sm:p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-disha-purple dark:text-disha-purple-light">
              <Sparkles className="w-4 h-4" />
              <span>Key Concepts &amp; Exam Pointers</span>
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-hindi">
              {topic.introText || topic.seoDescription}
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default TopicsTab;
