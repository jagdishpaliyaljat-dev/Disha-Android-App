import React, { useEffect, useMemo, useState } from "react";
import { Chapter, Question, Subject, SubTopic, Topic } from "../../types";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  Database,
  FolderInput,
  Layers,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  BulkDeleteConfirmDialog,
  EditQuestionDialog,
  MoveQuestionsDialog,
} from "../ManageQuestionsDialogs";
import { ManageQuestionRow } from "../ManageQuestionRow";
import {
  getChapterDisplayName,
  getSubTopicDisplayName,
  getTopicDisplayName,
} from "../../utils/curriculumUtils";
import {
  YEAR_FILTER_ALL,
  YEAR_FILTER_NONE,
  buildQuestionYearsMap,
  formatQuestionYearBadge,
  getQuestionYearCounts,
  matchesYearFilter,
} from "../../utils/questionYearFilter";

interface InlineQuestionBankExplorerProps {
  subjects: Subject[];
  chapters: Chapter[];
  totalQuestionsCount: number;
  onEditQuestion?: (updatedQuestion: Question) => void;
  onDeleteQuestion?: (questionId: string) => void;
  onBulkDeleteQuestions?: (questionIds: string[]) => Promise<void> | void;
  onBulkMoveQuestions?: (
    questionIds: string[],
    targetChapterId: string,
    targetTopicId: string,
    targetSubTopicId?: string
  ) => Promise<void> | void;
}

const INITIAL_VISIBLE_LIMIT = 40;
const VISIBLE_STEP = 40;

