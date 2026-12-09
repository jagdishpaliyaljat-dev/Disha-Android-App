import * as React from "react";
import {
  PlusCircle,
  FolderPlus,
  Layers,
  BookOpen,
  ListFilter,
  Trash2,
  Edit3,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  Search,
  X,
  FileQuestion,
  HelpCircle,
  CheckCircle2,
  Sparkles,
  Database,
  ArrowUpDown,
  Maximize2,
  Minimize2,
  ListTree,
} from "lucide-react";
import { Subject, Chapter, Topic, SubTopic, UserQuestionsStore } from "../../types";
import { ListRowSkeleton } from "./AdminSkeletonLoaders";
import {
  getSubjectDisplayName,
  getSubjectSecondaryName,
  getChapterDisplayName,
  getChapterSecondaryTitle,
  getTopicDisplayName,
  getTopicSecondaryTitle,
  getSubTopicDisplayName,
  getSubTopicSecondaryTitle,
} from "../../utils/curriculumUtils";
import {
  saveUserQuestionsStore,
  editSubject,
  editChapter,
  editTopic,
  editSubTopic,
  deleteSubTopic,
} from "../../utils/questionsStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import {
  saveSubjectToSupabase,
  saveChapterToSupabase,
  saveTopicToSupabase,
  saveSubTopicToSupabase,
} from "../../utils/supabaseSyncService";

export interface AdminSyllabusSectionProps {
  subjects: Subject[];
  chapters: Chapter[];
  questionsStore?: UserQuestionsStore;
  onStoreUpdated?: (nextStore: UserQuestionsStore) => void;
  onShowAddSubject: () => void;
  onShowAddChapter: (subjectId?: string) => void;
  onShowAddTopic: (subjectId?: string, chapterId?: string) => void;
  onShowAddSubTopic?: (subjectId?: string, chapterId?: string, topicId?: string) => void;
  onShowAddQuestions?: (chapterId?: string, topicId?: string, subjectId?: string, method?: any, subtopicId?: string) => void;
  onShowManageSyllabus: () => void;
  onShowManageExamCategories: () => void;
  promptDeleteSubject: (id: string, title: string) => void;
  promptDeleteChapter: (id: string, title: string) => void;
  promptDeleteTopic?: (id: string, title: string, chapterId?: string) => void;
  promptDeleteSubTopic?: (id: string, title: string, topicId?: string) => void;
  onEditSubject?: (subject: Subject) => void;
  onEditChapter?: (chapter: Chapter) => void;
  onEditTopic?: (topic: Topic) => void;
  onEditSubTopic?: (subTopic: SubTopic) => void;
  isDeletingCloud: boolean;
  syllabusViewTab: "tree" | "subjects" | "chapters" | "topics" | "subtopics";
  setSyllabusViewTab: (tab: "tree" | "subjects" | "chapters" | "topics" | "subtopics") => void;
}

