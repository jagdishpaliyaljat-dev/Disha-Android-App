import React, { useState, useMemo, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { SyllabusSelectionModal } from "../AddQuestionsModal";
import { Chapter, Coaching, CoachingExam, CoachingTestSeries, LiveTest, PYQFolder, PYQPaper, Question, Subject, Topic, SubTopic, UserQuestionsStore } from "../../types";
import {
  ParsedHtmlMCQ,
  HtmlImportSummary,
  parseHtmlMCQs,
  getSampleHtmlMCQs,
} from "../../utils/htmlMcqParser";
import {
  X,
  Upload,
  FileCode,
  FileText,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  HelpCircle,
  ChevronDown,
  Layers,
  Search,
  Filter,
  CheckSquare,
  Square,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  BookOpen,
  Copy,
  Check,
  Loader2,
  Trash2,
  Edit3,
  Radio,
  Plus,
  Building2,
} from "lucide-react";
import { InlineSpinner } from "../ui/LoadingScreen";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { generateQuestionHash } from "../../lib/mcqImport/dedupe";
import { commitQuestions, CommitProgress } from "../../lib/mcqImport/commit";
import { loadLastMcqImportSelection, saveLastMcqImportSelection } from "../../lib/mcqImport/lastSelection";
import { detectQuestionExams } from "../../lib/mcqImport/examDetector";
import { ensureStableUniqueDocId } from "../../utils/permanentDataIntegrity";
import { fetchLiveTests, loadLocalLiveTests, saveLiveTest } from "../../utils/liveTestStorage";
import {
  fetchCoachings,
  fetchCoachingExams,
  fetchCoachingTestSeries,
  updateCoachingExam,
  updateCoachingTestSeries,
} from "../../utils/coachingHierarchyStorage";
import { testBelongsDirectlyToExamSeries, testBelongsToSeries } from "./tests/testManagementUtils";
import { fetchPYQPapers, loadLocalPYQPapers, savePYQPaper } from "../../utils/pyqStorage";
import { fetchPYQFolders, loadLocalPYQFolders } from "../../utils/pyqFolderStorage";
import { fetchExamCategories } from "../../utils/categoryStorage";
import {
  deduplicateQuestions,
  loadUserQuestionsStore,
  saveUserQuestionsStore,
  addTopic as addTopicToStore,
  addSubTopic as addSubTopicToStore,
} from "../../utils/questionsStorage";
import {
  saveSubjectToSupabase,
  saveChapterToSupabase,
  saveTopicToSupabase,
  saveSubTopicToSupabase,
} from "../../utils/supabaseSyncService";
import { getSubTopicDisplayName } from "../../utils/curriculumUtils";
import { getLatestTopicForChapter, getLatestSubTopicForTopic } from "../../utils/curriculumLatestHelper";
import { QuestionTable } from "../QuestionTable";
import { MatchFollowingBlock } from "../MCQQuestionBlocks";
import { isTableSameAsMatchTable, isTruncatedMatchQuestion, resolveMatchTable } from "../../utils/tableUtils";

export type HTMLImportDestination = "question_bank" | "live_test" | "pyq_paper" | "coaching_series";

export interface HTMLImportMCQModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects?: Subject[];
  chapters?: Chapter[];
  questionsStore?: UserQuestionsStore;
  initialSubjectId?: string;
  initialChapterId?: string;
  initialTopicId?: string;
  initialSubTopicId?: string;
  initialTargetType?: HTMLImportDestination;
  initialLiveTestId?: string;
  initialPaperId?: string;
  initialCoachingId?: string;
  initialExamId?: string;
  initialSeriesId?: string;
  /** Saved coaching test id to preselect, or "current_form" for an unsaved editor draft. */
  initialCoachingTestId?: string;
  onImportQuestions: (questions: Question[], alreadyCommitted: boolean, cloudSynced?: boolean) => void | Promise<void>;
  onImportToLiveTest?: (questions: Question[], testId?: string, newTestTitle?: string) => void | Promise<void>;
  onImportToPYQPaper?: (questions: Question[], paperId?: string, newPaperTitle?: string) => void | Promise<void>;
  onImportToCoachingSeries?: (questions: Question[], testId?: string, testTitle?: string) => void | Promise<void>;
}

