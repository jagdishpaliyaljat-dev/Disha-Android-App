import React, { useState, useMemo } from "react";
import { Chapter, Topic, Question, ProgressStore, MCQSession, PerformanceStore } from "../types";
import {
  X,
  ArrowLeft,
  BookOpen,
  Layers,
  Search,
  Sparkles,
  Play,
  ChevronRight,
  CheckCircle2,
  Sliders,
  CheckSquare,
  Square,
  Award,
  Zap,
  RotateCcw,
  Target,
} from "lucide-react";
import { loadPerformanceStore } from "../utils/performanceStorage";
import { generateIntelligentTest } from "../utils/smartTestGenerator";
import { canAccess, consumeFeatureQuota } from "../services/payment/featureAccessService";
import { loadUserProfile, isUserAdmin } from "../utils/userProfileStorage";

interface CreateTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  questions: Question[];
  chapters: Chapter[];
  progressStore: ProgressStore;
  perfStore?: PerformanceStore;
  onStartSession: (session: MCQSession) => void;
}

type TestScope = "options" | "all-chapters" | "chapter-wise" | "topic";
type SubMode = "smart" | "custom-select";

const CreateTestModal: React.FC<CreateTestModalProps> = ({
  isOpen,
  onClose,
  questions = [],
  chapters = [],
  progressStore = {},
  perfStore,
  onStartSession,
}) => {
  const [scope, setScope] = useState<TestScope>("options");
  const [subMode, setSubMode] = useState<SubMode>("smart");

  // Question Count Selection for Smart Mode
  const [selectedQuestionCount, setSelectedQuestionCount] = useState<number | "all">(25);
  const [isCustomCount, setIsCustomCount] = useState<boolean>(false);
  const [customCountInput, setCustomCountInput] = useState<string>("25");

  // Selection targets
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);

  // Manual Question Selection state
  const [manuallySelectedIds, setManuallySelectedIds] = useState<Set<string>>(new Set());
  const [questionSearchQuery, setQuestionSearchQuery] = useState("");
  const [questionFilterTag, setQuestionFilterTag] = useState<string>("all");

  // Navigation search
  const [chapterSearchQuery, setChapterSearchQuery] = useState("");
  const [topicSearchQuery, setTopicSearchQuery] = useState("");

  const effectivePerfStore = useMemo(() => {
    return perfStore || loadPerformanceStore(progressStore);
  }, [perfStore, progressStore]);

  // Full-bank expectation from hierarchy counts (R2-resolved). While the
  // lazily-loaded pool is well below it, show progress instead of a
  // misleading partial total.
  const expectedTotalQuestions = useMemo(() => {
    let sum = 0;
    for (const ch of chapters || []) {
      if (typeof (ch as any).questionCount === "number") {
        sum += (ch as any).questionCount;
        continue;
      }
      for (const t of (ch as any).topics || []) {
        if (typeof t.questionCount === "number") sum += t.questionCount;
        else sum += (t.questions || []).length;
      }
    }
    return sum;
  }, [chapters]);
  const bankLoading =
    expectedTotalQuestions > 0 && questions.length < expectedTotalQuestions * 0.95;

  // Reset internal state
  const handleClose = () => {
    setScope("options");
    setSubMode("smart");
    setSelectedChapter(null);
    setSelectedTopic(null);
    setSelectedQuestionCount(25);
    setIsCustomCount(false);
    setCustomCountInput("25");
    setManuallySelectedIds(new Set());
    setQuestionSearchQuery("");
    setQuestionFilterTag("all");
    setChapterSearchQuery("");
    setTopicSearchQuery("");
    onClose();
  };

  const handleSelectScope = (newScope: TestScope) => {
    setScope(newScope);
    setSubMode("smart");
    setSelectedChapter(null);
    setSelectedTopic(null);
    setIsCustomCount(false);
    setManuallySelectedIds(new Set());
    setQuestionSearchQuery("");

    if (newScope === "all-chapters") {
      const qLen = Array.isArray(questions) ? questions.length : 0;
      setSelectedQuestionCount(Math.min(25, qLen));
      setCustomCountInput(String(Math.min(25, qLen)));
    } else if (newScope === "chapter-wise") {
      setSelectedQuestionCount(20);
      setCustomCountInput("20");
    } else if (newScope === "topic") {
      setSelectedQuestionCount("all");
      setCustomCountInput("10");
    }
  };

  // Determine current active question pool for manual selection
  const activeQuestionPool = useMemo(() => {
    if (scope === "all-chapters") {
      return questions;
    }
    if (scope === "chapter-wise" && selectedChapter) {
      const embedded = (selectedChapter.topics || []).flatMap((t) => t.questions || []);
      if (embedded.length > 0) return embedded;
      const topicIds = new Set((selectedChapter.topics || []).map((t) => t.id));
      return questions.filter((q) => q.chapterId === selectedChapter.id || (q.topicId && topicIds.has(q.topicId)));
    }
    if (scope === "topic" && selectedTopic) {
      const embedded = selectedTopic.questions || [];
      if (embedded.length > 0) return embedded;
      return questions.filter((q) => q.topicId === selectedTopic.id);
    }
    return [];
  }, [scope, selectedChapter, selectedTopic, questions]);

  // Filter questions for Custom Question Select view
  const filteredActiveQuestions = useMemo(() => {
    const q = questionSearchQuery.trim().toLowerCase();
    const list = activeQuestionPool.filter((item) => {
      if (q) {
        const matchText = (item.text || "").toLowerCase().includes(q);
        const matchConcept = (item.conceptName || "").toLowerCase().includes(q);
        const matchExp = (item.explanation || "").toLowerCase().includes(q);
        if (!matchText && !matchConcept && !matchExp) return false;
      }

      if (questionFilterTag !== "all") {
        const perf = effectivePerfStore ? effectivePerfStore[item.id] : undefined;
        const prog = progressStore ? progressStore[item.id] : undefined;

        if (questionFilterTag === "weak-area") {
          if (!perf || perf.lastResult !== "wrong") return false;
        } else if (questionFilterTag === "due-today") {
          if (!prog || prog.status !== "wrong") return false;
        }
      }

      return true;
    });

    // Final deduplication by ID
    const deduped = new Map<string, Question>();
    list.forEach(item => deduped.set(item.id, item));
    return Array.from(deduped.values());
  }, [activeQuestionPool, questionSearchQuery, questionFilterTag, effectivePerfStore, progressStore]);

  // Calculate effective count
  const getActiveQuestionCount = (totalAvailable: number): number => {
    if (totalAvailable <= 0) return 0;
    if (isCustomCount) {
      const parsed = parseInt(customCountInput, 10);
      if (isNaN(parsed) || parsed < 1) return 1;
      return Math.min(parsed, totalAvailable);
    }
    if (selectedQuestionCount === "all") {
      return totalAvailable;
    }
    return Math.min(selectedQuestionCount, totalAvailable);
  };

  // ──────────────────────────────────────────
  // START TEST ACTIONS
  // ──────────────────────────────────────────

  // Start with Smart Intelligent Selection
  const handleStartSmartTest = () => {
    const totalAvailable = activeQuestionPool.length;
    const targetCount = getActiveQuestionCount(totalAvailable);
    if (targetCount <= 0) return;

    const profile = loadUserProfile();
    if (!isUserAdmin(profile)) {
      const requiredKeys: Array<"custom_test" | "subject_tests" | "chapter_tests" | "topic_tests"> = [
        "custom_test",
        scope === "all-chapters" ? "subject_tests" : scope === "chapter-wise" ? "chapter_tests" : "topic_tests",
      ];
      for (const fk of requiredKeys) {
        const res = canAccess(fk, profile);
        if (!res.allowed) {
          window.dispatchEvent(
            new CustomEvent("disha_open_premium_modal", {
              detail: { trigger: fk, message: res.message },
            })
          );
          return;
        }
      }
      consumeFeatureQuota("custom_test", 1, profile).catch(() => {});
      if (requiredKeys[1]) consumeFeatureQuota(requiredKeys[1], 1, profile).catch(() => {});
    }

    let testType: "topic" | "chapter" | "all-chapters" = "all-chapters";
    let title = "All Chapters Test";
    let subtitle = `${targetCount} Questions Test`;
    let chapterId: string | undefined = undefined;
    let topicId: string | undefined = undefined;

    if (scope === "chapter-wise" && selectedChapter) {
      testType = "chapter";
      title = `${selectedChapter.title}`;
      subtitle = `Chapter ${selectedChapter.number} Test • ${targetCount} Questions`;
      chapterId = selectedChapter.id;
    } else if (scope === "topic" && selectedTopic && selectedChapter) {
      testType = "topic";
      title = `${selectedTopic.title}`;
      subtitle = `${selectedChapter.title} • Topic Test • ${targetCount} Questions`;
      chapterId = selectedChapter.id;
      topicId = selectedTopic.id;
    }

    // Call intelligent test generator behind the scenes
    const generated = generateIntelligentTest({
      type: testType,
      targetCount,
      allQuestions: questions,
      chapters,
      targetChapterId: chapterId,
      targetTopicId: topicId,
      perfStore: effectivePerfStore,
      progressStore,
    });

    onStartSession({
      title,
      subtitle,
      questionIds: generated.selectedQuestionIds,
      source: scope === "all-chapters" ? "all-chapters" : scope === "chapter-wise" ? "chapter" : "topic",
      chapterId,
      topicId,
      shuffleQuestions: true,
      isTestMode: true,
    });

    handleClose();
  };

  // Start with Manually Selected Questions
  const handleStartManualTest = () => {
    const selectedList = Array.from(manuallySelectedIds);
    if (selectedList.length === 0) return;

    const profile = loadUserProfile();
    if (!isUserAdmin(profile)) {
      const scopeKey = scope === "all-chapters" ? "subject_tests" : scope === "chapter-wise" ? "chapter_tests" : "topic_tests";
      for (const fk of ["custom_test", scopeKey] as const) {
        const res = canAccess(fk, profile);
        if (!res.allowed) {
          window.dispatchEvent(
            new CustomEvent("disha_open_premium_modal", {
              detail: { trigger: fk, message: res.message },
            })
          );
          return;
        }
      }
      consumeFeatureQuota("custom_test", 1, profile).catch(() => {});
      consumeFeatureQuota(scopeKey, 1, profile).catch(() => {});
    }

    let title = "Custom Selected Test";
    let subtitle = `${selectedList.length} Questions Selected`;
    let chapterId: string | undefined = undefined;
    let topicId: string | undefined = undefined;

    if (scope === "chapter-wise" && selectedChapter) {
      title = `${selectedChapter.title} (Custom)`;
      subtitle = `Chapter ${selectedChapter.number} • ${selectedList.length} Questions`;
      chapterId = selectedChapter.id;
    } else if (scope === "topic" && selectedTopic && selectedChapter) {
      title = `${selectedTopic.title} (Custom)`;
      subtitle = `${selectedChapter.title} • ${selectedList.length} Questions`;
      chapterId = selectedChapter.id;
      topicId = selectedTopic.id;
    }

    onStartSession({
      title,
      subtitle,
      questionIds: selectedList,
      source: scope === "all-chapters" ? "all-chapters" : scope === "chapter-wise" ? "chapter" : "topic",
      chapterId,
      topicId,
      shuffleQuestions: false,
      isTestMode: true,
    });

    handleClose();
  };

  // Toggle question selection
  const handleToggleQuestion = (qId: string) => {
    const next = new Set(manuallySelectedIds);
    if (next.has(qId)) next.delete(qId);
    else next.add(qId);
    setManuallySelectedIds(next);
  };

  // Select all visible / active questions
  const handleSelectAllQuestions = () => {
    const next = new Set(manuallySelectedIds);
    filteredActiveQuestions.forEach((q) => next.add(q.id));
    setManuallySelectedIds(next);
  };

  // Deselect all
  const handleDeselectAllQuestions = () => {
    setManuallySelectedIds(new Set());
  };

  // Filtered chapter and topic lists for empty-state handling
  const filteredChapters = useMemo(() => {
    const q = chapterSearchQuery.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      (ch) =>
        (ch.title || "").toLowerCase().includes(q) ||
        (ch.hindiTitle || "").toLowerCase().includes(q)
    );
  }, [chapters, chapterSearchQuery]);

  const hasMatchingTopics = useMemo(() => {
    const q = topicSearchQuery.trim().toLowerCase();
    return chapters.some((ch) =>
      (ch.topics || []).some(
        (t) =>
          !q ||
          (t.title || "").toLowerCase().includes(q) ||
          (t.hindiTitle || "").toLowerCase().includes(q)
      )
    );
  }, [chapters, topicSearchQuery]);

  if (!isOpen) return null;

  const smartTargetCount = getActiveQuestionCount(activeQuestionPool.length);

  return (
    <div className="fixed inset-0 z-50 bg-disha-bg-light dark:bg-ink-900 flex flex-col w-full h-full pt-[env(safe-area-inset-top,0px)] overflow-hidden">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Test"
        className="bg-disha-bg-light dark:bg-ink-900 w-full h-full flex flex-col overflow-hidden animate-in fade-in duration-150"
      >
        {/* Top Header */}
        <div className="border-b border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white/95 dark:bg-ink-800/95 md:backdrop-blur-xs flex-shrink-0">
          <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {scope !== "options" && (
                <button
                  type="button"
                  onClick={() => {
                    if (subMode === "custom-select") {
                      setSubMode("smart");
                    } else if (selectedTopic) {
                      setSelectedTopic(null);
                    } else if (selectedChapter) {
                      setSelectedChapter(null);
                    } else {
                      setScope("options");
                    }
                  }}
                  aria-label="Go back"
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}
              <div className="w-10 h-10 rounded-2xl bg-disha-purple flex items-center justify-center text-white shadow-sm shadow-disha-purple/25 shrink-0">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 dark:text-slate-50 text-base sm:text-lg leading-tight truncate">
                  {scope === "options"
                    ? "Create Test"
                    : scope === "all-chapters"
                    ? "All Chapters Test"
                    : scope === "chapter-wise"
                    ? selectedChapter
                      ? selectedChapter.title
                      : "Chapter-wise Test"
                    : selectedTopic
                    ? selectedTopic.title
                    : "Topic-wise Test"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                  {bankLoading
                    ? `Loading full question bank… (${questions.length} loaded)`
                    : `${questions.length} Total MCQs Available`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close create test"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200/80 dark:hover:bg-ink-600 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain overflow-x-hidden">
          <div className="max-w-2xl mx-auto w-full p-4 sm:p-6 pb-[calc(env(safe-area-inset-bottom,16px)+36px)] sm:pb-10 space-y-4">
            {scope === "options" && (
              <div className="space-y-3">
                <div className="p-3.5 bg-disha-purple/[0.06] dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/25 rounded-2xl text-xs text-slate-700 dark:text-slate-200 flex items-start sm:items-center gap-2.5 leading-relaxed">
                  <Sparkles className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    All tests support <strong className="text-slate-900 dark:text-white">Smart Balanced Selection</strong>,{" "}
                    <strong className="text-slate-900 dark:text-white">Custom Question Selection</strong>, and{" "}
                    <strong className="text-slate-900 dark:text-white">All Questions</strong>.
                  </span>
                </div>

                <div className="space-y-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleSelectScope("all-chapters")}
                    className="w-full text-left p-4 sm:p-4.5 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-card hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60 hover:shadow-md active:scale-[0.99] transition-[border-color,box-shadow,transform] group flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                          All Chapters Test
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {bankLoading
                            ? "Loading full question bank…"
                            : `Full syllabus coverage • ${questions.length} questions`}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-[color,transform] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectScope("chapter-wise")}
                    className="w-full text-left p-4 sm:p-4.5 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-card hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60 hover:shadow-md active:scale-[0.99] transition-[border-color,box-shadow,transform] group flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                          Chapter-wise Test
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Focus on a specific chapter ({chapters.length} chapters)
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-[color,transform] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectScope("topic")}
                    className="w-full text-left p-4 sm:p-4.5 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-card hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60 hover:shadow-md active:scale-[0.99] transition-[border-color,box-shadow,transform] group flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Target className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                          Topic-wise Test
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Micro-targeted practice on a single topic
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-[var(--disha-text-muted)] group-hover:text-disha-purple dark:group-hover:text-disha-purple-light group-hover:translate-x-0.5 transition-[color,transform] shrink-0" />
                  </button>
                </div>
              </div>
            )}

            {/* ────────────────────────────────────────── */}
            {/* 2. CHAPTER PICKER (FOR CHAPTER-WISE & TOPIC) */}
            {/* ────────────────────────────────────────── */}
            {scope === "chapter-wise" && !selectedChapter && (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--disha-text-muted)] pointer-events-none" />
                  <input
                    type="text"
                    value={chapterSearchQuery}
                    onChange={(e) => setChapterSearchQuery(e.target.value)}
                    placeholder="Search chapters..."
                    className="w-full min-h-[44px] pl-10 pr-9 py-2.5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl text-xs sm:text-sm shadow-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:border-disha-purple focus:outline-none text-slate-900 dark:text-slate-50 placeholder:text-slate-400"
                  />
                  {chapterSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setChapterSearchQuery("")}
                      aria-label="Clear chapter search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-[var(--disha-text-muted)] hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {filteredChapters.length === 0 ? (
                  <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      No matching chapters found
                    </p>
                    <button
                      type="button"
                      onClick={() => setChapterSearchQuery("")}
                      className="text-xs font-bold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredChapters.map((ch) => {
                      const embeddedCount = (ch.topics || []).flatMap((t) => t.questions || []).length;
                      const qCount = embeddedCount > 0 ? embeddedCount : questions.filter((q) => q.chapterId === ch.id).length;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setSelectedChapter(ch)}
                          className="w-full text-left p-4 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-xs hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-sm active:scale-[0.99] transition-[border-color,box-shadow,transform] flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-[12px] font-bold text-disha-purple dark:text-disha-purple-light uppercase tracking-wide">
                              Chapter {ch.number}
                            </span>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5 leading-snug">
                              {ch.title}
                            </h4>
                            {ch.hindiTitle && (
                              <span className="block text-xs text-slate-500 dark:text-slate-400 font-hindi mt-0.5">
                                {ch.hindiTitle}
                              </span>
                            )}
                          </div>
                          <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-800 dark:text-slate-200 text-xs font-semibold tabular-nums whitespace-nowrap shrink-0">
                            {qCount} MCQs
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {scope === "topic" && !selectedTopic && (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--disha-text-muted)] pointer-events-none" />
                  <input
                    type="text"
                    value={topicSearchQuery}
                    onChange={(e) => setTopicSearchQuery(e.target.value)}
                    placeholder="Search topics..."
                    className="w-full min-h-[44px] pl-10 pr-9 py-2.5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl text-xs sm:text-sm shadow-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:border-disha-purple focus:outline-none text-slate-900 dark:text-slate-50 placeholder:text-slate-400"
                  />
                  {topicSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setTopicSearchQuery("")}
                      aria-label="Clear topic search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-[var(--disha-text-muted)] hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {!hasMatchingTopics ? (
                  <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-center space-y-2">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      No matching topics found
                    </p>
                    <button
                      type="button"
                      onClick={() => setTopicSearchQuery("")}
                      className="text-xs font-bold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {chapters.map((ch) => {
                      const q = topicSearchQuery.trim().toLowerCase();
                      const filteredTopics = (ch.topics || []).filter(
                        (t) =>
                          !q ||
                          (t.title || "").toLowerCase().includes(q) ||
                          (t.hindiTitle || "").toLowerCase().includes(q)
                      );
                      if (filteredTopics.length === 0) return null;

                      return (
                        <div key={ch.id} className="space-y-2">
                          <div className="text-[12px] font-bold text-disha-purple dark:text-disha-purple-light uppercase tracking-wide px-1">
                            Chapter {ch.number}: {ch.title}
                          </div>
                          <div className="space-y-2">
                            {filteredTopics.map((top, topIdx) => {
                              const tCount =
                                (top.questions || []).length > 0
                                  ? (top.questions || []).length
                                  : questions.filter((item) => item.topicId === top.id).length;
                              return (
                                <button
                                  key={`${top.id}-${topIdx}`}
                                  type="button"
                                  onClick={() => {
                                    setSelectedChapter(ch);
                                    setSelectedTopic(top);
                                  }}
                                  className="w-full text-left p-3.5 sm:p-4 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-xs hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-sm active:scale-[0.99] transition-[border-color,box-shadow,transform] flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                                >
                                  <div className="min-w-0 flex-1">
                                    <h5 className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug">
                                      {top.title}
                                    </h5>
                                    {top.hindiTitle && (
                                      <span className="block text-xs text-slate-500 dark:text-slate-400 font-hindi mt-0.5">
                                        {top.hindiTitle}
                                      </span>
                                    )}
                                  </div>
                                  <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200 text-xs font-semibold tabular-nums whitespace-nowrap shrink-0">
                                    {tCount} MCQs
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {(scope === "all-chapters" ||
              (scope === "chapter-wise" && selectedChapter) ||
              (scope === "topic" && selectedTopic)) && (
              <div className="space-y-4 sm:space-y-5">
                {/* Mode Toggle */}
                <div className="flex rounded-2xl p-1.5 bg-slate-100 dark:bg-ink-800/80 border border-slate-200 dark:border-ink-600 gap-1">
                  <button
                    type="button"
                    onClick={() => setSubMode("smart")}
                    className={`flex-1 min-h-[40px] py-2 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                      subMode === "smart"
                        ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Smart Balanced</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubMode("custom-select");
                      if (manuallySelectedIds.size === 0) {
                        const initialSet = new Set(
                          activeQuestionPool.slice(0, 15).map((q) => q.id)
                        );
                        setManuallySelectedIds(initialSet);
                      }
                    }}
                    className={`flex-1 min-h-[40px] py-2 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                      subMode === "custom-select"
                        ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Custom Select</span>
                  </button>
                </div>

                {subMode === "smart" && (
                  <div className="bg-white dark:bg-ink-800 rounded-[20px] p-5 sm:p-6 border border-slate-200 dark:border-ink-600 shadow-card space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-50 uppercase tracking-wider">
                          Select Question Count
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Balanced mix of weak areas and revision concepts.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-ink-700 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap shrink-0">
                        Pool: {activeQuestionPool.length}
                      </span>
                    </div>

                    {activeQuestionPool.length === 0 && (
                      <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl text-xs font-medium text-amber-900 dark:text-amber-200 leading-relaxed">
                        No questions are available for this selection yet. Please choose another topic or switch to <span className="font-bold">All Chapters</span>.
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {[10, 15, 20, 25, 30, 50]
                        .filter((cnt) => cnt <= activeQuestionPool.length)
                        .map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              setSelectedQuestionCount(cnt);
                              setIsCustomCount(false);
                            }}
                            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-ui cursor-pointer tabular-nums ${
                              !isCustomCount && selectedQuestionCount === cnt
                                ? "bg-disha-purple text-white shadow-sm shadow-disha-purple/25"
                                : "bg-slate-100 dark:bg-ink-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-ink-600"
                            }`}
                          >
                            {cnt} Questions
                          </button>
                        ))}

                      <button
                        type="button"
                        disabled={activeQuestionPool.length === 0}
                        onClick={() => {
                          setSelectedQuestionCount("all");
                          setIsCustomCount(false);
                        }}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-ui cursor-pointer tabular-nums disabled:opacity-50 disabled:cursor-not-allowed ${
                          !isCustomCount && selectedQuestionCount === "all" && activeQuestionPool.length > 0
                            ? "bg-disha-purple text-white shadow-sm shadow-disha-purple/25"
                            : "bg-slate-100 dark:bg-ink-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-ink-600"
                        }`}
                      >
                        All ({activeQuestionPool.length})
                      </button>

                      <button
                        type="button"
                        disabled={activeQuestionPool.length === 0}
                        onClick={() => setIsCustomCount(true)}
                        className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-ui cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isCustomCount && activeQuestionPool.length > 0
                            ? "bg-disha-purple text-white shadow-sm shadow-disha-purple/25"
                            : "bg-slate-100 dark:bg-ink-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-ink-600"
                        }`}
                      >
                        Custom Count
                      </button>
                    </div>

                    {isCustomCount && activeQuestionPool.length > 0 && (
                      <div className="p-3.5 bg-disha-bg-light dark:bg-ink-700/80 rounded-2xl border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          Enter count (1 – {activeQuestionPool.length}):
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={Math.max(1, activeQuestionPool.length)}
                          value={customCountInput}
                          onChange={(e) => setCustomCountInput(e.target.value)}
                          className="w-24 min-h-[40px] px-3 py-1.5 bg-white dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-sm font-bold text-center text-slate-900 dark:text-slate-50 tabular-nums focus:ring-2 focus:ring-disha-purple/30 focus:border-disha-purple focus:outline-none"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={smartTargetCount === 0}
                      onClick={handleStartSmartTest}
                      className="w-full min-h-[48px] py-3.5 px-5 bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-2xl shadow-lg shadow-disha-purple/25 flex items-center justify-center gap-2 transition-[background-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Start Smart Test ({smartTargetCount} Questions)</span>
                    </button>
                  </div>
                )}

                {subMode === "custom-select" && (
                  <div className="space-y-4">
                    <div className="bg-white dark:bg-ink-800 rounded-[20px] p-4 border border-slate-200 dark:border-ink-600 shadow-card space-y-3">
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--disha-text-muted)] pointer-events-none" />
                          <input
                            type="text"
                            value={questionSearchQuery}
                            onChange={(e) => setQuestionSearchQuery(e.target.value)}
                            placeholder="Search questions or concepts..."
                            className="w-full min-h-[44px] pl-10 pr-8 py-2 bg-disha-bg-light dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:ring-2 focus:ring-disha-purple/30 focus:border-disha-purple focus:outline-none"
                          />
                          {questionSearchQuery && (
                            <button
                              type="button"
                              onClick={() => setQuestionSearchQuery("")}
                              aria-label="Clear question search"
                              className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-[var(--disha-text-muted)] hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <select
                          value={questionFilterTag}
                          onChange={(e) => setQuestionFilterTag(e.target.value)}
                          className="min-h-[44px] bg-disha-bg-light dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-xs sm:text-sm font-medium px-3 py-2 text-slate-900 dark:text-slate-200 focus:ring-2 focus:ring-disha-purple/30 focus:border-disha-purple focus:outline-none cursor-pointer"
                        >
                          <option value="all">All Tags</option>
                          <option value="weak-area">Weak Areas</option>
                          <option value="due-today">Revision Due</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 text-xs">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSelectAllQuestions}
                            className="px-3 py-1.5 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light font-bold hover:opacity-85 transition-opacity cursor-pointer"
                          >
                            Select All ({filteredActiveQuestions.length})
                          </button>
                          <button
                            type="button"
                            onClick={handleDeselectAllQuestions}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-200/70 dark:hover:bg-ink-600 transition-colors cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>

                        <span className="font-bold text-disha-purple dark:text-disha-purple-light tabular-nums">
                          {manuallySelectedIds.size} Selected
                        </span>
                      </div>
                    </div>

                    {filteredActiveQuestions.length === 0 ? (
                      <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-center space-y-2">
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          No questions match your filter
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setQuestionSearchQuery("");
                            setQuestionFilterTag("all");
                          }}
                          className="text-xs font-bold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer"
                        >
                          Reset filters
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[420px] sm:max-h-[480px] overflow-y-auto pr-1">
                        {filteredActiveQuestions.map((q, idx) => {
                          const isSelected = manuallySelectedIds.has(q.id);
                          const perf = effectivePerfStore[q.id];
                          const isWeak = perf && perf.lastResult === "wrong";

                          return (
                            <div
                              key={`${q.id}-${idx}`}
                              onClick={() => handleToggleQuestion(q.id)}
                              className={`p-3.5 sm:p-4 rounded-2xl border transition-[border-color,background-color,box-shadow] cursor-pointer shadow-xs space-y-2 ${
                                isSelected
                                  ? "bg-disha-purple/[0.06] dark:bg-disha-purple/15 border-disha-purple dark:border-disha-purple-light"
                                  : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50"
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  aria-label={isSelected ? "Deselect question" : "Select question"}
                                  className="mt-0.5 text-disha-purple dark:text-disha-purple-light shrink-0"
                                >
                                  {isSelected ? (
                                    <CheckSquare className="w-5 h-5 fill-disha-purple text-white" />
                                  ) : (
                                    <Square className="w-5 h-5 text-[var(--disha-text-muted)]" />
                                  )}
                                </button>

                                <div className="flex-1 min-w-0 space-y-1.5">
                                  <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-50 font-hindi leading-relaxed">
                                    {q.text}
                                  </p>

                                  {(q.conceptName || isWeak) && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {q.conceptName && (
                                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light text-[12px] font-semibold">
                                          {q.conceptName}
                                        </span>
                                      )}
                                      {isWeak && (
                                        <span className="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 text-[12px] font-bold">
                                          Weak Area
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleStartManualTest}
                      disabled={manuallySelectedIds.size === 0}
                      className="w-full min-h-[48px] py-3.5 px-5 bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-2xl shadow-lg shadow-disha-purple/25 flex items-center justify-center gap-2 transition-[background-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2"
                    >
                      <Play className="w-4 h-4 fill-white" />
                      <span>Start Test with Selected ({manuallySelectedIds.size} Questions)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateTestModal;