export const AdminSyllabusSection: React.FC<AdminSyllabusSectionProps> = React.memo((props) => {
  const {
    subjects,
    chapters,
    questionsStore,
    onStoreUpdated,
    onShowAddSubject,
    onShowAddChapter,
    onShowAddTopic,
    onShowAddSubTopic,
    onShowAddQuestions,
    onShowManageSyllabus,
    onShowManageExamCategories,
    promptDeleteSubject,
    promptDeleteChapter,
    promptDeleteTopic,
    promptDeleteSubTopic,
    onEditSubject,
    onEditChapter,
    onEditTopic,
    onEditSubTopic,
    isDeletingCloud,
    syllabusViewTab,
    setSyllabusViewTab,
  } = props;

  // Search filter query (deferred so typing never lags on mobile)
  const [searchQuery, setSearchQuery] = React.useState("");
  const deferredSearchQuery = React.useDeferredValue(searchQuery);

  // Tree expansion state: collapsed by default for instant mount on large syllabi
  const [expandedSubjects, setExpandedSubjects] = React.useState<Record<string, boolean>>({});
  const [expandedChapters, setExpandedChapters] = React.useState<Record<string, boolean>>({});
  const [expandedTopics, setExpandedTopics] = React.useState<Record<string, boolean>>({});
  const [visibleChaptersLimit, setVisibleChaptersLimit] = React.useState(40);
  const [visibleTopicsLimit, setVisibleTopicsLimit] = React.useState(40);
  const [visibleSubTopicsLimit, setVisibleSubTopicsLimit] = React.useState(40);

  // Inline Quick Edit state
  const [editingItem, setEditingItem] = React.useState<{
    type: "subject" | "chapter" | "topic" | "subtopic";
    id: string;
    englishTitle: string;
    hindiTitle: string;
    original: any;
    chapterId?: string;
    topicId?: string;
  } | null>(null);

  // Group chapters by subjectId
  const chaptersBySubject = React.useMemo(() => {
    const map = new Map<string, Chapter[]>();
    chapters.forEach((ch) => {
      const subId = ch.subjectId || "unlinked";
      if (!map.has(subId)) map.set(subId, []);
      map.get(subId)!.push(ch);
    });
    map.forEach((list) => {
      list.sort((a, b) => {
        const numA = typeof a.number === "number" && Number.isFinite(a.number) ? a.number : Number.MAX_SAFE_INTEGER;
        const numB = typeof b.number === "number" && Number.isFinite(b.number) ? b.number : Number.MAX_SAFE_INTEGER;
        return numA - numB;
      });
    });
    return map;
  }, [chapters]);

  // Total topics & sub-topics across all chapters
  const allTopics = React.useMemo(() => {
    const list: Array<Topic & { parentChapterTitle: string; parentSubjectId?: string }> = [];
    chapters.forEach((ch) => {
      (ch.topics || []).forEach((top) => {
        list.push({
          ...top,
          chapterId: top.chapterId || ch.id,
          parentChapterTitle: getChapterDisplayName(ch),
          parentSubjectId: ch.subjectId,
        });
      });
    });
    return list;
  }, [chapters]);

  const allSubTopics = React.useMemo(() => {
    const list: Array<
      SubTopic & {
        parentTopicTitle: string;
        parentChapterTitle: string;
        parentSubjectId?: string;
      }
    > = [];
    chapters.forEach((ch) => {
      const chTitle = getChapterDisplayName(ch);
      (ch.topics || []).forEach((top) => {
        const topTitle = getTopicDisplayName(top);
        (top.subTopics || []).forEach((st) => {
          list.push({
            ...st,
            topicId: st.topicId || top.id,
            chapterId: st.chapterId || top.chapterId || ch.id,
            subjectId: st.subjectId || top.subjectId || ch.subjectId,
            parentTopicTitle: topTitle,
            parentChapterTitle: chTitle,
            parentSubjectId: st.subjectId || top.subjectId || ch.subjectId,
          });
        });
      });
    });
    return list;
  }, [chapters]);

  // Single-pass O(N) memoized question counts & subject lookup (eliminates 600+ per-render store scans)
  const { subTopicCountMap, topicCountMap, chapterCountMap, subjectCountMap, subjectByIdMap } = React.useMemo(() => {
    const stMap = new Map<string, number>();
    const tMap = new Map<string, number>();
    const cMap = new Map<string, number>();
    const sMap = new Map<string, number>();
    const sById = new Map<string, Subject>();
    subjects.forEach((s) => sById.set(s.id, s));

    const deletedSet = new Set(questionsStore?.deletedQuestionIds || []);

    chapters.forEach((ch) => {
      let chapCount = 0;
      (ch.topics || []).forEach((top) => {
        (top.subTopics || []).forEach((st) => {
          let stCount = 0;
          if (Array.isArray(st.questions) && st.questions.length > 0) {
            for (let i = 0; i < st.questions.length; i++) {
              const q = st.questions[i] as any;
              if (q && !deletedSet.has(q.id)) {
                stCount++;
              }
            }
          } else {
            stCount = st.questionCount || 0;
          }
          stMap.set(st.id, stCount);
        });

        let topCount = 0;
        if (Array.isArray(top.questions) && top.questions.length > 0) {
          for (let i = 0; i < top.questions.length; i++) {
            const q = top.questions[i] as any;
            if (q && !deletedSet.has(q.id)) {
              topCount++;
            }
          }
        } else {
          topCount = top.questionCount || 0;
        }
        tMap.set(top.id, topCount);
        chapCount += topCount;
      });
      cMap.set(ch.id, chapCount);
      const subId = ch.subjectId || "unlinked";
      sMap.set(subId, (sMap.get(subId) || 0) + chapCount);
    });

    return {
      subTopicCountMap: stMap,
      topicCountMap: tMap,
      chapterCountMap: cMap,
      subjectCountMap: sMap,
      subjectByIdMap: sById,
    };
  }, [subjects, chapters, questionsStore?.deletedQuestionIds]);

  // Overall syllabus totals (computed from single-pass subjectCountMap)
  const totalQuestions = React.useMemo(() => {
    let sum = 0;
    subjectCountMap.forEach((v) => {
      sum += v;
    });
    return sum;
  }, [subjectCountMap]);

  // Toggle Subject expansion
  const toggleSubject = (subjectId: string) => {
    setExpandedSubjects((prev) => ({ ...prev, [subjectId]: !prev[subjectId] }));
  };

  // Toggle Chapter expansion
  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({ ...prev, [chapterId]: !prev[chapterId] }));
  };

  // Toggle Topic expansion (shows nested Sub-Topics)
  const toggleTopic = (topicId: string) => {
    setExpandedTopics((prev) => ({ ...prev, [topicId]: !prev[topicId] }));
  };

  // Expand / Collapse all
  const handleToggleExpandAll = () => {
    const allSubjectsExpanded = subjects.every((s) => expandedSubjects[s.id]);
    if (allSubjectsExpanded) {
      setExpandedSubjects({});
      setExpandedChapters({});
      setExpandedTopics({});
    } else {
      const nextSubj: Record<string, boolean> = {};
      const nextChap: Record<string, boolean> = {};
      const nextTop: Record<string, boolean> = {};
      subjects.forEach((s) => {
        nextSubj[s.id] = true;
      });
      chapters.forEach((c) => {
        nextChap[c.id] = true;
        (c.topics || []).forEach((t) => {
          if ((t.subTopics || []).length > 0) {
            nextTop[t.id] = true;
          }
        });
      });
      setExpandedSubjects(nextSubj);
      setExpandedChapters(nextChap);
      setExpandedTopics(nextTop);
    }
  };

  // Custom Ordering Handlers: Move Subject Up/Down (immutable + preserves all subjects)
  const handleMoveSubject = (subjectIdOrIdx: string | number, direction: "up" | "down") => {
    try {
      const idx =
        typeof subjectIdOrIdx === "string"
          ? subjects.findIndex((s) => s.id === subjectIdOrIdx)
          : subjectIdOrIdx;
      const targetIdx = direction === "up" ? idx - 1 : idx + 1;
      if (idx < 0 || idx >= subjects.length || targetIdx < 0 || targetIdx >= subjects.length) return;

      const listCopy = [...subjects];
      const [moved] = listCopy.splice(idx, 1);
      if (!moved) return;
      listCopy.splice(targetIdx, 0, moved);

      const reordered = listCopy.map((s, i) => ({ ...s, order: i + 1 }));

      if (questionsStore && onStoreUpdated) {
        const reorderedMap = new Map(reordered.map((s) => [s.id, s]));
        const nextEditedSubjects = { ...(questionsStore.editedSubjects || {}) };
        reordered.forEach((s) => {
          nextEditedSubjects[s.id] = { ...(nextEditedSubjects[s.id] || s), order: s.order };
        });
        const nextCustomSubjects = (questionsStore.customSubjects || []).map((s) =>
          reorderedMap.has(s.id) ? { ...s, order: reorderedMap.get(s.id)!.order } : s
        );

        const nextStore = {
          ...questionsStore,
          editedSubjects: nextEditedSubjects,
          customSubjects: nextCustomSubjects,
        };
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
        Promise.all(reordered.map((s) => saveSubjectToSupabase(s).catch(() => {}))).catch(() => {});
        triggerAdminToast("update", "Subject Order Updated", `Moved "${getSubjectDisplayName(moved)}" ${direction}.`);
      } else {
        triggerAdminToast("update", "Subject Order Updated", `New order assigned.`);
      }
    } catch (err: any) {
      console.error("[AdminSyllabusSection] handleMoveSubject error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder subject.");
    }
  };

  // Custom Ordering: Move Chapter Up/Down inside a Subject (immutable + preserves all chapters)
  const handleMoveChapter = (subjectId: string, chapIdx: number, direction: "up" | "down") => {
    try {
      const subjectChaps = chaptersBySubject.get(subjectId) || [];
      const targetIdx = direction === "up" ? chapIdx - 1 : chapIdx + 1;
      if (chapIdx < 0 || chapIdx >= subjectChaps.length || targetIdx < 0 || targetIdx >= subjectChaps.length) return;

      const listCopy = [...subjectChaps];
      const [moved] = listCopy.splice(chapIdx, 1);
      if (!moved) return;
      listCopy.splice(targetIdx, 0, moved);

      const reordered = listCopy.map((c, i) => ({ ...c, number: i + 1 }));

      if (questionsStore && onStoreUpdated) {
        const updatedChaptersMap = new Map(reordered.map((c) => [c.id, c]));
        const nextEditedChapters = { ...(questionsStore.editedChapters || {}) };
        reordered.forEach((c) => {
          nextEditedChapters[c.id] = { ...(nextEditedChapters[c.id] || c), number: c.number };
        });
        const nextCustomChapters = (questionsStore.customChapters || []).map((c) =>
          updatedChaptersMap.has(c.id) ? { ...c, number: updatedChaptersMap.get(c.id)!.number } : c
        );

        const nextStore = {
          ...questionsStore,
          editedChapters: nextEditedChapters,
          customChapters: nextCustomChapters,
        };
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
        Promise.all(reordered.map((c) => saveChapterToSupabase(c).catch(() => {}))).catch(() => {});
        triggerAdminToast("update", "Chapter Order Updated", `Moved "${getChapterDisplayName(moved)}" ${direction}.`);
      }
    } catch (err: any) {
      console.error("[AdminSyllabusSection] handleMoveChapter error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder chapter.");
    }
  };

  // Custom Ordering: Move Topic Up/Down inside a Chapter (immutable)
  const handleMoveTopic = (chapter: Chapter, topicIdx: number, direction: "up" | "down") => {
    try {
      const topicsList = chapter.topics || [];
      const targetIdx = direction === "up" ? topicIdx - 1 : topicIdx + 1;
      if (topicIdx < 0 || topicIdx >= topicsList.length || targetIdx < 0 || targetIdx >= topicsList.length) return;

      const listCopy = [...topicsList];
      const [moved] = listCopy.splice(topicIdx, 1);
      if (!moved) return;
      listCopy.splice(targetIdx, 0, moved);

      const reordered = listCopy.map((t, i) => ({ ...t, number: i + 1 }));
      const updatedChapter: Chapter = { ...chapter, topics: reordered };

      if (onEditChapter) {
        onEditChapter(updatedChapter);
      } else if (questionsStore && onStoreUpdated) {
        const nextStore = editChapter(questionsStore, updatedChapter);
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
      }
      Promise.all(reordered.map((t) => saveTopicToSupabase(t).catch(() => {}))).catch(() => {});
      triggerAdminToast("update", "Topic Order Updated", `Moved "${getTopicDisplayName(moved)}" ${direction}.`);
    } catch (err: any) {
      console.error("[AdminSyllabusSection] handleMoveTopic error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder topic.");
    }
  };

  // Custom Ordering: Move Sub-Topic Up/Down inside a Topic (immutable)
  const handleMoveSubTopic = (
    chapter: Chapter,
    topic: Topic,
    subTopicIdx: number,
    direction: "up" | "down"
  ) => {
    try {
      const subTopicsList = topic.subTopics || [];
      const targetIdx = direction === "up" ? subTopicIdx - 1 : subTopicIdx + 1;
      if (
        subTopicIdx < 0 ||
        subTopicIdx >= subTopicsList.length ||
        targetIdx < 0 ||
        targetIdx >= subTopicsList.length
      ) {
        return;
      }

      const listCopy = [...subTopicsList];
      const [moved] = listCopy.splice(subTopicIdx, 1);
      if (!moved) return;
      listCopy.splice(targetIdx, 0, moved);

      const reordered = listCopy.map((st, i) => ({
        ...st,
        topicId: st.topicId || topic.id,
        chapterId: st.chapterId || chapter.id,
        subjectId: st.subjectId || topic.subjectId || chapter.subjectId,
        number: i + 1,
      }));

      if (questionsStore && onStoreUpdated) {
        const reorderedMap = new Map(reordered.map((st) => [st.id, st]));
        const nextEditedSubTopics = { ...(questionsStore.editedSubTopics || {}) };
        reordered.forEach((st) => {
          nextEditedSubTopics[st.id] = { ...(nextEditedSubTopics[st.id] || st), number: st.number, questions: [] };
        });
        const existingCustomIds = new Set((questionsStore.customSubTopics || []).map((st) => st.id));
        const updatedCustomSubTopics = (questionsStore.customSubTopics || []).map((st) =>
          reorderedMap.has(st.id) ? { ...st, number: reorderedMap.get(st.id)!.number } : st
        );
        reordered.forEach((st) => {
          if (!existingCustomIds.has(st.id)) {
            updatedCustomSubTopics.push({ ...st, questions: [] });
          }
        });
        const nextCustomTopics = (questionsStore.customTopics || []).map((t) =>
          t.id === topic.id ? { ...t, subTopics: reordered } : t
        );
        const nextCustomChapters = (questionsStore.customChapters || []).map((c) =>
          c.id === chapter.id
            ? {
                ...c,
                topics: (c.topics || []).map((t) =>
                  t.id === topic.id ? { ...t, subTopics: reordered } : t
                ),
              }
            : c
        );

        const nextStore: UserQuestionsStore = {
          ...questionsStore,
          editedSubTopics: nextEditedSubTopics,
          customSubTopics: updatedCustomSubTopics,
          customTopics: nextCustomTopics,
          customChapters: nextCustomChapters,
        };
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
      } else if (onEditSubTopic) {
        reordered.forEach((st) => onEditSubTopic(st));
      }

      Promise.all(reordered.map((st) => saveSubTopicToSupabase(st).catch(() => {}))).catch(() => {});
      triggerAdminToast(
        "update",
        "Sub-Topic Order Updated",
        `Moved "${getSubTopicDisplayName(moved)}" ${direction}.`
      );
    } catch (err: any) {
      console.error("[AdminSyllabusSection] handleMoveSubTopic error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder sub-topic.");
    }
  };

  // Save Inline Quick Edit
  const handleSaveQuickEdit = () => {
    if (!editingItem) return;
    const english = editingItem.englishTitle.trim();
    const hindi = editingItem.hindiTitle.trim();

    if (editingItem.type === "subject") {
      const updatedSubj: Subject = {
        ...editingItem.original,
        name: english || editingItem.original.name,
        hindiName: hindi || editingItem.original.hindiName,
      };
      if (onEditSubject) {
        onEditSubject(updatedSubj);
      } else if (questionsStore && onStoreUpdated) {
        const nextStore = editSubject(questionsStore, updatedSubj);
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
      }
      triggerAdminToast("update", "Subject Saved", `Updated "${english || hindi}".`);
    } else if (editingItem.type === "chapter") {
      const updatedChap: Chapter = {
        ...editingItem.original,
        title: english || editingItem.original.title,
        hindiTitle: hindi || editingItem.original.hindiTitle,
      };
      if (onEditChapter) {
        onEditChapter(updatedChap);
      } else if (questionsStore && onStoreUpdated) {
        const nextStore = editChapter(questionsStore, updatedChap);
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
      }
      triggerAdminToast("update", "Chapter Saved", `Updated "${english || hindi}".`);
    } else if (editingItem.type === "topic") {
      const updatedTop: Topic = {
        ...editingItem.original,
        title: english || editingItem.original.title,
        hindiTitle: hindi || editingItem.original.hindiTitle,
      };
      if (onEditTopic) {
        onEditTopic(updatedTop);
      } else if (questionsStore && onStoreUpdated) {
        const nextStore = editTopic(questionsStore, updatedTop);
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
      }
      triggerAdminToast("update", "Topic Saved", `Updated "${english || hindi}".`);
    } else if (editingItem.type === "subtopic") {
      const updatedSubTop: SubTopic = {
        ...editingItem.original,
        title: english || editingItem.original.title,
        hindiTitle: hindi || editingItem.original.hindiTitle,
      };
      if (onEditSubTopic) {
        onEditSubTopic(updatedSubTop);
      } else if (questionsStore && onStoreUpdated) {
        const nextStore = editSubTopic(questionsStore, updatedSubTop);
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
      }
      triggerAdminToast("update", "Sub-Topic Saved", `Updated "${english || hindi}".`);
    }

    setEditingItem(null);
  };

  // Filtered dataset when searching (only auto-expand tree when query >= 2 chars to avoid mounting 1000+ nodes on 1st keystroke)
  const query = deferredSearchQuery.trim().toLowerCase();
  const isFiltering = query.length >= 2;

  const filteredSubjects = React.useMemo(() => {
    if (!isFiltering) return subjects;
    return subjects.filter((s) => {
      const matchSubj =
        (s.name && s.name.toLowerCase().includes(query)) ||
        (s.hindiName && s.hindiName.toLowerCase().includes(query)) ||
        s.id.toLowerCase().includes(query);
      if (matchSubj) return true;

      // Check if any chapter in this subject matches
      const chaps = chaptersBySubject.get(s.id) || [];
      return chaps.some((ch) => {
        const matchChap =
          (ch.title && ch.title.toLowerCase().includes(query)) ||
          (ch.hindiTitle && ch.hindiTitle.toLowerCase().includes(query));
        if (matchChap) return true;

        // Check if any topic or sub-topic in this chapter matches
        return (ch.topics || []).some(
          (t) =>
            (t.title && t.title.toLowerCase().includes(query)) ||
            (t.hindiTitle && t.hindiTitle.toLowerCase().includes(query)) ||
            (t.subTopics || []).some(
              (st) =>
                (st.title && st.title.toLowerCase().includes(query)) ||
                (st.hindiTitle && st.hindiTitle.toLowerCase().includes(query))
            )
        );
      });
    });
  }, [subjects, isFiltering, query, chaptersBySubject]);

  return (
    <div className="space-y-6">
      {/* ───────────────────────────────────────────────────────────── */}
      {/* 1. TOP HEADER & QUICK ACTION BUTTONS                          */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Syllabus Management
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] border border-[#7045D8]/20">
              RPSC / Exam Standard
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Unified tree control center for courses, subjects, chapters, and topics hierarchy with custom syllabus ordering.
          </p>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onShowAddSubject}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            title="Create a new Subject"
          >
            <PlusCircle className="w-4 h-4 text-emerald-400" />
            <span>Add Subject</span>
          </button>

          <button
            onClick={() => onShowAddChapter()}
            className="px-3.5 py-2 bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            title="Create a new Chapter"
          >
            <FolderPlus className="w-4 h-4 text-indigo-200" />
            <span>Add Chapter</span>
          </button>

          <button
            onClick={() => onShowAddTopic()}
            className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            title="Create a new Topic"
          >
            <Layers className="w-4 h-4 text-purple-200" />
            <span>Add Topic</span>
          </button>

          {onShowAddSubTopic && (
            <button
              onClick={() => onShowAddSubTopic()}
              className="px-3.5 py-2 bg-fuchsia-600 hover:bg-fuchsia-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
              title="Create a new Sub-Topic"
            >
              <ListTree className="w-4 h-4 text-fuchsia-200" />
              <span>Add Sub-Topic</span>
            </button>
          )}

          <button
            onClick={onShowManageSyllabus}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            title="Interactive Full Hierarchy Tree"
          >
            <BookOpen className="w-4 h-4" />
            <span>Hierarchy Tree</span>
          </button>

          <button
            onClick={onShowManageExamCategories}
            className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl shadow-xs hover:bg-slate-50 dark:hover:bg-slate-700 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            title="Manage Exam Categories"
          >
            <ListFilter className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Categories</span>
          </button>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 2. STATS & SUMMARY KPI RIBBON                                 */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#111A2E] border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Subjects</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{subjects.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-indigo-500" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#111A2E] border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Chapters</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{chapters.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <FolderPlus className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#111A2E] border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Topics</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{allTopics.length}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#111A2E] border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total MCQs</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{totalQuestions}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <Database className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 3. CONTROL CENTER CARD (TOOLBAR + TREE / FLAT VIEW)           */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-[#111A2E] border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        {/* Navigation Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40">
          {/* View Mode Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-x-auto no-scrollbar">
            <button
              onClick={() => setSyllabusViewTab("tree")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                syllabusViewTab === "tree"
                  ? "bg-[#7045D8] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Unified Tree View</span>
            </button>

            <button
              onClick={() => setSyllabusViewTab("subjects")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                syllabusViewTab === "subjects"
                  ? "bg-slate-900 dark:bg-slate-700 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>Subjects ({subjects.length})</span>
            </button>

            <button
              onClick={() => setSyllabusViewTab("chapters")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                syllabusViewTab === "chapters"
                  ? "bg-slate-900 dark:bg-slate-700 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>Chapters ({chapters.length})</span>
            </button>

            <button
              onClick={() => setSyllabusViewTab("topics")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                syllabusViewTab === "topics"
                  ? "bg-slate-900 dark:bg-slate-700 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>Topics ({allTopics.length})</span>
            </button>

            <button
              onClick={() => setSyllabusViewTab("subtopics")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                syllabusViewTab === "subtopics"
                  ? "bg-slate-900 dark:bg-slate-700 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>Sub-Topics ({allSubTopics.length})</span>
            </button>
          </div>

          {/* Search Input & Expand All Toggle */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search subject, chapter, topic, sub-topic..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7045D8]/30"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {syllabusViewTab === "tree" && (
              <button
                onClick={handleToggleExpandAll}
                className="px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
                title="Expand or collapse all nodes"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Toggle Expand</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6">
          {isDeletingCloud ? (
            <ListRowSkeleton count={6} />
          ) : syllabusViewTab === "tree" ? (
            /* ───────────────────────────────────────────────────────── */
            /* UNIFIED TREE VIEW (SUBJECTS -> CHAPTERS -> TOPICS)        */
            /* ───────────────────────────────────────────────────────── */
            filteredSubjects.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                <div>
                  <p className="text-base font-bold text-slate-800 dark:text-slate-200">
                    {isFiltering ? "No Matching Syllabus Elements" : "No Subjects Added Yet"}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {isFiltering
                      ? `No subjects, chapters, or topics matched "${searchQuery}".`
                      : "Start building the unified curriculum tree by creating your first subject."}
                  </p>
                </div>
                {!isFiltering && (
                  <button
                    onClick={onShowAddSubject}
                    className="px-4 py-2 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <PlusCircle className="w-4 h-4 text-white" />
                    <span>Add First Subject</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredSubjects.map((subj, sIdx) => {
                  const subjectChapters = chaptersBySubject.get(subj.id) || [];
                  const isExpanded = Boolean(expandedSubjects[subj.id] || isFiltering);
                  const subQuestionsCount = subjectCountMap.get(subj.id) || 0;

                  return (
                    <div
                      key={subj.id || sIdx}
                      className="border border-slate-200/90 dark:border-slate-800 rounded-2xl bg-white dark:bg-[#131B2E] overflow-hidden shadow-xs transition-all"
                    >
                      {/* Subject Row Header */}
                      <div className="p-3.5 sm:p-4 bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-2.5 sm:gap-4 flex-wrap border-b border-slate-100 dark:border-slate-800/80">
                        {/* Left: Reorder, Index, Title */}
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                          {/* Reorder Arrows */}
                          <div className="flex flex-col items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveSubject(subj.id, "up");
                              }}
                              disabled={sIdx === 0}
                              className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-500 disabled:opacity-20 cursor-pointer transition-all"
                              title="Move Subject Up (Custom Syllabus Order)"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleMoveSubject(subj.id, "down");
                              }}
                              disabled={sIdx === filteredSubjects.length - 1}
                              className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-500 disabled:opacity-20 cursor-pointer transition-all"
                              title="Move Subject Down (Custom Syllabus Order)"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Index Badge */}
                          <span className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-black flex items-center justify-center font-mono tabular-nums shrink-0 shadow-2xs">
                            {(sIdx + 1).toString().padStart(2, "0")}
                          </span>

                          {/* Subject Titles */}
                          <div
                            onClick={() => toggleSubject(subj.id)}
                            className="min-w-0 flex-1 cursor-pointer select-none"
                          >
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                                {getSubjectDisplayName(subj)}
                              </h3>
                              {subj.order && (
                                <span className="text-[10px] font-mono text-slate-400">
                                  #{subj.order}
                                </span>
                              )}
                            </div>
                            {getSubjectSecondaryName(subj) && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-hindi truncate">
                                {getSubjectSecondaryName(subj)}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Right: Badges & Action Buttons */}
                        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                          {/* Badges */}
                          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold border border-indigo-200/50 dark:border-indigo-800/40">
                            {subjectChapters.length} Chapters
                          </span>
                          <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold border border-emerald-200/50 dark:border-emerald-800/40">
                            {subQuestionsCount} MCQs
                          </span>

                          {/* + Chapter */}
                          <button
                            onClick={() => onShowAddChapter(subj.id)}
                            className="px-2.5 sm:px-3 py-1.5 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-xs"
                            title="Add Chapter to this Subject"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            <span className="hidden xs:inline">+ Chapter</span>
                          </button>

                          {/* Edit Subject */}
                          <button
                            onClick={() =>
                              setEditingItem({
                                type: "subject",
                                id: subj.id,
                                englishTitle: subj.name || "",
                                hindiTitle: subj.hindiName || "",
                                original: subj,
                              })
                            }
                            className="p-1.5 sm:p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            title="Rename Subject"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {/* Delete Subject */}
                          <button
                            onClick={() => promptDeleteSubject(subj.id, getSubjectDisplayName(subj))}
                            className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="Delete Subject"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>

                          {/* Expand/Collapse Chevron */}
                          <button
                            onClick={() => toggleSubject(subj.id)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                            title={isExpanded ? "Collapse" : "Expand"}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Nested Chapters in Subject */}
                      {isExpanded && (
                        <div className="p-3 sm:p-4 bg-slate-50/30 dark:bg-slate-900/20 space-y-3">
                          {subjectChapters.length === 0 ? (
                            <div className="py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                              <p className="text-xs font-bold text-slate-500">No chapters added under this subject yet.</p>
                              <button
                                onClick={() => onShowAddChapter(subj.id)}
                                className="mt-2 text-xs font-bold text-[#7045D8] hover:underline cursor-pointer"
                              >
                                + Add First Chapter
                              </button>
                            </div>
                          ) : (
                            subjectChapters.map((ch, cIdx) => {
                              const isChapExpanded = Boolean(expandedChapters[ch.id] || isFiltering);
                              const topicsList = ch.topics || [];
                              const chapQuestionsCount = chapterCountMap.get(ch.id) || 0;

                              return (
                                <div
                                  key={ch.id || cIdx}
                                  className="border border-slate-200/70 dark:border-slate-800 rounded-xl bg-white dark:bg-[#182035] overflow-hidden"
                                >
                                  {/* Chapter Header Row */}
                                  <div className="p-3 flex items-center justify-between gap-2.5 flex-wrap bg-slate-50/50 dark:bg-slate-900/30">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      {/* Chapter Up/Down */}
                                      <div className="flex flex-col items-center gap-0.5 shrink-0">
                                        <button
                                          onClick={() => handleMoveChapter(subj.id, cIdx, "up")}
                                          disabled={cIdx === 0}
                                          className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                                          title="Move Chapter Up"
                                        >
                                          <ArrowUp className="w-3 h-3" />
                                        </button>
                                        <button
                                          onClick={() => handleMoveChapter(subj.id, cIdx, "down")}
                                          disabled={cIdx === subjectChapters.length - 1}
                                          className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                                          title="Move Chapter Down"
                                        >
                                          <ArrowDown className="w-3 h-3" />
                                        </button>
                                      </div>

                                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 font-mono shrink-0">
                                        Ch.{(cIdx + 1).toString().padStart(2, "0")}
                                      </span>

                                      <div
                                        onClick={() => toggleChapter(ch.id)}
                                        className="min-w-0 flex-1 cursor-pointer"
                                      >
                                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                          {getChapterDisplayName(ch)}
                                        </p>
                                        {getChapterSecondaryTitle(ch) && (
                                          <p className="text-[11px] text-slate-400 font-hindi truncate">
                                            {getChapterSecondaryTitle(ch)}
                                          </p>
                                        )}
                                      </div>
                                    </div>

                                    {/* Chapter Actions */}
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400">
                                        {topicsList.length} Topics
                                      </span>
                                      <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                                        {chapQuestionsCount} Qs
                                      </span>

                                      {/* + Topic */}
                                      <button
                                        onClick={() => onShowAddTopic(subj.id, ch.id)}
                                        className="px-2 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                                        title="Add Topic to this Chapter"
                                      >
                                        <Layers className="w-3 h-3" />
                                        <span>+ Topic</span>
                                      </button>

                                      {/* Edit Chapter */}
                                      <button
                                        onClick={() =>
                                          setEditingItem({
                                            type: "chapter",
                                            id: ch.id,
                                            englishTitle: ch.title || "",
                                            hindiTitle: ch.hindiTitle || "",
                                            original: ch,
                                          })
                                        }
                                        className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                        title="Rename Chapter"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>

                                      {/* Delete Chapter */}
                                      <button
                                        onClick={() => promptDeleteChapter(ch.id, getChapterDisplayName(ch))}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                        title="Delete Chapter"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>

                                      {/* Expand/Collapse Topics */}
                                      <button
                                        onClick={() => toggleChapter(ch.id)}
                                        className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                      >
                                        {isChapExpanded ? (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </div>

                                  {/* Nested Topics in Chapter */}
                                  {isChapExpanded && (
                                    <div className="p-2 sm:p-3 bg-white dark:bg-[#111827] border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/60">
                                      {topicsList.length === 0 ? (
                                        <div className="py-4 text-center">
                                          <p className="text-[11px] text-slate-400">No topics added in this chapter yet.</p>
                                          <button
                                            onClick={() => onShowAddTopic(subj.id, ch.id)}
                                            className="mt-1 text-xs font-bold text-purple-600 hover:underline cursor-pointer"
                                          >
                                            + Add First Topic
                                          </button>
                                        </div>
                                      ) : (
                                        topicsList.map((top, tIdx) => {
                                          const topQuestionsCount = topicCountMap.get(top.id) || 0;
                                          const subTopicsList = top.subTopics || [];
                                          const isTopicExpanded = Boolean(expandedTopics[top.id] || (isFiltering && subTopicsList.length > 0));

                                          return (
                                            <div key={top.id || tIdx} className="space-y-1">
                                              <div className="py-2 px-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg transition-colors group">
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                  {/* Topic Up/Down */}
                                                  <div className="flex flex-col items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                                    <button
                                                      onClick={() => handleMoveTopic(ch, tIdx, "up")}
                                                      disabled={tIdx === 0}
                                                      className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                                                      title="Move Topic Up"
                                                    >
                                                      <ArrowUp className="w-2.5 h-2.5" />
                                                    </button>
                                                    <button
                                                      onClick={() => handleMoveTopic(ch, tIdx, "down")}
                                                      disabled={tIdx === topicsList.length - 1}
                                                      className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                                                      title="Move Topic Down"
                                                    >
                                                      <ArrowDown className="w-2.5 h-2.5" />
                                                    </button>
                                                  </div>

                                                  <span className="text-[10px] font-mono text-purple-500 dark:text-purple-400 shrink-0">
                                                    {(tIdx + 1).toString().padStart(2, "0")}
                                                  </span>

                                                  <div
                                                    onClick={() => subTopicsList.length > 0 && toggleTopic(top.id)}
                                                    className={`min-w-0 flex-1 ${subTopicsList.length > 0 ? "cursor-pointer" : ""}`}
                                                  >
                                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                                      {getTopicDisplayName(top)}
                                                    </p>
                                                    {getTopicSecondaryTitle(top) && (
                                                      <p className="text-[10px] text-slate-400 font-hindi truncate">
                                                        {getTopicSecondaryTitle(top)}
                                                      </p>
                                                    )}
                                                  </div>
                                                </div>

                                                {/* Topic Actions */}
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                  {subTopicsList.length > 0 && (
                                                    <span className="hidden sm:inline-flex text-[10px] font-bold px-2 py-0.5 rounded-md bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-600 dark:text-fuchsia-400">
                                                      {subTopicsList.length} Sub
                                                    </span>
                                                  )}
                                                  <span
                                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                                      topQuestionsCount > 0
                                                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                                                        : "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                                                    }`}
                                                  >
                                                    {topQuestionsCount} Qs
                                                  </span>

                                                  {/* + Sub-Topic */}
                                                  {onShowAddSubTopic && (
                                                    <button
                                                      onClick={() => onShowAddSubTopic(subj.id, ch.id, top.id)}
                                                      className="px-2 py-1 bg-fuchsia-600 hover:bg-fuchsia-700 text-white rounded-md text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-2xs"
                                                      title="Add Sub-Topic to this Topic"
                                                    >
                                                      <ListTree className="w-3 h-3" />
                                                      <span>+ Sub-Topic</span>
                                                    </button>
                                                  )}

                                                  {/* + Add Questions */}
                                                  {onShowAddQuestions && (
                                                    <button
                                                      onClick={() => onShowAddQuestions(ch.id, top.id, subj.id, "paste")}
                                                      className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-2xs"
                                                      title="Add MCQs to this Topic"
                                                    >
                                                      <FileQuestion className="w-3 h-3" />
                                                      <span className="hidden xs:inline">+ Qs</span>
                                                    </button>
                                                  )}

                                                  {/* Edit Topic */}
                                                  <button
                                                    onClick={() =>
                                                      setEditingItem({
                                                        type: "topic",
                                                        id: top.id,
                                                        englishTitle: top.title || "",
                                                        hindiTitle: top.hindiTitle || "",
                                                        original: top,
                                                        chapterId: ch.id,
                                                      })
                                                    }
                                                    className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                    title="Rename Topic"
                                                  >
                                                    <Edit3 className="w-3 h-3" />
                                                  </button>

                                                  {/* Delete Topic */}
                                                  <button
                                                    onClick={() => {
                                                      if (promptDeleteTopic) {
                                                        promptDeleteTopic(top.id, getTopicDisplayName(top), ch.id);
                                                      } else {
                                                        // Fallback local deletion
                                                        if (questionsStore && onStoreUpdated) {
                                                          const nextStore = {
                                                            ...questionsStore,
                                                            customChapters: chapters.map((c) =>
                                                              c.id === ch.id
                                                                ? { ...c, topics: (c.topics || []).filter((t) => t.id !== top.id) }
                                                                : c
                                                            ),
                                                          };
                                                          saveUserQuestionsStore(nextStore);
                                                          onStoreUpdated(nextStore);
                                                          triggerAdminToast("delete", "Topic Removed", `Topic "${getTopicDisplayName(top)}" removed.`);
                                                        }
                                                      }
                                                    }}
                                                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                                    title="Delete Topic"
                                                  >
                                                    <Trash2 className="w-3 h-3" />
                                                  </button>

                                                  {subTopicsList.length > 0 && (
                                                    <button
                                                      onClick={() => toggleTopic(top.id)}
                                                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                                      title={isTopicExpanded ? "Collapse Sub-Topics" : "Expand Sub-Topics"}
                                                    >
                                                      {isTopicExpanded ? (
                                                        <ChevronDown className="w-3.5 h-3.5" />
                                                      ) : (
                                                        <ChevronRight className="w-3.5 h-3.5" />
                                                      )}
                                                    </button>
                                                  )}
                                                </div>
                                              </div>

                                              {/* Nested Sub-Topics inside Topic */}
                                              {isTopicExpanded && subTopicsList.length > 0 && (
                                                <div className="ml-6 pl-3 border-l-2 border-fuchsia-200 dark:border-fuchsia-900/60 space-y-1 pb-1.5">
                                                  {subTopicsList.map((st, stIdx) => {
                                                    const stQuestionsCount = subTopicCountMap.get(st.id) || 0;
                                                    return (
                                                      <div
                                                        key={st.id || stIdx}
                                                        className="py-1.5 px-2.5 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/30 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 rounded-lg transition-colors group"
                                                      >
                                                        <div className="flex items-center gap-2 min-w-0 flex-1">
                                                          <div className="flex flex-col items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                                            <button
                                                              onClick={() => handleMoveSubTopic(ch, top, stIdx, "up")}
                                                              disabled={stIdx === 0}
                                                              className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                                                              title="Move Sub-Topic Up"
                                                            >
                                                              <ArrowUp className="w-2.5 h-2.5" />
                                                            </button>
                                                            <button
                                                              onClick={() => handleMoveSubTopic(ch, top, stIdx, "down")}
                                                              disabled={stIdx === subTopicsList.length - 1}
                                                              className="p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                                                              title="Move Sub-Topic Down"
                                                            >
                                                              <ArrowDown className="w-2.5 h-2.5" />
                                                            </button>
                                                          </div>

                                                          <span className="text-[10px] font-mono text-fuchsia-600 dark:text-fuchsia-400 shrink-0">
                                                            S{(stIdx + 1).toString().padStart(2, "0")}
                                                          </span>

                                                          <div className="min-w-0 flex-1">
                                                            <p className="text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                                              {getSubTopicDisplayName(st)}
                                                            </p>
                                                            {getSubTopicSecondaryTitle(st) && (
                                                              <p className="text-[10px] text-slate-400 font-hindi truncate">
                                                                {getSubTopicSecondaryTitle(st)}
                                                              </p>
                                                            )}
                                                          </div>
                                                        </div>

                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                          <span
                                                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                                              stQuestionsCount > 0
                                                                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                                                                : "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                                                            }`}
                                                          >
                                                            {stQuestionsCount} Qs
                                                          </span>

                                                          {onShowAddQuestions && (
                                                            <button
                                                              onClick={() =>
                                                                onShowAddQuestions(ch.id, top.id, subj.id, "paste", st.id)
                                                              }
                                                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                                                              title="Add MCQs to this Sub-Topic"
                                                            >
                                                              <FileQuestion className="w-3 h-3" />
                                                              <span>+ Qs</span>
                                                            </button>
                                                          )}

                                                          <button
                                                            onClick={() =>
                                                              setEditingItem({
                                                                type: "subtopic",
                                                                id: st.id,
                                                                englishTitle: st.title || "",
                                                                hindiTitle: st.hindiTitle || "",
                                                                original: st,
                                                                chapterId: ch.id,
                                                                topicId: top.id,
                                                              })
                                                            }
                                                            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                                            title="Rename Sub-Topic"
                                                          >
                                                            <Edit3 className="w-3 h-3" />
                                                          </button>

                                                          <button
                                                            onClick={() => {
                                                              if (promptDeleteSubTopic) {
                                                                promptDeleteSubTopic(st.id, getSubTopicDisplayName(st), top.id);
                                                              } else if (questionsStore && onStoreUpdated) {
                                                                const nextStore = deleteSubTopic(questionsStore, st.id);
                                                                saveUserQuestionsStore(nextStore);
                                                                onStoreUpdated(nextStore);
                                                                triggerAdminToast(
                                                                  "delete",
                                                                  "Sub-Topic Removed",
                                                                  `Sub-Topic "${getSubTopicDisplayName(st)}" removed. Its MCQs remain safely in the parent Topic.`
                                                                );
                                                              }
                                                            }}
                                                            className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                                                            title="Delete Sub-Topic"
                                                          >
                                                            <Trash2 className="w-3 h-3" />
                                                          </button>
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : syllabusViewTab === "subjects" ? (
            /* ───────────────────────────────────────────────────────── */
            /* FLAT SUBJECTS VIEW                                        */
            /* ───────────────────────────────────────────────────────── */
            subjects.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <BookOpen className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Subjects Added Yet</p>
                <button
                  onClick={onShowAddSubject}
                  className="px-4 py-2 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Add First Subject
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {subjects.map((subj, idx) => {
                  const subjectChapters = chaptersBySubject.get(subj.id) || [];
                  const subQuestionsCount = subjectCountMap.get(subj.id) || 0;

                  return (
                    <div
                      key={subj.id || idx}
                      className="flex items-center justify-between gap-2 p-3 sm:p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 rounded-2xl transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        {/* Up/Down buttons */}
                        <div className="flex flex-col items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveSubject(subj.id, "up")}
                            disabled={idx === 0}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSubject(subj.id, "down")}
                            disabled={idx === subjects.length - 1}
                            className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-400 disabled:opacity-20 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0 font-mono">
                          {(idx + 1).toString().padStart(2, "0")}
                        </span>

                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {getSubjectDisplayName(subj)}
                          </p>
                          {getSubjectSecondaryName(subj) && (
                            <p className="text-[11px] sm:text-xs text-slate-400 font-hindi truncate">
                              {getSubjectSecondaryName(subj)}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            UID: {subj.id?.slice(0, 16)} • {subjectChapters.length} Chapters • {subQuestionsCount} MCQs
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                          onClick={() => onShowAddChapter(subj.id)}
                          className="px-2.5 sm:px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <FolderPlus className="w-3.5 h-3.5" />
                          <span>+ Chapter</span>
                        </button>

                        <button
                          onClick={() =>
                            setEditingItem({
                              type: "subject",
                              id: subj.id,
                              englishTitle: subj.name || "",
                              hindiTitle: subj.hindiName || "",
                              original: subj,
                            })
                          }
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          title="Rename Subject"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => promptDeleteSubject(subj.id, getSubjectDisplayName(subj))}
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete Subject"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : syllabusViewTab === "chapters" ? (
            /* ───────────────────────────────────────────────────────── */
            /* FLAT CHAPTERS VIEW                                        */
            /* ───────────────────────────────────────────────────────── */
            chapters.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <FolderPlus className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Chapters Added Yet</p>
                <button
                  onClick={() => onShowAddChapter()}
                  className="px-4 py-2 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Add First Chapter
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {chapters.slice(0, visibleChaptersLimit).map((ch, idx) => {
                  const parentSub = subjectByIdMap.get(ch.subjectId || "");
                  const chapQuestionsCount = chapterCountMap.get(ch.id) || 0;

                  return (
                    <div
                      key={ch.id || idx}
                      className="flex items-center justify-between gap-2 p-3 sm:p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 rounded-2xl transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0 font-mono">
                          {(idx + 1).toString().padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {getChapterDisplayName(ch)}
                          </p>
                          {getChapterSecondaryTitle(ch) && (
                            <p className="text-[11px] sm:text-xs text-slate-400 font-hindi truncate">
                              {getChapterSecondaryTitle(ch)}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            Subject: {parentSub ? getSubjectDisplayName(parentSub) : ch.subjectId || "Unlinked"} •{" "}
                            {(ch.topics || []).length} Topics • {chapQuestionsCount} Qs
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                          onClick={() => onShowAddTopic(ch.subjectId, ch.id)}
                          className="px-2.5 sm:px-3 py-1.5 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900 text-purple-600 dark:text-purple-400 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>+ Topic</span>
                        </button>

                        <button
                          onClick={() =>
                            setEditingItem({
                              type: "chapter",
                              id: ch.id,
                              englishTitle: ch.title || "",
                              hindiTitle: ch.hindiTitle || "",
                              original: ch,
                            })
                          }
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          title="Rename Chapter"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => promptDeleteChapter(ch.id, getChapterDisplayName(ch))}
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete Chapter"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {chapters.length > visibleChaptersLimit && (
                  <div className="pt-3 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleChaptersLimit((prev) => prev + 40)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Show more ({chapters.length - visibleChaptersLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
            )
          ) : syllabusViewTab === "topics" ? (
            /* ───────────────────────────────────────────────────────── */
            /* FLAT TOPICS VIEW                                          */
            /* ───────────────────────────────────────────────────────── */
            allTopics.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <Layers className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Topics Added Yet</p>
                <button
                  onClick={() => onShowAddTopic()}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Add First Topic
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {allTopics.slice(0, visibleTopicsLimit).map((top, idx) => {
                  const topQuestionsCount = topicCountMap.get(top.id) || 0;

                  return (
                    <div
                      key={top.id || idx}
                      className="flex items-center justify-between gap-2 p-3 sm:p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 rounded-2xl transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0 font-mono">
                          {(idx + 1).toString().padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {getTopicDisplayName(top)}
                          </p>
                          {getTopicSecondaryTitle(top) && (
                            <p className="text-[11px] sm:text-xs text-slate-400 font-hindi truncate">
                              {getTopicSecondaryTitle(top)}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            Chapter: {top.parentChapterTitle} • {(top.subTopics || []).length} Sub-Topics • {topQuestionsCount} Questions
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {onShowAddSubTopic && (
                          <button
                            onClick={() => onShowAddSubTopic(top.parentSubjectId, top.chapterId, top.id)}
                            className="px-2.5 sm:px-3 py-1.5 bg-fuchsia-50 dark:bg-fuchsia-950/50 hover:bg-fuchsia-100 dark:hover:bg-fuchsia-900 text-fuchsia-600 dark:text-fuchsia-400 rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                            title="Add Sub-Topic to this Topic"
                          >
                            <ListTree className="w-3.5 h-3.5" />
                            <span>+ Sub-Topic</span>
                          </button>
                        )}

                        {onShowAddQuestions && (
                          <button
                            onClick={() => onShowAddQuestions(top.chapterId, top.id, top.parentSubjectId, "paste")}
                            className="px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-xs"
                          >
                            <FileQuestion className="w-3.5 h-3.5" />
                            <span>+ Qs</span>
                          </button>
                        )}

                        <button
                          onClick={() =>
                            setEditingItem({
                              type: "topic",
                              id: top.id,
                              englishTitle: top.title || "",
                              hindiTitle: top.hindiTitle || "",
                              original: top,
                              chapterId: top.chapterId,
                            })
                          }
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          title="Rename Topic"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => {
                            if (promptDeleteTopic) {
                              promptDeleteTopic(top.id, getTopicDisplayName(top), top.chapterId);
                            }
                          }}
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete Topic"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {allTopics.length > visibleTopicsLimit && (
                  <div className="pt-3 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleTopicsLimit((prev) => prev + 40)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Show more ({allTopics.length - visibleTopicsLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
            )
          ) : (
            /* ───────────────────────────────────────────────────────── */
            /* FLAT SUB-TOPICS VIEW                                      */
            /* ───────────────────────────────────────────────────────── */
            allSubTopics.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <ListTree className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">No Sub-Topics Added Yet</p>
                {onShowAddSubTopic && (
                  <button
                    onClick={() => onShowAddSubTopic()}
                    className="px-4 py-2 bg-fuchsia-600 hover:bg-fuchsia-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Add First Sub-Topic
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {allSubTopics.slice(0, visibleSubTopicsLimit).map((st, idx) => {
                  const stQuestionsCount = subTopicCountMap.get(st.id) || 0;

                  return (
                    <div
                      key={st.id || idx}
                      className="flex items-center justify-between gap-2 p-3 sm:p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 rounded-2xl transition-colors group"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                        <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0 font-mono">
                          {(idx + 1).toString().padStart(2, "0")}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {getSubTopicDisplayName(st)}
                          </p>
                          {getSubTopicSecondaryTitle(st) && (
                            <p className="text-[11px] sm:text-xs text-slate-400 font-hindi truncate">
                              {getSubTopicSecondaryTitle(st)}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            Topic: {st.parentTopicTitle} • Chapter: {st.parentChapterTitle} • {stQuestionsCount} Questions
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {onShowAddQuestions && (
                          <button
                            onClick={() =>
                              onShowAddQuestions(st.chapterId, st.topicId, st.parentSubjectId, "paste", st.id)
                            }
                            className="px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer active:scale-95 shadow-xs"
                            title="Add MCQs to this Sub-Topic"
                          >
                            <FileQuestion className="w-3.5 h-3.5" />
                            <span>+ Qs</span>
                          </button>
                        )}

                        <button
                          onClick={() =>
                            setEditingItem({
                              type: "subtopic",
                              id: st.id,
                              englishTitle: st.title || "",
                              hindiTitle: st.hindiTitle || "",
                              original: st,
                              chapterId: st.chapterId,
                              topicId: st.topicId,
                            })
                          }
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                          title="Rename Sub-Topic"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => {
                            if (promptDeleteSubTopic) {
                              promptDeleteSubTopic(st.id, getSubTopicDisplayName(st), st.topicId);
                            } else if (questionsStore && onStoreUpdated) {
                              const nextStore = deleteSubTopic(questionsStore, st.id);
                              saveUserQuestionsStore(nextStore);
                              onStoreUpdated(nextStore);
                              triggerAdminToast(
                                "delete",
                                "Sub-Topic Removed",
                                `Sub-Topic "${getSubTopicDisplayName(st)}" removed. Its MCQs remain safely in the parent Topic.`
                              );
                            }
                          }}
                          className="p-1.5 sm:p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          title="Delete Sub-Topic"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {allSubTopics.length > visibleSubTopicsLimit && (
                  <div className="pt-3 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleSubTopicsLimit((prev) => prev + 40)}
                      className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Show more ({allSubTopics.length - visibleSubTopicsLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* 4. INLINE QUICK EDIT DIALOG (SUBJECT / CHAPTER / TOPIC)       */}
      {/* ───────────────────────────────────────────────────────────── */}
      {editingItem && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-[#7045D8] dark:text-[#A78BFA]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white capitalize">
                  Edit {editingItem.type === "subtopic" ? "Sub-Topic" : editingItem.type}
                </h3>
              </div>
              <button
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  English Title / Name
                </label>
                <input
                  type="text"
                  value={editingItem.englishTitle}
                  onChange={(e) =>
                    setEditingItem((prev) => (prev ? { ...prev, englishTitle: e.target.value } : null))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#7045D8]/30"
                  placeholder="e.g. Physical Geography of Rajasthan"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Hindi Title (Optional)
                </label>
                <input
                  type="text"
                  value={editingItem.hindiTitle}
                  onChange={(e) =>
                    setEditingItem((prev) => (prev ? { ...prev, hindiTitle: e.target.value } : null))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm font-hindi focus:outline-none focus:ring-2 focus:ring-[#7045D8]/30"
                  placeholder="e.g. राजस्थान के भौतिक प्रदेश"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveQuickEdit}
                className="px-4 py-2 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

AdminSyllabusSection.displayName = "AdminSyllabusSection";
