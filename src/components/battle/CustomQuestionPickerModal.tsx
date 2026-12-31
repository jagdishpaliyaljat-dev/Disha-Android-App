import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { AppIcon } from "../ui/AppIcon";
import {
  X,
  Search,
  CheckSquare,
  Square,
  Shuffle,
  Check,
  BookOpen,
  Loader2,
  RefreshCw,
} from "lucide-react";
import type { BattleQuestion } from "./types";
import { getUserCustomQuestionsList } from "../../utils/realtimeBattleService";
import {
  loadBattleCurriculumCatalog,
  searchBattleQuestionsAsync,
  type BattleCurriculumCatalog,
} from "../../utils/battleQuestionLoader";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";

interface CustomQuestionPickerModalProps {
  isOpen: boolean;
  selectedIds: string[];
  initialSelectedQuestions?: BattleQuestion[];
  targetCount: number;
  initialSubjectId?: string;
  initialChapterId?: string;
  initialTopicId?: string;
  preferDirectCloud?: boolean;
  onSave: (selectedIds: string[]) => void;
  onSaveQuestions?: (selectedIds: string[], selectedQuestions: BattleQuestion[]) => void;
  onClose: () => void;
}

const PAGE_SIZE = 30;

export const CustomQuestionPickerModal: React.FC<CustomQuestionPickerModalProps> = ({
  isOpen,
  selectedIds: initialSelectedIds,
  initialSelectedQuestions = [],
  targetCount,
  initialSubjectId = "",
  initialChapterId = "",
  initialTopicId = "",
  preferDirectCloud = false,
  onSave,
  onSaveQuestions,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [filterSource, setFilterSource] = useState<"all" | "custom" | "curated">("all");

  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [chapterId, setChapterId] = useState(initialChapterId);
  const [topicId, setTopicId] = useState(initialTopicId);

  const [catalog, setCatalog] = useState<BattleCurriculumCatalog | null>(null);
  const [dbQuestions, setDbQuestions] = useState<BattleQuestion[]>([]);
  const [totalDbCount, setTotalDbCount] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingDb, setLoadingDb] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const selectedMapRef = useRef<Map<string, BattleQuestion>>(
    new Map(initialSelectedQuestions.map((q) => [q.id, q]))
  );
  const requestSeqRef = useRef(0);
  const lastFailedReqRef = useRef<{ offset: number; append: boolean } | null>(null);

  const customQuestions = useMemo(() => getUserCustomQuestionsList(), []);

  useEffect(() => {
    for (const q of initialSelectedQuestions) {
      if (q?.id) selectedMapRef.current.set(q.id, q);
    }
    for (const q of customQuestions) {
      if (initialSelectedIds.includes(q.id)) {
        selectedMapRef.current.set(q.id, q);
      }
    }
  }, [customQuestions, initialSelectedIds, initialSelectedQuestions]);

  // Debounce search query so typing does not spam Supabase
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Load curriculum catalog for Subject/Chapter/Topic filters
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    loadBattleCurriculumCatalog({ preferDirectCloud })
      .then((cat) => {
        if (active) setCatalog(cat);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, preferDirectCloud]);

  const fetchPage = useCallback(
    async (offset: number, append: boolean) => {
      const seq = ++requestSeqRef.current;
      if (append) setLoadingMore(true);
      else setLoadingDb(true);
      setDbError(null);
      lastFailedReqRef.current = null;

      try {
        const res = await searchBattleQuestionsAsync({
          subjectId: subjectId || undefined,
          chapterId: chapterId || undefined,
          topicId: topicId || undefined,
          search: debouncedSearch || undefined,
          limit: PAGE_SIZE,
          offset,
          preferDirectCloud,
        });
        if (seq !== requestSeqRef.current) return;

        if (res.error) {
          setDbError(res.error);
          lastFailedReqRef.current = { offset, append };
        }
        setDbQuestions((prev) => {
          if (!append) return res.questions;
          const seen = new Set(prev.map((q) => q.id));
          return [...prev, ...res.questions.filter((q) => !seen.has(q.id))];
        });
        setTotalDbCount(res.totalCount);
        setNextOffset(res.nextOffset);
        setHasMore(res.hasMore);
        for (const q of res.questions) {
          if (selectedIds.includes(q.id)) {
            selectedMapRef.current.set(q.id, q);
          }
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoadingDb(false);
          setLoadingMore(false);
        }
      }
    },
    // Intentionally omit selectedIds so toggling a checkbox never refetches DB pages
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subjectId, chapterId, topicId, debouncedSearch, preferDirectCloud]
  );

  useEffect(() => {
    if (!isOpen || filterSource === "custom") return;
    void fetchPage(0, false);
  }, [isOpen, filterSource, fetchPage]);

  const availableChapters = useMemo(() => {
    if (!catalog) return [];
    return subjectId
      ? catalog.chapters.filter((c) => !c.subjectId || c.subjectId === subjectId)
      : catalog.chapters;
  }, [catalog, subjectId]);

  const availableTopics = useMemo(() => {
    if (!catalog) return [];
    if (chapterId) return catalog.topics.filter((t) => t.chapterId === chapterId);
    if (subjectId) return catalog.topics.filter((t) => t.subjectId === subjectId);
    return catalog.topics;
  }, [catalog, subjectId, chapterId]);

  const hasCurriculumFilter = Boolean(subjectId || chapterId || topicId);

  const filteredCustomQuestions = useMemo(() => {
    if (!debouncedSearch) return customQuestions;
    const lower = debouncedSearch.toLowerCase();
    return customQuestions.filter(
      (q) =>
        q.text.toLowerCase().includes(lower) ||
        q.options.some((opt) => opt.toLowerCase().includes(lower)) ||
        (q.category && q.category.toLowerCase().includes(lower))
    );
  }, [customQuestions, debouncedSearch]);

  const displayedQuestions = useMemo(() => {
    if (filterSource === "custom") {
      return filteredCustomQuestions.map((q) => ({ ...q, source: "custom" as const }));
    }
    if (filterSource === "curated" || hasCurriculumFilter) {
      return dbQuestions.map((q) => ({ ...q, source: "curated" as const }));
    }
    return [
      ...filteredCustomQuestions.map((q) => ({ ...q, source: "custom" as const })),
      ...dbQuestions.map((q) => ({ ...q, source: "curated" as const })),
    ];
  }, [filterSource, hasCurriculumFilter, filteredCustomQuestions, dbQuestions]);

  if (!isOpen) return null;

  const toggleSelect = (q: BattleQuestion) => {
    triggerHaptic("light");
    playClickSound();
    setSelectedIds((prev) => {
      if (prev.includes(q.id)) {
        selectedMapRef.current.delete(q.id);
        return prev.filter((item) => item !== q.id);
      }
      selectedMapRef.current.set(q.id, q);
      return [...prev, q.id];
    });
  };

  const handleSelectRandom = (count: number) => {
    triggerHaptic("medium");
    playClickSound();
    const copy = [...displayedQuestions];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const picked = copy.slice(0, count);
    const nextMap = new Map<string, BattleQuestion>();
    for (const q of picked) {
      nextMap.set(q.id, q);
    }
    selectedMapRef.current = nextMap;
    setSelectedIds(picked.map((q) => q.id));
  };

  const handleSelectAllFiltered = () => {
    triggerHaptic("light");
    playClickSound();
    for (const q of displayedQuestions) {
      selectedMapRef.current.set(q.id, q);
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...displayedQuestions.map((q) => q.id)])));
  };

  const handleClearAll = () => {
    triggerHaptic("light");
    playClickSound();
    selectedMapRef.current.clear();
    setSelectedIds([]);
  };

  const handleSave = () => {
    triggerHaptic("medium");
    playClickSound();
    const uniqueIds = Array.from(new Set(selectedIds));
    const orderedQuestions = uniqueIds
      .map((id) => selectedMapRef.current.get(id))
      .filter(Boolean) as BattleQuestion[];
    if (onSaveQuestions) {
      onSaveQuestions(uniqueIds, orderedQuestions);
    } else {
      onSave(uniqueIds);
    }
    onClose();
  };

  const isLoadingList = filterSource !== "custom" && loadingDb && displayedQuestions.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 md:backdrop-blur-xs p-3 sm:p-5 select-none">
      <div className="bg-[#F8FAFC] dark:bg-ink-900 w-full max-w-2xl h-[90dvh] max-h-[760px] rounded-3xl shadow-2xl flex flex-col overflow-hidden border-2 border-amber-300/80 dark:border-amber-500/50">
        {/* Royal Header */}
        <div className="bg-white dark:bg-ink-800 text-slate-900 dark:text-slate-50 px-4 py-3.5 sm:px-5 flex items-center justify-between border-b border-slate-200/70 dark:border-ink-600">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold tracking-tight">
                Select Questions
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                Selected: <span className="font-bold text-disha-purple dark:text-disha-purple-light">{selectedIds.length}</span> (Target: {targetCount}) • DB Match: {totalDbCount}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 -mr-1.5 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
            title="Close"
            aria-label="Close question picker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-3.5 bg-white dark:bg-ink-800 border-b border-slate-200/90 dark:border-ink-600 space-y-2.5">
          {/* Search box */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Hindi/English questions..."
              className="w-full pl-10 pr-9 py-2 text-sm bg-slate-50 dark:bg-ink-700 border border-slate-300 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Cascading Subject -> Chapter -> Topic Filters */}
          {filterSource !== "custom" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterId("");
                  setTopicId("");
                }}
                className="h-9 px-2.5 text-xs font-semibold bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-100"
              >
                <option value="">All Subjects</option>
                {(catalog?.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} {s.count > 0 ? `(${s.count})` : ""}
                  </option>
                ))}
              </select>

              <select
                value={chapterId}
                onChange={(e) => {
                  setChapterId(e.target.value);
                  setTopicId("");
                }}
                className="h-9 px-2.5 text-xs font-semibold bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-100"
              >
                <option value="">All Chapters</option>
                {availableChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} {c.count > 0 ? `(${c.count})` : ""}
                  </option>
                ))}
              </select>

              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="h-9 px-2.5 text-xs font-semibold bg-slate-50 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-800 dark:text-slate-100"
              >
                <option value="">All Topics</option>
                {availableTopics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} {t.count > 0 ? `(${t.count})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Quick Filter tabs & Selection helpers */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 bg-slate-100 dark:bg-ink-700 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterSource("all")}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  filterSource === "all"
                    ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-amber-300 shadow-xs font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                All ({(hasCurriculumFilter ? 0 : filteredCustomQuestions.length) + totalDbCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterSource("custom")}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  filterSource === "custom"
                    ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-amber-300 shadow-xs font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Custom ({filteredCustomQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterSource("curated")}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  filterSource === "curated"
                    ? "bg-white dark:bg-ink-800 text-disha-purple dark:text-amber-300 shadow-xs font-bold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Question Bank ({totalDbCount})
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => handleSelectRandom(targetCount)}
                disabled={displayedQuestions.length === 0}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/60 disabled:opacity-50 text-amber-950 dark:text-amber-300 font-bold active:scale-95 transition border border-amber-300 dark:border-amber-700/60 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5 text-disha-purple dark:text-amber-400" />
                <span>Random {targetCount}</span>
              </button>
              <button
                type="button"
                onClick={handleSelectAllFiltered}
                disabled={displayedQuestions.length === 0}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 disabled:opacity-50 text-slate-700 dark:text-slate-300 active:scale-95 transition cursor-pointer"
              >
                All Shown
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-300 active:scale-95 transition cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {dbError && filterSource !== "custom" && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              <span className="truncate">{dbError}</span>
              <button
                type="button"
                onClick={() => {
                  const failed = lastFailedReqRef.current;
                  void fetchPage(failed?.offset ?? 0, failed?.append ?? false);
                }}
                className="shrink-0 flex items-center gap-1 font-bold underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}
        </div>

        {/* Questions List */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {isLoadingList ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-500 dark:text-slate-400 gap-2">
              <Loader2 className="w-7 h-7 animate-spin text-disha-purple" />
              <p className="text-xs font-semibold">Loading questions from database...</p>
            </div>
          ) : displayedQuestions.length === 0 ? (
            <div className="text-center py-16 text-slate-500 dark:text-slate-400">
              <AppIcon name="custom-test" size={40} className="mx-auto mb-2 opacity-50" />
              <p className="text-sm font-bold">No questions found.</p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Try changing Subject / Chapter / Topic filter or search keyword.
              </p>
            </div>
          ) : (
            <>
              {displayedQuestions.map((q, idx) => {
                const isSelected = selectedIds.includes(q.id);
                return (
                  <div
                    key={q.id}
                    onClick={() => toggleSelect(q)}
                    className={`p-3.5 rounded-[20px] border-2 transition cursor-pointer flex items-start gap-3 active:scale-99 ${
                      isSelected
                        ? "bg-amber-50/90 dark:bg-amber-950/40 border-disha-purple dark:border-amber-400 ring-1 ring-amber-400/50 dark:ring-amber-400/30 shadow-xs"
                        : "bg-white dark:bg-ink-800 border-slate-200/90 dark:border-ink-600 hover:border-amber-300 dark:hover:border-amber-500/50"
                    }`}
                  >
                    <div className="mt-0.5">
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-disha-purple dark:text-amber-400" />
                      ) : (
                        <Square className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          #{idx + 1}
                        </span>
                        {q.source === "custom" ? (
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60">
                            Custom Question
                          </span>
                        ) : (
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60">
                            DB Question
                          </span>
                        )}
                        {q.category && (
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 capitalize">
                            {q.category}
                          </span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-50 leading-snug">
                        {q.text}
                      </p>

                      <div className="grid grid-cols-2 gap-1 mt-2 text-xs text-slate-600 dark:text-slate-300">
                        {q.options.slice(0, 4).map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`truncate px-2 py-0.5 rounded-lg ${
                              oIdx === q.correctIndex
                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800/60"
                                : "bg-slate-50 dark:bg-ink-700"
                            }`}
                          >
                            {String.fromCharCode(65 + oIdx)}. {opt}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}

              {filterSource !== "custom" && hasMore && (
                <div className="pt-2 pb-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => void fetchPage(nextOffset, true)}
                    disabled={loadingMore}
                    className="h-10 px-5 rounded-xl bg-white dark:bg-ink-800 border border-slate-300 dark:border-ink-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700 flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Load More ({dbQuestions.length} / {totalDbCount})</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 flex items-center justify-between shadow-lg">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Selected: <span className="text-disha-purple dark:text-amber-400 font-semibold text-sm">{selectedIds.length}</span> / {targetCount} Questions
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 active:scale-95 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-12 flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold bg-disha-purple hover:bg-disha-purple-deep text-white active:scale-95 transition cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Save Selection ({selectedIds.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
