import React from "react";
import { motion } from "motion/react";
import { staggerItemCapped } from "../utils/motionPresets";
import { NativeInFeedAdCard } from "./ads/NativeInFeedAdCard";
import { loadAdMobConfig } from "../utils/admobService";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { useBackHandler } from "../hooks/useBackHandler";
import { AppIcon } from "./ui/AppIcon";
import { motionGate, motionTokens, pageTransition as pt } from "../lib/motion-tokens";
import { createScrollMemory, getDrillLevelDirection } from "../utils/pageTransition";
import { runViewTransition } from "../utils/viewTransition";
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
  ChevronDown,
  ArrowLeft,
  TrendingUp,
  Landmark,
  BookOpen,
  Cpu,
  Shield,
  Compass,
  FileText,
  Layers,
  FileDown,
  Download,
  RefreshCw,
  CheckCircle2,
  Target,
  Clock,
  Lock,
} from "lucide-react";
import ShareModal, { ShareData } from "./ShareModal";
import { sortSubjectsByTargetExam } from "../utils/examPersonalization";
import { loadUserProfile, isUserAdmin, isProfileAuthenticated } from "../utils/userProfileStorage";
import { canAccess, consumeFeatureQuota } from "../services/payment/featureAccessService";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { showAppToast } from "../utils/adminToast";
import {
  getSubjectDisplayName,
  getChapterDisplayName,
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
      return <AppIcon name="analytics" size={24} />;
    case "Landmark":
      return <Landmark className={className} />;
    case "Globe":
      return <AppIcon name="website" size={24} />;
    case "BookOpen":
      return <AppIcon name="subjects" size={24} />;
    case "Cpu":
      return <Cpu className={className} />;
    case "Award":
      return <AppIcon name="leaderboard" size={24} />;
    case "Shield":
      return <AppIcon name="privacy-shield" size={24} />;
    case "Compass":
      return <Compass className={className} />;
    case "FileText":
      return <AppIcon name="pyq-vault" size={24} />;
    default:
      return <AppIcon name="subjects" size={24} />;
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
  onEditTopic: _onEditTopic,
  onOpenPYQVault,
}) => {
  const [shareData, setShareData] = React.useState<ShareData | null>(null);
  const [internalSelectedTopicId, setInternalSelectedTopicId] = React.useState<string | null>(null);
  const [internalSelectedSubTopicId, setInternalSelectedSubTopicId] = React.useState<string | null>(null);
  const [vipEnabled, setVipEnabled] = React.useState<boolean>(() => isVipProgramEnabled());

  const currentTopicId = selectedTopicId !== undefined ? selectedTopicId : internalSelectedTopicId;
  const currentSubTopicId =
    selectedSubTopicId !== undefined ? selectedSubTopicId : internalSelectedSubTopicId;

  const scrollMemoryRef = React.useRef(createScrollMemory(50));
  const currentDrillDepth = currentSubTopicId
    ? 4
    : currentTopicId
    ? 3
    : selectedChapterId
    ? 2
    : selectedSubjectId
    ? 1
    : 0;
  const currentDrillKey =
    currentDrillDepth === 4
      ? `subtopic:${currentSubTopicId}`
      : currentDrillDepth === 3
      ? `topic:${currentTopicId}`
      : currentDrillDepth === 2
      ? `chapter:${selectedChapterId}`
      : currentDrillDepth === 1
      ? `subject:${selectedSubjectId}`
      : "subjects";

  const prevDrillRef = React.useRef({ depth: currentDrillDepth, key: currentDrillKey });
  const [drillDir, setDrillDir] = React.useState<-1 | 0 | 1>(0);

  React.useLayoutEffect(() => {
    const prev = prevDrillRef.current;
    if (prev.key !== currentDrillKey) {
      const dir = getDrillLevelDirection(prev.depth, currentDrillDepth);
      setDrillDir(dir);
      prevDrillRef.current = { depth: currentDrillDepth, key: currentDrillKey };
      if (typeof window !== "undefined") {
        const targetY = dir < 0 ? scrollMemoryRef.current.get(currentDrillKey) : 0;
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: targetY, behavior: "auto" });
        });
      }
    }
  }, [currentDrillDepth, currentDrillKey]);

  const navigateWithDrillTransition = React.useCallback(
    (nextDepth: number, apply: () => void) => {
      if (typeof window !== "undefined" && nextDepth > currentDrillDepth) {
        scrollMemoryRef.current.save(currentDrillKey, window.scrollY || 0);
      }
      const dir = getDrillLevelDirection(currentDrillDepth, nextDepth);
      runViewTransition(apply, dir < 0 ? "back" : "forward");
    },
    [currentDrillDepth, currentDrillKey]
  );

  const handleSelectSubTopic = React.useCallback(
    (subTopicId: string | null) => {
      navigateWithDrillTransition(subTopicId ? 4 : 3, () => {
        if (onSelectSubTopic) {
          onSelectSubTopic(subTopicId);
        } else {
          setInternalSelectedSubTopicId(subTopicId);
        }
      });
    },
    [navigateWithDrillTransition, onSelectSubTopic]
  );

  const handleSelectTopic = React.useCallback(
    (topicId: string | null) => {
      navigateWithDrillTransition(topicId ? 3 : 2, () => {
        if (onSelectTopic) {
          onSelectTopic(topicId);
        } else {
          setInternalSelectedTopicId(topicId);
        }
        if (onSelectSubTopic) {
          onSelectSubTopic(null);
        } else {
          setInternalSelectedSubTopicId(null);
        }
      });
    },
    [navigateWithDrillTransition, onSelectTopic, onSelectSubTopic]
  );

  const handleSelectChapterWithVT = React.useCallback(
    (chapterId: string | null) => {
      navigateWithDrillTransition(chapterId ? 2 : 1, () => {
        onSelectChapter(chapterId);
      });
    },
    [navigateWithDrillTransition, onSelectChapter]
  );

  const handleSelectSubjectWithVT = React.useCallback(
    (subjectId: string | null) => {
      navigateWithDrillTransition(subjectId ? 1 : 0, () => {
        onSelectSubject(subjectId);
      });
    },
    [navigateWithDrillTransition, onSelectSubject]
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
        let localTopicCount = 0;
        if (Array.isArray(t.questions) && t.questions.length > 0) {
          for (let i = 0; i < t.questions.length; i++) {
            const q = t.questions[i] as any;
            if (q && !deletedSet.has(q.id)) {
              localTopicCount++;
              if (progressStore[q.id]?.status === "correct") {
                cCount++;
              }
            }
          }
        }
        const subTopicsSum = Array.isArray(t.subTopics)
          ? t.subTopics.reduce(
              (s, st) => s + Math.max(st?.questions?.length || 0, st?.questionCount || 0),
              0
            )
          : 0;
        qCount += Math.max(localTopicCount, t.questionCount || 0, subTopicsSum);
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

  const filteredSubjects = React.useMemo(() => {
    const activeUser = loadUserProfile();
    const isAuthenticated = isProfileAuthenticated(activeUser);
    const targetExam = isAuthenticated ? activeUser?.targetExam : undefined;
    const matchingSubjects = subjects
      .filter(Boolean)
      .sort((a, b) => (a.order || 0) - (b.order || 0) || (a.name || "").localeCompare(b.name || ""));
    return sortSubjectsByTargetExam(matchingSubjects, targetExam);
  }, [subjects]);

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
      const prefersReduced = motionGate.prefersReduced();

      return (
        <motion.div
          key={currentDrillKey}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: (drillDir || 1) * pt.drillSlidePx }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: prefersReduced ? pt.reducedFadeDuration : pt.drillDuration,
            ease: motionTokens.easing.expoOut,
          }}
          className="flex flex-col min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900"
          id="subtopics-explorer"
        >
          <header className="bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]">
            <div className="px-2 sm:px-4 lg:px-8 py-1.5 min-h-14 flex items-center gap-1.5 sm:gap-2.5 max-w-6xl mx-auto w-full">
              <button
                type="button"
                onClick={() => handleSelectTopic(null)}
                aria-label="Back to topics"
                className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.9} />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-disha-purple dark:text-disha-purple-light truncate">
                  {getSubjectDisplayName(activeSubject)} · {getChapterDisplayName(activeChapter)}
                </p>
                <h1 className="disha-vt-hero text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                  {getTopicDisplayName(activeTopic)}
                </h1>
              </div>
            </div>
          </header>

          <div className="flex-1 px-4 lg:px-8 pt-4 pb-6 max-w-6xl mx-auto w-full space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sub-Topics ({activeSubTopics.length})
              </h2>
              {isParentLocked && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                  <Lock className="w-3 h-3" />
                  Premium Topic
                </span>
              )}
            </div>

            <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5" initial="hidden" animate="show">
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
                    allowTapWhenZero={
                      Math.max(activeTopic.questions?.length || 0, activeTopic.questionCount || 0) > 0 ||
                      typeof subTopic.questionCount !== "number"
                    }
                    onOpenPremium={vipEnabled ? onOpenPremium : undefined}
                    onClickSubTopic={() => handleSelectSubTopic(subTopic.id)}
                  />
                );
              })}

              {unassignedQuestionsCount > 0 && (
                <motion.button
                  type="button"
                  variants={staggerItemCapped}
                  custom={activeSubTopics.length}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => {
                    if (isParentLocked) {
                      onOpenPremium?.();
                    } else {
                      handleSelectSubTopic(UNASSIGNED_SUBTOPIC_KEY);
                    }
                  }}
                  className={`w-full text-left bg-white dark:bg-ink-800 border rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 group select-none transition-ui shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 isParentLocked
 ? "border-amber-300 dark:border-amber-700/60 opacity-80 cursor-pointer"
 : "border-slate-200 dark:border-ink-600 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/60"
 }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-disha-purple dark:text-disha-purple-light shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-medium text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-ui truncate flex items-center gap-1.5">
                        {isParentLocked && <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
                        <span>General / Unassigned MCQs</span>
                        {isParentLocked && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                            Premium
                          </span>
                        )}
                      </h3>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {unassignedQuestionsCount}{" "}
                        {unassignedQuestionsCount === 1 ? "Question" : "Questions"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ChevronRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui" />
                  </div>
                </motion.button>
              )}
            </motion.div>
          </div>
        </motion.div>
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
    const prefersReduced = motionGate.prefersReduced();
    return (
      <motion.div
        key={currentDrillKey}
        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: (drillDir || 1) * pt.drillSlidePx }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: prefersReduced ? pt.reducedFadeDuration : pt.drillDuration, ease: motionTokens.easing.expoOut }}
        className="flex flex-col min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900"
        id="topics-explorer"
      >
        <header className="bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]">
          <div className="px-2 sm:px-4 lg:px-8 py-1.5 min-h-14 flex items-center gap-1.5 sm:gap-2.5 max-w-6xl mx-auto w-full">
            <button
              type="button"
              onClick={() => {
                // Return to chapter list (subject view)
                handleSelectChapterWithVT(null);
              }}
              aria-label="Back to chapters"
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.9} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-disha-purple dark:text-disha-purple-light truncate">
                {activeSubject?.name || "Subject"} · Chapter {activeChapter.number || 1}
              </p>
              <h1 className="disha-vt-hero text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                {getChapterDisplayName(activeChapter)}
              </h1>
            </div>
          </div>
        </header>

        <div className="flex-1 px-4 lg:px-8 pt-4 pb-6 max-w-6xl mx-auto w-full">
          <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5" initial="hidden" animate="show">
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
        </div>

        {shareData && (
          <ShareModal
            isOpen={!!shareData}
            onClose={() => setShareData(null)}
            data={shareData}
          />
        )}
      </motion.div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // LEVEL 2: CHAPTERS OF A SUBJECT
  // ─────────────────────────────────────────────────────────────
  if (activeSubject) {
    const prefersReduced = motionGate.prefersReduced();
    const nativeFeedInterval = Math.max(4, Number(loadAdMobConfig().formats?.native?.feedInterval ?? 8));
    return (
      <motion.div
        key={currentDrillKey}
        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: (drillDir || 1) * pt.drillSlidePx }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: prefersReduced ? pt.reducedFadeDuration : pt.drillDuration, ease: motionTokens.easing.expoOut }}
        className="flex flex-col min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900"
        id="subject-chapters"
      >
        <header className="bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]">
          <div className="px-2 sm:px-4 lg:px-8 py-1.5 min-h-14 flex items-center gap-1.5 sm:gap-2.5 max-w-6xl mx-auto w-full">
            <button
              type="button"
              onClick={() => {
                // Return to subject list (all subjects)
                handleSelectSubjectWithVT(null);
              }}
              aria-label="Back to subjects"
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.9} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-disha-purple dark:text-disha-purple-light truncate">
                Disha PYQ Syllabus
              </p>
              <h1 className="disha-vt-hero text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                {getSubjectDisplayName(activeSubject)}
              </h1>
            </div>
          </div>
        </header>

        <div className="flex-1 px-4 lg:px-8 pt-4 pb-6 max-w-6xl mx-auto w-full">
          <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5" initial="hidden" animate="show">
            {subjectChapters.map((chapter, idx) => {
              const chNum = idx + 1;
              const chQuestionCount = Math.max(
                (chapter.topics || []).reduce((sum, t) => {
                  const subSum = Array.isArray(t.subTopics)
                    ? t.subTopics.reduce(
                        (s, st) => s + Math.max(st?.questions?.length || 0, st?.questionCount || 0),
                        0
                      )
                    : 0;
                  return sum + Math.max(t.questions?.length || 0, t.questionCount || 0, subSum);
                }, 0),
                chapter.questionCount || 0
              );

              return (
                <React.Fragment key={`${chapter.id || 'ch'}-${idx}`}>
                  <motion.button
                    type="button"
                    variants={staggerItemCapped}
                    custom={idx}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => {
                      if (vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin) {
                        onOpenPremium?.();
                        return;
                      }
                      handleSelectChapterWithVT(chapter.id);
                    }}
                    className={`m3-press w-full min-h-[64px] bg-white dark:bg-ink-800 border rounded-2xl p-3.5 flex items-center gap-3.5 group transition-ui text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin
 ? "border-amber-300/70 dark:border-amber-700/60 opacity-80 cursor-pointer"
 : "border-[var(--disha-border-subtle)]/70 dark:border-ink-700 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50"
 }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0  tabular-nums">
                      {chNum}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-ui font-hindi truncate flex items-center gap-1.5">
                        {vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin && <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
                        {getChapterDisplayName(chapter)}
                        {vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                            Premium
                          </span>
                        )}
                        {chQuestionCount === 0 && !(vipEnabled && chapter.isPremium && !isPremiumUser && !isAdmin) && <ComingSoonChip />}
                      </h2>
                      <p className={`text-xs font-medium mt-0.5 tabular-nums ${chQuestionCount === 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
                        {chQuestionCount === 0
                          ? (chapter.topics || []).length > 0
                            ? `${(chapter.topics || []).length} Topics · Coming Soon`
                            : "Coming Soon"
                          : (<>{(chapter.topics || []).length} Topics · {chQuestionCount} {chQuestionCount === 1 ? "Question" : "Questions"}</>)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui shrink-0" />
                  </motion.button>
                  {(idx + 1) % nativeFeedInterval === 0 && (
                    <div className="col-span-full">
                      <NativeInFeedAdCard screenId="chapters" slotKey={`chapter-after-${chapter.id || chNum}`} />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </motion.div>
        </div>
      </motion.div>
    );
  }

  // ─────────────────────────────────────────────────────────────
  // LEVEL 1: ALL SUBJECTS
  // ─────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900" id="all-subjects">
      <header className="bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 sticky top-0 z-30 select-none pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-6xl mx-auto w-full px-2 sm:px-4 lg:px-8 py-1.5 space-y-2">
          <div className="min-h-14 flex items-center justify-between gap-1.5">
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
              className="m3-press md:hidden w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Back"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.9} />
            </button>
            <div className="flex-1 text-center md:text-left min-w-0 px-2 md:px-0">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug truncate">
                Curriculum &amp; Subjects
              </h1>
              <p className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light mt-0.5 truncate">
                Subject &amp; Chapter-wise Practice
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPDFExport?.()}
              className="m3-press w-12 h-12 rounded-full bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Download PDF"
              aria-label="Export PDF"
            >
              <FileDown className="w-5 h-5" strokeWidth={1.9} />
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 px-4 lg:px-8 pt-4 pb-6 max-w-6xl mx-auto w-full">
        <motion.div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3" initial="hidden" animate="show">
          {onOpenPYQVault && (
            <motion.button
              type="button"
              variants={staggerItemCapped}
              custom={0}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                triggerHaptic("light");
                playClickSound();
                onOpenPYQVault();
              }}
              className="m3-press bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)]/70 dark:border-ink-700 hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60 rounded-2xl py-3 px-4 flex items-center justify-between gap-3 group transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="text-left min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-ui leading-snug">
                    PYQ (Exam Wise)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                    Official Papers
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4.5 h-4.5 text-[var(--disha-text-muted)] group-hover:text-disha-purple group-hover:translate-x-0.5 transition-ui shrink-0" />
            </motion.button>
          )}
          {filteredSubjects.length === 0 ? (
            <div className="md:col-span-2 py-12 px-4 text-center space-y-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl shadow-card">
              <div className="w-12 h-12 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center mx-auto shadow-card">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  No Subjects Available
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                  No subjects are available right now. Check your internet connection and tap Retry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  import("../utils/questionsStorage")
                    .then(({ recheckR2CurriculumIfStale }) => recheckR2CurriculumIfStale({ force: true }))
                    .catch(() => {});
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold transition-ui active:scale-[0.98] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : (
            filteredSubjects.map((subject, idx) => {
              const stats = subjectStatsMap.get(subject.id) || { chaptersCount: 0, questionsCount: 0, progressPct: 0 };
              const subjectColor = [
                { badge: "bg-disha-purple/14 dark:bg-disha-purple/30 border-disha-purple/25 text-disha-purple dark:text-disha-purple-light", bar: "bg-disha-purple" },
                { badge: "bg-indigo-500/14 dark:bg-indigo-500/25 border-indigo-500/25 text-indigo-700 dark:text-indigo-300", bar: "bg-indigo-600" },
                { badge: "bg-emerald-500/14 dark:bg-emerald-500/25 border-emerald-500/25 text-emerald-700 dark:text-emerald-300", bar: "bg-emerald-600" },
                { badge: "bg-amber-500/16 dark:bg-amber-500/25 border-amber-500/30 text-amber-800 dark:text-amber-300", bar: "bg-amber-500" },
                { badge: "bg-sky-500/14 dark:bg-sky-500/25 border-sky-500/25 text-sky-700 dark:text-sky-300", bar: "bg-sky-600" },
                { badge: "bg-rose-500/14 dark:bg-rose-500/25 border-rose-500/25 text-rose-700 dark:text-rose-300", bar: "bg-rose-600" },
              ][idx % 6];
              return (
                <React.Fragment key={`${subject.id || 'sub'}-${idx}`}>
                  <motion.button
                    type="button"
                    variants={staggerItemCapped}
                    custom={idx + 1}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin) {
                        onOpenPremium?.();
                        return;
                      }
                      handleSelectSubjectWithVT(subject.id);
                    }}
                    className={`m3-press bg-white dark:bg-ink-800 border rounded-2xl py-3.5 px-4 flex flex-col gap-2 group transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin
 ? "border-amber-300/70 dark:border-amber-700/60 opacity-85 cursor-pointer"
 : "border-[var(--disha-border-subtle)]/70 dark:border-ink-700 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50"
 }`}
                  >
                    <div className="w-full flex items-center justify-between gap-3 sm:gap-4">
                      <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center font-semibold text-xs sm:text-sm shrink-0 tabular-nums ${subjectColor.badge}`}>
                          {idx + 1}
                        </div>
                        <div className="text-left min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-ui leading-snug flex items-center gap-1.5">
                              {vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin && <Lock className="w-4 h-4 text-amber-700 shrink-0" />}
                              {getSubjectDisplayName(subject)}
                              {vipEnabled && subject.isPremium && !isPremiumUser && !isAdmin && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/18 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                                  Premium
                                </span>
                              )}
                            </h2>
                          </div>
                          <p className="text-xs font-medium mt-0.5 tabular-nums text-slate-600 dark:text-slate-300">
                            {stats.questionsCount > 0 ? (<>{stats.questionsCount} {stats.questionsCount === 1 ? "Question" : "Questions"}{stats.progressPct > 0 ? ` · ${stats.progressPct}% Mastered` : ""}</>) : stats.chaptersCount > 0 ? `${stats.chaptersCount} ${stats.chaptersCount === 1 ? "Chapter" : "Chapters"}` : "Tap to explore"}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui shrink-0" />
                    </div>
                    {stats.progressPct > 0 && (
                      <div className="w-full h-1.5 rounded-full bg-[var(--disha-bg-subtle)] dark:bg-ink-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${subjectColor.bar} transition-[width] duration-300`}
                          style={{ width: `${Math.min(100, Math.max(4, stats.progressPct))}%` }}
                        />
                      </div>
                    )}
                  </motion.button>
                </React.Fragment>
              );
            })
          )}
        </motion.div>
      </div>
    </div>
  );
};