export const InlineQuestionBankExplorer: React.FC<InlineQuestionBankExplorerProps> = ({
  subjects,
  chapters,
  totalQuestionsCount,
  onEditQuestion,
  onDeleteQuestion,
  onBulkDeleteQuestions,
  onBulkMoveQuestions,
}) => {
  // 4-level drill-down state
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [subTopicFilter, setSubTopicFilter] = useState<string>("all");

  // Search & filters
  const [hierarchySearch, setHierarchySearch] = useState("");
  const [questionSearch, setQuestionSearch] = useState("");
  const [debouncedQuestionSearch, setDebouncedQuestionSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "custom" | "base">("all");
  const [yearFilter, setYearFilter] = useState<string>(YEAR_FILTER_ALL);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_LIMIT);

  // Selection & inline management dialogs
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
  const [customQuantity, setCustomQuantity] = useState("");
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [singleDeletingQuestionId, setSingleDeletingQuestionId] = useState<string | null>(null);
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [showBulkMoveModal, setShowBulkMoveModal] = useState(false);
  const [isBulkMoving, setIsBulkMoving] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Lazy-loaded topic questions fallback (mirrors ManageQuestionsModal)
  const [topicFetchedQuestions, setTopicFetchedQuestions] = useState<Question[] | null>(null);
  const [isLoadingTopicQuestions, setIsLoadingTopicQuestions] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuestionSearch(questionSearch.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [questionSearch]);

  const showNotification = (msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => setBannerMessage(null), 3200);
  };

  // Subject stats & unassigned chapters
  const subjectIdSet = useMemo(() => new Set(subjects.map((s) => s.id)), [subjects]);

  const subjectStatsMap = useMemo(() => {
    const map = new Map<string, { chapterCount: number; questionCount: number }>();
    chapters.forEach((ch) => {
      const subId = ch.subjectId && subjectIdSet.has(ch.subjectId) ? ch.subjectId : "__unassigned__";
      const qCount = (ch.topics || []).reduce((acc, t) => acc + (t.questions || []).length, 0);
      const prev = map.get(subId) || { chapterCount: 0, questionCount: 0 };
      map.set(subId, {
        chapterCount: prev.chapterCount + 1,
        questionCount: prev.questionCount + qCount,
      });
    });
    return map;
  }, [chapters, subjectIdSet]);

  const unassignedStats = subjectStatsMap.get("__unassigned__");

  const activeSubject = useMemo(() => {
    if (!selectedSubjectId || selectedSubjectId === "__unassigned__") return null;
    return subjects.find((s) => s.id === selectedSubjectId) || null;
  }, [subjects, selectedSubjectId]);

  const subjectChapters = useMemo(() => {
    if (!selectedSubjectId) return [];
    if (selectedSubjectId === "__unassigned__") {
      return chapters.filter((ch) => !ch.subjectId || !subjectIdSet.has(ch.subjectId));
    }
    return chapters.filter((ch) => ch.subjectId === selectedSubjectId);
  }, [chapters, selectedSubjectId, subjectIdSet]);

  const activeChapter = useMemo(() => {
    if (!selectedChapterId) return null;
    return chapters.find((c) => c.id === selectedChapterId) || null;
  }, [chapters, selectedChapterId]);

  const activeTopic = useMemo(() => {
    if (!activeChapter || !selectedTopicId) return null;
    return (activeChapter.topics || []).find((t) => t.id === selectedTopicId) || null;
  }, [activeChapter, selectedTopicId]);

  // Lazy-fetch topic questions if not hydrated in memory
  useEffect(() => {
    let isMounted = true;
    if (selectedTopicId && (!activeTopic?.questions || activeTopic.questions.length === 0)) {
      setIsLoadingTopicQuestions(true);
      import("../../utils/supabaseSyncService")
        .then(({ fetchQuestionsByTopic }) =>
          fetchQuestionsByTopic(selectedTopicId).then((qs) => {
            if (isMounted) {
              setTopicFetchedQuestions((qs as any[]) || []);
              setIsLoadingTopicQuestions(false);
            }
          })
        )
        .catch(() => {
          if (isMounted) setIsLoadingTopicQuestions(false);
        });
    } else {
      setTopicFetchedQuestions(null);
      setIsLoadingTopicQuestions(false);
    }
    return () => {
      isMounted = false;
    };
  }, [selectedTopicId, activeTopic?.questions]);

  const resetQuestionViewState = () => {
    setSelectedQuestionIds(new Set());
    setQuestionSearch("");
    setDebouncedQuestionSearch("");
    setFilterType("all");
    setSubTopicFilter("all");
    setYearFilter(YEAR_FILTER_ALL);
    setCustomQuantity("");
    setQuantityError(null);
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
  };

  const handleSelectSubject = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedChapterId(null);
    setSelectedTopicId(null);
    setHierarchySearch("");
    resetQuestionViewState();
  };

  const handleSelectChapter = (chapter: Chapter) => {
    setSelectedChapterId(chapter.id);
    setSelectedTopicId(null);
    setHierarchySearch("");
    resetQuestionViewState();
  };

  const handleSelectTopic = (topic: Topic) => {
    setSelectedTopicId(topic.id);
    resetQuestionViewState();
  };

  const handleJumpToRoot = () => {
    setSelectedSubjectId(null);
    setSelectedChapterId(null);
    setSelectedTopicId(null);
    setHierarchySearch("");
    resetQuestionViewState();
  };

  const handleJumpToSubject = () => {
    setSelectedChapterId(null);
    setSelectedTopicId(null);
    setHierarchySearch("");
    resetQuestionViewState();
  };

  const handleJumpToChapter = () => {
    setSelectedTopicId(null);
    setHierarchySearch("");
    resetQuestionViewState();
  };

  const handleStepBack = () => {
    if (selectedTopicId) {
      handleJumpToChapter();
    } else if (selectedChapterId) {
      handleJumpToSubject();
    } else if (selectedSubjectId) {
      handleJumpToRoot();
    }
  };

  // Base deduplicated questions for active topic
  const baseTopicQuestions = useMemo(() => {
    if (!activeTopic) return [];
    const mainList =
      activeTopic.questions && activeTopic.questions.length > 0
        ? activeTopic.questions
        : topicFetchedQuestions || [];
    const deduped = new Map<string, Question>();
    mainList.forEach((q) => deduped.set(q.id, q));
    return Array.from(deduped.values());
  }, [activeTopic, topicFetchedQuestions]);

  const activeTopicSubTopics: SubTopic[] = useMemo(
    () => activeTopic?.subTopics || [],
    [activeTopic]
  );

  const subTopicCounts = useMemo(() => {
    const byId = new Map<string, number>();
    let unassigned = 0;
    const validIds = new Set(activeTopicSubTopics.map((st) => st.id));
    for (const q of baseTopicQuestions) {
      if (q.subtopicId && validIds.has(q.subtopicId)) {
        byId.set(q.subtopicId, (byId.get(q.subtopicId) || 0) + 1);
      } else {
        unassigned++;
      }
    }
    return { byId, unassigned };
  }, [baseTopicQuestions, activeTopicSubTopics]);

  const questionYearsMap = useMemo(
    () => buildQuestionYearsMap(baseTopicQuestions),
    [baseTopicQuestions]
  );

  const scopedTopicQuestions = useMemo(() => {
    let list = baseTopicQuestions;

    if (filterType === "custom") {
      list = list.filter((q) => q.isUserAdded);
    } else if (filterType === "base") {
      list = list.filter((q) => !q.isUserAdded);
    }

    if (subTopicFilter === "__none__") {
      const validIds = new Set(activeTopicSubTopics.map((st) => st.id));
      list = list.filter((q) => !q.subtopicId || !validIds.has(q.subtopicId));
    } else if (subTopicFilter !== "all") {
      list = list.filter((q) => q.subtopicId === subTopicFilter);
    }

    return list;
  }, [baseTopicQuestions, filterType, subTopicFilter, activeTopicSubTopics]);

  const yearCounts = useMemo(
    () => getQuestionYearCounts(scopedTopicQuestions, questionYearsMap),
    [scopedTopicQuestions, questionYearsMap]
  );

  const filteredTopicQuestions = useMemo(() => {
    let list = scopedTopicQuestions;

    if (yearFilter !== YEAR_FILTER_ALL) {
      list = list.filter((q) => matchesYearFilter(q, yearFilter, questionYearsMap));
    }

    if (debouncedQuestionSearch) {
      const lower = debouncedQuestionSearch.toLowerCase();
      list = list.filter((q) => {
        const textMatch = String(q.text || q.question || "").toLowerCase().includes(lower);
        const idMatch = String(q.id || "").toLowerCase().includes(lower);
        const examMatch = String(q.exam || "").toLowerCase().includes(lower);
        const optionsMatch = q.options?.some((o) => String(o || "").toLowerCase().includes(lower));
        return textMatch || idMatch || examMatch || optionsMatch;
      });
    }

    return list;
  }, [
    scopedTopicQuestions,
    yearFilter,
    questionYearsMap,
    debouncedQuestionSearch,
  ]);

  const visibleQuestions = useMemo(
    () => filteredTopicQuestions.slice(0, visibleLimit),
    [filteredTopicQuestions, visibleLimit]
  );

  // Selection helpers
  const handleToggleSelectQuestion = (id: string) => {
    setSelectedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allFilteredSelected =
    filteredTopicQuestions.length > 0 &&
    filteredTopicQuestions.every((q) => selectedQuestionIds.has(q.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedQuestionIds(new Set());
    } else {
      setSelectedQuestionIds(new Set(filteredTopicQuestions.map((q) => q.id)));
    }
  };

  const handleSelectCustomQuantity = (overrideQty?: number) => {
    const qty = overrideQty !== undefined ? overrideQty : parseInt(customQuantity.trim(), 10);
    if (isNaN(qty) || qty <= 0) {
      setQuantityError("Enter a valid number");
      return;
    }
    setQuantityError(null);
    const slice = filteredTopicQuestions.slice(0, qty);
    setSelectedQuestionIds(new Set(slice.map((q) => q.id)));
    if (overrideQty !== undefined) setCustomQuantity(String(overrideQty));
  };

  const customSelectedCount = useMemo(() => {
    let count = 0;
    baseTopicQuestions.forEach((q) => {
      if (selectedQuestionIds.has(q.id) && q.isUserAdded) count++;
    });
    return count;
  }, [baseTopicQuestions, selectedQuestionIds]);

  const baseSelectedCount = selectedQuestionIds.size - customSelectedCount;

  const currentMoveSubTopic = useMemo(() => {
    if (subTopicFilter !== "all" && subTopicFilter !== "__none__") {
      const st = activeTopicSubTopics.find((s) => s.id === subTopicFilter);
      return { id: subTopicFilter, title: st ? getSubTopicDisplayName(st) : undefined };
    }
    return { id: undefined, title: undefined };
  }, [subTopicFilter, activeTopicSubTopics]);

  const handleConfirmBulkDelete = async () => {
    if (!onBulkDeleteQuestions) return;
    const ids = Array.from(selectedQuestionIds);
    await onBulkDeleteQuestions(ids);
    setTopicFetchedQuestions((prev) =>
      prev ? prev.filter((q) => !selectedQuestionIds.has(q.id)) : null
    );
    setSelectedQuestionIds(new Set());
    setShowBulkDeleteModal(false);
    showNotification(`Deleted ${ids.length} question(s).`);
  };

  const handleConfirmBulkMove = async (
    targetChapterId: string,
    targetTopicId: string,
    targetSubTopicId?: string
  ) => {
    if (!onBulkMoveQuestions) return;
    const ids = Array.from(selectedQuestionIds);
    setIsBulkMoving(true);
    try {
      await onBulkMoveQuestions(ids, targetChapterId, targetTopicId, targetSubTopicId);
      const movedSet = new Set(ids);
      setTopicFetchedQuestions((prev) => {
        if (!prev) return null;
        if (selectedTopicId === targetTopicId) {
          return prev.map((q) => {
            if (!movedSet.has(q.id)) return q;
            const updatedQ: Question = {
              ...q,
              chapterId: targetChapterId,
              topicId: targetTopicId,
            };
            if (targetSubTopicId) updatedQ.subtopicId = targetSubTopicId;
            else delete updatedQ.subtopicId;
            return updatedQ;
          });
        }
        return prev.filter((q) => !movedSet.has(q.id));
      });
      setSelectedQuestionIds(new Set());
      setShowBulkMoveModal(false);
      showNotification(`Moved ${ids.length} question(s).`);
    } finally {
      setIsBulkMoving(false);
    }
  };

  const handleDeleteSingle = (id: string) => {
    if (!onDeleteQuestion) return;
    onDeleteQuestion(id);
    setTopicFetchedQuestions((prev) => (prev ? prev.filter((q) => q.id !== id) : null));
    setSelectedQuestionIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setSingleDeletingQuestionId(null);
    showNotification("Question deleted.");
  };

  // Quick hierarchy search filter
  const searchTerm = hierarchySearch.trim().toLowerCase();

  const filteredSubjects = useMemo(() => {
    if (!searchTerm) return subjects;
    return subjects.filter(
      (s) =>
        (s.hindiName || "").toLowerCase().includes(searchTerm) ||
        s.name.toLowerCase().includes(searchTerm)
    );
  }, [subjects, searchTerm]);

  const filteredChapters = useMemo(() => {
    if (!searchTerm) return subjectChapters;
    return subjectChapters.filter((ch) =>
      getChapterDisplayName(ch).toLowerCase().includes(searchTerm) ||
      ch.title.toLowerCase().includes(searchTerm)
    );
  }, [subjectChapters, searchTerm]);

  const filteredTopics = useMemo(() => {
    const topics = activeChapter?.topics || [];
    if (!searchTerm) return topics;
    return topics.filter(
      (t) =>
        getTopicDisplayName(t).toLowerCase().includes(searchTerm) ||
        t.title.toLowerCase().includes(searchTerm)
    );
  }, [activeChapter, searchTerm]);

  return (
    <div className="space-y-3">
      {/* Notification toast */}
      {bannerMessage && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-2 shadow-sm">
          <Check className="w-4 h-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {/* Minimal Header + Breadcrumb Bar */}
      <div className="bg-white dark:bg-ink-800 rounded-[20px] p-3.5 sm:p-4 border border-slate-200 dark:border-ink-600 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedSubjectId ? (
              <button
                type="button"
                onClick={handleStepBack}
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                title="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  Question Bank
                </h2>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light shrink-0">
                  {totalQuestionsCount.toLocaleString()} MCQs
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {subjects.length} subjects · {chapters.length} chapters
              </p>
            </div>
          </div>

          {/* Hierarchy quick search when browsing Subjects / Chapters / Topics */}
          {!selectedTopicId && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={hierarchySearch}
                onChange={(e) => setHierarchySearch(e.target.value)}
                placeholder={
                  !selectedSubjectId
                    ? "Filter subjects..."
                    : !selectedChapterId
                    ? "Filter chapters..."
                    : "Filter topics..."
                }
                className="w-full h-8 pl-8 pr-7 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-disha-purple"
              />
              {hierarchySearch && (
                <button
                  type="button"
                  onClick={() => setHierarchySearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Clickable Breadcrumb */}
        {selectedSubjectId && (
          <div className="flex items-center flex-wrap gap-1 pt-2 border-t border-slate-100 dark:border-ink-700 text-[11px] font-semibold">
            <button
              type="button"
              onClick={handleJumpToRoot}
              className="text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer"
            >
              All Subjects
            </button>

            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <button
              type="button"
              onClick={handleJumpToSubject}
              className={`truncate max-w-[180px] cursor-pointer ${
                !selectedChapterId
                  ? "text-slate-900 dark:text-white font-bold"
                  : "text-disha-purple dark:text-disha-purple-light hover:underline"
              }`}
            >
              {selectedSubjectId === "__unassigned__"
                ? "Other / Unassigned"
                : activeSubject?.hindiName || activeSubject?.name || "Subject"}
            </button>

            {activeChapter && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <button
                  type="button"
                  onClick={handleJumpToChapter}
                  className={`truncate max-w-[200px] cursor-pointer ${
                    !selectedTopicId
                      ? "text-slate-900 dark:text-white font-bold"
                      : "text-disha-purple dark:text-disha-purple-light hover:underline"
                  }`}
                >
                  {getChapterDisplayName(activeChapter)}
                </button>
              </>
            )}

            {activeTopic && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-900 dark:text-white font-bold truncate max-w-[220px]">
                  {getTopicDisplayName(activeTopic)}
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* LEVEL 1: ALL SUBJECTS LIST */}
      {!selectedSubjectId && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredSubjects.map((subj) => {
            const stats = subjectStatsMap.get(subj.id) || { chapterCount: 0, questionCount: 0 };
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => handleSelectSubject(subj.id)}
                className="w-full text-left p-3.5 rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/60 dark:hover:border-disha-purple/60 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate font-hindi">
                    {subj.hindiName || subj.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {stats.chapterCount} chapters · {stats.questionCount.toLocaleString()} MCQs
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 transition-colors" />
              </button>
            );
          })}

          {unassignedStats && unassignedStats.chapterCount > 0 && !searchTerm && (
            <button
              type="button"
              onClick={() => handleSelectSubject("__unassigned__")}
              className="w-full text-left p-3.5 rounded-[18px] bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 hover:border-disha-purple/60 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 truncate">
                  Other / Unassigned
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {unassignedStats.chapterCount} chapters ·{" "}
                  {unassignedStats.questionCount.toLocaleString()} MCQs
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 transition-colors" />
            </button>
          )}
        </div>
      )}

      {/* LEVEL 2: CHAPTERS LIST */}
      {selectedSubjectId && !selectedChapterId && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredChapters.length === 0 ? (
            <div className="col-span-full p-8 text-center rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-500">
              No chapters found in this subject.
            </div>
          ) : (
            filteredChapters.map((chap) => {
              const qCount = (chap.topics || []).reduce(
                (acc, t) => acc + (t.questions || []).length,
                0
              );
              return (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => handleSelectChapter(chap)}
                  className="w-full text-left p-3.5 rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/60 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate font-hindi">
                      {getChapterDisplayName(chap)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {(chap.topics || []).length} topics · {qCount.toLocaleString()} MCQs
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 transition-colors" />
                </button>
              );
            })
          )}
        </div>
      )}

      {/* LEVEL 3: TOPICS LIST */}
      {selectedSubjectId && selectedChapterId && !selectedTopicId && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {filteredTopics.length === 0 ? (
            <div className="col-span-full p-8 text-center rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-500">
              No topics found in this chapter.
            </div>
          ) : (
            filteredTopics.map((topic) => {
              const subCount = (topic.subTopics || []).length;
              const qCount = (topic.questions || []).length;
              return (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleSelectTopic(topic)}
                  className="w-full text-left p-3.5 rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/60 transition-colors flex items-center justify-between gap-2.5 cursor-pointer group"
                >
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate font-hindi">
                      {getTopicDisplayName(topic)}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {subCount > 0 ? `${subCount} sub-topics · ` : ""}
                      {qCount.toLocaleString()} MCQs
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-disha-purple shrink-0 transition-colors" />
                </button>
              );
            })
          )}
        </div>
      )}

      {/* LEVEL 4: SUB-TOPICS + INLINE MANAGE QUESTIONS UI */}
      {selectedTopicId && activeTopic && (
        <div className="space-y-3">
          {/* Sub-topic pills (shown only when topic has sub-topics) */}
          {activeTopicSubTopics.length > 0 && (
            <div className="bg-white dark:bg-ink-800 rounded-[18px] p-3 border border-slate-200 dark:border-ink-600">
              <div className="flex items-center gap-1.5 mb-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <Layers className="w-3.5 h-3.5 text-disha-purple" />
                <span>Sub-topics</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSubTopicFilter("all");
                    setSelectedQuestionIds(new Set());
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    subTopicFilter === "all"
                      ? "bg-disha-purple text-white"
                      : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-600"
                  }`}
                >
                  All ({baseTopicQuestions.length})
                </button>

                {activeTopicSubTopics.map((st) => {
                  const cnt = subTopicCounts.byId.get(st.id) || 0;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setSubTopicFilter(st.id);
                        setSelectedQuestionIds(new Set());
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer font-hindi ${
                        subTopicFilter === st.id
                          ? "bg-disha-purple text-white"
                          : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-600"
                      }`}
                    >
                      {getSubTopicDisplayName(st)} ({cnt})
                    </button>
                  );
                })}

                {subTopicCounts.unassigned > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubTopicFilter("__none__");
                      setSelectedQuestionIds(new Set());
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      subTopicFilter === "__none__"
                        ? "bg-disha-purple text-white"
                        : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-600"
                    }`}
                  >
                    Direct ({subTopicCounts.unassigned})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Year Filter Pills & Quick Move */}
          {(yearCounts.years.length > 0 || yearFilter !== YEAR_FILTER_ALL) && (
            <div className="bg-white dark:bg-ink-800 rounded-[18px] p-3 border border-slate-200 dark:border-ink-600 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Filter by Year</span>
                </div>
                {yearFilter !== YEAR_FILTER_ALL &&
                  filteredTopicQuestions.length > 0 &&
                  onBulkMoveQuestions && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedQuestionIds(new Set(filteredTopicQuestions.map((q) => q.id)));
                        setShowBulkMoveModal(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer active:scale-95 transition-ui"
                    >
                      <FolderInput className="w-3.5 h-3.5" />
                      <span>
                        Move {yearFilter === YEAR_FILTER_NONE ? "No Year" : yearFilter} (
                        {filteredTopicQuestions.length})
                      </span>
                    </button>
                  )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setYearFilter(YEAR_FILTER_ALL);
                    setSelectedQuestionIds(new Set());
                    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    yearFilter === YEAR_FILTER_ALL
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-600"
                  }`}
                >
                  All Years ({scopedTopicQuestions.length})
                </button>

                {yearCounts.years.map(({ year, count }) => (
                  <button
                    key={year}
                    type="button"
                    onClick={() => {
                      setYearFilter(year);
                      setSelectedQuestionIds(new Set());
                      setVisibleLimit(INITIAL_VISIBLE_LIMIT);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition-colors cursor-pointer ${
                      yearFilter === year
                        ? "bg-amber-600 text-white"
                        : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-600"
                    }`}
                  >
                    {year} ({count})
                  </button>
                ))}

                {yearCounts.noYearCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setYearFilter(YEAR_FILTER_NONE);
                      setSelectedQuestionIds(new Set());
                      setVisibleLimit(INITIAL_VISIBLE_LIMIT);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      yearFilter === YEAR_FILTER_NONE
                        ? "bg-amber-600 text-white"
                        : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-600"
                    }`}
                  >
                    No Year ({yearCounts.noYearCount})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Manage Questions Toolbar */}
          <div className="bg-white dark:bg-ink-800 rounded-[18px] p-3.5 border border-slate-200 dark:border-ink-600 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                  placeholder="Search question text, option, exam, or ID..."
                  className="w-full h-9 pl-8 pr-8 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-disha-purple"
                />
                {questionSearch && (
                  <button
                    type="button"
                    onClick={() => setQuestionSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(["all", "base", "custom"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setFilterType(type)}
                    className={`h-9 px-3 rounded-xl text-xs font-bold capitalize transition-colors cursor-pointer ${
                      filterType === type
                        ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                        : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {type === "custom" ? "Added" : type}
                  </button>
                ))}
              </div>
            </div>

            {/* Bulk Selection & Actions Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-ink-700">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {allFilteredSelected ? "Deselect All" : `Select All (${filteredTopicQuestions.length})`}
                </button>

                {[10, 25, 50].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => handleSelectCustomQuantity(qty)}
                    className="h-8 px-2 rounded-lg bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-disha-purple cursor-pointer"
                  >
                    {qty}
                  </button>
                ))}

                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    value={customQuantity}
                    onChange={(e) => {
                      setCustomQuantity(e.target.value);
                      setQuantityError(null);
                    }}
                    placeholder="Qty"
                    className="w-14 h-8 px-2 rounded-lg bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[11px] text-slate-900 dark:text-white focus:outline-none focus:border-disha-purple"
                  />
                  <button
                    type="button"
                    onClick={() => handleSelectCustomQuantity()}
                    className="h-8 px-2 rounded-lg bg-slate-100 dark:bg-ink-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Pick
                  </button>
                </div>
                {quantityError && (
                  <span className="text-[11px] text-rose-500 font-semibold">{quantityError}</span>
                )}
              </div>

              {selectedQuestionIds.size > 0 && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light mr-1">
                    {selectedQuestionIds.size} selected
                  </span>
                  {onBulkMoveQuestions && (
                    <button
                      type="button"
                      onClick={() => setShowBulkMoveModal(true)}
                      className="h-8 px-2.5 rounded-lg bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" />
                      <span>Move</span>
                    </button>
                  )}
                  {onBulkDeleteQuestions && (
                    <button
                      type="button"
                      onClick={() => setShowBulkDeleteModal(true)}
                      className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedQuestionIds(new Set())}
                    className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-ink-700 text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center justify-center cursor-pointer"
                    title="Clear selection"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Questions List */}
          {isLoadingTopicQuestions ? (
            <div className="p-8 text-center rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-500">
              Loading questions...
            </div>
          ) : filteredTopicQuestions.length === 0 ? (
            <div className="p-8 text-center rounded-[18px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-500">
              No questions found in this selection.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleQuestions.map((q, idx) => (
                <ManageQuestionRow
                  key={q.id}
                  style={{}}
                  data={{
                    q,
                    idx,
                    isSelected: selectedQuestionIds.has(q.id),
                    isDeletingSingle: singleDeletingQuestionId === q.id,
                    handleToggleSelectQuestion,
                    setSingleDeletingQuestionId,
                    setEditingQuestion,
                    setSelectedQuestionIds,
                    setShowBulkMoveModal,
                    showNotification,
                    onDeleteQuestion: handleDeleteSingle,
                    yearBadge: formatQuestionYearBadge(questionYearsMap.get(q.id)),
                  }}
                />
              ))}

              {filteredTopicQuestions.length > visibleLimit && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + VISIBLE_STEP)}
                  className="w-full py-2.5 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Load more ({filteredTopicQuestions.length - visibleLimit} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dialogs reused from ManageQuestionsDialogs */}
      {showBulkMoveModal && (
        <MoveQuestionsDialog
          questionCount={selectedQuestionIds.size}
          currentChapterTitle={activeChapter?.title}
          currentTopicTitle={activeTopic?.title}
          currentSubTopicTitle={currentMoveSubTopic.title}
          currentChapterId={activeChapter?.id}
          currentTopicId={activeTopic?.id}
          currentSubTopicId={currentMoveSubTopic.id}
          chapters={chapters}
          isMoving={isBulkMoving}
          onConfirmMove={handleConfirmBulkMove}
          onCancel={() => {
            if (!isBulkMoving) setShowBulkMoveModal(false);
          }}
        />
      )}

      {showBulkDeleteModal && (
        <BulkDeleteConfirmDialog
          questionCount={selectedQuestionIds.size}
          customCount={customSelectedCount}
          baseCount={baseSelectedCount}
          onConfirmDelete={handleConfirmBulkDelete}
          onCancel={() => setShowBulkDeleteModal(false)}
        />
      )}

      {editingQuestion && (
        <EditQuestionDialog
          question={editingQuestion}
          chapters={chapters}
          onSave={(updated) => {
            onEditQuestion?.(updated);
            setTopicFetchedQuestions((prev) =>
              prev ? prev.map((q) => (q.id === updated.id ? updated : q)) : null
            );
            setEditingQuestion(null);
            showNotification("Question updated successfully!");
          }}
          onCancel={() => setEditingQuestion(null)}
        />
      )}
    </div>
  );
};
