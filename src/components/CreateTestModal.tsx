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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#F8FAFC] dark:bg-ink-900 flex flex-col w-full h-full pt-[env(safe-area-inset-top,0px)] overflow-hidden">
      <div 
        role="dialog"
        aria-modal="true"
        aria-label="Create Test"
        className="bg-[#F8FAFC] dark:bg-ink-900 w-full h-full flex flex-col overflow-hidden animate-in fade-in duration-150"
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between bg-white dark:bg-ink-800 flex-shrink-0">
          <div className="flex items-center gap-3">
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
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-disha-purple flex items-center justify-center text-white shadow-sm shrink-0">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-50 text-sm sm:text-base">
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
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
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
            className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto overscroll-y-contain p-3.5 sm:p-6 pb-[calc(env(safe-area-inset-bottom,16px)+36px)] sm:pb-8 space-y-4 overflow-x-hidden">
          {scope === "options" && (
            <div className="space-y-2.5">
              <div className="p-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light flex-shrink-0" />
                <span>
                  All tests support <strong>Smart Balanced Selection</strong>, <strong>Custom Question Selection</strong>, and <strong>All Questions</strong>.
                </span>
              </div>

              <button
                onClick={() => handleSelectScope("all-chapters")}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-md transition-ui group flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center font-bold">
                    <BookOpen className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors">
                      All Chapters Test
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {bankLoading
                        ? "Loading full question bank…"
                        : `Full coverage (${questions.length} total questions)`}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors" />
              </button>

              <button
                onClick={() => handleSelectScope("chapter-wise")}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-md transition-ui group flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-disha-purple/15 text-disha-purple flex items-center justify-center font-bold">
                    <Layers className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors">
                      Chapter-wise Test
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Focus on a specific chapter
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors" />
              </button>

              <button
                onClick={() => handleSelectScope("topic")}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-md transition-ui group flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold">
                    <Target className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-slate-50 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors">
                      Topic-wise Test
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Micro-targeted practice
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple dark:group-hover:text-disha-purple transition-colors" />
              </button>
            </div>
          )}

          {/* ────────────────────────────────────────── */}
          {/* 2. CHAPTER PICKER (FOR CHAPTER-WISE & TOPIC) */}
          {/* ────────────────────────────────────────── */}
          {scope === "chapter-wise" && !selectedChapter && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={chapterSearchQuery}
                  onChange={(e) => setChapterSearchQuery(e.target.value)}
                  placeholder="Search chapters..."
                  className="w-full pl-9 pr-3 py-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:outline-none text-slate-900 dark:text-slate-50"
                />
              </div>

              <div className="space-y-2">
                {chapters
                  .filter((ch) =>
                    (ch.title || "").toLowerCase().includes(chapterSearchQuery.toLowerCase()) ||
                    (ch.hindiTitle || "").toLowerCase().includes(chapterSearchQuery.toLowerCase())
                  )
                  .map((ch) => {
                    const embeddedCount = (ch.topics || []).flatMap((t) => t.questions || []).length;
                    const qCount = embeddedCount > 0 ? embeddedCount : questions.filter((q) => q.chapterId === ch.id).length;
                    return (
                      <button
                        key={ch.id}
                        onClick={() => setSelectedChapter(ch)}
                        className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 hover:shadow-sm transition-ui flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <span className="text-[11px] font-bold text-disha-purple dark:text-disha-purple-light uppercase">
                            Chapter {ch.number}
                          </span>
                          <h4 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                            {ch.title}
                          </h4>
                          <span className="text-[11px] text-slate-500 font-hindi">
                            {ch.hindiTitle}
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-300 text-xs font-semibold tabular-nums">
                          {qCount} Questions
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {scope === "topic" && !selectedTopic && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={topicSearchQuery}
                  onChange={(e) => setTopicSearchQuery(e.target.value)}
                  placeholder="Search topics..."
                  className="w-full pl-9 pr-3 py-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:outline-none text-slate-900 dark:text-slate-50"
                />
              </div>

              <div className="space-y-4">
                {chapters.map((ch) => {
                  const filteredTopics = (ch.topics || []).filter(
                    (t) =>
                      (t.title || "").toLowerCase().includes(topicSearchQuery.toLowerCase()) ||
                      (t.hindiTitle || "").toLowerCase().includes(topicSearchQuery.toLowerCase())
                  );
                  if (filteredTopics.length === 0) return null;

                  return (
                    <div key={ch.id} className="space-y-1.5">
                      <div className="text-[11px] font-bold text-disha-purple dark:text-disha-purple-light uppercase px-1">
                        Chapter {ch.number}: {ch.title}
                      </div>
                      <div className="space-y-1.5">
                        {filteredTopics.map((top, topIdx) => (
                          <button
                            key={`${top.id}-${topIdx}`}
                            onClick={() => {
                              setSelectedChapter(ch);
                              setSelectedTopic(top);
                            }}
                            className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-ui flex items-center justify-between cursor-pointer"
                          >
                            <div>
                              <h5 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                                {top.title}
                              </h5>
                              <span className="text-[11px] text-slate-500 font-hindi">
                                {top.hindiTitle}
                              </span>
                            </div>
                            <span className="text-xs font-semibold text-slate-500 tabular-nums">
                              {(top.questions || []).length > 0
                                ? (top.questions || []).length
                                : questions.filter((q) => q.topicId === top.id).length}{" "}
                              Questions
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(scope === "all-chapters" ||
            (scope === "chapter-wise" && selectedChapter) ||
            (scope === "topic" && selectedTopic)) && (
            <div className="space-y-5">
              {/* Mode Toggle */}
              <div className="flex rounded-xl p-1 bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600">
                <button
                  onClick={() => setSubMode("smart")}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                    subMode === "smart"
                      ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-disha-purple-light shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Smart Balanced Selection
                </button>
                <button
                  onClick={() => {
                    setSubMode("custom-select");
                    if (manuallySelectedIds.size === 0) {
                      const initialSet = new Set(
                        activeQuestionPool.slice(0, 15).map((q) => q.id)
                      );
                      setManuallySelectedIds(initialSet);
                    }
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                    subMode === "custom-select"
                      ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-disha-purple-light shadow-sm"
                      : "text-slate-600 dark:text-slate-400"
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  Custom Question Select
                </button>
              </div>

              {subMode === "smart" && (
                <div className="bg-white dark:bg-ink-800 rounded-[20px] p-5 border border-slate-200 dark:border-ink-600 shadow-sm space-y-5">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-slate-50 uppercase tracking-wider">
                      Select Question Count
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Balanced mix of weak areas and revision concepts.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[10, 15, 20, 25, 30, 50]
                      .filter((cnt) => cnt <= activeQuestionPool.length)
                      .map((cnt) => (
                        <button
                          key={cnt}
                          onClick={() => {
                            setSelectedQuestionCount(cnt);
                            setIsCustomCount(false);
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer tabular-nums ${
                            !isCustomCount && selectedQuestionCount === cnt
                              ? "bg-disha-purple dark:bg-disha-purple text-white shadow-sm"
                              : "bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-300 hover:bg-slate-200/60"
                          }`}
                        >
                          {cnt} Questions
                        </button>
                      ))}

                    <button
                      onClick={() => {
                        setSelectedQuestionCount("all");
                        setIsCustomCount(false);
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer tabular-nums ${
                        !isCustomCount && selectedQuestionCount === "all"
                          ? "bg-disha-purple dark:bg-disha-purple text-white shadow-sm"
                          : "bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-300 hover:bg-slate-200/60"
                      }`}
                    >
                      All Questions ({activeQuestionPool.length})
                    </button>

                    <button
                      onClick={() => setIsCustomCount(true)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                        isCustomCount
                          ? "bg-disha-purple dark:bg-disha-purple text-white shadow-sm"
                          : "bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-300 hover:bg-slate-200/60"
                      }`}
                    >
                      Custom Count
                    </button>
                  </div>

                  {isCustomCount && (
                    <div className="p-3 bg-[#F8FAFC] dark:bg-ink-700 rounded-xl border border-slate-200 dark:border-ink-600 flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        Enter count (1 - {activeQuestionPool.length}):
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={activeQuestionPool.length}
                        value={customCountInput}
                        onChange={(e) => setCustomCountInput(e.target.value)}
                        className="w-24 px-3 py-1.5 bg-white dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-lg text-xs font-bold text-center text-slate-900 dark:text-slate-50 tabular-nums"
                      />
                    </div>
                  )}

                  <button
                    onClick={handleStartSmartTest}
                    className="w-full py-3 bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg shadow-disha-purple/20 dark:shadow-disha-purple/20 flex items-center justify-center gap-2 transition-ui active:scale-98 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    Start Smart Test ({getActiveQuestionCount(activeQuestionPool.length)} Questions)
                  </button>
                </div>
              )}

              {subMode === "custom-select" && (
                <div className="space-y-4">
                  <div className="bg-white dark:bg-ink-800 rounded-[20px] p-4 border border-slate-200 dark:border-ink-600 shadow-sm space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={questionSearchQuery}
                          onChange={(e) => setQuestionSearchQuery(e.target.value)}
                          placeholder="Search questions or concepts..."
                          className="w-full pl-9 pr-3 py-2 bg-[#F8FAFC] dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-xs text-slate-900 dark:text-slate-50"
                        />
                      </div>

                      <select
                        value={questionFilterTag}
                        onChange={(e) => setQuestionFilterTag(e.target.value)}
                        className="bg-[#F8FAFC] dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-xs px-3 py-2 text-slate-900 dark:text-slate-300"
                      >
                        <option value="all">All Tags</option>
                        <option value="weak-area">Weak Areas</option>
                        <option value="due-today">Revision Due</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-ink-600 text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handleSelectAllQuestions}
                          className="px-2.5 py-1 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light font-bold hover:opacity-80 cursor-pointer"
                        >
                          Select All ({filteredActiveQuestions.length})
                        </button>
                        <button
                          onClick={handleDeselectAllQuestions}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-400 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>

                      <span className="font-bold text-disha-purple dark:text-disha-purple-light tabular-nums">
                        {manuallySelectedIds.size} Selected
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {filteredActiveQuestions.map((q, idx) => {
                      const isSelected = manuallySelectedIds.has(q.id);
                      const perf = effectivePerfStore[q.id];
                      const isWeak = perf && perf.lastResult === "wrong";

                      return (
                        <div
                          key={`${q.id}-${idx}`}
                          onClick={() => handleToggleQuestion(q.id)}
                          className={`p-3.5 rounded-xl border transition-ui cursor-pointer shadow-xs space-y-2 ${
                            isSelected
                              ? "bg-disha-purple/5 dark:bg-disha-purple/10 border-disha-purple dark:border-disha-purple-light"
                              : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 hover:border-disha-purple-light"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              className="mt-0.5 text-disha-purple dark:text-disha-purple-light flex-shrink-0"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 fill-disha-purple dark:fill-disha-purple text-white" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-400" />
                              )}
                            </button>

                            <div className="flex-1 space-y-1">
                              <p className="text-xs font-medium text-slate-900 dark:text-slate-50 font-hindi leading-relaxed">
                                {q.text}
                              </p>

                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {q.conceptName && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light text-[11px] font-semibold">
                                    {q.conceptName}
                                  </span>
                                )}
                                {isWeak && (
                                  <span className="px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-[11px] font-bold">
                                    Weak Area
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    onClick={handleStartManualTest}
                    disabled={manuallySelectedIds.size === 0}
                    className="w-full py-3 bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white font-bold text-xs sm:text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-ui active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    Start Test with Selected ({manuallySelectedIds.size} Questions)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateTestModal;