function ComingSoonChip() {
  return (
    <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold">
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
  const subTopicsSum = Array.isArray(topic.subTopics)
    ? topic.subTopics.reduce(
        (s, st) => s + Math.max(st?.questions?.length || 0, st?.questionCount || 0),
        0
      )
    : 0;
  const qCount = Math.max(topic.questions?.length || 0, topic.questionCount || 0, subTopicsSum);

  return (
    <motion.button
      type="button"
      key={`${topic.id || 'topic'}-${idx}`}
      variants={staggerItemCapped}
      custom={idx}
      whileTap={{ scale: 0.99 }}
      onClick={isLocked ? (onOpenPremium || (() => {})) : onClickTopic}
      className={`m3-press w-full text-left bg-white dark:bg-ink-800 border rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 group select-none transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 isLocked
 ? "border-amber-300/70 dark:border-amber-700/60 opacity-80 cursor-pointer"
 : "border-[var(--disha-border-subtle)]/70 dark:border-ink-700 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50"
 }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0  tabular-nums">
          {topicNum}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-ui font-hindi truncate flex items-center gap-1.5">
            {isLocked && <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
            {getTopicDisplayName(topic)}
            {isLocked && (
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                Premium
              </span>
            )}
          </h2>
          <p className={`text-xs font-medium mt-0.5 tabular-nums ${qCount === 0 ? "text-amber-700 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
            {qCount === 0
              ? subTopicsCount > 0
                ? `${subTopicsCount} ${subTopicsCount === 1 ? "Sub-Topic" : "Sub-Topics"} · Coming Soon`
                : "Coming Soon"
              : subTopicsCount > 0
              ? (<>{subTopicsCount} {subTopicsCount === 1 ? "Sub-Topic" : "Sub-Topics"} · {qCount} {qCount === 1 ? "Question" : "Questions"}</>)
              : (<>{qCount} {qCount === 1 ? "Question" : "Questions"}</>)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <ChevronRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple group-hover:translate-x-0.5 transition-ui" />
      </div>
    </motion.button>
  );
}

interface SubTopicListItemProps {
  subTopic: SubTopic;
  idx: number;
  onClickSubTopic: () => void;
  isLocked?: boolean;
  onOpenPremium?: () => void;
  allowTapWhenZero?: boolean;
}

function SubTopicListItem({
  subTopic,
  idx,
  onClickSubTopic,
  isLocked = false,
  onOpenPremium,
  allowTapWhenZero = false,
}: SubTopicListItemProps) {
  const subNum = subTopic.number || idx + 1;
  const qCount =
    Array.isArray(subTopic.questions) && subTopic.questions.length > 0
      ? subTopic.questions.length
      : subTopic.questionCount || 0;
  const canOpen = qCount > 0 || allowTapWhenZero;
  const secondary = getSubTopicSecondaryTitle(subTopic);

  return (
    <motion.button
      type="button"
      variants={staggerItemCapped}
      custom={idx}
      whileTap={{ scale: 0.99 }}
      onClick={
        !canOpen
          ? () => showAppToast("इस टॉपिक के सवाल जल्द जोड़े जा रहे हैं — तब तक दूसरे टॉपिक्स से अभ्यास करें।", "info")
          : isLocked
          ? (onOpenPremium || (() => {}))
          : onClickSubTopic
      }
      className={`m3-press w-full text-left bg-white dark:bg-ink-800 border rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 group select-none transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 !canOpen
 ? "border-[var(--disha-border-subtle)]/60 dark:border-ink-700 opacity-75 cursor-default"
 : isLocked
 ? "border-amber-300/70 dark:border-amber-700/60 opacity-80 cursor-pointer"
 : "border-[var(--disha-border-subtle)]/70 dark:border-ink-700 cursor-pointer hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50"
 }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 flex items-center justify-center text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0  tabular-nums">
          {subNum}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-ui font-hindi truncate flex items-center gap-1.5">
            {isLocked && <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
            <span className="truncate">{getSubTopicDisplayName(subTopic)}</span>
            {isLocked && (
              <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-semibold">
                Premium
              </span>
            )}
          </h3>
          {secondary && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-hindi">
              {secondary}
            </p>
          )}
          <p className="text-xs font-medium mt-0.5 tabular-nums text-slate-500 dark:text-slate-400">
            {qCount === 0
              ? canOpen
                ? "Open to practice"
                : "सवाल जल्द आ रहे हैं"
              : (<>{qCount} {qCount === 1 ? "Question" : "Questions"}</>)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!canOpen ? (
          <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs font-medium whitespace-nowrap">
            Coming Soon
          </span>
        ) : (
          <ChevronRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-ui" />
        )}
      </div>
    </motion.button>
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

        const expectedSubCount = typeof subTopic.questionCount === "number" ? subTopic.questionCount : 0;
        if (validQuestions.length === 0 || expectedSubCount > validQuestions.length) {
          try {
            const [{ fetchR2QuestionsBySubTopic }, { normalizeR2QuestionRow, mergeQuestionsIntoStore }] = await Promise.all([
              import("../utils/r2CurriculumLoader"),
              import("../utils/questionsStorage"),
            ]);
            const r2SubQs = await fetchR2QuestionsBySubTopic(subTopic.id);
            if (r2SubQs && r2SubQs.length > 0) {
              const normalizedR2 = r2SubQs.map(normalizeR2QuestionRow).filter(isCompleteQ);
              if (normalizedR2.length > validQuestions.length) {
                validQuestions = normalizedR2;
                mergeQuestionsIntoStore(normalizedR2.filter((q) => q && q.id));
              }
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

        const expectedTopicCount = !isUnassignedBucket && typeof topic.questionCount === "number" ? topic.questionCount : 0;
        if (validQuestions.length === 0 || expectedTopicCount > validQuestions.length) {
          try {
            const [{ fetchR2TopicQuestions }, { normalizeR2QuestionRow, mergeQuestionsIntoStore }] = await Promise.all([
              import("../utils/r2CurriculumLoader"),
              import("../utils/questionsStorage"),
            ]);
            const r2Qs = await fetchR2TopicQuestions(topic.id);
            if (r2Qs && r2Qs.length > 0) {
              const normalizedR2 = r2Qs.map(normalizeR2QuestionRow);
              const scopedR2 = filterQuestionsForScope(normalizedR2);
              if (scopedR2.length > validQuestions.length) {
                validQuestions = scopedR2;
                mergeQuestionsIntoStore(normalizedR2.filter((q) => q && q.id));
              }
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

      let sessionExtraQs = extraQs;
      let sessionQuestionIds = questionIds;

      if (!adminBypass) {
        const featureKey = isTestMode ? "topic_tests" : "mcq_practice";
        let quotaAmt = isTestMode ? 1 : Math.min(extraQs.length, 50);

        if (!isTestMode) {
          const check = canAccess(featureKey, userProfile, { requestedAmount: 1 });
          if (!check.allowed) {
            showAppToast(
              check.message || "Daily free practice limit reached. Upgrade to VIP to continue.",
              "error"
            );
            return;
          }
          if (!check.isUnlimited) {
            const caps: number[] = [quotaAmt];
            if (typeof check.remainingToday === "number") caps.push(Math.max(0, check.remainingToday));
            if (typeof check.remainingMonth === "number") caps.push(Math.max(0, check.remainingMonth));
            const allowedCount = Math.min(...caps);
            if (allowedCount <= 0) {
              showAppToast(
                check.message || "Daily free practice limit reached. Upgrade to VIP to continue.",
                "error"
              );
              return;
            }
            if (allowedCount < sessionExtraQs.length) {
              const unattempted: typeof sessionExtraQs = [];
              const attempted: typeof sessionExtraQs = [];
              for (const q of sessionExtraQs) {
                const entry = progressStore?.[q.id];
                if (!entry || entry.status === "unattempted") {
                  unattempted.push(q);
                } else {
                  attempted.push(q);
                }
              }
              sessionExtraQs = [...unattempted, ...attempted].slice(0, allowedCount);
              sessionQuestionIds = sessionExtraQs.map((q) => q.id);
              quotaAmt = allowedCount;
            }
          }
        }

        const quotaRes = await consumeFeatureQuota(
          featureKey,
          quotaAmt,
          userProfile,
          `${subTopic ? subTopic.id : topic.id}_${isTestMode ? "test" : "mcq"}_${new Date().toISOString().slice(0, 16)}`
        ).catch(() => null);
        if (quotaRes && quotaRes.allowed === false) {
          showAppToast(
            quotaRes.message || "Daily free practice limit reached. Upgrade to VIP to continue.",
            "error"
          );
          return;
        }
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
        questionIds: sessionQuestionIds,
        extraQuestions: sessionExtraQs,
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
      showAppToast("Unable to load questions. Please check your connection and try again.", "error", "Load Failed");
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
  const [isResolvingCount, setIsResolvingCount] = React.useState<boolean>(initialCount === 0);

  React.useEffect(() => {
    let isMounted = true;
    if (subTopic) {
      if (scopedLocalQuestions.length > 0) {
        setTopicCount(scopedLocalQuestions.length);
        setIsResolvingCount(false);
        return () => { isMounted = false; };
      }
      if (subTopic.questionCount && subTopic.questionCount > 0) {
        setTopicCount(subTopic.questionCount);
        setIsResolvingCount(false);
      } else {
        setIsResolvingCount(true);
      }
      import("../utils/localDatabaseEngine")
        .then(({ getLocalMCQsBySubTopic }) => getLocalMCQsBySubTopic(subTopic.id))
        .then(async (qs) => {
          if (isMounted && qs && qs.length > 0) {
            setTopicCount(qs.length);
            setIsResolvingCount(false);
            return;
          }
          const { fetchSubTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
          const onDemand = await fetchSubTopicQuestionsOnDemand(subTopic.id).catch(() => []);
          if (isMounted) {
            if (onDemand && onDemand.length > 0) setTopicCount(onDemand.length);
            setIsResolvingCount(false);
          }
        })
        .catch(() => {
          if (isMounted) setIsResolvingCount(false);
        });
      return () => { isMounted = false; };
    }

    if (scopedLocalQuestions.length === 0) {
      if (!isUnassignedBucket && topic.questionCount && topic.questionCount > 0) {
        setTopicCount(topic.questionCount);
        setIsResolvingCount(false);
      } else {
        setIsResolvingCount(true);
      }
      import("../utils/localDatabaseEngine")
        .then(({ getLocalMCQsByTopic }) => getLocalMCQsByTopic(topic.id))
        .then(async (qs) => {
          const filtered = filterQuestionsForScope(qs || []);
          if (isMounted && filtered.length > 0) {
            setTopicCount(filtered.length);
            setIsResolvingCount(false);
            return;
          }
          const { fetchTopicQuestionsOnDemand } = await import("../utils/questionsStorage");
          const onDemand = await fetchTopicQuestionsOnDemand(topic.id).catch(() => []);
          const filteredOnDemand = filterQuestionsForScope(onDemand || []);
          if (isMounted) {
            if (filteredOnDemand.length > 0) setTopicCount(filteredOnDemand.length);
            setIsResolvingCount(false);
          }
        })
        .catch(() => {
          if (isMounted) setIsResolvingCount(false);
        });
    } else {
      setTopicCount(scopedLocalQuestions.length);
      setIsResolvingCount(false);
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
  const [showRules, setShowRules] = React.useState(false);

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
      } else {
        showAppToast("No questions available to save offline for this topic yet.", "info", "Offline Save");
      }
    } catch (err) {
      console.warn("Offline download failed:", err);
      showAppToast("Could not save questions offline. Please check your connection and try again.", "error", "Offline Save Failed");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-full bg-[var(--disha-bg-canvas)]" id="topic-detail-view">
      {/* Minimal Header — generous breathing room & clear title */}
      <header className="bg-[var(--disha-bg-surface)] border-b border-[var(--disha-border-subtle)]/70 sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]">
        <div className="px-2 sm:px-4 lg:px-8 py-1.5 min-h-14 flex items-center justify-between gap-2 max-w-4xl mx-auto w-full">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              className="m3-press w-12 h-12 rounded-full flex items-center justify-center text-[var(--disha-text-primary)] active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Go Back"
              aria-label="Go Back"
            >
              <ArrowLeft className="w-[22px] h-[22px]" strokeWidth={1.9} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-disha-purple dark:text-disha-purple-light truncate font-hindi">
                {getSubjectDisplayName(activeSubject)} · {getChapterDisplayName(activeChapter)}
                {(subTopic || isUnassignedBucket) && (
                  <span className="hidden sm:inline text-[var(--disha-text-muted)]"> · {getTopicDisplayName(topic)}</span>
                )}
              </p>
              <h1 className="text-base sm:text-lg font-bold text-[var(--disha-text-primary)] leading-tight truncate font-hindi">
                {displayTitle}
              </h1>
            </div>
          </div>

          {/* Compact Offline Sync Action (icon-only on narrow mobile, label on sm+) */}
          <button
            type="button"
            data-testid="offline-download-btn"
            onClick={handleOfflineDownload}
            disabled={isDownloading || isDownloaded}
            aria-label={isDownloaded ? "Offline Ready" : isDownloading ? "Saving Offline" : "Save Offline"}
            title={isDownloaded ? "Offline Ready" : "Save Offline"}
            className={`m3-press offlineDownload shrink-0 min-w-[48px] min-h-[48px] px-2.5 sm:px-3.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-ui active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
              isDownloaded
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "text-disha-purple-deep dark:text-disha-purple-light cursor-pointer"
            }`}
          >
            {isDownloaded ? (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Saved</span>
              </>
            ) : isDownloading ? (
              <>
                <div className="w-4 h-4 border-2 border-disha-purple border-t-transparent rounded-full animate-spin shrink-0" />
                <span className="hidden sm:inline">Saving…</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Save</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Focused Study Desk Canvas */}
      <div className="flex-1 px-4 py-4 sm:px-6 sm:py-6 lg:px-8 space-y-4 max-w-4xl mx-auto w-full pb-6">
        {/* 1. Single Calm Summary Card (Stats + Optional Progress + OMR Pill) */}
        <section
          aria-label="Topic Summary"
          className="rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)]/70 p-4 space-y-3.5"
        >
          <div className="grid grid-cols-3 divide-x divide-[var(--disha-border-subtle)] text-center">
            <div className="px-2 min-w-0">
              <p
                className={`text-lg font-semibold leading-tight tabular-nums ${
                  questionCount === 0 && !isResolvingCount
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-[var(--disha-text-primary)]"
                }`}
              >
                {questionCount === 0 ? (isResolvingCount ? "…" : "Soon") : questionCount}
              </p>
              <p className="text-xs font-medium text-[var(--disha-text-muted)] mt-0.5 truncate">
                Questions
              </p>
            </div>

            <div className="px-2 min-w-0">
              <p className="text-lg font-semibold leading-tight text-[var(--disha-text-primary)] tabular-nums">
                {estimatedMinutes} Min
              </p>
              <p className="text-xs font-medium text-[var(--disha-text-muted)] mt-0.5 truncate">
                Test Time
              </p>
            </div>

            <div className="px-2 min-w-0">
              <p className="text-lg font-semibold leading-tight text-[var(--disha-text-primary)] tabular-nums">
                +1 / -⅓
              </p>
              <p className="text-xs font-medium text-[var(--disha-text-muted)] mt-0.5 truncate">
                Marking
              </p>
            </div>
          </div>

          {topicStats.attempted > 0 && (
            <div className="pt-3 border-t border-[var(--disha-border-subtle)] space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--disha-text-secondary)] tabular-nums">
                  <TrendingUp className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                  <span>{topicStats.attempted}/{questionCount} attempted · {topicStats.correct} mastered</span>
                </span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {topicStats.accuracyPct}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--disha-bg-subtle)] overflow-hidden">
                <motion.div
                  className="h-full w-full origin-left rounded-full bg-disha-purple"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.min(100, topicStats.masteryPct) / 100 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--disha-bg-subtle)] text-[var(--disha-text-secondary)]">
              <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light shrink-0" />
              5th Option (E) OMR Ready
            </span>
          </div>
        </section>

        {questionCount === 0 && isResolvingCount && (
          <section className="rounded-[20px] border border-[var(--disha-border-subtle)] bg-[var(--disha-bg-surface)] p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-disha-purple/10 flex items-center justify-center text-disha-purple dark:text-disha-purple-light shrink-0">
              <RefreshCw className="w-5 h-5 animate-spin" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--disha-text-primary)] font-hindi">
                Loading questions…
              </h2>
              <p className="text-xs text-[var(--disha-text-secondary)] mt-0.5 leading-relaxed">
                Checking question bank for this topic.
              </p>
            </div>
          </section>
        )}

        {questionCount === 0 && !isResolvingCount && (
          <section className="rounded-[20px] border border-amber-300/60 dark:border-amber-700/50 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-700 dark:text-amber-400 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--disha-text-primary)] font-hindi">
                Questions coming soon
              </h2>
              <p className="text-xs text-[var(--disha-text-secondary)] mt-1 leading-relaxed">
                We are adding verified questions for this topic. Meanwhile, continue practicing other topics.
              </p>
            </div>
          </section>
        )}

        {/* 2. Standalone Mode Selection Cards (No Nested Wrapper Box) */}
        <section aria-label="Start Studying" className="space-y-3">
          <h2 className="text-xs font-semibold text-[var(--disha-text-muted)] px-1">
            Start Studying
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Primary Card: Practice Mode (Solid Royal Purple CTA) */}
            <div className="rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)]/70 p-4 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-disha-purple/12 dark:bg-disha-purple/20 flex items-center justify-center text-disha-purple dark:text-disha-purple-light shrink-0">
                  {fetchingMode === "practice" ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <BookOpen className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-base font-semibold text-[var(--disha-text-primary)] leading-snug">
                      Practice Mode
                    </h3>
                    {isPracticeLocked && (
                      <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-[var(--disha-text-muted)] mt-0.5 leading-relaxed">
                    No negative marking · Instant answers
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="topic-practice-mode-btn"
                onClick={() => handleStartTopicMCQ(false)}
                disabled={isFetching || questionCount === 0}
                className="w-full min-h-[44px] px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-ui active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--disha-bg-surface)]"
              >
                <span>
                  {questionCount === 0
                    ? isResolvingCount
                      ? "Loading…"
                      : "Coming Soon"
                    : fetchingMode === "practice"
                      ? "Loading…"
                      : "Start Practice"}
                </span>
                {questionCount > 0 && fetchingMode !== "practice" && (
                  <ChevronRight className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>

            {/* Secondary Card: Timed Test (Tonal Purple CTA — clear hierarchy) */}
            <div className="rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)]/70 p-4 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--disha-bg-subtle)] flex items-center justify-center text-disha-purple-deep dark:text-disha-purple-light shrink-0">
                  {fetchingMode === "test" ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <Target className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-base font-semibold text-[var(--disha-text-primary)] leading-snug">
                      Timed Test
                    </h3>
                    {isTestLocked && (
                      <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-[var(--disha-text-muted)] mt-0.5 leading-relaxed">
                    {estimatedMinutes} Min timer · -⅓ negative · Rank card
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="topic-test-mode-btn"
                onClick={() => handleStartTopicMCQ(true)}
                disabled={isFetching || questionCount === 0}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--disha-bg-subtle)] hover:bg-disha-purple/15 text-disha-purple-deep dark:text-disha-purple-light border border-[var(--disha-border-subtle)] text-sm font-semibold flex items-center justify-center gap-1.5 transition-ui active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <span>
                  {questionCount === 0
                    ? isResolvingCount
                      ? "Loading…"
                      : "Coming Soon"
                    : fetchingMode === "test"
                      ? "Loading…"
                      : "Start Test"}
                </span>
                {questionCount > 0 && fetchingMode !== "test" && (
                  <ChevronRight className="w-4 h-4 shrink-0" />
                )}
              </button>
            </div>
          </div>
        </section>

        {/* 3. Collapsible Marking & Exam Rules Row (Zero Clutter) */}
        <section className="rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRules((prev) => !prev)}
            aria-expanded={showRules}
            className="w-full min-h-[52px] px-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--disha-bg-subtle)]/60 transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-disha-purple"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[var(--disha-text-primary)]">
              <Shield className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0" />
              <span>Marking &amp; Exam Rules</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--disha-text-muted)] transition-ui shrink-0 ${
                showRules ? "rotate-180" : ""
              }`}
            />
          </button>

          {showRules && (
            <ul className="px-4 pb-4 pt-1 space-y-2 text-xs text-[var(--disha-text-secondary)] border-t border-[var(--disha-border-subtle)] leading-relaxed">
              <li className="flex items-start gap-2.5 pt-2">
                <span className="w-1.5 h-1.5 rounded-full bg-disha-emerald mt-1.5 shrink-0" />
                <span>
                  <strong className="text-[var(--disha-text-primary)]">+1.00 mark</strong> for every correct answer in both modes.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-disha-gold mt-1.5 shrink-0" />
                <span>
                  <strong className="text-[var(--disha-text-primary)]">-0.33 (⅓) penalty</strong> per wrong answer in Timed Test, with RPSC 5th Option (E) support.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light mt-1.5 shrink-0" />
                <span>Your progress saves automatically so you can resume anytime.</span>
              </li>
            </ul>
          )}
        </section>

        {/* 4. Optional Key Concepts & Syllabus Brief */}
        {(topic.introText || topic.seoDescription) && (
          <section className="rounded-[20px] bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] p-4 sm:p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-disha-purple dark:text-disha-purple-light">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Key Concepts &amp; Exam Pointers</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--disha-text-secondary)] leading-relaxed font-hindi">
              {topic.introText || topic.seoDescription}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

export default TopicsTab;
