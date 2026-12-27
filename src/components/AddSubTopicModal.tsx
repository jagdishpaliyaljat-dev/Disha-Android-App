import React, { useState, useMemo, useRef, useEffect } from "react";
import { Chapter, Subject, Topic, SubTopic } from "../types";
import {
  X,
  Layers,
  Plus,
  BookOpen,
  LayoutGrid,
  CheckCircle2,
  ChevronRight,
  Search,
  AlertCircle,
  Check,
  CornerDownLeft,
  Loader2,
  ListTree,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export interface AddSubTopicModalProps {
  subjects?: Subject[];
  chapters: Chapter[];
  initialSubjectId?: string;
  initialChapterId?: string;
  initialTopicId?: string;
  onAddSubTopic: (topicId: string, newSubTopic: SubTopic) => Promise<void> | void;
  onClose: () => void;
  fullPage?: boolean;
}

export const AddSubTopicModal: React.FC<AddSubTopicModalProps> = ({
  subjects = [],
  chapters = [],
  initialSubjectId,
  initialChapterId,
  initialTopicId,
  onAddSubTopic,
  onClose,
  fullPage = false,
}) => {
  const normalizedSubjects = useMemo(() => {
    if (subjects && subjects.length > 0) return subjects;
    const derivedSubjIds = Array.from(new Set(chapters.map((c) => c.subjectId).filter(Boolean)));
    if (derivedSubjIds.length > 0) {
      return derivedSubjIds.map((id) => ({
        id: id as string,
        name: id === "sub_raj_hist" ? "Rajasthan History" : (id as string),
        hindiName: id === "sub_raj_hist" ? "Rajasthan History" : (id as string),
      }));
    }
    return [{ id: "sub_raj_hist", name: "Rajasthan History", hindiName: "Rajasthan History" }];
  }, [subjects, chapters]);

  const initialTopicMatch = useMemo(() => {
    if (!initialTopicId) return null;
    for (const ch of chapters) {
      const top = (ch.topics || []).find((t) => t.id === initialTopicId);
      if (top) return { chapter: ch, topic: top };
    }
    return null;
  }, [chapters, initialTopicId]);

  const initialChapter = useMemo(() => {
    if (initialTopicMatch?.chapter) return initialTopicMatch.chapter;
    if (!initialChapterId) return null;
    return chapters.find((c) => c.id === initialChapterId) || null;
  }, [chapters, initialChapterId, initialTopicMatch]);

  const defaultSubjectId = useMemo(() => {
    if (initialSubjectId) return initialSubjectId;
    if (initialChapter?.subjectId) return initialChapter.subjectId;
    const subjectWithChaps = normalizedSubjects.find((s) =>
      chapters.some((c) => (c.subjectId || "") === s.id)
    );
    return subjectWithChaps?.id || normalizedSubjects[0]?.id || "sub_raj_hist";
  }, [initialSubjectId, initialChapter, normalizedSubjects, chapters]);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(defaultSubjectId);
  const [subjectSearch, setSubjectSearch] = useState("");

  const availableChapters = useMemo(() => {
    if (!selectedSubjectId) return [];
    return chapters.filter((ch) => (ch.subjectId || "") === selectedSubjectId);
  }, [chapters, selectedSubjectId]);

  const [selectedChapterId, setSelectedChapterId] = useState<string>(() => {
    if (initialTopicMatch?.chapter) return initialTopicMatch.chapter.id;
    if (initialChapterId && chapters.some((c) => c.id === initialChapterId)) {
      return initialChapterId;
    }
    return availableChapters[0]?.id || "";
  });
  const [chapterSearch, setChapterSearch] = useState("");

  const availableTopics = useMemo<Topic[]>(() => {
    const ch =
      availableChapters.find((c) => c.id === selectedChapterId) ||
      chapters.find((c) => c.id === selectedChapterId);
    return ch?.topics || [];
  }, [availableChapters, chapters, selectedChapterId]);

  const [selectedTopicId, setSelectedTopicId] = useState<string>(() => {
    if (initialTopicMatch?.topic) return initialTopicMatch.topic.id;
    if (initialTopicId && availableTopics.some((t) => t.id === initialTopicId)) {
      return initialTopicId;
    }
    return availableTopics[0]?.id || "";
  });
  const [topicSearch, setTopicSearch] = useState("");

  const chaptersRef = useRef(chapters);
  chaptersRef.current = chapters;

  useEffect(() => {
    const currentChapters = chaptersRef.current;
    if (initialTopicId) {
      for (const ch of currentChapters) {
        const targetTopic = (ch.topics || []).find((t) => t.id === initialTopicId);
        if (targetTopic) {
          if (ch.subjectId) setSelectedSubjectId(ch.subjectId);
          setSelectedChapterId(ch.id);
          setSelectedTopicId(targetTopic.id);
          return;
        }
      }
    }
    if (initialChapterId) {
      const targetChap = currentChapters.find((c) => c.id === initialChapterId);
      if (targetChap) {
        if (targetChap.subjectId) setSelectedSubjectId(targetChap.subjectId);
        setSelectedChapterId(targetChap.id);
        const firstTop = (targetChap.topics || [])[0];
        if (firstTop) setSelectedTopicId(firstTop.id);
        return;
      }
    }
    if (initialSubjectId) {
      setSelectedSubjectId(initialSubjectId);
    }
  }, [initialSubjectId, initialChapterId, initialTopicId]);

  useEffect(() => {
    if (availableChapters.length > 0 && !availableChapters.some((c) => c.id === selectedChapterId)) {
      setSelectedChapterId(availableChapters[0].id);
    } else if (availableChapters.length === 0 && selectedChapterId) {
      setSelectedChapterId("");
    }
  }, [availableChapters, selectedChapterId]);

  useEffect(() => {
    if (availableTopics.length > 0 && !availableTopics.some((t) => t.id === selectedTopicId)) {
      setSelectedTopicId(availableTopics[0].id);
    } else if (availableTopics.length === 0 && selectedTopicId) {
      setSelectedTopicId("");
    }
  }, [availableTopics, selectedTopicId]);

  const [title, setTitle] = useState("");
  const [hindiTitle, setHindiTitle] = useState("");
  const [orderInput, setOrderInput] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    subTopicTitle: string;
    topicName: string;
  } | null>(null);
  const [sessionCreatedSubTopics, setSessionCreatedSubTopics] = useState<
    Array<{ id: string; title: string; topicTitle: string }>
  >([]);

  const titleInputRef = useRef<HTMLInputElement>(null);

  const handleSubjectChange = (newSubjectId: string) => {
    setSelectedSubjectId(newSubjectId);
    setError(null);
    setSuccessInfo(null);
    const newChapters = chapters.filter((ch) => (ch.subjectId || "") === newSubjectId);
    if (newChapters.length > 0) {
      setSelectedChapterId(newChapters[0].id);
      const firstTop = (newChapters[0].topics || [])[0];
      setSelectedTopicId(firstTop?.id || "");
    } else {
      setSelectedChapterId("");
      setSelectedTopicId("");
    }
  };

  const handleChapterChange = (newChapterId: string) => {
    setSelectedChapterId(newChapterId);
    setError(null);
    setSuccessInfo(null);
    const targetChap = availableChapters.find((c) => c.id === newChapterId);
    const firstTop = (targetChap?.topics || [])[0];
    setSelectedTopicId(firstTop?.id || "");
  };

  const filteredSubjectsList = useMemo(() => {
    if (!subjectSearch.trim()) return normalizedSubjects;
    const q = subjectSearch.toLowerCase().trim();
    return normalizedSubjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.hindiName && s.hindiName.toLowerCase().includes(q))
    );
  }, [normalizedSubjects, subjectSearch]);

  const filteredChaptersList = useMemo(() => {
    if (!chapterSearch.trim()) return availableChapters;
    const q = chapterSearch.toLowerCase().trim();
    return availableChapters.filter(
      (c) =>
        (c.title && c.title.toLowerCase().includes(q)) ||
        (c.hindiTitle && c.hindiTitle.toLowerCase().includes(q)) ||
        String(c.number).includes(q)
    );
  }, [availableChapters, chapterSearch]);

  const filteredTopicsList = useMemo(() => {
    if (!topicSearch.trim()) return availableTopics;
    const q = topicSearch.toLowerCase().trim();
    return availableTopics.filter(
      (t) =>
        (t.title && t.title.toLowerCase().includes(q)) ||
        (t.hindiTitle && t.hindiTitle.toLowerCase().includes(q)) ||
        String(t.number || "").includes(q)
    );
  }, [availableTopics, topicSearch]);

  const currentSubject = useMemo(
    () => normalizedSubjects.find((s) => s.id === selectedSubjectId) || normalizedSubjects[0],
    [normalizedSubjects, selectedSubjectId]
  );

  const currentChapter = useMemo(
    () =>
      availableChapters.find((c) => c.id === selectedChapterId) ||
      chapters.find((c) => c.id === selectedChapterId) ||
      null,
    [availableChapters, chapters, selectedChapterId]
  );

  const currentTopic = useMemo(
    () => availableTopics.find((t) => t.id === selectedTopicId) || null,
    [availableTopics, selectedTopicId]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!selectedSubjectId) {
      setError("Please select a target Subject first.");
      return;
    }
    if (!selectedChapterId) {
      setError("Please select a target Chapter under this Subject.");
      return;
    }
    if (!selectedTopicId) {
      setError("Please select a target Topic under this Chapter.");
      return;
    }

    const subTopicTitleTrimmed = title.trim();
    if (!subTopicTitleTrimmed) {
      setError("Please enter a Sub-Topic Title.");
      titleInputRef.current?.focus();
      return;
    }
    if (subTopicTitleTrimmed.length < 2) {
      setError("Sub-Topic Title must be at least 2 characters long.");
      titleInputRef.current?.focus();
      return;
    }

    const subTopicHindiTrimmed = hindiTitle.trim() || subTopicTitleTrimmed;

    const existingSubTopics = currentTopic?.subTopics || [];
    const isDuplicate = existingSubTopics.some((st) => {
      const stTitle = (st.title || (st as any).name || "").trim().toLowerCase();
      const stHindi = (st.hindiTitle || (st as any).hindi_name || "").trim().toLowerCase();
      const candEn = subTopicTitleTrimmed.toLowerCase();
      const candHi = subTopicHindiTrimmed.toLowerCase();
      return (
        (stTitle && stTitle === candEn) ||
        (stHindi && stHindi === candHi) ||
        (stTitle && stTitle === candHi)
      );
    });

    if (isDuplicate) {
      setError(`Sub-Topic "${subTopicTitleTrimmed}" already exists in this topic. Duplicate sub-topics are not allowed.`);
      titleInputRef.current?.focus();
      return;
    }

    const parsedOrder = parseInt(orderInput.trim(), 10);
    const assignedNumber =
      Number.isFinite(parsedOrder) && parsedOrder > 0
        ? parsedOrder
        : existingSubTopics.length + 1;

    setError(null);
    setIsSaving(true);

    const subTopicId = `custom-subtopic-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newSubTopic: SubTopic = {
      id: subTopicId,
      topicId: selectedTopicId,
      chapterId: selectedChapterId,
      subjectId: selectedSubjectId,
      title: subTopicTitleTrimmed,
      hindiTitle: subTopicHindiTrimmed,
      number: assignedNumber,
      questions: [],
      isUserAdded: true,
    };

    try {
      await onAddSubTopic(selectedTopicId, newSubTopic);

      const topName = currentTopic ? currentTopic.title || currentTopic.hindiTitle : "Topic";
      setSessionCreatedSubTopics((prev) => [
        ...prev,
        { id: subTopicId, title: subTopicTitleTrimmed, topicTitle: topName },
      ]);
      setSuccessInfo({
        subTopicTitle: subTopicTitleTrimmed,
        topicName: topName,
      });

      setTitle("");
      setHindiTitle("");
      setOrderInput("");

      setTimeout(() => {
        titleInputRef.current?.focus();
      }, 50);
    } catch (err: any) {
      setError(err?.message || "Failed to save sub-topic. Please check your network and permissions.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      id="add-subtopic-modal-backdrop"
      className={fullPage ? "admin-studio fixed inset-0 z-[1000] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden" : "fixed inset-0 z-[1000] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm transition-ui"}
    >
      {!fullPage && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onClick={onClose}
          className="absolute inset-0"
        />
      )}

      <motion.div
        id="add-subtopic-modal-card"
        initial={fullPage ? { opacity: 0 } : { y: "100%" }}
        animate={fullPage ? { opacity: 1 } : { y: 0 }}
        transition={fullPage ? { duration: 0.16 } : { type: "spring", damping: 25, stiffness: 300 }}
        className={fullPage ? "w-full max-w-3xl mx-auto h-full bg-[#FAF9F7] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] flex flex-col relative z-10 overflow-hidden" : "w-full sm:max-w-xl bg-white dark:bg-[#0B1220] border-t sm:border border-slate-200 dark:border-slate-800 rounded-t-[2rem] sm:rounded-[2.5rem] shadow-2xl flex flex-col max-h-[92vh] max-h-[92dvh] sm:max-h-[90vh] relative z-10 overflow-hidden"}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 sm:p-6 pb-3 sm:pb-4 border-b border-slate-100 dark:border-slate-800/60 shrink-0">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0 shadow-sm">
              <ListTree className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight">
                  Add New Sub-Topic
                </h2>
                {sessionCreatedSubTopics.length > 0 && (
                  <span className="text-[12px] tabular-nums font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50 px-2 py-0.5 rounded-full">
                    +{sessionCreatedSubTopics.length} Added
                  </span>
                )}
              </div>
              <p className="text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400">
                Hierarchical Syllabus Workflow
              </p>
            </div>
          </div>
          <button
            type="button"
            id="btn-close-add-subtopic"
            onClick={onClose}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-ui cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Visual Breadcrumb */}
        <div className="bg-slate-50 dark:bg-slate-900/60 px-5 sm:px-6 py-2.5 border-b border-slate-100 dark:border-slate-800/60 flex items-center gap-2 text-xs font-bold overflow-x-auto no-scrollbar shrink-0">
          <span className="text-slate-400 text-[12px] uppercase tracking-wider shrink-0 font-semibold">Path:</span>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 truncate max-w-[110px]">
              {currentSubject?.name || "Subject"}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 truncate max-w-[120px]">
              {currentChapter ? `Ch ${currentChapter.number}: ${currentChapter.title || currentChapter.hindiTitle}` : "No Chapter"}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-purple-600 dark:text-purple-400 truncate max-w-[120px]">
              {currentTopic ? currentTopic.title || currentTopic.hindiTitle : "No Topic"}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 font-semibold truncate max-w-[120px]">
              {title.trim() ? title.trim() : "New Sub-Topic"}
            </span>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 pt-4 space-y-5 custom-scrollbar">
          <AnimatePresence>
            {successInfo && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-3"
              >
                <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-4 h-4 stroke-[3]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-emerald-900 dark:text-emerald-200 leading-tight">
                    Sub-Topic &ldquo;{successInfo.subTopicTitle}&rdquo; successfully added!
                  </p>
                  <p className="text-[12px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Saved under <span className="font-bold">{successInfo.topicName}</span>. Enter another sub-topic name below or click <strong>Done</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSuccessInfo(null)}
                  className="text-emerald-600 hover:text-emerald-800 p-1 rounded-lg"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {error && (
            <div className="p-3.5 sm:p-4 bg-rose-50 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/20 rounded-2xl text-xs sm:text-sm text-rose-600 dark:text-rose-400 font-bold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">{error}</div>
            </div>
          )}

          <form id="add-subtopic-form" onSubmit={handleSubmit} className="space-y-4 text-left">
            {/* STEP 1: SUBJECT */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="select-subtopic-subject"
                  className="block text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400"
                >
                  Step 1: Select Subject <span className="text-rose-500">*</span>
                </label>
                <span className="text-[12px] font-bold text-slate-400">
                  {normalizedSubjects.length} Available
                </span>
              </div>

              {normalizedSubjects.length > 4 && (
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={subjectSearch}
                    onChange={(e) => setSubjectSearch(e.target.value)}
                    placeholder="Search subjects..."
                    className="w-full h-8 pl-8 pr-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 placeholder:text-slate-400 border-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              )}

              <div className="relative">
                <select
                  id="select-subtopic-subject"
                  value={selectedSubjectId}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                  className="w-full appearance-none h-12 px-4 pr-10 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 cursor-pointer transition-ui"
                >
                  {filteredSubjectsList.map((s) => {
                    const chCount = chapters.filter((c) => (c.subjectId || "") === s.id).length;
                    return (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.hindiName ? `(${s.hindiName})` : ""} — {chCount} Chapters
                      </option>
                    );
                  })}
                </select>
                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                  <LayoutGrid className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* STEP 2: CHAPTER */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="select-subtopic-chapter"
                  className="block text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400"
                >
                  Step 2: Select Chapter <span className="text-rose-500">*</span>
                </label>
                <span className="text-[12px] font-bold text-slate-400">
                  {availableChapters.length} in this Subject
                </span>
              </div>

              {availableChapters.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 flex items-start gap-2.5">
                  <BookOpen className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-semibold text-amber-900 dark:text-amber-200">
                      No chapters found in &ldquo;{currentSubject?.name}&rdquo;
                    </p>
                    <p className="text-amber-700 dark:text-amber-400 mt-0.5">
                      Create a chapter and topic under this subject before adding sub-topics.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {availableChapters.length > 6 && (
                    <div className="relative mb-2">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={chapterSearch}
                        onChange={(e) => setChapterSearch(e.target.value)}
                        placeholder="Search chapters in this subject..."
                        className="w-full h-8 pl-8 pr-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 placeholder:text-slate-400 border-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  )}

                  <div className="relative">
                    <select
                      id="select-subtopic-chapter"
                      value={selectedChapterId}
                      onChange={(e) => handleChapterChange(e.target.value)}
                      className="w-full appearance-none h-12 px-4 pr-10 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/50 cursor-pointer transition-ui"
                    >
                      {filteredChaptersList.map((ch) => (
                        <option key={ch.id} value={ch.id}>
                          Ch {ch.number}: {ch.title || ch.hindiTitle} ({ch.topics?.length || 0} topics)
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <Layers className="w-4 h-4" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* STEP 3: TOPIC */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="select-subtopic-topic"
                  className="block text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400"
                >
                  Step 3: Select Topic <span className="text-rose-500">*</span>
                </label>
                <span className="text-[12px] font-bold text-slate-400">
                  {availableTopics.length} in this Chapter
                </span>
              </div>

              {availableTopics.length === 0 ? (
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 flex items-start gap-2.5">
                  <Layers className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-semibold text-amber-900 dark:text-amber-200">
                      No topics found in this chapter
                    </p>
                    <p className="text-amber-700 dark:text-amber-400 mt-0.5">
                      Add a topic to this chapter first before creating a sub-topic.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {availableTopics.length > 6 && (
                    <div className="relative mb-2">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={topicSearch}
                        onChange={(e) => setTopicSearch(e.target.value)}
                        placeholder="Search topics in this chapter..."
                        className="w-full h-8 pl-8 pr-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 placeholder:text-slate-400 border-none focus:ring-1 focus:ring-purple-500"
                      />
                    </div>
                  )}

                  <div className="relative">
                    <select
                      id="select-subtopic-topic"
                      value={selectedTopicId}
                      onChange={(e) => {
                        setSelectedTopicId(e.target.value);
                        if (error) setError(null);
                      }}
                      className="w-full appearance-none h-12 px-4 pr-10 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500/50 cursor-pointer transition-ui"
                    >
                      {filteredTopicsList.map((top, idx) => (
                        <option key={top.id} value={top.id}>
                          Topic {top.number ?? idx + 1}: {top.title || top.hindiTitle} ({top.subTopics?.length || 0} sub-topics)
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <ListTree className="w-4 h-4" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* STEP 4: SUB-TOPIC DETAILS */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/60 space-y-4">
              <div>
                <label
                  htmlFor="input-subtopic-title-en"
                  className="block text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400 mb-1.5"
                >
                  Step 4: Sub-Topic Title (English) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    ref={titleInputRef}
                    type="text"
                    id="input-subtopic-title-en"
                    required
                    autoComplete="off"
                    disabled={availableTopics.length === 0}
                    placeholder="e.g. RPSC PYQ"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full h-12 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-base sm:text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50"
                  />
                  {title.trim() && (
                    <div className="absolute right-3.5 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-1 text-[12px] tabular-nums text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md pointer-events-none">
                      <CornerDownLeft className="w-3 h-3" />
                      <span>Enter to Save</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="input-subtopic-title-hi"
                    className="block text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400 mb-1.5"
                  >
                    Hindi Title (Optional)
                  </label>
                  <input
                    type="text"
                    id="input-subtopic-title-hi"
                    autoComplete="off"
                    disabled={availableTopics.length === 0}
                    placeholder="e.g. आरपीएससी पीवाईक्यू"
                    value={hindiTitle}
                    onChange={(e) => setHindiTitle(e.target.value)}
                    className="w-full h-12 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-base sm:text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="input-subtopic-order"
                    className="block text-[12px] sm:text-[12px] font-semibold uppercase tracking-widest text-slate-400 mb-1.5"
                  >
                    Order (Optional)
                  </label>
                  <input
                    type="number"
                    id="input-subtopic-order"
                    min={1}
                    autoComplete="off"
                    disabled={availableTopics.length === 0}
                    placeholder={String((currentTopic?.subTopics?.length || 0) + 1)}
                    value={orderInput}
                    onChange={(e) => setOrderInput(e.target.value)}
                    className="w-full h-12 px-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-base sm:text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50 disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            {sessionCreatedSubTopics.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Added this session ({sessionCreatedSubTopics.length}):
                  </span>
                  <span className="text-[12px] text-emerald-600 dark:text-emerald-400 font-bold">
                    Saved to Cloud &amp; Store
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar">
                  {sessionCreatedSubTopics.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                      <span>{item.title}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer Buttons */}
        <div className="flex items-center gap-3 p-4 border-t border-slate-100 dark:border-slate-800/60 shrink-0 bg-white dark:bg-[#0B1220]">
          {sessionCreatedSubTopics.length > 0 ? (
            <>
              <button
                type="button"
                id="btn-done-add-subtopic"
                onClick={onClose}
                className="flex-1 py-3.5 sm:py-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-semibold uppercase tracking-widest text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-ui cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4 text-emerald-500 stroke-[3]" />
                <span>Done ({sessionCreatedSubTopics.length} Added)</span>
              </button>
              <button
                form="add-subtopic-form"
                type="submit"
                id="btn-submit-add-subtopic"
                disabled={isSaving || availableTopics.length === 0 || !title.trim()}
                className="flex-1 py-3.5 sm:py-4 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 disabled:pointer-events-none text-white text-xs font-semibold uppercase tracking-widest shadow-xl shadow-disha-purple/20 flex items-center justify-center gap-2 transition-ui cursor-pointer active:scale-95"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>Create Sub-Topic</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                id="btn-cancel-add-subtopic"
                onClick={onClose}
                className="flex-1 py-3.5 sm:py-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-semibold uppercase tracking-widest text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-ui cursor-pointer active:scale-95"
              >
                Cancel
              </button>
              <button
                form="add-subtopic-form"
                type="submit"
                id="btn-submit-add-subtopic"
                disabled={isSaving || availableTopics.length === 0 || !title.trim()}
                className="flex-1 py-3.5 sm:py-4 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 disabled:pointer-events-none text-white text-xs font-semibold uppercase tracking-widest shadow-xl shadow-disha-purple/20 flex items-center justify-center gap-2 transition-ui cursor-pointer active:scale-95"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>Create Sub-Topic</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
