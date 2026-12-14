import * as React from "react";
import {
  PlusCircle,
  FolderPlus,
  Layers,
  BookOpen,
  ListFilter,
  Trash2,
  Edit3,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Search,
  X,
  FileQuestion,
  Database,
  ListTree,
  MoreVertical,
  Hash,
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

type SyllabusLevel = "subjects" | "chapters" | "topics" | "subtopics";
type SyllabusCatalogTab = "tree" | "subjects" | "chapters" | "topics" | "subtopics";
type CatalogView = "overview" | "manage" | "all";
type ItemType = "subject" | "chapter" | "topic" | "subtopic";

const LEVEL_LABEL: Record<SyllabusLevel, string> = {
  subjects: "Subjects",
  chapters: "Chapters",
  topics: "Topics",
  subtopics: "Sub-Topics",
};

const LEVEL_SINGULAR: Record<SyllabusLevel, string> = {
  subjects: "Subject",
  chapters: "Chapter",
  topics: "Topic",
  subtopics: "Sub-Topic",
};

const LEVEL_ORDER: SyllabusLevel[] = ["subjects", "chapters", "topics", "subtopics"];

const ITEM_TYPE_FOR_LEVEL: Record<SyllabusLevel, ItemType> = {
  subjects: "subject",
  chapters: "chapter",
  topics: "topic",
  subtopics: "subtopic",
};

const TAB_FOR_LEVEL: Record<SyllabusLevel, SyllabusCatalogTab> = {
  subjects: "subjects",
  chapters: "chapters",
  topics: "topics",
  subtopics: "subtopics",
};

type SerialEditState = {
  key: string;
  type: ItemType;
  id: string;
  max: number;
  subjectId?: string;
  chapterId?: string;
  topicId?: string;
};

const SerialChip: React.FC<{
  value: number;
  max: number;
  label: string;
  editing: boolean;
  onBegin: () => void;
  onCommit: (nextValue: number) => void;
  onCancel: () => void;
}> = ({ value, max, label, editing, onBegin, onCommit, onCancel }) => {
  const cancelRef = React.useRef(false);

  if (!editing) {
    return (
      <button
        type="button"
        title={`Change ${label} serial number`}
        onClick={(e) => {
          e.stopPropagation();
          onBegin();
        }}
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold font-mono tabular-nums flex items-center justify-center shrink-0 shadow-2xs transition-transform cursor-pointer active:scale-95 hover:bg-disha-purple dark:hover:bg-disha-purple"
      >
        {String(value).padStart(2, "0")}
      </button>
    );
  }

  return (
    <input
      autoFocus
      type="number"
      inputMode="numeric"
      min={1}
      max={max}
      defaultValue={value}
      aria-label={`${label} serial number`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          e.preventDefault();
          cancelRef.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={(e) => {
        if (cancelRef.current) {
          cancelRef.current = false;
          onCancel();
          return;
        }
        const parsed = Number.parseInt(e.target.value, 10);
        onCommit(Number.isFinite(parsed) ? parsed : value);
      }}
      className="w-14 h-9 sm:h-10 rounded-xl border-2 border-disha-purple bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold font-mono text-center shrink-0 focus:outline-none focus:ring-2 focus:ring-disha-purple/30"
    />
  );
};

const MenuButton: React.FC<{
  title: string;
  onClick: () => void;
  tone?: "default" | "danger";
  children: React.ReactNode;
}> = ({ title, onClick, tone = "default", children }) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-[11px] font-medium transition-colors cursor-pointer ${
      tone === "danger"
        ? "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
    }`}
  >
    {children}
  </button>
);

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
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  // Drill-down navigation: root -> subject -> chapter -> topic
  const [drillPath, setDrillPath] = React.useState<{
    subjectId?: string;
    chapterId?: string;
    topicId?: string;
  }>({});
  const [expandedTopics, setExpandedTopics] = React.useState<Record<string, boolean>>({});
  const [orderMode, setOrderMode] = React.useState(false);
  const [openMenuKey, setOpenMenuKey] = React.useState<string | null>(null);
  const [serialEdit, setSerialEdit] = React.useState<SerialEditState | null>(null);

  // Visible item limits for flat "All Items" lists
  const [visibleChaptersLimit, setVisibleChaptersLimit] = React.useState(40);
  const [visibleTopicsLimit, setVisibleTopicsLimit] = React.useState(40);
  const [visibleSubTopicsLimit, setVisibleSubTopicsLimit] = React.useState(40);

  // Inline Quick Edit state
  const [editingItem, setEditingItem] = React.useState<{
    type: ItemType;
    id: string;
    englishTitle: string;
    hindiTitle: string;
    original: any;
    chapterId?: string;
    topicId?: string;
  } | null>(null);

  // Group chapters by subjectId (sorted by serial number)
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

  // Single-pass O(N) memoized question counts & subject lookup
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

  const totalQuestions = React.useMemo(() => {
    let sum = 0;
    subjectCountMap.forEach((v) => {
      sum += v;
    });
    return sum;
  }, [subjectCountMap]);

  // Current view derived from the external tab contract (AdminTab stays unchanged)
  const view: CatalogView =
    syllabusViewTab === "subjects" ? "overview" : syllabusViewTab === "tree" ? "manage" : "all";

  const flatLevel: SyllabusLevel =
    syllabusViewTab === "chapters" ? "chapters" : syllabusViewTab === "topics" ? "topics" : "subtopics";

  const query = deferredSearchQuery.trim().toLowerCase();
  const isFiltering = query.length >= 2;

  // Drill-down lookups
  const drillSubject = drillPath.subjectId ? subjectByIdMap.get(drillPath.subjectId) : undefined;
  const drillChapters = drillPath.subjectId ? chaptersBySubject.get(drillPath.subjectId) || [] : [];
  const drillChapter = drillPath.chapterId ? chapters.find((c) => c.id === drillPath.chapterId) : undefined;
  const drillTopics = drillChapter?.topics || [];
  const drillTopic = drillPath.topicId
    ? (drillChapter?.topics || []).find((t) => t.id === drillPath.topicId)
    : undefined;
  const drillSubTopics = drillTopic?.subTopics || [];

  const levelCount: Record<SyllabusLevel, number> = {
    subjects: subjects.length,
    chapters: chapters.length,
    topics: allTopics.length,
    subtopics: allSubTopics.length,
  };

  const matchesText = React.useCallback((...values: Array<string | undefined>) => {
    if (!isFiltering) return true;
    return values.some((value) => (value || "").toLowerCase().includes(query));
  }, [isFiltering, query]);

  // Filtered subjects (matches descendants too)
  const filteredSubjects = React.useMemo(() => {
    if (!isFiltering) return subjects;
    return subjects.filter((s) => {
      if (matchesText(s.name, s.hindiName, s.id)) return true;
      const chaps = chaptersBySubject.get(s.id) || [];
      return chaps.some((ch) => {
        if (matchesText(ch.title, ch.hindiTitle)) return true;
        return (ch.topics || []).some(
          (t) =>
            matchesText(t.title, t.hindiTitle) ||
            (t.subTopics || []).some((st) => matchesText(st.title, st.hindiTitle))
        );
      });
    });
  }, [subjects, isFiltering, chaptersBySubject, matchesText]);

  const filteredDrillChapters = React.useMemo(() => {
    if (!isFiltering) return drillChapters;
    return drillChapters.filter((ch) => {
      if (matchesText(ch.title, ch.hindiTitle)) return true;
      return (ch.topics || []).some(
        (t) =>
          matchesText(t.title, t.hindiTitle) ||
          (t.subTopics || []).some((st) => matchesText(st.title, st.hindiTitle))
      );
    });
  }, [drillChapters, isFiltering, matchesText]);

  const filteredDrillTopics = React.useMemo(() => {
    if (!isFiltering) return drillTopics;
    return drillTopics.filter(
      (t) =>
        matchesText(t.title, t.hindiTitle) ||
        (t.subTopics || []).some((st) => matchesText(st.title, st.hindiTitle))
    );
  }, [drillTopics, isFiltering, matchesText]);

  const filteredDrillSubTopics = React.useMemo(() => {
    if (!isFiltering) return drillSubTopics;
    return drillSubTopics.filter((st) => matchesText(st.title, st.hindiTitle));
  }, [drillSubTopics, isFiltering, matchesText]);

  const isMenuOpen = (type: ItemType, id: string) => openMenuKey === `${type}:${id}`;
  const toggleMenu = (type: ItemType, id: string) =>
    setOpenMenuKey((prev) => (prev === `${type}:${id}` ? null : `${type}:${id}`));

  const closeMenus = () => setOpenMenuKey(null);

  // ───────────────────────────────────────────────────────────────────────────
  // Ordering: move any sibling to an arbitrary index, then renumber 1..N
  // ───────────────────────────────────────────────────────────────────────────

  const moveSubjectToIndex = (subjectId: string, targetIndex: number) => {
    try {
      const idx = subjects.findIndex((s) => s.id === subjectId);
      if (idx < 0) return;
      const clamped = Math.max(0, Math.min(targetIndex, subjects.length - 1));
      if (clamped === idx) return;

      const listCopy = [...subjects];
      const [moved] = listCopy.splice(idx, 1);
      if (!moved) return;
      listCopy.splice(clamped, 0, moved);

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

        const nextStore: UserQuestionsStore = {
          ...questionsStore,
          editedSubjects: nextEditedSubjects,
          customSubjects: nextCustomSubjects,
        };
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
        Promise.all(reordered.map((s) => saveSubjectToSupabase(s).catch(() => {}))).catch(() => {});
      }

      triggerAdminToast("update", "Serial Updated", `Serial updated — moved to #${clamped + 1}.`);
    } catch (err: any) {
      console.error("[AdminSyllabusSection] moveSubjectToIndex error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder subject.");
    }
  };

  const moveChapterToIndex = (subjectId: string, chapterId: string, targetIndex: number) => {
    try {
      const subjectChaps = chaptersBySubject.get(subjectId) || [];
      const idx = subjectChaps.findIndex((c) => c.id === chapterId);
      if (idx < 0) return;
      const clamped = Math.max(0, Math.min(targetIndex, subjectChaps.length - 1));
      if (clamped === idx) return;

      const listCopy = [...subjectChaps];
      const [moved] = listCopy.splice(idx, 1);
      if (!moved) return;
      listCopy.splice(clamped, 0, moved);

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

        const nextStore: UserQuestionsStore = {
          ...questionsStore,
          editedChapters: nextEditedChapters,
          customChapters: nextCustomChapters,
        };
        saveUserQuestionsStore(nextStore);
        onStoreUpdated(nextStore);
        Promise.all(reordered.map((c) => saveChapterToSupabase(c).catch(() => {}))).catch(() => {});
      }

      triggerAdminToast("update", "Serial Updated", `Serial updated — moved to #${clamped + 1}.`);
    } catch (err: any) {
      console.error("[AdminSyllabusSection] moveChapterToIndex error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder chapter.");
    }
  };

  const moveTopicToIndex = (chapterId: string, topicId: string, targetIndex: number) => {
    try {
      const chapter = chapters.find((c) => c.id === chapterId);
      if (!chapter) return;
      const topicsList = chapter.topics || [];
      const idx = topicsList.findIndex((t) => t.id === topicId);
      if (idx < 0) return;
      const clamped = Math.max(0, Math.min(targetIndex, topicsList.length - 1));
      if (clamped === idx) return;

      const listCopy = [...topicsList];
      const [moved] = listCopy.splice(idx, 1);
      if (!moved) return;
      listCopy.splice(clamped, 0, moved);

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
      triggerAdminToast("update", "Serial Updated", `Serial updated — moved to #${clamped + 1}.`);
    } catch (err: any) {
      console.error("[AdminSyllabusSection] moveTopicToIndex error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder topic.");
    }
  };

  const moveSubTopicToIndex = (
    chapterId: string,
    topicId: string,
    subTopicId: string,
    targetIndex: number
  ) => {
    try {
      const chapter = chapters.find((c) => c.id === chapterId);
      const topic = (chapter?.topics || []).find((t) => t.id === topicId);
      if (!chapter || !topic) return;

      const subTopicsList = topic.subTopics || [];
      const idx = subTopicsList.findIndex((st) => st.id === subTopicId);
      if (idx < 0) return;
      const clamped = Math.max(0, Math.min(targetIndex, subTopicsList.length - 1));
      if (clamped === idx) return;

      const listCopy = [...subTopicsList];
      const [moved] = listCopy.splice(idx, 1);
      if (!moved) return;
      listCopy.splice(clamped, 0, moved);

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
      triggerAdminToast("update", "Serial Updated", `Serial updated — moved to #${clamped + 1}.`);
    } catch (err: any) {
      console.error("[AdminSyllabusSection] moveSubTopicToIndex error:", err);
      triggerAdminToast("error", "Reorder Failed", err?.message || "Could not reorder sub-topic.");
    }
  };

  // Arrow wrappers
  const handleMoveSubject = (subjectId: string, direction: "up" | "down") => {
    const idx = subjects.findIndex((s) => s.id === subjectId);
    if (idx < 0) return;
    moveSubjectToIndex(subjectId, direction === "up" ? idx - 1 : idx + 1);
  };

  const handleMoveChapter = (subjectId: string, chapterId: string, direction: "up" | "down") => {
    const list = chaptersBySubject.get(subjectId) || [];
    const idx = list.findIndex((c) => c.id === chapterId);
    if (idx < 0) return;
    moveChapterToIndex(subjectId, chapterId, direction === "up" ? idx - 1 : idx + 1);
  };

  const handleMoveTopic = (chapterId: string, topicId: string, direction: "up" | "down") => {
    const chapter = chapters.find((c) => c.id === chapterId);
    const list = chapter?.topics || [];
    const idx = list.findIndex((t) => t.id === topicId);
    if (idx < 0) return;
    moveTopicToIndex(chapterId, topicId, direction === "up" ? idx - 1 : idx + 1);
  };

  const handleMoveSubTopic = (
    chapterId: string,
    topicId: string,
    subTopicId: string,
    direction: "up" | "down"
  ) => {
    const chapter = chapters.find((c) => c.id === chapterId);
    const topic = (chapter?.topics || []).find((t) => t.id === topicId);
    const list = topic?.subTopics || [];
    const idx = list.findIndex((st) => st.id === subTopicId);
    if (idx < 0) return;
    moveSubTopicToIndex(chapterId, topicId, subTopicId, direction === "up" ? idx - 1 : idx + 1);
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Serial editing
  // ───────────────────────────────────────────────────────────────────────────

  const beginSerialEdit = (
    type: ItemType,
    id: string,
    max: number,
    context?: { subjectId?: string; chapterId?: string; topicId?: string }
  ) => {
    if (isFiltering) {
      triggerAdminToast("info", "Search Active", "Clear search to change serial numbers.");
      return;
    }
    closeMenus();
    setSerialEdit({ key: `${type}:${id}`, type, id, max, ...context });
  };

  const commitSerialEdit = (nextValue: number) => {
    const current = serialEdit;
    if (!current) return;
    setSerialEdit(null);
    const clamped = Math.max(1, Math.min(nextValue, current.max));

    if (current.type === "subject") {
      moveSubjectToIndex(current.id, clamped - 1);
    } else if (current.type === "chapter" && current.subjectId) {
      moveChapterToIndex(current.subjectId, current.id, clamped - 1);
    } else if (current.type === "topic" && current.chapterId) {
      moveTopicToIndex(current.chapterId, current.id, clamped - 1);
    } else if (current.type === "subtopic" && current.chapterId && current.topicId) {
      moveSubTopicToIndex(current.chapterId, current.topicId, current.id, clamped - 1);
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Quick edit (name / Hindi name)
  // ───────────────────────────────────────────────────────────────────────────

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

  // ───────────────────────────────────────────────────────────────────────────
  // Delete helpers
  // ───────────────────────────────────────────────────────────────────────────

  const handleDeleteTopic = (chapter: Chapter, topic: Topic) => {
    closeMenus();
    if (promptDeleteTopic) {
      promptDeleteTopic(topic.id, getTopicDisplayName(topic), chapter.id);
      return;
    }
    if (questionsStore && onStoreUpdated) {
      const nextStore: UserQuestionsStore = {
        ...questionsStore,
        customChapters: chapters.map((c) =>
          c.id === chapter.id ? { ...c, topics: (c.topics || []).filter((t) => t.id !== topic.id) } : c
        ),
      };
      saveUserQuestionsStore(nextStore);
      onStoreUpdated(nextStore);
      triggerAdminToast("delete", "Topic Removed", `Topic "${getTopicDisplayName(topic)}" removed.`);
    }
  };

  const handleDeleteSubTopic = (topic: Topic, subTopic: SubTopic) => {
    closeMenus();
    if (promptDeleteSubTopic) {
      promptDeleteSubTopic(subTopic.id, getSubTopicDisplayName(subTopic), topic.id);
      return;
    }
    if (questionsStore && onStoreUpdated) {
      const nextStore = deleteSubTopic(questionsStore, subTopic.id);
      saveUserQuestionsStore(nextStore);
      onStoreUpdated(nextStore);
      triggerAdminToast(
        "delete",
        "Sub-Topic Removed",
        `Sub-Topic "${getSubTopicDisplayName(subTopic)}" removed. Its MCQs remain safely in the parent Topic.`
      );
    }
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Navigation
  // ───────────────────────────────────────────────────────────────────────────

  const openManageRoot = () => {
    setDrillPath({});
    closeMenus();
    setSyllabusViewTab("tree");
  };

  const openSubject = (subjectId: string) => {
    setDrillPath({ subjectId });
    closeMenus();
  };

  const openChapter = (subjectId: string, chapterId: string) => {
    setDrillPath({ subjectId, chapterId });
    closeMenus();
  };

  const openTopic = (subjectId: string, chapterId: string, topicId: string) => {
    setDrillPath({ subjectId, chapterId, topicId });
    closeMenus();
  };

  const goBackOneLevel = () => {
    setDrillPath((prev) => {
      if (prev.topicId) return { subjectId: prev.subjectId, chapterId: prev.chapterId };
      if (prev.chapterId) return { subjectId: prev.subjectId };
      return {};
    });
  };

  const openAllItems = () => {
    setDrillPath({});
    closeMenus();
    if (syllabusViewTab === "tree" || syllabusViewTab === "subjects") {
      setSyllabusViewTab("subtopics");
    }
  };

  const changeFlatLevel = (level: SyllabusLevel) => {
    closeMenus();
    setSerialEdit(null);
    if (level === "subjects") {
      setSyllabusViewTab("subjects");
    } else {
      setSyllabusViewTab(TAB_FOR_LEVEL[level]);
    }
  };

  const focusSearch = () => {
    searchInputRef.current?.focus();
  };

  const beginQuickEdit = (
    type: ItemType,
    original: any,
    englishTitle: string,
    hindiTitle: string,
    ids?: { chapterId?: string; topicId?: string }
  ) => {
    closeMenus();
    setEditingItem({
      type,
      id: original.id,
      englishTitle: englishTitle || "",
      hindiTitle: hindiTitle || "",
      original,
      chapterId: ids?.chapterId,
      topicId: ids?.topicId,
    });
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Small render helpers
  // ───────────────────────────────────────────────────────────────────────────

  const renderSerial = (
    type: ItemType,
    id: string,
    value: number,
    max: number,
    context?: { subjectId?: string; chapterId?: string; topicId?: string }
  ) => {
    const label =
      type === "subject" ? "Subject" : type === "chapter" ? "Chapter" : type === "topic" ? "Topic" : "Sub-Topic";
    return (
      <SerialChip
        value={value}
        max={max}
        label={label}
        editing={serialEdit?.key === `${type}:${id}`}
        onBegin={() => beginSerialEdit(type, id, max, context)}
        onCommit={commitSerialEdit}
        onCancel={() => setSerialEdit(null)}
      />
    );
  };

  const renderOrderArrows = (
    isFirst: boolean,
    isLast: boolean,
    onUp: () => void,
    onDown: () => void
  ) => (
    <div className={`${orderMode ? "flex" : "hidden"} flex-col items-center gap-0.5 shrink-0`}>
      <button
        type="button"
        title="Move up"
        onClick={(e) => {
          e.stopPropagation();
          onUp();
        }}
        disabled={isFirst}
        className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer transition-colors"
      >
        <ArrowUp className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        title="Move down"
        onClick={(e) => {
          e.stopPropagation();
          onDown();
        }}
        disabled={isLast}
        className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer transition-colors"
      >
        <ArrowDown className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  const renderBreadcrumb = () => (
    <div className="flex items-center gap-1.5 text-[11px] font-medium overflow-x-auto no-scrollbar pb-1">
      <button
        type="button"
        onClick={openManageRoot}
        className={`px-2 py-1 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
          !drillPath.subjectId
            ? "bg-slate-900 dark:bg-slate-700 text-white"
            : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        }`}
      >
        All Subjects
      </button>
      {drillSubject && (
        <>
          <ChevronRight className="w-3 h-3 shrink-0 text-slate-300 dark:text-slate-600" />
          <button
            type="button"
            onClick={() => setDrillPath({ subjectId: drillSubject.id })}
            className={`px-2 py-1 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
              drillPath.subjectId && !drillPath.chapterId
                ? "bg-disha-purple text-white"
                : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {getSubjectDisplayName(drillSubject)}
          </button>
        </>
      )}
      {drillChapter && (
        <>
          <ChevronRight className="w-3 h-3 shrink-0 text-slate-300 dark:text-slate-600" />
          <button
            type="button"
            onClick={() => setDrillPath({ subjectId: drillPath.subjectId, chapterId: drillChapter.id })}
            className={`px-2 py-1 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
              drillPath.chapterId && !drillPath.topicId
                ? "bg-disha-purple text-white"
                : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            {getChapterDisplayName(drillChapter)}
          </button>
        </>
      )}
      {drillTopic && (
        <>
          <ChevronRight className="w-3 h-3 shrink-0 text-slate-300 dark:text-slate-600" />
          <span className="px-2 py-1 rounded-lg bg-purple-600 text-white whitespace-nowrap">
            {getTopicDisplayName(drillTopic)}
          </span>
        </>
      )}
    </div>
  );

  const renderEmptyState = (
    icon: React.ReactNode,
    title: string,
    subtitle: string,
    actionLabel?: string,
    onAction?: () => void
  ) => (
    <div className="py-12 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto">
        {icon}
      </div>
      <div>
        <p className="text-sm sm:text-base font-medium text-slate-800 dark:text-slate-200">{title}</p>
        <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">{subtitle}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-medium shadow-xs transition-ui inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
        >
          <PlusCircle className="w-4 h-4" />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );

  // ───────────────────────────────────────────────────────────────────────────
  // Manage view: subjects
  // ───────────────────────────────────────────────────────────────────────────

  const renderSubjectList = () => {
    if (filteredSubjects.length === 0) {
      return renderEmptyState(
        <BookOpen className="w-6 h-6" />,
        isFiltering ? "No Matching Subjects" : "No Subjects Added Yet",
        isFiltering
          ? `No subjects, chapters, topics or sub-topics matched "${searchQuery}".`
          : "Start building the curriculum by creating your first subject.",
        isFiltering ? undefined : "Add First Subject",
        onShowAddSubject
      );
    }

    return (
      <div className="space-y-2">
        {filteredSubjects.map((subj, idx) => {
          const subjectChapters = chaptersBySubject.get(subj.id) || [];
          const mcqs = subjectCountMap.get(subj.id) || 0;
          return (
            <div
              key={subj.id || idx}
              className="rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-900 overflow-hidden shadow-2xs transition-colors"
            >
              <div className="p-3 flex items-center gap-2.5">
                {renderSerial("subject", subj.id, idx + 1, subjects.length)}
                {renderOrderArrows(
                  idx === 0,
                  idx === filteredSubjects.length - 1,
                  () => handleMoveSubject(subj.id, "up"),
                  () => handleMoveSubject(subj.id, "down")
                )}

                <div
                  onClick={() => openSubject(subj.id)}
                  className="min-w-0 flex-1 cursor-pointer select-none"
                >
                  <h3 className="text-sm sm:text-base font-medium text-slate-900 dark:text-white truncate">
                    {getSubjectDisplayName(subj)}
                  </h3>
                  {getSubjectSecondaryName(subj) && (
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-hindi truncate">
                      {getSubjectSecondaryName(subj)}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F5F0FF] dark:bg-[#2E1065]/60 text-disha-purple dark:text-disha-purple-light text-[10px] font-medium">
                      {subjectChapters.length} Chapters
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                      {mcqs} MCQs
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  title="Add Chapter to Subject"
                  onClick={() => onShowAddChapter(subj.id)}
                  className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple/20 transition-colors cursor-pointer shrink-0"
                >
                  <FolderPlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="More Subject Actions"
                  onClick={() => toggleMenu("subject", subj.id)}
                  className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isMenuOpen("subject", subj.id)
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Open Subject"
                  onClick={() => openSubject(subj.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div
                className={
                  isMenuOpen("subject", subj.id)
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-ink-600 p-2"
                    : "hidden"
                }
              >
                <MenuButton
                  title="Rename Subject"
                  onClick={() => beginQuickEdit("subject", subj, subj.name || "", subj.hindiName || "")}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Rename Subject</span>
                </MenuButton>
                <MenuButton
                  title="Change Subject Serial"
                  onClick={() => beginSerialEdit("subject", subj.id, subjects.length)}
                >
                  <Hash className="w-3.5 h-3.5" />
                  <span>Change Serial</span>
                </MenuButton>
                <MenuButton title="Move Subject Up" onClick={() => handleMoveSubject(subj.id, "up")}>
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Move Up</span>
                </MenuButton>
                <MenuButton title="Move Subject Down" onClick={() => handleMoveSubject(subj.id, "down")}>
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Move Down</span>
                </MenuButton>
                <MenuButton
                  title="Delete Subject"
                  tone="danger"
                  onClick={() => {
                    closeMenus();
                    promptDeleteSubject(subj.id, getSubjectDisplayName(subj));
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Subject</span>
                </MenuButton>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Manage view: chapters inside a subject
  // ───────────────────────────────────────────────────────────────────────────

  const renderChapterList = () => {
    if (!drillSubject) return null;

    if (filteredDrillChapters.length === 0) {
      return renderEmptyState(
        <FolderPlus className="w-6 h-6" />,
        isFiltering ? "No Matching Chapters" : "No Chapters Added Yet",
        isFiltering
          ? "No chapters, topics or sub-topics matched your search in this subject."
          : "Add the first chapter to start organising this subject.",
        "Add First Chapter",
        () => onShowAddChapter(drillSubject.id)
      );
    }

    return (
      <div className="space-y-2">
        {filteredDrillChapters.map((ch, idx) => {
          const topicsList = ch.topics || [];
          const qs = chapterCountMap.get(ch.id) || 0;
          return (
            <div
              key={ch.id || idx}
              className="rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-900 overflow-hidden shadow-2xs"
            >
              <div className="p-3 flex items-center gap-2.5">
                {renderSerial("chapter", ch.id, idx + 1, drillChapters.length, {
                  subjectId: drillSubject.id,
                })}
                {renderOrderArrows(
                  idx === 0,
                  idx === filteredDrillChapters.length - 1,
                  () => handleMoveChapter(drillSubject.id, ch.id, "up"),
                  () => handleMoveChapter(drillSubject.id, ch.id, "down")
                )}

                <div
                  onClick={() => openChapter(drillSubject.id, ch.id)}
                  className="min-w-0 flex-1 cursor-pointer select-none"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {getChapterDisplayName(ch)}
                  </p>
                  {getChapterSecondaryTitle(ch) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-hindi truncate">
                      {getChapterSecondaryTitle(ch)}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 text-[10px] font-medium">
                      {topicsList.length} Topics
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                      {qs} Qs
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  title="Add Topic to Chapter"
                  onClick={() => onShowAddTopic(drillSubject.id, ch.id)}
                  className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900 transition-colors cursor-pointer shrink-0"
                >
                  <Layers className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="More Chapter Actions"
                  onClick={() => toggleMenu("chapter", ch.id)}
                  className={`p-2 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isMenuOpen("chapter", ch.id)
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Open Chapter"
                  onClick={() => openChapter(drillSubject.id, ch.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div
                className={
                  isMenuOpen("chapter", ch.id)
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-ink-600 p-2"
                    : "hidden"
                }
              >
                <MenuButton
                  title="Rename Chapter"
                  onClick={() => beginQuickEdit("chapter", ch, ch.title || "", ch.hindiTitle || "")}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Rename Chapter</span>
                </MenuButton>
                <MenuButton
                  title="Change Chapter Serial"
                  onClick={() =>
                    beginSerialEdit("chapter", ch.id, drillChapters.length, { subjectId: drillSubject.id })
                  }
                >
                  <Hash className="w-3.5 h-3.5" />
                  <span>Change Serial</span>
                </MenuButton>
                <MenuButton
                  title="Move Chapter Up"
                  onClick={() => handleMoveChapter(drillSubject.id, ch.id, "up")}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Move Up</span>
                </MenuButton>
                <MenuButton
                  title="Move Chapter Down"
                  onClick={() => handleMoveChapter(drillSubject.id, ch.id, "down")}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Move Down</span>
                </MenuButton>
                <MenuButton
                  title="Add Topic"
                  onClick={() => {
                    closeMenus();
                    onShowAddTopic(drillSubject.id, ch.id);
                  }}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Add Topic</span>
                </MenuButton>
                <MenuButton
                  title="Delete Chapter"
                  tone="danger"
                  onClick={() => {
                    closeMenus();
                    promptDeleteChapter(ch.id, getChapterDisplayName(ch));
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Chapter</span>
                </MenuButton>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Sub-topic row (shared by Manage + All Items)
  // ───────────────────────────────────────────────────────────────────────────

  const renderSubTopicRow = (
    chapter: Chapter,
    topic: Topic,
    st: SubTopic,
    idx: number,
    options?: { showPath?: boolean; countLabel?: "Qs" | "Questions" }
  ) => {
    const count = subTopicCountMap.get(st.id) || 0;
    const countLabel = options?.countLabel || "Qs";
    const subjectId = st.subjectId || topic.subjectId || chapter.subjectId;
    const chapterId = st.chapterId || topic.chapterId || chapter.id;
    const topicId = st.topicId || topic.id;
    const max = (topic.subTopics || []).length;

    return (
      <div
        key={st.id || idx}
        className="rounded-xl border border-slate-200/80 dark:border-ink-600 bg-white dark:bg-ink-900 overflow-hidden"
      >
        <div className="p-2.5 flex items-center gap-2.5">
          {renderSerial("subtopic", st.id, idx + 1, max, {
            subjectId,
            chapterId,
            topicId,
          })}
          {renderOrderArrows(
            idx === 0,
            idx === max - 1,
            () => handleMoveSubTopic(chapterId, topicId, st.id, "up"),
            () => handleMoveSubTopic(chapterId, topicId, st.id, "down")
          )}

          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
              {getSubTopicDisplayName(st)}
            </p>
            {getSubTopicSecondaryTitle(st) && (
              <p className="text-[10px] sm:text-[11px] text-slate-400 font-hindi truncate">
                {getSubTopicSecondaryTitle(st)}
              </p>
            )}
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {options?.showPath
                ? `Topic: ${getTopicDisplayName(topic)} • Chapter: ${getChapterDisplayName(chapter)} • ${count} ${countLabel}`
                : `${count} ${countLabel}`}
            </p>
          </div>

          {onShowAddQuestions && (
            <button
              type="button"
              title="Add MCQs to this Sub-Topic"
              onClick={() => onShowAddQuestions(chapterId, topicId, subjectId, "paste", st.id)}
              className="inline-flex items-center gap-1 px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 active:scale-95"
            >
              <FileQuestion className="w-3 h-3" />
              <span className="hidden xs:inline">+ Qs</span>
            </button>
          )}

          <button
            type="button"
            title="More Sub-Topic Actions"
            onClick={() => toggleMenu("subtopic", st.id)}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isMenuOpen("subtopic", st.id)
                ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className={
            isMenuOpen("subtopic", st.id)
              ? "grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-ink-600 p-2"
              : "hidden"
          }
        >
          <MenuButton
            title="Rename Sub-Topic"
            onClick={() =>
              beginQuickEdit("subtopic", st, st.title || "", st.hindiTitle || "", {
                chapterId,
                topicId,
              })
            }
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Rename Sub-Topic</span>
          </MenuButton>
          <MenuButton
            title="Change Sub-Topic Serial"
            onClick={() => beginSerialEdit("subtopic", st.id, max, { subjectId, chapterId, topicId })}
          >
            <Hash className="w-3.5 h-3.5" />
            <span>Change Serial</span>
          </MenuButton>
          <MenuButton
            title="Move Sub-Topic Up"
            onClick={() => handleMoveSubTopic(chapterId, topicId, st.id, "up")}
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Move Up</span>
          </MenuButton>
          <MenuButton
            title="Move Sub-Topic Down"
            onClick={() => handleMoveSubTopic(chapterId, topicId, st.id, "down")}
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>Move Down</span>
          </MenuButton>
          <MenuButton title="Delete Sub-Topic" tone="danger" onClick={() => handleDeleteSubTopic(topic, st)}>
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Sub-Topic</span>
          </MenuButton>
        </div>
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Manage view: topics inside a chapter
  // ───────────────────────────────────────────────────────────────────────────

  const renderTopicList = () => {
    if (!drillChapter) return null;
    const subjectId = drillChapter.subjectId || drillPath.subjectId || "";
    const chapterId = drillChapter.id;

    if (filteredDrillTopics.length === 0) {
      return renderEmptyState(
        <Layers className="w-6 h-6" />,
        isFiltering ? "No Matching Topics" : "No Topics Added Yet",
        isFiltering
          ? "No topics or sub-topics matched your search in this chapter."
          : "Add the first topic to start adding questions under this chapter.",
        "Add First Topic",
        () => onShowAddTopic(subjectId, chapterId)
      );
    }

    return (
      <div className="space-y-2">
        {filteredDrillTopics.map((top, idx) => {
          const subTopics = top.subTopics || [];
          const expanded = Boolean(expandedTopics[top.id]);
          const qs = topicCountMap.get(top.id) || 0;
          return (
            <div
              key={top.id || idx}
              className="rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-900 overflow-hidden shadow-2xs"
            >
              <div className="p-3 flex items-center gap-2.5">
                {renderSerial("topic", top.id, idx + 1, drillTopics.length, { subjectId, chapterId })}
                {renderOrderArrows(
                  idx === 0,
                  idx === filteredDrillTopics.length - 1,
                  () => handleMoveTopic(chapterId, top.id, "up"),
                  () => handleMoveTopic(chapterId, top.id, "down")
                )}

                <div
                  onClick={() => openTopic(subjectId, chapterId, top.id)}
                  className="min-w-0 flex-1 cursor-pointer select-none"
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {getTopicDisplayName(top)}
                  </p>
                  {getTopicSecondaryTitle(top) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-hindi truncate">
                      {getTopicSecondaryTitle(top)}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-fuchsia-50 dark:bg-fuchsia-950/40 text-fuchsia-600 dark:text-fuchsia-400 text-[10px] font-medium">
                      {subTopics.length} Sub-Topics
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                      {qs} Qs
                    </span>
                  </div>
                </div>

                {onShowAddSubTopic && (
                  <button
                    type="button"
                    title="Add Sub-Topic to Topic"
                    onClick={() => onShowAddSubTopic(subjectId, chapterId, top.id)}
                    className="inline-flex items-center gap-1 px-2 py-1.5 bg-fuchsia-600 hover:bg-fuchsia-700 text-white rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 active:scale-95"
                  >
                    <ListTree className="w-3 h-3" />
                    <span>+ Sub-Topic</span>
                  </button>
                )}

                {subTopics.length > 0 && (
                  <button
                    type="button"
                    title={expanded ? "Collapse Sub-Topics" : "Expand Sub-Topics"}
                    onClick={() =>
                      setExpandedTopics((prev) => ({ ...prev, [top.id]: !prev[top.id] }))
                    }
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronRight className={`w-4 h-4 transition-transform ${expanded ? "rotate-90" : ""}`} />
                  </button>
                )}

                <button
                  type="button"
                  title="More Topic Actions"
                  onClick={() => toggleMenu("topic", top.id)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isMenuOpen("topic", top.id)
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  title="Open Sub-Topics"
                  onClick={() => openTopic(subjectId, chapterId, top.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div
                className={
                  isMenuOpen("topic", top.id)
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-ink-600 p-2"
                    : "hidden"
                }
              >
                <MenuButton
                  title="Rename Topic"
                  onClick={() => beginQuickEdit("topic", top, top.title || "", top.hindiTitle || "", { chapterId })}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Rename Topic</span>
                </MenuButton>
                <MenuButton
                  title="Change Topic Serial"
                  onClick={() => beginSerialEdit("topic", top.id, drillTopics.length, { subjectId, chapterId })}
                >
                  <Hash className="w-3.5 h-3.5" />
                  <span>Change Serial</span>
                </MenuButton>
                <MenuButton title="Move Topic Up" onClick={() => handleMoveTopic(chapterId, top.id, "up")}>
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Move Up</span>
                </MenuButton>
                <MenuButton title="Move Topic Down" onClick={() => handleMoveTopic(chapterId, top.id, "down")}>
                  <ArrowDown className="w-3.5 h-3.5" />
                  <span>Move Down</span>
                </MenuButton>
                {onShowAddQuestions && (
                  <MenuButton
                    title="Add MCQs to Topic"
                    onClick={() => {
                      closeMenus();
                      onShowAddQuestions(chapterId, top.id, subjectId, "paste");
                    }}
                  >
                    <FileQuestion className="w-3.5 h-3.5" />
                    <span>Add MCQs</span>
                  </MenuButton>
                )}
                <MenuButton title="Delete Topic" tone="danger" onClick={() => handleDeleteTopic(drillChapter, top)}>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Topic</span>
                </MenuButton>
              </div>

              {expanded && subTopics.length > 0 && (
                <div className="border-t border-slate-100 dark:border-ink-600 p-2 space-y-1.5 bg-slate-50/40 dark:bg-ink-800/20">
                  {subTopics.map((st, stIdx) => renderSubTopicRow(drillChapter, top, st, stIdx))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Manage view: sub-topics inside a topic
  // ───────────────────────────────────────────────────────────────────────────

  const renderSubTopicDrillList = () => {
    if (!drillChapter || !drillTopic) return null;

    if (filteredDrillSubTopics.length === 0) {
      return renderEmptyState(
        <ListTree className="w-6 h-6" />,
        isFiltering ? "No Matching Sub-Topics" : "No Sub-Topics Added Yet",
        isFiltering
          ? "No sub-topics matched your search in this topic."
          : "Add the first sub-topic to organise questions in this topic.",
        "Add First Sub-Topic",
        onShowAddSubTopic
          ? () =>
              onShowAddSubTopic(
                drillChapter.subjectId || drillPath.subjectId,
                drillChapter.id,
                drillTopic.id
              )
          : undefined
      );
    }

    return (
      <div className="space-y-1.5">
        {filteredDrillSubTopics.map((st, idx) =>
          renderSubTopicRow(drillChapter, drillTopic, st, idx)
        )}
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // Overview (top-level subjects)
  // ───────────────────────────────────────────────────────────────────────────

  const renderOverview = () => {
    if (filteredSubjects.length === 0) {
      return renderEmptyState(
        <BookOpen className="w-6 h-6" />,
        isFiltering ? "No Matching Subjects" : "No Subjects Added Yet",
        isFiltering
          ? `Nothing matched "${searchQuery}".`
          : "Create your first subject to start arranging the syllabus.",
        isFiltering ? undefined : "Add First Subject",
        onShowAddSubject
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {filteredSubjects.map((subj, idx) => {
          const subjectChapters = chaptersBySubject.get(subj.id) || [];
          const mcqs = subjectCountMap.get(subj.id) || 0;
          return (
            <div
              key={subj.id || idx}
              className="rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-900 p-3.5 shadow-2xs space-y-2.5"
            >
              <div className="flex items-start gap-2.5">
                {renderSerial("subject", subj.id, idx + 1, subjects.length)}
                {renderOrderArrows(
                  idx === 0,
                  idx === filteredSubjects.length - 1,
                  () => handleMoveSubject(subj.id, "up"),
                  () => handleMoveSubject(subj.id, "down")
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {getSubjectDisplayName(subj)}
                  </h3>
                  {getSubjectSecondaryName(subj) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-hindi truncate">
                      {getSubjectSecondaryName(subj)}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F5F0FF] dark:bg-[#2E1065]/60 text-disha-purple dark:text-disha-purple-light text-[10px] font-medium">
                      {subjectChapters.length} Chapters
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[10px] font-medium">
                      {mcqs} MCQs
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-ink-600">
                <button
                  type="button"
                  onClick={() => onShowAddChapter(subj.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>+ Chapter</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Rename Subject"
                    onClick={() => beginQuickEdit("subject", subj, subj.name || "", subj.hindiName || "")}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete Subject"
                    onClick={() => promptDeleteSubject(subj.id, getSubjectDisplayName(subj))}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openSubject(subj.id);
                      setSyllabusViewTab("tree");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-medium transition-colors cursor-pointer active:scale-95"
                  >
                    <span>Manage</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ───────────────────────────────────────────────────────────────────────────
  // All Items (global flat lists)
  // ───────────────────────────────────────────────────────────────────────────

  const renderAllChapters = () => {
    const list = chapters.filter((ch) => {
      if (!isFiltering) return true;
      const parent = subjectByIdMap.get(ch.subjectId || "");
      return matchesText(
        ch.title,
        ch.hindiTitle,
        parent ? getSubjectDisplayName(parent) : undefined,
        ...(ch.topics || []).flatMap((t) => [t.title, t.hindiTitle])
      );
    });

    if (list.length === 0) {
      return renderEmptyState(
        <FolderPlus className="w-6 h-6" />,
        isFiltering ? "No Matching Chapters" : "No Chapters Added Yet",
        isFiltering ? `Nothing matched "${searchQuery}".` : "Add a chapter from any subject to manage it here.",
        isFiltering ? undefined : "Add Chapter",
        () => onShowAddChapter()
      );
    }

    return (
      <div className="space-y-2">
        {list.slice(0, visibleChaptersLimit).map((ch, globalIdx) => {
          const parentList = chaptersBySubject.get(ch.subjectId || "") || [];
          const parentIdx = parentList.findIndex((c) => c.id === ch.id);
          const serial = parentIdx >= 0 ? parentIdx + 1 : globalIdx + 1;
          const parentSub = subjectByIdMap.get(ch.subjectId || "");
          const qs = chapterCountMap.get(ch.id) || 0;
          return (
            <div
              key={ch.id || globalIdx}
              className="rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-900 overflow-hidden shadow-2xs"
            >
              <div className="p-3 flex items-center gap-2.5">
                {renderSerial("chapter", ch.id, serial, Math.max(parentList.length, 1), {
                  subjectId: ch.subjectId,
                })}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {getChapterDisplayName(ch)}
                  </p>
                  {getChapterSecondaryTitle(ch) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-hindi truncate">
                      {getChapterSecondaryTitle(ch)}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    Subject: {parentSub ? getSubjectDisplayName(parentSub) : ch.subjectId || "Unlinked"} •{" "}
                    {(ch.topics || []).length} Topics • {qs} Qs
                  </p>
                </div>
                <button
                  type="button"
                  title="Add Topic to Chapter"
                  onClick={() => onShowAddTopic(ch.subjectId, ch.id)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 active:scale-95"
                >
                  <Layers className="w-3 h-3" />
                  <span>+ Topic</span>
                </button>
                <button
                  type="button"
                  title="More Chapter Actions"
                  onClick={() => toggleMenu("chapter", ch.id)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isMenuOpen("chapter", ch.id)
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                className={
                  isMenuOpen("chapter", ch.id)
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-ink-600 p-2"
                    : "hidden"
                }
              >
                <MenuButton
                  title="Rename Chapter"
                  onClick={() => beginQuickEdit("chapter", ch, ch.title || "", ch.hindiTitle || "")}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Rename Chapter</span>
                </MenuButton>
                <MenuButton
                  title="Change Chapter Serial"
                  onClick={() => beginSerialEdit("chapter", ch.id, Math.max(parentList.length, 1), { subjectId: ch.subjectId })}
                >
                  <Hash className="w-3.5 h-3.5" />
                  <span>Change Serial</span>
                </MenuButton>
                <MenuButton title="Delete Chapter" tone="danger" onClick={() => {
                  closeMenus();
                  promptDeleteChapter(ch.id, getChapterDisplayName(ch));
                }}>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Chapter</span>
                </MenuButton>
              </div>
            </div>
          );
        })}
        {list.length > visibleChaptersLimit && (
          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => setVisibleChaptersLimit((prev) => prev + 40)}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Show more ({list.length - visibleChaptersLimit} remaining)
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderAllTopics = () => {
    const list = allTopics.filter((top) => {
      if (!isFiltering) return true;
      return matchesText(
        top.title,
        top.hindiTitle,
        top.parentChapterTitle,
        ...(top.subTopics || []).flatMap((st) => [st.title, st.hindiTitle])
      );
    });

    if (list.length === 0) {
      return renderEmptyState(
        <Layers className="w-6 h-6" />,
        isFiltering ? "No Matching Topics" : "No Topics Added Yet",
        isFiltering ? `Nothing matched "${searchQuery}".` : "Add a topic from any chapter to manage it here.",
        isFiltering ? undefined : "Add Topic",
        () => onShowAddTopic()
      );
    }

    return (
      <div className="space-y-2">
        {list.slice(0, visibleTopicsLimit).map((top, globalIdx) => {
          const parentChapter = chapters.find((c) => c.id === top.chapterId);
          const parentTopics = parentChapter?.topics || [];
          const parentIdx = parentTopics.findIndex((t) => t.id === top.id);
          const serial = parentIdx >= 0 ? parentIdx + 1 : globalIdx + 1;
          const qs = topicCountMap.get(top.id) || 0;
          return (
            <div
              key={top.id || globalIdx}
              className="rounded-[20px] border border-slate-200/90 dark:border-ink-600 bg-white dark:bg-ink-900 overflow-hidden shadow-2xs"
            >
              <div className="p-3 flex items-center gap-2.5">
                {renderSerial("topic", top.id, serial, Math.max(parentTopics.length, 1), {
                  subjectId: top.parentSubjectId,
                  chapterId: top.chapterId,
                })}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {getTopicDisplayName(top)}
                  </p>
                  {getTopicSecondaryTitle(top) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-hindi truncate">
                      {getTopicSecondaryTitle(top)}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    Chapter: {top.parentChapterTitle} • {(top.subTopics || []).length} Sub-Topics • {qs} Questions
                  </p>
                </div>
                {onShowAddSubTopic && (
                  <button
                    type="button"
                    title="Add Sub-Topic to Topic"
                    onClick={() => onShowAddSubTopic(top.parentSubjectId, top.chapterId, top.id)}
                    className="inline-flex items-center gap-1 px-2 py-1.5 bg-fuchsia-50 dark:bg-fuchsia-950/50 text-fuchsia-600 dark:text-fuchsia-400 rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 active:scale-95"
                  >
                    <ListTree className="w-3 h-3" />
                    <span>+ Sub-Topic</span>
                  </button>
                )}
                {onShowAddQuestions && (
                  <button
                    type="button"
                    title="Add MCQs to Topic"
                    onClick={() => onShowAddQuestions(top.chapterId, top.id, top.parentSubjectId, "paste")}
                    className="inline-flex items-center gap-1 px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-medium transition-colors cursor-pointer shrink-0 active:scale-95"
                  >
                    <FileQuestion className="w-3 h-3" />
                    <span>+ Qs</span>
                  </button>
                )}
                <button
                  type="button"
                  title="More Topic Actions"
                  onClick={() => toggleMenu("topic", top.id)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isMenuOpen("topic", top.id)
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                className={
                  isMenuOpen("topic", top.id)
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-ink-600 p-2"
                    : "hidden"
                }
              >
                <MenuButton
                  title="Rename Topic"
                  onClick={() =>
                    beginQuickEdit("topic", top, top.title || "", top.hindiTitle || "", {
                      chapterId: top.chapterId,
                    })
                  }
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Rename Topic</span>
                </MenuButton>
                <MenuButton
                  title="Change Topic Serial"
                  onClick={() =>
                    beginSerialEdit("topic", top.id, Math.max(parentTopics.length, 1), {
                      subjectId: top.parentSubjectId,
                      chapterId: top.chapterId,
                    })
                  }
                >
                  <Hash className="w-3.5 h-3.5" />
                  <span>Change Serial</span>
                </MenuButton>
                {parentChapter && (
                  <MenuButton title="Delete Topic" tone="danger" onClick={() => handleDeleteTopic(parentChapter, top)}>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Topic</span>
                  </MenuButton>
                )}
              </div>
            </div>
          );
        })}
        {list.length > visibleTopicsLimit && (
          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => setVisibleTopicsLimit((prev) => prev + 40)}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Show more ({list.length - visibleTopicsLimit} remaining)
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderAllSubTopics = () => {
    const list = allSubTopics.filter((st) => {
      if (!isFiltering) return true;
      return matchesText(
        st.title,
        st.hindiTitle,
        st.parentTopicTitle,
        st.parentChapterTitle
      );
    });

    if (list.length === 0) {
      return renderEmptyState(
        <ListTree className="w-6 h-6" />,
        isFiltering ? "No Matching Sub-Topics" : "No Sub-Topics Added Yet",
        isFiltering ? `Nothing matched "${searchQuery}".` : "Add a sub-topic from any topic to manage it here.",
        isFiltering || !onShowAddSubTopic ? undefined : "Add Sub-Topic",
        onShowAddSubTopic ? () => onShowAddSubTopic() : undefined
      );
    }

    return (
      <div className="space-y-1.5">
        {list.slice(0, visibleSubTopicsLimit).map((st, globalIdx) => {
          const chapter = chapters.find((c) => c.id === st.chapterId) ||
            chapters.find((c) => (c.topics || []).some((t) => t.id === st.topicId));
          const topic = chapter?.topics?.find((t) => t.id === st.topicId);
          if (!chapter || !topic) return null;
          const parentIdx = (topic.subTopics || []).findIndex((item) => item.id === st.id);
          const serial = parentIdx >= 0 ? parentIdx + 1 : globalIdx + 1;
          return (
            <div key={st.id || globalIdx}>
              {renderSubTopicRow(chapter, topic, st, serial - 1, {
                showPath: true,
                countLabel: "Questions",
              })}
            </div>
          );
        })}
        {list.length > visibleSubTopicsLimit && (
          <div className="pt-2 text-center">
            <button
              type="button"
              onClick={() => setVisibleSubTopicsLimit((prev) => prev + 40)}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Show more ({list.length - visibleSubTopicsLimit} remaining)
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderAllItems = () => {
    if (flatLevel === "chapters") return renderAllChapters();
    if (flatLevel === "topics") return renderAllTopics();
    return renderAllSubTopics();
  };

  const renderManage = () => (
    <div className="space-y-3">
      {renderBreadcrumb()}
      {!drillPath.subjectId && renderSubjectList()}
      {drillPath.subjectId && !drillPath.chapterId && renderChapterList()}
      {drillPath.subjectId && drillPath.chapterId && !drillPath.topicId && renderTopicList()}
      {drillPath.subjectId && drillPath.chapterId && drillPath.topicId && renderSubTopicDrillList()}
    </div>
  );

  const manageBackLabel = drillPath.topicId
    ? "Back to Topics"
    : drillPath.chapterId
    ? "Back to Chapters"
    : drillPath.subjectId
    ? "Back to Subjects"
    : "";

  // ───────────────────────────────────────────────────────────────────────────
  // Render
  // ───────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white">
              Syllabus Management
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light border border-disha-purple/20">
              RPSC / Exam Standard
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium">
            Arrange subjects, chapters, topics and sub-topics. Tap any serial number to change its order.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onShowManageSyllabus}
            className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl shadow-xs hover:bg-slate-50 dark:hover:bg-slate-700 transition-ui flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <BookOpen className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Full Tree</span>
          </button>
          <button
            type="button"
            onClick={onShowManageExamCategories}
            className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl shadow-xs hover:bg-slate-50 dark:hover:bg-slate-700 transition-ui flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <ListFilter className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>Categories</span>
          </button>
        </div>
      </div>

      {/* Quick-add buttons for each curriculum level (context-aware when drilled down) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={onShowAddSubject}
          className="px-3 py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-medium rounded-xl shadow-xs transition-ui flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
        >
          <PlusCircle className="w-4 h-4 shrink-0" />
          <span>Add Subject</span>
        </button>
        <button
          type="button"
          onClick={() => onShowAddChapter(drillSubject?.id)}
          className="px-3 py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-medium rounded-xl shadow-xs transition-ui flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
        >
          <FolderPlus className="w-4 h-4 shrink-0" />
          <span>Add Chapter</span>
        </button>
        <button
          type="button"
          onClick={() => onShowAddTopic(drillSubject?.id || drillChapter?.subjectId, drillChapter?.id)}
          className="px-3 py-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-medium rounded-xl shadow-xs transition-ui flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span>Add Topic</span>
        </button>
        <button
          type="button"
          disabled={!onShowAddSubTopic}
          onClick={() =>
            onShowAddSubTopic?.(
              drillSubject?.id || drillChapter?.subjectId,
              drillChapter?.id,
              drillTopic?.id
            )
          }
          className="px-3 py-2.5 bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium rounded-xl shadow-xs transition-ui flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
        >
          <ListTree className="w-4 h-4 shrink-0" />
          <span>Add Sub-Topic</span>
        </button>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        {[
          { label: "Subjects", value: subjects.length, icon: <BookOpen className="w-4 h-4" />, tone: "bg-[#F5F0FF] dark:bg-[#2E1065]/50 text-disha-purple dark:text-disha-purple-light" },
          { label: "Chapters", value: chapters.length, icon: <FolderPlus className="w-4 h-4" />, tone: "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400" },
          { label: "Topics", value: allTopics.length, icon: <Layers className="w-4 h-4" />, tone: "bg-fuchsia-50 dark:bg-fuchsia-950/50 text-fuchsia-600 dark:text-fuchsia-400" },
          { label: "Syllabus MCQs", value: totalQuestions, icon: <Database className="w-4 h-4" />, tone: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="p-3 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 shadow-2xs flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-slate-500 tracking-wider truncate">{stat.label}</p>
              <p className="text-xl font-semibold text-slate-900 dark:text-white mt-0.5">{stat.value}</p>
            </div>
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${stat.tone}`}>
              {stat.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Control center */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 rounded-[20px] sm:rounded-3xl shadow-sm overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-ink-600 space-y-2.5 bg-slate-50/50 dark:bg-ink-800/30">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto no-scrollbar w-full md:w-auto">
              {([
                { key: "overview", label: "Overview" },
                { key: "manage", label: "Manage" },
                { key: "all", label: "All Items" },
              ] as Array<{ key: CatalogView; label: string }>).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    if (tab.key === "manage") openManageRoot();
                    else if (tab.key === "overview") {
                      setDrillPath({});
                      setSyllabusViewTab("subjects");
                    } else openAllItems();
                  }}
                  className={`flex-1 md:flex-none px-3.5 py-1.5 text-xs font-medium rounded-lg transition-ui cursor-pointer whitespace-nowrap ${
                    view === tab.key
                      ? "bg-disha-purple text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search subjects, chapters, topics, sub-topics..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple/30"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOrderMode((prev) => !prev)}
                className={`px-3 py-2 text-xs font-medium rounded-xl border transition-ui shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  orderMode
                    ? "bg-disha-purple border-disha-purple text-white"
                    : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                }`}
                title="Toggle Order Mode"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>{orderMode ? "Done" : "Order"}</span>
              </button>
            </div>
          </div>

          {(view === "all" || view === "manage") && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-medium tracking-wider text-slate-400 shrink-0">
                {view === "all" ? "Level" : "Browse all"}
              </span>
              {(view === "all" ? LEVEL_ORDER.filter((level) => level !== "subjects") : LEVEL_ORDER).map((level) => {
                const active = view === "all" && flatLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => changeFlatLevel(level)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-slate-900 dark:bg-slate-700 text-white border-slate-900 dark:border-slate-700"
                        : "bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                    }`}
                  >
                    {LEVEL_LABEL[level]} ({levelCount[level]})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4">
          {isDeletingCloud ? (
            <ListRowSkeleton count={6} />
          ) : (
            <>
              {orderMode && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-disha-purple/20 bg-disha-purple/5 dark:bg-disha-purple/10 p-2.5 text-[11px] font-medium text-disha-purple-deep dark:text-[#C4B5FD]">
                  <ArrowUpDown className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Order mode is on. Use the arrows or tap a serial number to change position. Serial numbers renumber automatically.
                  </span>
                </div>
              )}

              {drillPath.subjectId && view === "manage" && (
                <button
                  type="button"
                  onClick={goBackOneLevel}
                  className="mb-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                  <span>{manageBackLabel}</span>
                </button>
              )}

              {view === "overview" && renderOverview()}
              {view === "manage" && renderManage()}
              {view === "all" && renderAllItems()}
            </>
          )}
        </div>

        {/* Mobile quick actions */}
        <div className="sm:hidden flex items-center justify-between gap-2 border-t border-slate-100 dark:border-ink-600 p-2.5 bg-slate-50/50 dark:bg-ink-800/30">
          <button
            type="button"
            onClick={onShowAddSubject}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-disha-purple text-white text-[11px] font-medium cursor-pointer active:scale-95"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={focusSearch}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-medium cursor-pointer active:scale-95"
          >
            <Search className="w-3.5 h-3.5" />
            <span>Search</span>
          </button>
          <button
            type="button"
            onClick={onShowManageSyllabus}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-medium cursor-pointer active:scale-95"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Tree</span>
          </button>
        </div>
      </div>

      {/* Inline Quick Edit Dialog */}
      {editingItem && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-ink-600">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
                <h3 className="text-base font-medium text-slate-900 dark:text-white capitalize">
                  Edit {editingItem.type === "subtopic" ? "Sub-Topic" : editingItem.type}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  English Title / Name
                </label>
                <input
                  type="text"
                  value={editingItem.englishTitle}
                  onChange={(e) =>
                    setEditingItem((prev) => (prev ? { ...prev, englishTitle: e.target.value } : null))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-disha-purple/30"
                  placeholder="e.g. Physical Geography of Rajasthan"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hindi Title (Optional)
                </label>
                <input
                  type="text"
                  value={editingItem.hindiTitle}
                  onChange={(e) =>
                    setEditingItem((prev) => (prev ? { ...prev, hindiTitle: e.target.value } : null))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm font-hindi focus:outline-none focus:ring-2 focus:ring-disha-purple/30"
                  placeholder="e.g. राजस्थान के भौतिक प्रदेश"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveQuickEdit}
                className="px-4 py-2 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-medium shadow-xs transition-ui cursor-pointer active:scale-95"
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