export const HTMLImportMCQModal: React.FC<HTMLImportMCQModalProps> = ({
  isOpen,
  onClose,
  subjects = [],
  chapters = [],
  questionsStore,
  initialSubjectId,
  initialChapterId,
  initialTopicId,
  initialSubTopicId,
  initialTargetType,
  initialLiveTestId,
  initialPaperId,
  initialCoachingId,
  initialExamId,
  initialSeriesId,
  initialCoachingTestId,
  onImportQuestions,
  onImportToLiveTest,
  onImportToPYQPaper,
  onImportToCoachingSeries,
}) => {
  // Destination: "question_bank" | "live_test" | "pyq_paper"
  const [targetDestination, setTargetDestination] = useState<HTMLImportDestination>(
    initialTargetType || "question_bank"
  );

  // Live Test Target State
  const [liveTestsList, setLiveTestsList] = useState<LiveTest[]>([]);
  const [selectedLiveTestId, setSelectedLiveTestId] = useState<string>(
    initialLiveTestId || ""
  );
  const [liveTestMode, setLiveTestMode] = useState<"existing" | "new">("existing");
  const [newLiveTestTitle, setNewLiveTestTitle] = useState<string>("");
  const [newLiveTestCategory, setNewLiveTestCategory] = useState<string>("RAS Pre");
  const [newLiveTestDuration, setNewLiveTestDuration] = useState<number>(180);
  const [newLiveTestTotalMarks, setNewLiveTestTotalMarks] = useState<number>(200);

  // PYQ Paper Target State
  const [pyqPapersList, setPyqPapersList] = useState<PYQPaper[]>([]);
  const [selectedPaperId, setSelectedPaperId] = useState<string>(
    initialPaperId || ""
  );
  const [pyqMode, setPyqMode] = useState<"existing" | "new">("existing");
  const [newPaperTitle, setNewPaperTitle] = useState<string>("");
  const [newPaperBoard, setNewPaperBoard] = useState<string>("RPSC");
  const [newPaperYear, setNewPaperYear] = useState<string>(new Date().getFullYear().toString());
  const [newPaperCategory, setNewPaperCategory] = useState<string>("General Studies");
  const [pyqFoldersList, setPyqFoldersList] = useState<PYQFolder[]>([]);
  const [newPaperFolderId, setNewPaperFolderId] = useState<string>("");

  // Premium Test Series Target State
  const [coachingsList, setCoachingsList] = useState<Coaching[]>([]);
  const [coachingExamsList, setCoachingExamsList] = useState<CoachingExam[]>([]);
  const [coachingSeriesList, setCoachingSeriesList] = useState<CoachingTestSeries[]>([]);
  const [selectedCoachingId, setSelectedCoachingId] = useState<string>(initialCoachingId || "");
  const [selectedCoachingExamId, setSelectedCoachingExamId] = useState<string>(initialExamId || "");
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(initialSeriesId || "");
  const [coachingMode, setCoachingMode] = useState<"existing" | "new">("existing");
  const [coachingTestsLoaded, setCoachingTestsLoaded] = useState<boolean>(false);
  const [selectedCoachingTestId, setSelectedCoachingTestId] = useState<string>(initialCoachingTestId || "");
  const [newCoachingTestTitle, setNewCoachingTestTitle] = useState<string>("");
  const [newCoachingTestCategory, setNewCoachingTestCategory] = useState<string>("RAS Pre");
  const [newCoachingTestDuration, setNewCoachingTestDuration] = useState<number>(180);
  const [newCoachingTestTotalMarks, setNewCoachingTestTotalMarks] = useState<number>(200);
  const [newCoachingTestStatus, setNewCoachingTestStatus] = useState<"live" | "draft">("live");

  const coachingExamsForSelected = useMemo(
    () => (selectedCoachingId ? coachingExamsList.filter((e) => e.coachingId === selectedCoachingId) : coachingExamsList),
    [coachingExamsList, selectedCoachingId]
  );
  const coachingSeriesForSelected = useMemo(
    () =>
      coachingSeriesList.filter(
        (s) =>
          (!selectedCoachingId || s.coachingId === selectedCoachingId) &&
          (!selectedCoachingExamId || s.examId === selectedCoachingExamId)
      ),
    [coachingSeriesList, selectedCoachingId, selectedCoachingExamId]
  );
  const selectedCoachingExam = useMemo(
    () => coachingExamsList.find((e) => e.id === selectedCoachingExamId),
    [coachingExamsList, selectedCoachingExamId]
  );
  const selectedCoachingSeries = useMemo(
    () => coachingSeriesList.find((s) => s.id === selectedSeriesId),
    [coachingSeriesList, selectedSeriesId]
  );
  const coachingTestsForSeries = useMemo(() => {
    if (selectedSeriesId) {
      return liveTestsList.filter((t) =>
        testBelongsToSeries(t, selectedSeriesId, selectedCoachingSeries?.testIds || [])
      );
    }
    if (selectedCoachingExamId) {
      const childIds = new Set<string>();
      for (const s of coachingSeriesList) {
        if (s.examId !== selectedCoachingExamId) continue;
        for (const id of s.testIds || []) childIds.add(id);
      }
      return liveTestsList.filter((t) =>
        testBelongsDirectlyToExamSeries(
          t,
          selectedCoachingExamId,
          selectedCoachingExam?.directTestIds || [],
          childIds
        )
      );
    }
    return [];
  }, [
    liveTestsList,
    selectedSeriesId,
    selectedCoachingSeries,
    selectedCoachingExamId,
    selectedCoachingExam,
    coachingSeriesList,
  ]);

  // Exam categories
  const [categories, setCategories] = useState<string[]>([
    "RAS Pre",
    "General Studies",
    "Rajasthan Police",
    "Patwar",
    "REET",
  ]);

  // Input method: "file" | "paste"
  const [activeTab, setActiveTab] = useState<"file" | "paste">("file");

  // Raw HTML content & File details
  const [htmlContent, setHtmlContent] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedFileSize, setUploadedFileSize] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Curriculum Mapping Selection
  const hasExplicitInitialContext = Boolean(
    initialSubjectId || initialChapterId || initialTopicId || initialSubTopicId
  );
  const savedSelection = useMemo(
    () => (hasExplicitInitialContext ? null : loadLastMcqImportSelection()),
    [hasExplicitInitialContext]
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId || (!hasExplicitInitialContext ? savedSelection?.subjectId || "" : "")
  );
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    initialChapterId || (!hasExplicitInitialContext ? savedSelection?.chapterId || "" : "")
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    initialTopicId || (!hasExplicitInitialContext ? savedSelection?.topicId || "" : "")
  );
  const [selectedSubTopicId, setSelectedSubTopicId] = useState<string>(
    initialSubTopicId || (!hasExplicitInitialContext ? savedSelection?.subTopicId || "" : "")
  );

  // Parsed Questions & Summary State
  const [parsedQuestions, setParsedQuestions] = useState<ParsedHtmlMCQ[]>([]);
  const [summary, setSummary] = useState<HtmlImportSummary | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  // Selection & Filtering
  const [selectedTempIds, setSelectedTempIds] = useState<Set<string>>(new Set());
  const [filterMode, setFilterMode] = useState<"all" | "valid" | "duplicate" | "error">("all");
  const [searchFilter, setSearchFilter] = useState<string>("");

  // Confirmation & Commit States
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitProgress, setCommitProgress] = useState<CommitProgress | null>(null);
  const [commitSuccessInfo, setCommitSuccessInfo] = useState<{
    count: number;
    batchId: string;
    destinationName?: string;
    cloudSynced?: boolean;
    warningMessage?: string;
  } | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [localCreatedTopics, setLocalCreatedTopics] = useState<Topic[]>([]);
  const [showAddTopicInput, setShowAddTopicInput] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [isSavingNewTopic, setIsSavingNewTopic] = useState(false);
  const [addTopicError, setAddTopicError] = useState<string | null>(null);
  const [localCreatedSubTopics, setLocalCreatedSubTopics] = useState<SubTopic[]>([]);
  const [showAddSubTopicInput, setShowAddSubTopicInput] = useState(false);
  const [newSubTopicTitle, setNewSubTopicTitle] = useState("");
  const [isSavingNewSubTopic, setIsSavingNewSubTopic] = useState(false);
  const [addSubTopicError, setAddSubTopicError] = useState<string | null>(null);

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    text: string;
    options: string[];
    correctIndex: number;
    offsetY?: number;
    explanation: string;
  } | null>(null);

  const [isSyllabusSheetOpen, setIsSyllabusSheetOpen] = useState(false);
  const [selectingField, setSelectingField] = useState<"subject" | "chapter" | "topic" | null>(null);

  const openSelectionModal = (field: "subject" | "chapter" | "topic") => {
    setSelectingField(field);
    setIsSyllabusSheetOpen(true);
  };

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId),
    [subjects, selectedSubjectId]
  );
  
  const selectedChapter = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId),
    [chapters, selectedChapterId]
  );
  


  const handleSubjectChange = (id: string) => {
    setSelectedSubjectId(id);
    setSelectedChapterId("");
    setSelectedTopicId("");
    setSelectedSubTopicId("");
  };

  const handleChapterChange = (id: string) => {
    setSelectedChapterId(id);
    setSelectedTopicId("");
    setSelectedSubTopicId("");
  };

  // Copy sample HTML feedback
  const [isSampleLoaded, setIsSampleLoaded] = useState(false);

  // Load Live Tests, PYQ Papers & Categories on open
  useEffect(() => {
    if (isOpen) {
      // 1. Live Tests
      setCoachingTestsLoaded(false);
      const localLT = loadLocalLiveTests();
      setLiveTestsList(localLT);
      fetchLiveTests()
        .then((tests) => {
          if (tests && tests.length > 0) setLiveTestsList(tests);
        })
        .catch(() => {})
        .finally(() => setCoachingTestsLoaded(true));

      // 2. PYQ Papers
      const localPYQ = loadLocalPYQPapers();
      setPyqPapersList(localPYQ);
      fetchPYQPapers()
        .then((papers) => {
          if (papers && papers.length > 0) setPyqPapersList(papers);
        })
        .catch(() => {});

      const localFolders = loadLocalPYQFolders();
      if (localFolders.length > 0) setPyqFoldersList(localFolders);
      fetchPYQFolders()
        .then((folders) => {
          if (folders && folders.length > 0) setPyqFoldersList(folders);
        })
        .catch(() => {});

      // 3. Exam Categories
      fetchExamCategories()
        .then((cats) => {
          if (cats && cats.length > 0) {
            setCategories(cats.map((c) => c.name));
          }
        })
        .catch(() => {});

      // 4. Coaching hierarchy (institute -> exam -> series)
      fetchCoachings().then(setCoachingsList).catch(() => {});
      fetchCoachingExams().then(setCoachingExamsList).catch(() => {});
      fetchCoachingTestSeries().then(setCoachingSeriesList).catch(() => {});
    }
  }, [isOpen]);

  // Sync initial target selections
  useEffect(() => {
    if (initialTargetType) {
      setTargetDestination(initialTargetType);
    }
    if (initialLiveTestId) {
      setSelectedLiveTestId(initialLiveTestId);
    }
    if (initialPaperId) {
      setSelectedPaperId(initialPaperId);
    }
    if (initialCoachingId) setSelectedCoachingId(initialCoachingId);
    if (initialExamId) setSelectedCoachingExamId(initialExamId);
    if (initialSeriesId) setSelectedSeriesId(initialSeriesId);
    if (initialCoachingTestId) setSelectedCoachingTestId(initialCoachingTestId);
  }, [initialTargetType, initialLiveTestId, initialPaperId, initialCoachingId, initialExamId, initialSeriesId, initialCoachingTestId]);

  // Avoid trapping the user on "Add to Existing Test" with 0 available tests
  // (e.g. fresh Test Series Name with optional Test Name Series left as None).
  // Wait for initial fetch to settle so an existing preset test isn't overridden.
  useEffect(() => {
    if (
      coachingTestsLoaded &&
      targetDestination === "coaching_series" &&
      selectedCoachingExamId &&
      initialCoachingTestId !== "current_form" &&
      selectedCoachingTestId !== "current_form" &&
      !selectedCoachingTestId &&
      coachingTestsForSeries.length === 0 &&
      coachingMode === "existing"
    ) {
      setCoachingMode("new");
    }
  }, [
    coachingTestsLoaded,
    targetDestination,
    selectedCoachingExamId,
    initialCoachingTestId,
    selectedCoachingTestId,
    coachingTestsForSeries.length,
    coachingMode,
  ]);

  // Build existing question hashes for duplicate detection
  const existingHashes = useMemo(() => {
    const hashes = new Set<string>();
    const allQuestions: Question[] = [
      ...(questionsStore?.customQuestions || []),
      ...(questionsStore?.cloudCacheQuestions || []),
    ];
    chapters.forEach((ch) => {
      ch.topics?.forEach((top) => {
        top.questions?.forEach((q) => {
          if (q) allQuestions.push(q);
        });
      });
    });

    // Also include questions from Live Tests and PYQ Papers
    liveTestsList.forEach((t) => {
      t.questions?.forEach((q) => {
        if (q) allQuestions.push(q);
      });
    });
    pyqPapersList.forEach((p) => {
      p.questions?.forEach((q) => {
        if (q) allQuestions.push(q);
      });
    });

    allQuestions.forEach((q) => {
      const qText = q?.text || (q as any)?.question;
      if (q && qText) {
        const h = generateQuestionHash({
          question: qText,
          options: q.options || [],
          table: q.table,
        } as any);
        if (h) hashes.add(h);
      }
    });

    return hashes;
  }, [questionsStore, chapters, liveTestsList, pyqPapersList]);

  // Sync initial subject/chapter/topic
  useEffect(() => {
    const derivedSubjectId =
      initialSubjectId ||
      (initialChapterId ? chapters.find((c) => c.id === initialChapterId)?.subjectId : undefined);

    if (derivedSubjectId && !selectedSubjectId) {
      setSelectedSubjectId(derivedSubjectId);
    } else if (
      subjects.length > 0 &&
      (!selectedSubjectId || !subjects.some((s) => s.id === selectedSubjectId))
    ) {
      setSelectedSubjectId(
        derivedSubjectId && subjects.some((s) => s.id === derivedSubjectId)
          ? derivedSubjectId
          : subjects[0].id
      );
    }
    if (initialChapterId && !selectedChapterId) setSelectedChapterId(initialChapterId);
    if (initialTopicId && !selectedTopicId) setSelectedTopicId(initialTopicId);
    if (initialSubTopicId && !selectedSubTopicId) setSelectedSubTopicId(initialSubTopicId);
  }, [initialSubjectId, initialChapterId, initialTopicId, initialSubTopicId, subjects, chapters, selectedSubjectId, selectedChapterId, selectedTopicId, selectedSubTopicId]);

  // Derived filtered chapters for selected subject
  const availableChapters = useMemo(() => {
    if (!selectedSubjectId) return chapters;
    return chapters.filter((c) => c.subjectId === selectedSubjectId);
  }, [chapters, selectedSubjectId]);

  // Derived filtered topics for selected chapter
  const availableTopics = useMemo(() => {
    if (!selectedChapterId) return [];
    const ch = chapters.find((c) => c.id === selectedChapterId);
    const map = new Map<string, Topic>();
    (ch?.topics || []).forEach((t) => {
      if (t && t.id) map.set(t.id, t);
    });
    localCreatedTopics
      .filter((t) => t.chapterId === selectedChapterId)
      .forEach((t) => {
        if (t && t.id) map.set(t.id, t);
      });
    return Array.from(map.values());
  }, [chapters, selectedChapterId, localCreatedTopics]);

  const chaptersWithLocalTopics = useMemo(
    () =>
      chapters.map((c) => {
        const extra = localCreatedTopics.filter((t) => t.chapterId === c.id);
        if (extra.length === 0) return c;
        const tMap = new Map<string, Topic>();
        (c.topics || []).forEach((t) => t?.id && tMap.set(t.id, t));
        extra.forEach((t) => t?.id && tMap.set(t.id, t));
        return { ...c, topics: Array.from(tMap.values()) };
      }),
    [chapters, localCreatedTopics]
  );

  const handleCreateTopic = async () => {
    const title = newTopicTitle.trim();
    if (!title) {
      setAddTopicError("Please enter a topic name.");
      return;
    }
    if (!selectedChapterId) {
      setAddTopicError("Please select a chapter first.");
      return;
    }
    setIsSavingNewTopic(true);
    setAddTopicError(null);
    try {
      const topicId = `custom-topic-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const ch = chapters.find((c) => c.id === selectedChapterId);
      const subId = selectedSubjectId || ch?.subjectId || subjects[0]?.id || "";
      const newTopic: Topic = {
        id: topicId,
        chapterId: selectedChapterId,
        subjectId: subId,
        title,
        hindiTitle: title,
        number: (availableTopics.length || 0) + 1,
        questions: [],
        isUserAdded: true,
      };
      const res = await saveTopicToSupabase(newTopic);
      const syncedTopic: Topic = {
        ...newTopic,
        syncStatus: res.cloudSynced ? "synced" : "pending",
      };
      const store = loadUserQuestionsStore();
      const nextStore = addTopicToStore(store, syncedTopic, selectedChapterId);
      saveUserQuestionsStore(nextStore);
      setLocalCreatedTopics((prev) => [...prev.filter((t) => t.id !== topicId), syncedTopic]);
      setSelectedTopicId(topicId);
      setSelectedSubTopicId("");
      setNewTopicTitle("");
      setShowAddTopicInput(false);
    } catch (err: any) {
      setAddTopicError(err?.message || "Failed to create topic.");
    } finally {
      setIsSavingNewTopic(false);
    }
  };

  const selectedTopic = useMemo(
    () => availableTopics.find((t) => t.id === selectedTopicId),
    [availableTopics, selectedTopicId]
  );

  const availableSubTopics = useMemo(() => {
    if (!selectedTopicId) return [];
    const stMap = new Map<string, SubTopic>();
    (selectedTopic?.subTopics || []).forEach((st) => {
      if (st?.id) stMap.set(st.id, st);
    });
    (questionsStore?.customSubTopics || [])
      .filter((st) => st.topicId === selectedTopicId)
      .forEach((st) => {
        if (st?.id) stMap.set(st.id, st);
      });
    localCreatedSubTopics
      .filter((st) => st.topicId === selectedTopicId)
      .forEach((st) => {
        if (st?.id) stMap.set(st.id, st);
      });
    try {
      const localStore = loadUserQuestionsStore();
      (localStore?.customSubTopics || [])
        .filter((st) => st.topicId === selectedTopicId)
        .forEach((st) => {
          if (st?.id && !stMap.has(st.id)) stMap.set(st.id, st);
        });
    } catch {}
    return Array.from(stMap.values());
  }, [selectedTopicId, selectedTopic, questionsStore?.customSubTopics, localCreatedSubTopics]);

  const selectedSubTopic = useMemo(
    () => availableSubTopics.find((st) => st.id === selectedSubTopicId),
    [availableSubTopics, selectedSubTopicId]
  );

  useEffect(() => {
    if (selectedSubTopicId && !availableSubTopics.some((st) => st.id === selectedSubTopicId)) {
      if (!selectedSubTopicId.startsWith("subtopic-")) {
        setSelectedSubTopicId("");
      }
    }
  }, [availableSubTopics, selectedSubTopicId]);

  const handleCreateSubTopic = async () => {
    const title = newSubTopicTitle.trim();
    if (!title) {
      setAddSubTopicError("Please enter a Sub-Topic name.");
      return;
    }
    if (!selectedTopicId) {
      setAddSubTopicError("Please select a topic first.");
      return;
    }
    setIsSavingNewSubTopic(true);
    setAddSubTopicError(null);
    try {
      const subTopicId = `subtopic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const ch = chapters.find((c) => c.id === selectedChapterId);
      const subId = selectedSubjectId || ch?.subjectId || subjects[0]?.id || "";
      const newSubTopic: SubTopic = {
        id: subTopicId,
        topicId: selectedTopicId,
        chapterId: selectedChapterId,
        subjectId: subId,
        title,
        hindiTitle: title,
        number: availableSubTopics.length + 1,
        questions: [],
        isUserAdded: true,
      };
      const res = await saveSubTopicToSupabase(newSubTopic);
      const syncedSubTopic: SubTopic = {
        ...newSubTopic,
        syncStatus: res.cloudSynced ? "synced" : "pending",
      };
      const store = loadUserQuestionsStore();
      const nextStore = addSubTopicToStore(store, syncedSubTopic, selectedTopicId);
      saveUserQuestionsStore(nextStore);
      setLocalCreatedSubTopics((prev) => [...prev.filter((st) => st.id !== subTopicId), syncedSubTopic]);
      setSelectedSubTopicId(subTopicId);
      setNewSubTopicTitle("");
      setShowAddSubTopicInput(false);
    } catch (err: any) {
      setAddSubTopicError(err?.message || "Failed to create Sub-Topic.");
    } finally {
      setIsSavingNewSubTopic(false);
    }
  };

  // Auto-select first chapter and latest topic + latest sub-topic if available
  useEffect(() => {
    if (availableChapters.length > 0 && (!selectedChapterId || !availableChapters.some(c => c.id === selectedChapterId))) {
      setSelectedChapterId(availableChapters[0].id);
    }
  }, [selectedSubjectId, availableChapters, selectedChapterId]);

  const resolveLatestSubTopicIdForTopic = (topic?: Topic): string => {
    if (!topic) return "";
    let extraSubs: SubTopic[] = [...(questionsStore?.customSubTopics || []), ...localCreatedSubTopics];
    try {
      const localStore = loadUserQuestionsStore();
      if (localStore?.customSubTopics?.length) {
        extraSubs = [...extraSubs, ...localStore.customSubTopics];
      }
    } catch {}
    const latestSub = getLatestSubTopicForTopic(topic, extraSubs);
    return latestSub ? latestSub.id : "";
  };

  useEffect(() => {
    if (selectedChapterId && availableTopics.length > 0 && (!selectedTopicId || !availableTopics.some(t => t.id === selectedTopicId))) {
      const latestTopic = getLatestTopicForChapter(availableTopics) || availableTopics[0];
      setSelectedTopicId(latestTopic.id);
      setSelectedSubTopicId(resolveLatestSubTopicIdForTopic(latestTopic));
    }
  }, [selectedChapterId, availableTopics, selectedTopicId]);

  // Parse HTML Runner
  const handleRunParse = (contentToParse: string) => {
    if (!contentToParse || !contentToParse.trim()) {
      setParseError("Please provide HTML markup to parse.");
      setParsedQuestions([]);
      setSummary(null);
      return;
    }

    setIsParsing(true);
    setParseError(null);
    setCommitSuccessInfo(null);
    setCommitError(null);

    try {
      const result = parseHtmlMCQs(contentToParse, {
        defaultSubjectId: selectedSubjectId,
        defaultChapterId: selectedChapterId,
        defaultTopicId: selectedTopicId,
        existingHashes,
      });

      if (result.questions.length === 0) {
        setParseError(
          "No MCQ questions were detected in this HTML document. Ensure your HTML has question containers, list items, or formatted paragraphs."
        );
        setParsedQuestions([]);
        setSummary(null);
      } else {
        setParsedQuestions(result.questions);
        setSummary(result.summary);

        // Auto-select all valid non-duplicate questions
        const validIds = new Set(
          result.questions
            .filter((q) => q.isValid && !q.isDuplicate)
            .map((q) => q.tempId)
        );
        // If all are marked duplicates or none valid, select all valid ones
        if (validIds.size === 0) {
          result.questions.filter((q) => q.isValid).forEach((q) => validIds.add(q.tempId));
        }
        setSelectedTempIds(validIds);

        // Try mapping global metadata if present
        if (result.globalMetadata.subject && !selectedSubjectId) {
          const matchSub = subjects.find(
            (s) => s.name?.toLowerCase().includes(result.globalMetadata.subject!.toLowerCase())
          );
          if (matchSub) setSelectedSubjectId(matchSub.id);
        }

        if (result.globalMetadata.paperTitle) {
          if (!newLiveTestTitle) {
            setNewLiveTestTitle(result.globalMetadata.paperTitle);
          }
          if (!newPaperTitle) {
            setNewPaperTitle(result.globalMetadata.paperTitle);
          }
        }
      }
    } catch (err: any) {
      setParseError(err.message || "An error occurred while parsing HTML content.");
    } finally {
      setIsParsing(false);
    }
  };

  // Handle File Upload
  const handleFileChange = (file: File) => {
    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (ext !== ".html" && ext !== ".htm" && !file.type.includes("html")) {
      setParseError("Invalid file type. Please upload a '.html' or '.htm' file.");
      return;
    }

    setUploadedFileName(file.name);
    setUploadedFileSize(file.size);
    setParseError(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = String(e.target?.result || "");
      setHtmlContent(text);
      handleRunParse(text);
    };
    reader.onerror = () => {
      setParseError("Failed to read the selected file. Please try again.");
    };
    reader.readAsText(file);
  };

  // Drag and Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  // Load Sample HTML
  const handleLoadSample = () => {
    triggerHaptic("light");
    playClickSound();
    const sample = getSampleHtmlMCQs();
    setHtmlContent(sample);
    setUploadedFileName("sample_rajasthan_history_paper.html");
    setUploadedFileSize(sample.length);
    setIsSampleLoaded(true);
    handleRunParse(sample);
  };

  // Question Selection Toggle
  const toggleSelectQuestion = (tempId: string) => {
    triggerHaptic("light");
    setSelectedTempIds((prev) => {
      const next = new Set(prev);
      if (next.has(tempId)) {
        next.delete(tempId);
      } else {
        next.add(tempId);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    triggerHaptic("light");
    setSelectedTempIds(new Set(parsedQuestions.map((q) => q.tempId)));
  };

  const handleDeselectAll = () => {
    triggerHaptic("light");
    setSelectedTempIds(new Set());
  };

  const handleSelectValidOnly = () => {
    triggerHaptic("light");
    setSelectedTempIds(
      new Set(parsedQuestions.filter((q) => q.isValid && !q.isDuplicate).map((q) => q.tempId))
    );
  };

  // Filtered Questions in Preview List
  const displayQuestions = useMemo(() => {
    let list = parsedQuestions;

    if (filterMode === "valid") {
      list = list.filter((q) => q.isValid && !q.isDuplicate);
    } else if (filterMode === "duplicate") {
      list = list.filter((q) => q.isDuplicate);
    } else if (filterMode === "error") {
      list = list.filter((q) => !q.isValid);
    }

    if (searchFilter.trim()) {
      const query = searchFilter.toLowerCase().trim();
      list = list.filter(
        (q) =>
          q.questionText.toLowerCase().includes(query) ||
          q.options.some((o) => o.toLowerCase().includes(query)) ||
          q.explanation?.toLowerCase().includes(query)
      );
    }

    return list;
  }, [parsedQuestions, filterMode, searchFilter]);

  // Edit Inline Question Handlers
  const handleStartEdit = (q: ParsedHtmlMCQ) => {
    setEditingQuestionId(q.tempId);
    setEditForm({
      text: q.questionText,
      options: [...q.options],
      correctIndex: q.correctIndex,
      explanation: q.explanation || "",
    });
  };

  const handleSaveEdit = (tempId: string) => {
    if (!editForm) return;
    setParsedQuestions((prev) =>
      prev.map((q) => {
        if (q.tempId !== tempId) return q;
        const errors: string[] = [];
        if (!editForm.text.trim()) errors.push("Question statement cannot be empty.");
        if (editForm.options.length < 2) errors.push("Must have at least 2 options.");
        return {
          ...q,
          questionText: editForm.text.trim(),
          options: editForm.options.map((o) => o.trim()),
          correctIndex: editForm.correctIndex,
          explanation: editForm.explanation.trim() || undefined,
          isValid: errors.length === 0,
          errors,
        };
      })
    );
    setEditingQuestionId(null);
    setEditForm(null);
  };

  // Final Commit Routine
  const handleProceedToImport = async () => {
    setShowConfirmModal(false);
    setIsCommitting(true);
    setCommitError(null);
    setCommitProgress({
      currentChunk: 0,
      totalChunks: 1,
      committedCount: 0,
      totalCount: selectedTempIds.size,
      progressText: `0/${selectedTempIds.size} saved`,
    });

    try {
      const selectedList = parsedQuestions.filter((q) => selectedTempIds.has(q.tempId));
      if (selectedList.length === 0) {
        throw new Error("No questions selected to import.");
      }

      const effectiveChapterId = selectedChapterId || availableChapters[0]?.id || chapters[0]?.id;
      const activeChapter = chapters.find((c) => c.id === effectiveChapterId);
      const effectiveSubjectId = selectedSubjectId || activeChapter?.subjectId || subjects[0]?.id;
      const activeSubject = subjects.find((s) => s.id === effectiveSubjectId);
      const effectiveTopicId =
        selectedTopicId ||
        availableTopics[0]?.id ||
        activeChapter?.topics?.[0]?.id ||
        "";
      const activeTopic =
        availableTopics.find((t) => t.id === effectiveTopicId) ||
        activeChapter?.topics?.find((t) => t.id === effectiveTopicId);

      if (targetDestination === "question_bank" && (!effectiveSubjectId || !effectiveChapterId || !effectiveTopicId)) {
        throw new Error("Please select or create a Subject, Chapter, and Topic before importing to Question Bank.");
      }

      // Convert ParsedHtmlMCQs to standard Question entities
      const now = new Date().toISOString();
      const rawTargetQuestions = selectedList.map((q) => {
        const detection = detectQuestionExams(q);
        const resolvedMatch = resolveMatchTable(q);
        const resolvedTable = q.table
          ? {
              caption: q.table.caption,
              headers: q.table.headers || [],
              rows: q.table.rows || [],
            }
          : undefined;
        const partialQ: Partial<Question> = {
          subjectId: effectiveSubjectId || undefined,
          chapterId: effectiveChapterId || undefined,
          topicId: effectiveTopicId,
          ...(targetDestination === "question_bank" && selectedSubTopicId ? { subtopicId: selectedSubTopicId } : {}),
          text: detection.cleanText || q.questionText,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          questionType: (q.questionType as any) || (resolvedMatch ? "match_following" : "standard"),
          table: resolvedTable,
          tableData: resolvedTable,
          matchTable: resolvedMatch || undefined,
          matchData: resolvedMatch
            ? {
                listI: resolvedMatch.rows.map((r) => r.left),
                listII: resolvedMatch.rows.map((r) => r.right),
              }
            : undefined,
          examHistory: detection.examHistory,
          questionClassification: detection.questionClassification,
          isPYQ: detection.isPYQ,
          exam: detection.examHistory.length > 0 && detection.examHistory[0].examName ? detection.examHistory[0].examName.trim() : (q.exam && String(q.exam).trim() ? String(q.exam).trim() : undefined),
          year: detection.examHistory.length > 0 && detection.examHistory[0].year ? String(detection.examHistory[0].year).trim() : (q.year && String(q.year).trim() ? String(q.year).trim() : undefined),
          isUserAdded: true,
          importedAt: now,
          createdAt: now,
          updatedAt: now,
        };

        const docId = ensureStableUniqueDocId(partialQ, effectiveTopicId || "general");
        return {
          ...partialQ,
          id: docId,
          text: detection.cleanText || q.questionText,
          subject: activeSubject?.name,
          chapter: activeChapter?.title,
          topic: activeTopic?.title,
        } as Question;
      });
      const targetQuestions = deduplicateQuestions(rawTargetQuestions);

      const batchId = `html_import_${Date.now()}`;

      if (targetDestination === "live_test") {
        let targetTestTitle = "";
        if (selectedLiveTestId === "current_form") {
          targetTestTitle = "Currently Active Live Test (Editor)";
          if (onImportToLiveTest) {
            await onImportToLiveTest(targetQuestions, "current_form");
          } else {
            await onImportQuestions(targetQuestions, true);
          }
        } else if (liveTestMode === "new") {
          targetTestTitle = newLiveTestTitle.trim() || `Live Mock Test (${new Date().toLocaleDateString()})`;
          const newTest: LiveTest = {
            id: `live_test_${Date.now()}`,
            title: targetTestTitle,
            examCategory: newLiveTestCategory,
            status: "live",
            durationMinutes: Number(newLiveTestDuration) || 180,
            totalMarks: Number(newLiveTestTotalMarks) || 200,
            marksPerQuestion: 2,
            negativeMarking: 0.66,
            questionCount: targetQuestions.length,
            instructions: "Official Exam Pattern • Negative Marking: 1/3rd • Time Limit strictly enforced",
            questions: targetQuestions,
            createdAt: now,
            updatedAt: now,
          };
          await saveLiveTest(newTest);
          if (onImportToLiveTest) {
            await onImportToLiveTest(targetQuestions, newTest.id, targetTestTitle);
          }
          await onImportQuestions(targetQuestions, false);
        } else {
          // Existing Live Test
          const existingTest =
            liveTestsList.find((t) => t.id === selectedLiveTestId) ||
            loadLocalLiveTests().find((t) => t.id === selectedLiveTestId);
          if (!existingTest) {
            throw new Error("Please select an existing Live Test or choose to create a new one.");
          }
          targetTestTitle = existingTest.title;
          const merged = deduplicateQuestions([...(existingTest.questions || []), ...targetQuestions]);
          const updatedTest: LiveTest = {
            ...existingTest,
            questions: merged,
            questionCount: merged.length,
            updatedAt: now,
          };
          await saveLiveTest(updatedTest);
          if (onImportToLiveTest) {
            await onImportToLiveTest(targetQuestions, updatedTest.id, updatedTest.title);
          }
          await onImportQuestions(targetQuestions, false);
        }

        setCommitSuccessInfo({
          count: targetQuestions.length,
          batchId,
          destinationName: `Live Test: "${targetTestTitle}"`,
        });
      } else if (targetDestination === "pyq_paper") {
        let targetPaperTitle = "";
        if (selectedPaperId === "current_form") {
          targetPaperTitle = "Currently Active PYQ Paper (Editor)";
          if (onImportToPYQPaper) {
            await onImportToPYQPaper(targetQuestions, "current_form");
          } else {
            await onImportQuestions(targetQuestions, true);
          }
        } else if (pyqMode === "new") {
          targetPaperTitle = newPaperTitle.trim() || `Previous Year Paper (${newPaperYear})`;
          const chosenFolder = pyqFoldersList.find((f) => f.id === newPaperFolderId);
          const newPaper: PYQPaper = {
            id: `pyq_paper_${Date.now()}`,
            title: targetPaperTitle,
            hindiTitle: targetPaperTitle,
            description: `${targetPaperTitle} Official Previous Year Question Paper`,
            examBoard: newPaperBoard || chosenFolder?.examBoard || "RPSC",
            paperYear: newPaperYear,
            category: chosenFolder?.name || newPaperCategory,
            folderId: newPaperFolderId || undefined,
            durationMinutes: 180,
            totalMarks: 200,
            marksPerQuestion: 1.33,
            negativeMarking: 0.44,
            isPublished: true,
            questionCount: targetQuestions.length,
            questions: targetQuestions,
            createdAt: now,
            updatedAt: now,
          };
          await savePYQPaper(newPaper);
          if (onImportToPYQPaper) {
            await onImportToPYQPaper(targetQuestions, newPaper.id, targetPaperTitle);
          }
          await onImportQuestions(targetQuestions, false);
        } else {
          // Existing PYQ Paper
          const existingPaper =
            pyqPapersList.find((p) => p.id === selectedPaperId) ||
            loadLocalPYQPapers().find((p) => p.id === selectedPaperId);
          if (!existingPaper) {
            throw new Error("Please select an existing PYQ Paper or choose to create a new one.");
          }
          targetPaperTitle = existingPaper.title;
          const merged = deduplicateQuestions([...(existingPaper.questions || []), ...targetQuestions]);
          const updatedPaper: PYQPaper = {
            ...existingPaper,
            questions: merged,
            questionCount: merged.length,
            updatedAt: now,
          };
          await savePYQPaper(updatedPaper);
          if (onImportToPYQPaper) {
            await onImportToPYQPaper(targetQuestions, updatedPaper.id, updatedPaper.title);
          }
          await onImportQuestions(targetQuestions, false);
        }

        setCommitSuccessInfo({
          count: targetQuestions.length,
          batchId,
          destinationName: `PYQ Paper: "${targetPaperTitle}"`,
        });
      } else if (targetDestination === "coaching_series") {
        if (!selectedCoachingId || !selectedCoachingExamId) {
          throw new Error("Please select Exam Name and Test Series Name before importing.");
        }
        const examNow =
          coachingExamsList.find((e) => e.id === selectedCoachingExamId) || selectedCoachingExam;
        const seriesNow = selectedSeriesId
          ? coachingSeriesList.find((s) => s.id === selectedSeriesId) || selectedCoachingSeries
          : undefined;
        const containerLabel = seriesNow?.seriesName || examNow?.examName || "Test Series";
        let targetTestTitle = "";

        if (selectedCoachingTestId === "current_form") {
          targetTestTitle = "Current Premium Test (Editor)";
          if (onImportToCoachingSeries) {
            await onImportToCoachingSeries(targetQuestions, "current_form");
          } else {
            await onImportQuestions(targetQuestions, true);
          }
        } else if (
          coachingMode === "new" ||
          (!selectedCoachingTestId && coachingTestsForSeries.length === 0)
        ) {
          targetTestTitle = newCoachingTestTitle.trim() || `${containerLabel} Test (${new Date().toLocaleDateString()})`;
          const newTest: LiveTest = {
            id: `live_test_${Date.now()}`,
            title: targetTestTitle,
            hindiTitle: targetTestTitle,
            examCategory: newCoachingTestCategory,
            status: newCoachingTestStatus,
            durationMinutes: Number(newCoachingTestDuration) || 180,
            totalMarks: Number(newCoachingTestTotalMarks) || 200,
            marksPerQuestion: 2,
            negativeMarking: 0.66,
            questionCount: targetQuestions.length,
            questions: targetQuestions,
            coachingId: selectedCoachingId,
            examId: selectedCoachingExamId,
            seriesId: selectedSeriesId || undefined,
            instructions: "Official Exam Pattern • Negative Marking: 1/3rd • Time Limit strictly enforced",
            createdAt: now,
            updatedAt: now,
          };
          await saveLiveTest(newTest);
          if (seriesNow) {
            await updateCoachingTestSeries(seriesNow.id, {
              testIds: Array.from(new Set([...(seriesNow.testIds || []), newTest.id])),
            }).catch(() => {});
          } else if (examNow) {
            await updateCoachingExam(examNow.id, {
              directTestIds: Array.from(new Set([...(examNow.directTestIds || []), newTest.id])),
            }).catch(() => {});
          }
          if (onImportToCoachingSeries) {
            await onImportToCoachingSeries(targetQuestions, newTest.id, targetTestTitle);
          }
          await onImportQuestions(targetQuestions, false);
        } else {
          const existingTest =
            liveTestsList.find((t) => t.id === selectedCoachingTestId) ||
            loadLocalLiveTests().find((t) => t.id === selectedCoachingTestId);
          if (!existingTest) {
            throw new Error("Please select an existing test or choose to create a new one.");
          }
          targetTestTitle = existingTest.title;
          const merged = deduplicateQuestions([...(existingTest.questions || []), ...targetQuestions]);
          const updatedTest: LiveTest = {
            ...existingTest,
            questions: merged,
            questionCount: merged.length,
            coachingId: selectedCoachingId,
            examId: selectedCoachingExamId,
            seriesId: selectedSeriesId || undefined,
            updatedAt: now,
          };
          await saveLiveTest(updatedTest);
          if (seriesNow && !(seriesNow.testIds || []).includes(updatedTest.id)) {
            await updateCoachingTestSeries(seriesNow.id, {
              testIds: [...(seriesNow.testIds || []), updatedTest.id],
            }).catch(() => {});
          } else if (!seriesNow && examNow && !(examNow.directTestIds || []).includes(updatedTest.id)) {
            await updateCoachingExam(examNow.id, {
              directTestIds: [...(examNow.directTestIds || []), updatedTest.id],
            }).catch(() => {});
          }
          if (onImportToCoachingSeries) {
            await onImportToCoachingSeries(targetQuestions, updatedTest.id, updatedTest.title);
          }
          await onImportQuestions(targetQuestions, false);
        }

        setCommitSuccessInfo({
          count: targetQuestions.length,
          batchId,
          destinationName: `Premium Test Series "${containerLabel}" → "${targetTestTitle}"`,
        });
      } else {
        // Question Bank (Default)
        const result = await commitQuestions(
          targetQuestions,
          batchId,
          (prog) => {
            setCommitProgress(prog);
          },
          { requireCloudSync: false }
        );

        if (!result.success) {
          throw new Error(result.error || "Failed to commit questions to the database.");
        }

        saveLastMcqImportSelection({
          subjectId: selectedSubjectId,
          chapterId: selectedChapterId,
          topicId: selectedTopicId,
          subTopicId: selectedSubTopicId,
        });

        const syncedToCloud = Boolean(result.cloudSynced);
        const questionsForStore: Question[] = targetQuestions.map((q) => ({
          ...q,
          isUserAdded: syncedToCloud ? q.isUserAdded : true,
          syncStatus: syncedToCloud ? "synced" : "pending",
        }));

        // Update local store via App.tsx handler if new questions were committed
        if (result.committedCount > 0) {
          await onImportQuestions(questionsForStore, true, syncedToCloud);
        }

        const subjName = activeSubject?.name || "General";
        const chapName = activeChapter?.title || "General";
        const topName = activeTopic?.hindiTitle || activeTopic?.title || "";
        setCommitSuccessInfo({
          count: result.committedCount,
          batchId: result.batchId || batchId,
          cloudSynced: syncedToCloud,
          warningMessage: syncedToCloud
            ? undefined
            : (result.cloudError || result.message || "Saved locally only. Check admin sign-in / internet and tap Cloud Sync."),
          destinationName:
            result.committedCount === 0 && (result.skippedCount ?? 0) > 0
              ? `Question Bank (${subjName} > ${chapName}${topName ? ` > ${topName}` : ""}) — ${result.skippedCount} duplicate(s) skipped, 0 writes`
              : `Question Bank (${subjName} > ${chapName}${topName ? ` > ${topName}` : ""})`,
        });
      }

      triggerHaptic("success");
      playClickSound();
    } catch (err: any) {
      console.error("[HTML Import] Commit error:", err);
      setCommitError(err.message || "Failed to save questions. Please try again.");
    } finally {
      setIsCommitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col w-full h-full bg-[#F8FAFC] dark:bg-ink-900 overflow-hidden"
      role="region"
      aria-label="HTML Import MCQ"
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full h-full flex flex-col overflow-hidden"
      >
        {/* Full-Page Sticky Header */}
        <header className="shrink-0 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 pt-[env(safe-area-inset-top,0px)]">
          <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                disabled={isCommitting}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-ui cursor-pointer shrink-0 disabled:opacity-40"
                aria-label="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="w-10 h-10 rounded-xl bg-disha-purple text-white hidden sm:flex items-center justify-center shrink-0">
                <FileCode className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    HTML Import MCQ
                  </h1>
                  <span className="hidden xs:inline-flex text-xs font-bold px-2.5 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light shrink-0">
                    Web Parser
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
                  Upload or paste HTML test papers with automatic MCQ &amp; answer extraction
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isCommitting}
              className="w-11 h-11 text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 rounded-xl hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer flex items-center justify-center shrink-0 disabled:opacity-40"
              aria-label="Close HTML Import Page"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Success / Local Pending Screen */}
        {commitSuccessInfo ? (
          <div className="p-8 flex flex-col items-center justify-center text-center space-y-4 my-auto">
            {commitSuccessInfo.cloudSynced === false ? (
              <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-sm">
                <AlertTriangle className="w-9 h-9" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm">
                <CheckCircle2 className="w-9 h-9" />
              </div>
            )}
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {commitSuccessInfo.cloudSynced === false
                  ? "Saved Locally Only (Cloud Sync Pending)"
                  : "Import Completed Successfully!"}
              </h3>
              <p className="text-sm text-slate-500 max-w-md">
                {commitSuccessInfo.cloudSynced === false ? (
                  <>
                    Saved <span className="font-bold text-amber-600">{commitSuccessInfo.count} MCQs</span> locally in{" "}
                    {commitSuccessInfo.destinationName || "your Question Bank"}, but Supabase cloud sync did not complete.
                  </>
                ) : (
                  <>
                    Successfully saved <span className="font-bold text-emerald-600">{commitSuccessInfo.count} MCQs</span> directly to{" "}
                    {commitSuccessInfo.destinationName || "your Question Bank"}.
                  </>
                )}
              </p>
              {commitSuccessInfo.warningMessage && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl px-3 py-2 max-w-md mx-auto mt-2">
                  {commitSuccessInfo.warningMessage}
                </p>
              )}
              <p className="text-xs text-slate-400 font-mono pt-1">
                Batch ID: {commitSuccessInfo.batchId}
              </p>
            </div>

            <div className="pt-4 flex items-center gap-3">
              <button
                onClick={() => {
                  setCommitSuccessInfo(null);
                  setParsedQuestions([]);
                  setSummary(null);
                  setHtmlContent("");
                  setUploadedFileName(null);
                }}
                className="px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-ui cursor-pointer"
              >
                Import Another HTML File
              </button>
              <button
                onClick={onClose}
                className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-disha-purple dark:hover:bg-disha-purple-deep rounded-xl shadow-xs transition-ui cursor-pointer"
              >
                Done & Close
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-4">
              {/* Top Toolbar: Destination Switcher & Options */}
              <div className="p-4 sm:p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-orange-500" />
                    Upload Target Destination
                  </span>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Select where the extracted questions should be added
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isSampleLoaded ? "Sample Loaded ✓" : "Load Sample HTML Paper"}</span>
                </button>
              </div>

              {/* 4 Destination Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTargetDestination("question_bank")}
                  className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                    targetDestination === "question_bank"
                      ? "bg-white dark:bg-ink-800 text-orange-600 dark:text-orange-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span className="truncate">Question Bank</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetDestination("live_test")}
                  className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                    targetDestination === "live_test"
                      ? "bg-white dark:bg-ink-800 text-orange-600 dark:text-orange-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span className="truncate">Live Test</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetDestination("pyq_paper")}
                  className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                    targetDestination === "pyq_paper"
                      ? "bg-white dark:bg-ink-800 text-orange-600 dark:text-orange-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span className="truncate">PYQ Test / Paper</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetDestination("coaching_series")}
                  className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-ui cursor-pointer ${
                    targetDestination === "coaching_series"
                      ? "bg-white dark:bg-ink-800 text-orange-600 dark:text-orange-400 shadow-xs"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate sm:hidden">Premium Series</span>
                  <span className="hidden sm:inline truncate">Premium Test Series</span>
                </button>
              </div>

              {/* Destination 1: Question Bank Curriculum */}
              {targetDestination === "question_bank" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  {/* Subject */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Subject
                    </label>
                    <button
                      type="button"
                      onClick={() => openSelectionModal("subject")}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium hover:border-orange-400/50 transition-colors min-h-[38px]"
                    >
                      <span className="truncate">
                        {selectedSubject?.hindiName && selectedSubject?.hindiName !== selectedSubject?.name 
                          ? `${selectedSubject.hindiName} (${selectedSubject.name})` 
                          : (selectedSubject?.hindiName || selectedSubject?.name || "Select Subject")}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                    </button>
                  </div>

                  {/* Chapter */}
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Chapter
                    </label>
                    <button
                      type="button"
                      onClick={() => openSelectionModal("chapter")}
                      disabled={!selectedSubjectId && availableChapters.length === 0}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium hover:border-orange-400/50 transition-colors disabled:opacity-50 min-h-[38px]"
                    >
                      <span className="truncate">
                        {selectedChapter?.hindiTitle || selectedChapter?.title || "Select Chapter"}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                    </button>
                  </div>

                  {/* Topic */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                        Topic
                      </label>
                      {selectedChapterId && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddTopicInput((v) => !v);
                            setAddTopicError(null);
                          }}
                          className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{showAddTopicInput ? "Cancel" : "New Topic"}</span>
                        </button>
                      )}
                    </div>
                    {showAddTopicInput ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newTopicTitle}
                            onChange={(e) => setNewTopicTitle(e.target.value)}
                            placeholder="Enter new topic name..."
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 min-h-[38px]"
                          />
                          <button
                            type="button"
                            onClick={handleCreateTopic}
                            disabled={isSavingNewTopic}
                            className="px-3 py-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded-xl min-h-[38px] cursor-pointer"
                          >
                            {isSavingNewTopic ? "..." : "Add"}
                          </button>
                        </div>
                        {addTopicError && (
                          <p className="text-[11px] text-rose-600">{addTopicError}</p>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openSelectionModal("topic")}
                        disabled={!selectedChapterId && availableTopics.length === 0}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium hover:border-orange-400/50 transition-colors disabled:opacity-50 min-h-[38px]"
                      >
                        <span className="truncate">
                          {selectedTopic?.hindiTitle || selectedTopic?.title || (availableTopics.length === 0 && selectedChapterId ? "No Topic — Click + New Topic" : "Select Topic")}
                        </span>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-1" />
                      </button>
                    )}
                  </div>

                  {/* Sub-Topic Selector (Optional) */}
                  <div className="sm:col-span-3 pt-2 border-t border-slate-100 dark:border-ink-600/80">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                        Sub-Topic (Optional)
                      </label>
                      {selectedTopicId && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddSubTopicInput((v) => !v);
                            setAddSubTopicError(null);
                          }}
                          className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>{showAddSubTopicInput ? "Cancel" : "New Sub-Topic"}</span>
                        </button>
                      )}
                    </div>
                    {showAddSubTopicInput ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newSubTopicTitle}
                            onChange={(e) => setNewSubTopicTitle(e.target.value)}
                            placeholder="Enter new Sub-Topic name..."
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 min-h-[38px]"
                          />
                          <button
                            type="button"
                            onClick={handleCreateSubTopic}
                            disabled={isSavingNewSubTopic}
                            className="px-3 py-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-50 rounded-xl min-h-[38px] cursor-pointer"
                          >
                            {isSavingNewSubTopic ? "..." : "Add"}
                          </button>
                        </div>
                        {addSubTopicError && (
                          <p className="text-[11px] text-rose-600">{addSubTopicError}</p>
                        )}
                      </div>
                    ) : (
                      <select
                        value={selectedSubTopicId}
                        disabled={!selectedTopicId}
                        onChange={(e) => setSelectedSubTopicId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:opacity-50 min-h-[38px] cursor-pointer"
                      >
                        <option value="">None (General Topic MCQs)</option>
                        {availableSubTopics.map((st) => (
                          <option key={st.id} value={st.id}>
                            {getSubTopicDisplayName(st)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              {/* Destination 2: Live Test */}
              {targetDestination === "live_test" && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="liveTestMode"
                        checked={liveTestMode === "existing"}
                        onChange={() => setLiveTestMode("existing")}
                        className="text-orange-600 focus:ring-orange-500 cursor-pointer"
                      />
                      <span>Add to Existing Live Test</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="liveTestMode"
                        checked={liveTestMode === "new"}
                        onChange={() => setLiveTestMode("new")}
                        className="text-orange-600 focus:ring-orange-500 cursor-pointer"
                      />
                      <span>Create New Live Test</span>
                    </label>
                  </div>

                  {liveTestMode === "existing" ? (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Select Target Live Test
                      </label>
                      <select
                        value={selectedLiveTestId}
                        onChange={(e) => setSelectedLiveTestId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                      >
                        {initialLiveTestId === "current_form" && (
                          <option value="current_form">
                            ⚡ Current Live Test (Being edited in form)
                          </option>
                        )}
                        <option value="">-- Choose a Live Test ({liveTestsList.length} available) --</option>
                        {liveTestsList.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title} ({t.examCategory || "Live"} • {t.questions?.length || 0} Questions)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          New Live Test Title *
                        </label>
                        <input
                          type="text"
                          value={newLiveTestTitle}
                          onChange={(e) => setNewLiveTestTitle(e.target.value)}
                          placeholder="e.g. RAS Pre 2026 — Special Mock Test 02"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Exam Category
                        </label>
                        <select
                          value={newLiveTestCategory}
                          onChange={(e) => setNewLiveTestCategory(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Destination 3: PYQ Paper */}
              {targetDestination === "pyq_paper" && (
                <div className="space-y-3 pt-1">
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="pyqMode"
                        checked={pyqMode === "existing"}
                        onChange={() => setPyqMode("existing")}
                        className="text-orange-600 focus:ring-orange-500 cursor-pointer"
                      />
                      <span>Add to Existing PYQ Paper</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                      <input
                        type="radio"
                        name="pyqMode"
                        checked={pyqMode === "new"}
                        onChange={() => setPyqMode("new")}
                        className="text-orange-600 focus:ring-orange-500 cursor-pointer"
                      />
                      <span>Create New PYQ Paper</span>
                    </label>
                  </div>

                  {pyqMode === "existing" ? (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Select Target PYQ Paper
                      </label>
                      <select
                        value={selectedPaperId}
                        onChange={(e) => setSelectedPaperId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                      >
                        {initialPaperId === "current_form" && (
                          <option value="current_form">
                            ⚡ Current PYQ Paper (Being edited in form)
                          </option>
                        )}
                        <option value="">-- Choose a PYQ Paper ({pyqPapersList.length} available) --</option>
                        {pyqPapersList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title} ({p.examBoard || "RPSC"} • {p.paperYear || "2024"} • {p.questions?.length || 0} Questions)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          New PYQ Paper Title *
                        </label>
                        <input
                          type="text"
                          value={newPaperTitle}
                          onChange={(e) => setNewPaperTitle(e.target.value)}
                          placeholder="e.g. RPSC RAS Pre 2023 Official Paper"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Exam Board
                        </label>
                        <input
                          type="text"
                          value={newPaperBoard}
                          onChange={(e) => setNewPaperBoard(e.target.value)}
                          placeholder="RPSC"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Year
                        </label>
                        <input
                          type="text"
                          value={newPaperYear}
                          onChange={(e) => setNewPaperYear(e.target.value)}
                          placeholder="2024"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Exam Folder (PYQ Vault)
                        </label>
                        <select
                          value={newPaperFolderId}
                          onChange={(e) => setNewPaperFolderId(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        >
                          <option value="">Auto (from Category)</option>
                          {pyqFoldersList.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}{f.examBoard ? ` (${f.examBoard})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Destination 4: Premium Test Series */}
              {targetDestination === "coaching_series" && (
                <div className="space-y-3 pt-1">
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Questions will be added directly to a test inside the selected test series, or inside an optional Test Name Series sub-folder.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Exam Name
                      </label>
                      <select
                        aria-label="Premium exam name"
                        value={selectedCoachingId}
                        onChange={(e) => {
                          setSelectedCoachingId(e.target.value);
                          setSelectedCoachingExamId("");
                          setSelectedSeriesId("");
                          setSelectedCoachingTestId("");
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                      >
                        <option value="">-- Select Exam ({coachingsList.length} available) --</option>
                        {coachingsList.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Test Series Name
                      </label>
                      <select
                        aria-label="Premium test series name"
                        value={selectedCoachingExamId}
                        disabled={!selectedCoachingId}
                        onChange={(e) => {
                          setSelectedCoachingExamId(e.target.value);
                          setSelectedSeriesId("");
                          setSelectedCoachingTestId("");
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer disabled:opacity-50"
                      >
                        <option value="">-- Select Test Series --</option>
                        {coachingExamsForSelected.map((e) => (
                          <option key={e.id} value={e.id}>{e.examName}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Test Name Series (optional)
                      </label>
                      <select
                        aria-label="Test name series"
                        value={selectedSeriesId}
                        disabled={!selectedCoachingExamId}
                        onChange={(e) => {
                          setSelectedSeriesId(e.target.value);
                          setSelectedCoachingTestId("");
                        }}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer disabled:opacity-50"
                      >
                        <option value="">-- None (Direct in Test Series) --</option>
                        {coachingSeriesForSelected.map((s) => (
                          <option key={s.id} value={s.id}>{s.seriesName}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                      <label
                        className={`flex items-center gap-1.5 ${
                          coachingTestsForSeries.length === 0 && initialCoachingTestId !== "current_form"
                            ? "opacity-50 cursor-not-allowed text-slate-400 dark:text-slate-500"
                            : "cursor-pointer text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="coachingMode"
                          checked={coachingMode === "existing"}
                          disabled={
                            coachingTestsForSeries.length === 0 && initialCoachingTestId !== "current_form"
                          }
                          onChange={() => setCoachingMode("existing")}
                          className="text-orange-600 focus:ring-orange-500 cursor-pointer disabled:cursor-not-allowed"
                        />
                        <span>Add to Existing Test ({coachingTestsForSeries.length})</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                        <input
                          type="radio"
                          name="coachingMode"
                          checked={coachingMode === "new"}
                          onChange={() => setCoachingMode("new")}
                          className="text-orange-600 focus:ring-orange-500 cursor-pointer"
                        />
                        <span>Create New Test</span>
                      </label>
                    </div>
                    {selectedCoachingExamId &&
                      coachingTestsForSeries.length === 0 &&
                      initialCoachingTestId !== "current_form" && (
                        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          {coachingSeriesForSelected.length > 0 && !selectedSeriesId
                            ? "No direct tests here yet — creating a new direct test, or choose a Test Name Series above."
                            : "No existing tests in this series yet — a new test will be created automatically."}
                        </p>
                      )}
                  </div>

                  {coachingMode === "existing" ? (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                        {selectedSeriesId ? "Select Test in Sub-Series" : "Select Direct Test in Series"}
                      </label>
                      <select
                        aria-label="Premium series test"
                        value={selectedCoachingTestId}
                        onChange={(e) => setSelectedCoachingTestId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                      >
                        {initialCoachingTestId === "current_form" && (
                          <option value="current_form">
                            ⚡ Current Premium Test (Being edited in form)
                          </option>
                        )}
                        <option value="">-- Choose a Test ({coachingTestsForSeries.length} available) --</option>
                        {coachingTestsForSeries.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title} ({t.questionCount || t.questions?.length || 0} Questions)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          New Test Title (optional)
                        </label>
                        <input
                          type="text"
                          value={newCoachingTestTitle}
                          onChange={(e) => setNewCoachingTestTitle(e.target.value)}
                          placeholder={
                            selectedCoachingSeries?.seriesName ||
                            selectedCoachingExam?.examName ||
                            "e.g. RAS Pre 2026 — Mock Test 02"
                          }
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Exam Category
                        </label>
                        <select
                          value={newCoachingTestCategory}
                          onChange={(e) => setNewCoachingTestCategory(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        >
                          {categories.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Duration (mins)
                        </label>
                        <input
                          type="number"
                          value={newCoachingTestDuration}
                          onChange={(e) => setNewCoachingTestDuration(Number(e.target.value))}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                          Visibility Status
                        </label>
                        <select
                          aria-label="New test visibility status"
                          value={newCoachingTestStatus}
                          onChange={(e) => setNewCoachingTestStatus(e.target.value === "draft" ? "draft" : "live")}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        >
                          <option value="live">Live (Visible to students immediately)</option>
                          <option value="draft">Draft (Hidden — Admin only)</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Input Method Selector & Container */}
            <div className="p-4 space-y-4">
              
              {/* Segmented Tab Control */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl max-w-sm">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab("file");
                  }}
                  className={`flex-1 py-1.5 px-3 text-xs font-bold rounded-lg transition-ui flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === "file"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload .html File</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab("paste");
                  }}
                  className={`flex-1 py-1.5 px-3 text-xs font-bold rounded-lg transition-ui flex items-center justify-center gap-1.5 cursor-pointer ${
                    activeTab === "paste"
                      ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Paste HTML Source</span>
                </button>
              </div>

              {/* Mode A: File Upload */}
              {activeTab === "file" && (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`p-6 sm:p-8 border-2 border-dashed rounded-[20px] flex flex-col items-center justify-center text-center transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
                    isDragging
                      ? "border-orange-500 bg-orange-50/50 dark:bg-orange-950/20"
                      : "border-slate-200 dark:border-ink-600 hover:border-orange-400 dark:hover:border-orange-600 bg-slate-50/40 dark:bg-ink-800/20"
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".html,.htm,text/html"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleFileChange(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />

                  <div className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center mb-3">
                    <Upload className="w-6 h-6" />
                  </div>

                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {uploadedFileName ? uploadedFileName : "Click or drag & drop HTML file here"}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm">
                    Supports <span className="font-semibold text-slate-700 dark:text-slate-300">.html</span> and <span className="font-semibold text-slate-700 dark:text-slate-300">.htm</span> files. Scripts and unwanted styling are automatically stripped safely.
                  </p>

                  {uploadedFileSize && (
                    <span className="text-[11px] font-mono font-medium text-slate-400 mt-2 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                      {(uploadedFileSize / 1024).toFixed(1)} KB
                    </span>
                  )}
                </div>
              )}

              {/* Mode B: Paste HTML Source */}
              {activeTab === "paste" && (
                <div className="space-y-2">
                  <div className="relative">
                    <textarea
                      value={htmlContent}
                      onChange={(e) => setHtmlContent(e.target.value)}
                      placeholder="Paste your HTML code here (e.g. <div><h3>1. Question...</h3><ul><li>Option A</li>...</ul></div>)..."
                      rows={6}
                      className="w-full p-3 font-mono text-xs bg-slate-50 dark:bg-ink-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                    {htmlContent && (
                      <button
                        onClick={() => {
                          setHtmlContent("");
                          setParsedQuestions([]);
                          setSummary(null);
                        }}
                        className="absolute top-2 right-2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-white/80 dark:bg-slate-800/80 rounded-md cursor-pointer"
                        title="Clear"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      {htmlContent.length} characters
                    </span>

                    <button
                      type="button"
                      disabled={isParsing || !htmlContent.trim()}
                      onClick={() => handleRunParse(htmlContent)}
                      className="min-h-[44px] px-4 py-2 text-xs font-black text-white bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 rounded-xl flex items-center gap-1.5 transition-ui cursor-pointer"
                    >
                      {isParsing ? <InlineSpinner size="xs" /> : <FileCode className="w-3.5 h-3.5" />}
                      <span>{isParsing ? "Analyzing HTML..." : "Parse HTML Questions"}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Error Banners */}
              {parseError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-bold">Parsing Notice:</span> {parseError}
                  </div>
                </div>
              )}
              {commitError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span className="font-bold">Import Error:</span> {commitError}
                  </div>
                </div>
              )}
            </div>

            {/* Parsed Preview Section */}
            {parsedQuestions.length > 0 && summary && (
              <div className="p-4 space-y-4">
                
                {/* Statistics Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-3 bg-slate-50 dark:bg-ink-800/40 border border-slate-200 dark:border-ink-600 rounded-xl">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Detected</span>
                    <span className="text-xl font-black text-slate-800 dark:text-white">{summary.totalDetected}</span>
                  </div>

                  <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-xl">
                    <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block">Valid Ready</span>
                    <span className="text-xl font-black text-emerald-700 dark:text-emerald-400">{summary.validCount}</span>
                  </div>

                  <div className="p-3 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl">
                    <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 block">Duplicates</span>
                    <span className="text-xl font-black text-amber-700 dark:text-amber-400">{summary.duplicateCount}</span>
                  </div>

                  <div className="p-3 bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 rounded-xl">
                    <span className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 block">Invalid / Missing</span>
                    <span className="text-xl font-black text-rose-700 dark:text-rose-400">{summary.invalidCount}</span>
                  </div>
                </div>

                {/* Filtering & Bulk Selection Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  
                  {/* Status Filter Tabs */}
                  <div className="flex items-center gap-1 text-xs">
                    {(
                      [
                        { id: "all", label: `All (${parsedQuestions.length})` },
                        { id: "valid", label: `Valid (${summary.validCount})` },
                        { id: "duplicate", label: `Duplicates (${summary.duplicateCount})` },
                        { id: "error", label: `Invalid (${summary.invalidCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterMode(tab.id)}
                        className={`px-2.5 py-1 rounded-lg font-bold transition-ui cursor-pointer text-xs ${
                          filterMode === tab.id
                            ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                            : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Bulk Select Buttons */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={handleSelectValidOnly}
                      className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Select Valid Only
                    </button>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={handleDeselectAll}
                      className="text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Deselect
                    </button>
                  </div>
                </div>

                {/* Search in preview */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Search within parsed questions..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                {/* Questions Preview List */}
                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {displayQuestions.map((q) => {
                    const isSelected = selectedTempIds.has(q.tempId);
                    const isEditing = editingQuestionId === q.tempId;

                    return (
                      <div
                        key={q.tempId}
                        className={`p-3.5 rounded-xl border transition-ui ${
                          isSelected
                            ? "bg-white dark:bg-slate-800/80 border-orange-500/50 shadow-xs ring-1 ring-orange-500/20"
                            : "bg-slate-50/60 dark:bg-ink-800/30 border-slate-200 dark:border-ink-600"
                        }`}
                      >
                        {isEditing && editForm ? (
                          /* Inline Edit View */
                          <div className="space-y-3">
                            <div>
                              <label className="text-[11px] font-bold text-slate-500 block mb-1">
                                Question Text
                              </label>
                              <textarea
                                value={editForm.text}
                                onChange={(e) => setEditForm({ ...editForm, text: e.target.value })}
                                rows={2}
                                className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-[11px] font-bold text-slate-500 block">
                                Options & Correct Answer
                              </label>
                              {editForm.options.map((opt, oIdx) => (
                                <div key={oIdx} className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name={`edit_correct_${q.tempId}`}
                                    checked={editForm.correctIndex === oIdx}
                                    onChange={() => setEditForm({ ...editForm, correctIndex: oIdx })}
                                    className="text-orange-600 focus:ring-orange-500"
                                  />
                                  <span className="text-xs font-bold text-slate-400 w-4">
                                    {String.fromCharCode(65 + oIdx)}
                                  </span>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const next = [...editForm.options];
                                      next[oIdx] = e.target.value;
                                      setEditForm({ ...editForm, options: next });
                                    }}
                                    className="flex-1 p-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                                  />
                                </div>
                              ))}
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-slate-500 block mb-1">
                                Explanation
                              </label>
                              <textarea
                                value={editForm.explanation}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, explanation: e.target.value })
                                }
                                rows={2}
                                className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingQuestionId(null);
                                  setEditForm(null);
                                }}
                                className="px-3 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(q.tempId)}
                                className="px-3 py-1 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
                              >
                                Save Changes
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* Standard Preview Card */
                          <div>
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => toggleSelectQuestion(q.tempId)}
                                className="mt-0.5 text-slate-400 hover:text-orange-600 cursor-pointer"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-orange-600" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>

                              <div className="flex-1 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-slate-400">
                                      #{q.questionNumber}
                                    </span>
                                    {q.isDuplicate && (
                                      <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 rounded">
                                        Duplicate
                                      </span>
                                    )}
                                    {!q.isValid && (
                                      <span className="text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-100 dark:bg-rose-950/60 px-1.5 py-0.5 rounded">
                                        Invalid
                                      </span>
                                    )}
                                    <span className="text-[10px] font-medium text-slate-400 uppercase">
                                      {q.questionType}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => handleStartEdit(q)}
                                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
                                    title="Edit Question"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                                  {q.questionText}
                                </p>
                                {(() => {
                                  const mt = resolveMatchTable(q);
                                  const showTable = q.table && !isTableSameAsMatchTable(q.table, mt);
                                  const truncated = isTruncatedMatchQuestion({ text: q.questionText, table: q.table, matchTable: q.matchTable });
                                  return (
                                    <>
                                      {truncated && (
                                        <div className="mt-1.5 p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1.5">
                                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                          <span>सूची-I / सूची-II तालिका गायब या अधूरी है — कृपया जांचें।</span>
                                        </div>
                                      )}
                                      {mt && (
                                        <MatchFollowingBlock leftTitle={mt.leftTitle} rightTitle={mt.rightTitle} rows={mt.rows} />
                                      )}
                                      {showTable && <QuestionTable table={q.table as any} />}
                                    </>
                                  );
                                })()}

                                {/* Options grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                  {q.options.map((opt, oIdx) => {
                                    const isCorrect = q.correctIndex === oIdx;
                                    return (
                                      <div
                                        key={oIdx}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 ${
                                          isCorrect
                                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800/60"
                                            : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60"
                                        }`}
                                      >
                                        <span className="w-4 text-[10px] font-bold shrink-0">
                                          ({String.fromCharCode(65 + oIdx)})
                                        </span>
                                        <span className="truncate">{opt}</span>
                                        {isCorrect && (
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 ml-auto" />
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Explanation */}
                                {q.explanation && (
                                  <div className="text-[11px] text-slate-500 bg-slate-100/70 dark:bg-slate-800/50 p-2 rounded-lg">
                                    <span className="font-bold text-slate-700 dark:text-slate-300">
                                      Explanation:
                                    </span>{" "}
                                    {q.explanation}
                                  </div>
                                )}

                                {/* Errors & Warnings list */}
                                {q.errors.length > 0 && (
                                  <div className="text-[11px] text-rose-600 space-y-0.5">
                                    {q.errors.map((err, eIdx) => (
                                      <div key={eIdx}>• {err}</div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            </div>
          </div>
        )}

        {/* Sticky Full-Page Footer with Selection Summary & Commit Action */}
        {!commitSuccessInfo && (
          <div className="shrink-0 px-3 sm:px-6 py-3.5 pb-[calc(14px+env(safe-area-inset-bottom,0px))] border-t border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-900">
            <div className="max-w-5xl mx-auto w-full space-y-2.5">
            {commitError && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl flex items-start gap-2 text-rose-700 dark:text-rose-300 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-bold">Save Failed:</span> {commitError}
                </div>
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              <span className="font-bold text-slate-900 dark:text-white">
                {selectedTempIds.size}
              </span>{" "}
              of {parsedQuestions.length} questions selected for import.
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isCommitting}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-800 rounded-xl transition-ui cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={selectedTempIds.size === 0 || isCommitting}
                onClick={() => {
                  if (targetDestination === "coaching_series") {
                    if (!selectedCoachingId || !selectedCoachingExamId) {
                      setCommitError("Please select Exam Name and Test Series Name before importing.");
                      return;
                    }
                    if (
                      coachingMode === "existing" &&
                      selectedCoachingTestId !== "current_form" &&
                      coachingTestsForSeries.length > 0 &&
                      !selectedCoachingTestId
                    ) {
                      setCommitError("Please select an existing test or switch to Create New Test.");
                      return;
                    }
                  }
                  setCommitError(null);
                  setShowConfirmModal(true);
                }}
                className="min-h-[44px] px-5 py-2 text-xs font-black text-white bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 rounded-xl flex items-center gap-2 transition-ui cursor-pointer"
              >
                {isCommitting ? (
                  <>
                    <InlineSpinner size="xs" />
                    <span>Saving to database...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Import {selectedTempIds.size} Question{selectedTempIds.size === 1 ? "" : "s"}</span>
                  </>
                )}
              </button>
            </div>
            </div>
            </div>
          </div>
        )}

        {/* Explicit Confirmation Dialog */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-slate-700 p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                <FileCode className="w-6 h-6" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Confirm HTML MCQ Import
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  You are about to import <span className="font-bold text-orange-600">{selectedTempIds.size} questions</span>.
                </p>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl text-xs space-y-1 text-slate-600 dark:text-slate-300 mt-2">
                  {targetDestination === "live_test" ? (
                    <>
                      <div>
                        <strong>Target:</strong> Live Test & Mocks
                      </div>
                      <div>
                        <strong>Test:</strong>{" "}
                        {selectedLiveTestId === "current_form"
                          ? "Currently Active Live Test (Editor)"
                          : liveTestMode === "new"
                          ? newLiveTestTitle || "New Live Test"
                          : liveTestsList.find((t) => t.id === selectedLiveTestId)?.title || "Selected Live Test"}
                      </div>
                    </>
                  ) : targetDestination === "pyq_paper" ? (
                    <>
                      <div>
                        <strong>Target:</strong> PYQ Vault Paper
                      </div>
                      <div>
                        <strong>Paper:</strong>{" "}
                        {selectedPaperId === "current_form"
                          ? "Currently Active PYQ Paper (Editor)"
                          : pyqMode === "new"
                          ? newPaperTitle || "New PYQ Paper"
                          : pyqPapersList.find((p) => p.id === selectedPaperId)?.title || "Selected PYQ Paper"}
                      </div>
                    </>
                  ) : targetDestination === "coaching_series" ? (
                    <>
                      <div>
                        <strong>Target:</strong> Premium Test Series
                      </div>
                      <div>
                        <strong>Series:</strong>{" "}
                        {selectedCoachingExam?.examName || "Selected Test Series"}
                        {selectedCoachingSeries?.seriesName ? ` › ${selectedCoachingSeries.seriesName}` : " (Direct)"}
                      </div>
                      <div>
                        <strong>Test:</strong>{" "}
                        {selectedCoachingTestId === "current_form"
                          ? "Currently Active Premium Test (Editor)"
                          : coachingMode === "new" ||
                              (!selectedCoachingTestId && coachingTestsForSeries.length === 0)
                            ? newCoachingTestTitle.trim() ||
                              `${selectedCoachingSeries?.seriesName || selectedCoachingExam?.examName || "Test Series"} Test (${new Date().toLocaleDateString()})`
                            : coachingTestsForSeries.find((t) => t.id === selectedCoachingTestId)?.title ||
                              "Selected Test"}
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <strong>Target:</strong> Question Bank
                      </div>
                      <div>
                        <strong>Subject:</strong> {subjects.find((s) => s.id === selectedSubjectId)?.name || "General"}
                      </div>
                      <div>
                        <strong>Chapter:</strong> {chapters.find((c) => c.id === selectedChapterId)?.title || "General"}
                      </div>
                      <div>
                        <strong>Topic:</strong> {availableTopics.find((t) => t.id === selectedTopicId)?.title || "General"}
                      </div>
                      {selectedSubTopic && (
                        <div>
                          <strong>Sub-Topic:</strong> {getSubTopicDisplayName(selectedSubTopic)}
                        </div>
                      )}
                    </>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 pt-1">
                  Existing questions will never be overwritten. Immutable document IDs will be generated securely.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleProceedToImport}
                  className="px-5 py-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl shadow-xs"
                >
                  Yes, Import Now
                </button>
              </div>
            </div>
          </div>
        )}

      </motion.div>
      <SyllabusSelectionModal
        isOpen={isSyllabusSheetOpen}
        onClose={() => setIsSyllabusSheetOpen(false)}
        type={selectingField}
        subjects={subjects}
        chapters={chaptersWithLocalTopics}
        selectedSubjectId={selectedSubjectId}
        selectedChapterId={selectedChapterId}
        selectedTopicId={selectedTopicId}
        onSelect={(id) => {
          if (selectingField === "subject") handleSubjectChange(id);
          else if (selectingField === "chapter") handleChapterChange(id);
          else if (selectingField === "topic") {
            setSelectedTopicId(id);
            const chosenTopic = availableTopics.find((t) => t.id === id);
            setSelectedSubTopicId(resolveLatestSubTopicIdForTopic(chosenTopic));
          }
        }}
      />
    </div>
  );
};

export default HTMLImportMCQModal;
