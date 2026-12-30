import React, { useState, useMemo } from "react";
import { AppIcon } from "./ui/AppIcon";
import { Switch } from "./ui/Switch";
import { RangeSlider } from "./ui/RangeSlider";
import {
  X,
  Zap,
  Sliders,
  BookOpen,
  Folder,
  Layers,
  BarChart2,
  AlertCircle,
  ArrowRight,
  Flame,
  ChevronDown,
} from "lucide-react";
import { Chapter, Question, MCQSession, PerformanceStore, Subject } from "../types";
import { selectSmartTestQuestions } from "../utils/smartPriority";
import {
  getSubjectDisplayName,
  getChapterDisplayName,
  getTopicDisplayName,
} from "../utils/curriculumUtils";

interface CustomSmartTestModalProps {
  chapters: Chapter[];
  allQuestions: Question[];
  perfStore: PerformanceStore;
  subjects?: Subject[];
  onClose: () => void;
  onStartTest: (session: MCQSession) => void;
}

export const CustomSmartTestModal: React.FC<CustomSmartTestModalProps> = ({
  chapters,
  allQuestions,
  perfStore,
  subjects = [],
  onClose,
  onStartTest,
}) => {
  // Config state
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [selectedChapterId, setSelectedChapterId] = useState<string>("all");
  const [selectedTopicId, setSelectedTopicId] = useState<string>("all");
  const [questionCountType, setQuestionCountType] = useState<number | "custom">(20);
  const [customCount, setCustomCount] = useState<number>(25);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard" | "mixed">("mixed");
  const [questionSource, setQuestionSource] = useState<"new" | "attempted" | "both">("both");
  const [smartPriorityEnabled, setSmartPriorityEnabled] = useState<boolean>(true);

  // Available topics for selected chapter
  const currentChapter = useMemo(() => {
    if (selectedChapterId === "all") return null;
    return chapters.find((c) => c.id === selectedChapterId) || null;
  }, [chapters, selectedChapterId]);

  const availableTopics = useMemo(() => {
    if (!currentChapter) return [];
    return currentChapter.topics || [];
  }, [currentChapter]);

  // Compute selection outcome dynamically
  const testSelectionResult = useMemo(() => {
    return selectSmartTestQuestions(allQuestions, perfStore, {
      subjectId: selectedSubject,
      chapterId: selectedChapterId,
      topicId: selectedTopicId,
      questionCount: questionCountType,
      customCount,
      difficulty,
      questionSource,
      smartPriorityEnabled,
    });
  }, [
    allQuestions,
    perfStore,
    selectedSubject,
    selectedChapterId,
    selectedTopicId,
    questionCountType,
    customCount,
    difficulty,
    questionSource,
    smartPriorityEnabled,
  ]);

  const { selectedQuestions, totalAvailable, isPoolLimited, categoryCounts } = testSelectionResult;
  const requestedCount = questionCountType === "custom" ? customCount : Number(questionCountType);

  // Count high priority questions available for learning insight badge
  const priorityQuestionsCount = categoryCounts.high + categoryCounts.medium;

  const handleCreateTest = (overrideCount?: number) => {
    let finalQuestions = selectedQuestions;
    if (overrideCount && overrideCount < selectedQuestions.length) {
      finalQuestions = selectedQuestions.slice(0, overrideCount);
    }

    if (finalQuestions.length === 0) return;

    // Determine descriptive subtitle
    let sub = "Custom Test";
    if (selectedSubject !== "all") {
      const subj = subjects.find((s) => s.id === selectedSubject);
      if (subj) sub = subj.name || subj.hindiName || "Subject Test";
    }
    if (selectedChapterId !== "all" && currentChapter) {
      sub = `Ch ${currentChapter.number}: ${currentChapter.title}`;
      if (selectedTopicId !== "all") {
        const topic = (currentChapter.topics || []).find((t) => t.id === selectedTopicId);
        if (topic) sub += ` • ${topic.title}`;
      }
    } else if (selectedSubject === "all") {
      sub = "All Chapters Comprehensive";
    }

    const testId = `smart-test-${Date.now()}`;

    const session: MCQSession = {
      title: "Custom Smart Test",
      subtitle: sub,
      questionIds: finalQuestions.map((q) => q.id),
      source: "custom-smart",
      chapterId: selectedChapterId !== "all" ? selectedChapterId : undefined,
      topicId: selectedTopicId !== "all" ? selectedTopicId : undefined,
      isTestMode: true,
      isSmartTest: true,
      smartPriorityEnabled,
      testId,
      shuffleQuestions: true,
    };

    onStartTest(session);
  };

  return (
    <div
      id="custom-smart-test-modal"
      className="fixed inset-0 z-50 bg-disha-bg-light dark:bg-ink-900 flex flex-col w-full h-full pt-[env(safe-area-inset-top,0px)] overflow-hidden animate-in fade-in duration-150"
    >
      <div 
        role="dialog"
        aria-modal="true"
        aria-label="Custom Smart Test"
        className="bg-disha-bg-light dark:bg-ink-900 w-full h-full overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="border-b border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white/95 dark:bg-ink-800/95 md:backdrop-blur-xs shrink-0">
          <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-2xl bg-disha-purple text-white flex items-center justify-center shadow-sm shadow-disha-purple/25 shrink-0">
                <AppIcon name="custom-test" size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 leading-tight">
                    Custom Smart Test
                  </h2>
                  <span className="text-xs font-bold tracking-wide bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light px-2 py-0.5 rounded-full border border-disha-purple/20">
                    SMART PRIORITY
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug truncate">
                  Personalized test tuned to your question accuracy.
                </p>
              </div>
            </div>
            <button
              id="btn-close-smart-test-modal"
              type="button"
              onClick={onClose}
              aria-label="Close smart test modal"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200/80 dark:hover:bg-ink-600 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Configuration Form */}
        <div className="overflow-y-auto overscroll-y-contain flex-1">
          <div className="max-w-2xl mx-auto w-full p-4 sm:p-6 space-y-5">
            {/* 1. Subject Selector */}
            <div className="space-y-1.5" id="section-subject">
              <label className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                <span>Subject</span>
              </label>
              <div className="relative">
                <select
                  id="select-smart-test-subject"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="w-full min-h-[46px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-slate-300 dark:hover:border-ink-500 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50 shadow-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:border-disha-purple focus:outline-none transition-[border-color,box-shadow] cursor-pointer"
                >
                  <option value="all">All Subjects Combined</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {getSubjectDisplayName(sub)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 2. Chapter Selector */}
            <div className="space-y-1.5" id="section-chapter">
              <label className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                <span>Chapter</span>
              </label>
              <select
                id="select-smart-test-chapter"
                value={selectedChapterId}
                onChange={(e) => {
                  setSelectedChapterId(e.target.value);
                  setSelectedTopicId("all");
                }}
                className="w-full min-h-[46px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-slate-300 dark:hover:border-ink-500 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-50 shadow-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:border-disha-purple focus:outline-none transition-[border-color,box-shadow] cursor-pointer"
              >
                <option value="all">All Chapters ({chapters.length} Chapters Combined)</option>
                {chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    Chapter {ch.number}: {getChapterDisplayName(ch)}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Topic Selector (conditionally enabled or populated) */}
            {selectedChapterId !== "all" && (
              <div className="space-y-1.5 animate-in fade-in duration-150" id="section-topic">
                <label className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                  <span>Topic</span>
                </label>
                <select
                  id="select-smart-test-topic"
                  value={selectedTopicId}
                  onChange={(e) => setSelectedTopicId(e.target.value)}
                  className="w-full min-h-[46px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-slate-300 dark:hover:border-ink-500 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-50 shadow-xs focus:ring-2 focus:ring-disha-purple/30 dark:focus:ring-disha-purple-light/30 focus:border-disha-purple focus:outline-none transition-[border-color,box-shadow] cursor-pointer"
                >
                  <option value="all">All Topics in this Chapter ({availableTopics.length} Topics)</option>
                  {availableTopics.map((tp, tpIdx) => (
                    <option key={`${tp.id}-${tpIdx}`} value={tp.id}>
                      {getTopicDisplayName(tp)} ({(tp.questions || []).length} MCQs)
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 4. Number of Questions */}
            <div className="space-y-2.5" id="section-question-count">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                  <span>Number of Questions</span>
                </label>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 text-xs text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                  {allQuestions.length === 0 ? "Loading bank…" : `Pool: ${totalAvailable}`}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {[10, 20, 30, 50].map((count) => (
                  <button
                    key={count}
                    type="button"
                    id={`btn-count-${count}`}
                    onClick={() => setQuestionCountType(count)}
                    className={`min-h-[44px] py-2 px-1 rounded-xl font-bold text-xs sm:text-sm transition-ui cursor-pointer tabular-nums ${
                      questionCountType === count
                        ? "bg-disha-purple text-white shadow-sm shadow-disha-purple/25"
                        : "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-200 hover:border-disha-purple/40"
                    }`}
                  >
                    {count}
                  </button>
                ))}

                <button
                  type="button"
                  id="btn-count-custom"
                  onClick={() => setQuestionCountType("custom")}
                  className={`min-h-[44px] py-2 px-1.5 rounded-xl font-bold text-xs transition-ui cursor-pointer ${
                    questionCountType === "custom"
                      ? "bg-disha-purple text-white shadow-sm shadow-disha-purple/25"
                      : "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-200 hover:border-disha-purple/40"
                  }`}
                >
                  Custom
                </button>
              </div>

              {/* Inline Custom Input + Tactile Range Slider */}
              {questionCountType === "custom" && (() => {
                const maxCustomCount = Math.min(100, Math.max(5, totalAvailable));
                return (
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs mt-2 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Custom Count <span className="text-slate-500 dark:text-slate-400 font-normal tabular-nums">(5 – {maxCustomCount})</span>
                      </span>
                      <input
                        id="input-custom-question-count"
                        type="number"
                        min={5}
                        max={maxCustomCount}
                        value={customCount}
                        onChange={(e) => setCustomCount(Math.min(maxCustomCount, Math.max(5, parseInt(e.target.value) || 5)))}
                        className="w-24 min-h-[40px] bg-disha-bg-light dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl px-2.5 py-1 text-sm font-bold text-center text-slate-900 dark:text-slate-50 focus:ring-2 focus:ring-disha-purple/30 focus:border-disha-purple focus:outline-none tabular-nums"
                      />
                    </div>
                    <RangeSlider
                      id="slider-custom-question-count"
                      label="Custom question count"
                      min={5}
                      max={maxCustomCount}
                      step={1}
                      unit=" Qs"
                      value={Math.min(maxCustomCount, Math.max(5, customCount))}
                      onChange={(next) => setCustomCount(next)}
                    />
                  </div>
                );
              })()}
            </div>

            {/* 5 & 6. Progressive Disclosure: Advanced Filters (Difficulty & Question Source) */}
            <div className="rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 shadow-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
                className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-ink-700/50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
                  <span>Advanced Filters</span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 capitalize">
                    ({difficulty} · {questionSource})
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[var(--disha-text-muted)] transition-transform duration-200 ${
                    showAdvanced ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showAdvanced && (
                <div className="p-4 pt-3 space-y-4 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 bg-slate-50/50 dark:bg-ink-900/30">
                  {/* 5. Difficulty Selection */}
                  <div className="space-y-2" id="section-difficulty">
                    <label className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                      <span>Difficulty</span>
                    </label>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {[
                        { id: "mixed", label: "Mixed" },
                        { id: "easy", label: "Easy" },
                        { id: "medium", label: "Medium" },
                        { id: "hard", label: "Hard" },
                      ].map((diff) => (
                        <button
                          key={diff.id}
                          type="button"
                          id={`btn-diff-${diff.id}`}
                          onClick={() => setDifficulty(diff.id as any)}
                          className={`min-h-[42px] py-2 px-1 rounded-xl text-xs font-bold transition-ui cursor-pointer capitalize ${
                            difficulty === diff.id
                              ? "bg-disha-purple text-white shadow-sm shadow-disha-purple/25"
                              : "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:border-disha-purple/40"
                          }`}
                        >
                          {diff.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 6. Question Source */}
                  <div className="space-y-2" id="section-question-source">
                    <label className="text-xs font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                      <BarChart2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Question Source</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "both", label: "Smart Mix", desc: "New + Attempted" },
                        { id: "attempted", label: "Attempted", desc: "For Revision" },
                        { id: "new", label: "New Only", desc: "Never Seen" },
                      ].map((src) => (
                        <button
                          key={src.id}
                          type="button"
                          id={`btn-source-${src.id}`}
                          onClick={() => setQuestionSource(src.id as any)}
                          className={`min-h-[48px] p-2.5 rounded-2xl border text-left transition-[border-color,background-color,box-shadow] cursor-pointer ${
                            questionSource === src.id
                              ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-slate-50 shadow-xs"
                              : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-900 dark:text-slate-300 hover:border-disha-purple/40"
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">{src.label}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                            {src.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 7. Smart Priority Card & Switch */}
            <div
              id="card-smart-priority"
              className="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-disha-purple/30 dark:border-disha-purple-light/30 shadow-card space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 mt-0.5">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50">
                        Smart Priority Engine
                      </span>
                      <span
                        id="badge-smart-priority-status"
                        className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                          smartPriorityEnabled
                            ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                            : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-400"
                        }`}
                      >
                        {smartPriorityEnabled ? "ENABLED" : "OFF"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      Prioritizes unattempted, previously wrong, and slow-response questions.
                    </p>
                  </div>
                </div>

                {/* Toggle Switch */}
                <Switch
                  id="toggle-smart-priority"
                  size="md"
                  checked={smartPriorityEnabled}
                  onChange={setSmartPriorityEnabled}
                  label="Smart Priority Engine"
                  title={smartPriorityEnabled ? "Disable Smart Priority" : "Enable Smart Priority"}
                />
              </div>

              {/* Real-time Priority Breakdown Bar */}
              {smartPriorityEnabled && totalAvailable > 0 && (
                <div className="pt-2.5 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className="w-2 h-2 rounded-full bg-disha-purple inline-block" />
                      High/Med Priority:{" "}
                      <strong className="text-slate-900 dark:text-slate-50 font-bold tabular-nums">
                        {priorityQuestionsCount}
                      </strong>
                    </span>
                    <span className="text-slate-300 dark:text-ink-500">·</span>
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className="w-2 h-2 rounded-full bg-disha-purple-light inline-block" />
                      New:{" "}
                      <strong className="text-slate-900 dark:text-slate-50 font-bold tabular-nums">
                        {categoryCounts.new}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 8. Small Question Pool Warning Banner */}
            {isPoolLimited && (
              <div
                id="banner-pool-limited-warning"
                className="p-4 rounded-[20px] bg-disha-purple/[0.08] dark:bg-disha-purple/15 border border-disha-purple/25 flex items-start gap-3 animate-in fade-in"
              >
                <AlertCircle className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-50">
                    Limited Question Pool
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Only <strong>{totalAvailable} questions</strong> match your filters (requested {requestedCount}).
                  </p>
                  <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                    <button
                      type="button"
                      id="btn-create-limited-pool-test"
                      onClick={() => handleCreateTest(totalAvailable)}
                      className="px-3.5 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-xs cursor-pointer transition-colors"
                    >
                      Create {totalAvailable}-Question Test
                    </button>
                    <button
                      type="button"
                      id="btn-change-filters"
                      onClick={() => {
                        setSelectedChapterId("all");
                        setSelectedTopicId("all");
                        setQuestionSource("both");
                        setDifficulty("mixed");
                      }}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-100 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-ink-700 cursor-pointer transition-colors"
                    >
                      Reset Filters
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[var(--disha-border-subtle)] dark:border-ink-600 bg-white/95 dark:bg-ink-800/95 md:backdrop-blur-xs shrink-0">
          <div className="max-w-2xl mx-auto w-full p-4 sm:px-6 sm:py-4 pb-[calc(env(safe-area-inset-bottom,16px)+16px)] sm:pb-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 py-3 rounded-2xl border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              id="btn-create-smart-test"
              disabled={selectedQuestions.length === 0}
              onClick={() => handleCreateTest()}
              className="flex-1 min-h-[48px] py-3.5 px-5 bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-2xl font-bold text-xs sm:text-sm shadow-lg shadow-disha-purple/25 flex items-center justify-center gap-2 transition-[background-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2"
            >
              <AppIcon name="custom-test" size={16} className="shrink-0" />
              <span className="truncate">
                Create {Math.min(requestedCount, selectedQuestions.length)}-Question Smart Test
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
