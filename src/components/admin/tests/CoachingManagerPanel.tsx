import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Folder,
  FolderOpen,
  Layers,
  Plus,
  Edit2,
  Trash2,
  Link2,
  Unlink,
  RefreshCw,
  FlaskConical,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Check,
  ArrowRightLeft,
  FileText,
} from "lucide-react";
import { Coaching, CoachingExam, CoachingTestSeries, LiveTest } from "../../../types";
import * as hierarchyStorage from "../../../utils/coachingHierarchyStorage";
import { saveLiveTest } from "../../../utils/liveTestStorage";
import { triggerAdminToast } from "../../../utils/adminToast";
import { ConfirmDialog } from "../ConfirmDialog";
import {
  moveItemById,
  sortTestsBySeriesOrder,
  testBelongsDirectlyToExamSeries,
  testBelongsToSeries,
} from "./testManagementUtils";

export interface PremiumTestTarget {
  coachingId: string;
  examId: string;
  seriesId?: string;
}

interface CoachingManagerPanelProps {
  liveTests: LiveTest[];
  canManage: boolean;
  onTestsChanged?: () => void;
  onCreateTestInSeries: (target: PremiumTestTarget) => void;
}

type PendingDelete =
  | { kind: "coaching"; id: string; label: string }
  | { kind: "exam"; id: string; label: string }
  | { kind: "series"; id: string; label: string }
  | null;

type ModalState =
  | { kind: "coaching"; id: string | null; name: string; description: string; isActive: boolean }
  | {
      kind: "exam";
      id: string | null;
      coachingId: string;
      examName: string;
      description: string;
      badge: string;
      isActive: boolean;
    }
  | {
      kind: "series";
      id: string | null;
      coachingId: string;
      examId: string;
      seriesName: string;
      description: string;
      badge: string;
      isActive: boolean;
    }
  | null;

type MovingTestState = {
  testId: string;
  /** Encoded as "exam:<examId>" (direct under Test Series Name) or "series:<seriesId>" (inside optional Test Name Series). */
  targetKey: string;
} | null;

const inputCls =
  "w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple";
const labelCls = "text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5";
const iconBtnCls =
  "h-8 w-8 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-disha-purple/50 hover:text-disha-purple disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-ui";

/**
 * Admin manager for Premium Test Series:
 *   Level 1 (coaching) -> Exam Name
 *   Level 2 (exam)     -> Test Series Name (can hold direct tests AND/OR optional groups)
 *   Level 3 (series)   -> Optional Test Name Series sub-folder
 *   Level 4            -> Tests inside the optional Test Name Series
 */
export const CoachingManagerPanel: React.FC<CoachingManagerPanelProps> = ({
  liveTests,
  canManage,
  onTestsChanged,
  onCreateTestInSeries,
}) => {
  const [coachings, setCoachings] = useState<Coaching[]>([]);
  const [exams, setExams] = useState<CoachingExam[]>([]);
  const [seriesList, setSeriesList] = useState<CoachingTestSeries[]>([]);
  const [loading, setLoading] = useState(true);

  // 4-Level Navigation: L1 Exam Name -> L2 Test Series Name -> (L3 optional Test Name Series) -> L4 Tests
  const [selectedCoachingId, setSelectedCoachingId] = useState<string | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);

  // Modals & Actions
  const [modal, setModal] = useState<ModalState>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);

  // Link / Move Test (used on both Level 3 direct tests and Level 4 grouped tests)
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [linkTestId, setLinkTestId] = useState("");
  const [movingTest, setMovingTest] = useState<MovingTestState>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [c, e, s] = await Promise.all([
        hierarchyStorage.fetchCoachings(),
        hierarchyStorage.fetchCoachingExams(),
        hierarchyStorage.fetchCoachingTestSeries(),
      ]);
      setCoachings([...c].sort((a, b) => (a.order || 0) - (b.order || 0)));
      setExams([...e].sort((a, b) => (a.order || 0) - (b.order || 0)));
      setSeriesList([...s].sort((a, b) => (a.order || 0) - (b.order || 0)));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Derived sorted collections
  const orderedCoachings = useMemo(
    () => [...coachings].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [coachings]
  );

  const activeCoaching = useMemo(
    () => orderedCoachings.find((c) => c.id === selectedCoachingId) || null,
    [orderedCoachings, selectedCoachingId]
  );

  const orderedExams = useMemo(() => {
    if (!selectedCoachingId) return [];
    return exams
      .filter((e) => e.coachingId === selectedCoachingId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [exams, selectedCoachingId]);

  const activeExam = useMemo(
    () => orderedExams.find((e) => e.id === selectedExamId) || null,
    [orderedExams, selectedExamId]
  );

  const orderedSeries = useMemo(() => {
    if (!selectedCoachingId || !selectedExamId) return [];
    return seriesList
      .filter((s) => s.coachingId === selectedCoachingId && s.examId === selectedExamId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [seriesList, selectedCoachingId, selectedExamId]);

  const activeSeries = useMemo(
    () => orderedSeries.find((s) => s.id === selectedSeriesId) || null,
    [orderedSeries, selectedSeriesId]
  );

  const linkedTestsForSeries = useCallback(
    (series: CoachingTestSeries): LiveTest[] => {
      const matched = liveTests.filter((t) =>
        testBelongsToSeries(t, series.id, series.testIds || [])
      );
      return sortTestsBySeriesOrder(matched, series.testIds || []);
    },
    [liveTests]
  );

  const childSeriesTestIdsForExam = useCallback(
    (examId: string): Set<string> => {
      const ids = new Set<string>();
      for (const s of seriesList) {
        if (s.examId !== examId) continue;
        for (const id of s.testIds || []) ids.add(id);
      }
      return ids;
    },
    [seriesList]
  );

  const directTestsForExam = useCallback(
    (exam: CoachingExam): LiveTest[] => {
      const childIds = childSeriesTestIdsForExam(exam.id);
      const matched = liveTests.filter((t) =>
        testBelongsDirectlyToExamSeries(t, exam.id, exam.directTestIds || [], childIds)
      );
      return sortTestsBySeriesOrder(matched, exam.directTestIds || []);
    },
    [liveTests, childSeriesTestIdsForExam]
  );

  const totalTestsForExam = useCallback(
    (exam: CoachingExam): number => {
      const ids = new Set<string>();
      for (const t of directTestsForExam(exam)) ids.add(t.id);
      for (const s of seriesList) {
        if (s.examId !== exam.id) continue;
        for (const t of linkedTestsForSeries(s)) ids.add(t.id);
      }
      return ids.size;
    },
    [directTestsForExam, seriesList, linkedTestsForSeries]
  );

  const currentLevel: 1 | 2 | 3 | 4 = activeSeries
    ? 4
    : activeExam
      ? 3
      : activeCoaching
        ? 2
        : 1;

  const activeSeriesTests = useMemo(() => {
    if (!activeSeries) return [];
    return linkedTestsForSeries(activeSeries);
  }, [activeSeries, linkedTestsForSeries]);

  const activeExamDirectTests = useMemo(() => {
    if (!activeExam) return [];
    return directTestsForExam(activeExam);
  }, [activeExam, directTestsForExam]);

  // Navigation handlers
  const goLevel1 = () => {
    setSelectedCoachingId(null);
    setSelectedExamId(null);
    setSelectedSeriesId(null);
    setShowLinkPicker(false);
    setMovingTest(null);
    setLinkTestId("");
  };

  const goLevel2 = (coachingId: string) => {
    setSelectedCoachingId(coachingId);
    setSelectedExamId(null);
    setSelectedSeriesId(null);
    setShowLinkPicker(false);
    setMovingTest(null);
    setLinkTestId("");
  };

  const goLevel3 = (coachingId: string, examId: string) => {
    setSelectedCoachingId(coachingId);
    setSelectedExamId(examId);
    setSelectedSeriesId(null);
    setShowLinkPicker(false);
    setMovingTest(null);
    setLinkTestId("");
  };

  const goLevel4 = (coachingId: string, examId: string, seriesId: string) => {
    setSelectedCoachingId(coachingId);
    setSelectedExamId(examId);
    setSelectedSeriesId(seriesId);
    setShowLinkPicker(false);
    setMovingTest(null);
    setLinkTestId("");
  };

  const handleBack = () => {
    if (currentLevel === 4 && activeCoaching && activeExam) goLevel3(activeCoaching.id, activeExam.id);
    else if (currentLevel === 3 && activeCoaching) goLevel2(activeCoaching.id);
    else if (currentLevel === 2) goLevel1();
  };

  // ── Save Modal Handler ─────────────────────────────────────────────────────
  const handleSaveModal = async () => {
    if (!modal) return;
    setSavingModal(true);
    try {
      if (modal.kind === "coaching") {
        if (!modal.name.trim()) return;
        if (modal.id) {
          await hierarchyStorage.updateCoaching(modal.id, {
            name: modal.name.trim(),
            description: modal.description.trim() || undefined,
            isActive: modal.isActive,
          });
          triggerAdminToast("edit", "Exam updated", modal.name.trim());
        } else {
          await hierarchyStorage.addCoaching({
            name: modal.name.trim(),
            description: modal.description.trim() || undefined,
            isActive: modal.isActive,
            order: coachings.length,
          });
          triggerAdminToast("add", "Exam created", modal.name.trim());
        }
      } else if (modal.kind === "exam") {
        if (!modal.examName.trim() || !modal.coachingId) return;
        if (modal.id) {
          await hierarchyStorage.updateCoachingExam(modal.id, {
            examName: modal.examName.trim(),
            coachingId: modal.coachingId,
            description: modal.description.trim() || undefined,
            badge: modal.badge.trim() || undefined,
            isActive: modal.isActive,
          });
          triggerAdminToast("edit", "Test series updated", modal.examName.trim());
        } else {
          const siblingCount = exams.filter((e) => e.coachingId === modal.coachingId).length;
          await hierarchyStorage.addCoachingExam({
            coachingId: modal.coachingId,
            examName: modal.examName.trim(),
            description: modal.description.trim() || undefined,
            badge: modal.badge.trim() || undefined,
            directTestIds: [],
            isActive: modal.isActive,
            order: siblingCount,
          });
          triggerAdminToast("add", "Test series created", modal.examName.trim());
        }
      } else if (modal.kind === "series") {
        if (!modal.seriesName.trim() || !modal.coachingId || !modal.examId) return;
        if (modal.id) {
          await hierarchyStorage.updateCoachingTestSeries(modal.id, {
            seriesName: modal.seriesName.trim(),
            coachingId: modal.coachingId,
            examId: modal.examId,
            description: modal.description.trim() || undefined,
            badge: modal.badge.trim() || undefined,
            isActive: modal.isActive,
          });
          triggerAdminToast("edit", "Test name series updated", modal.seriesName.trim());
        } else {
          const siblingCount = seriesList.filter((s) => s.examId === modal.examId).length;
          await hierarchyStorage.addCoachingTestSeries({
            coachingId: modal.coachingId,
            examId: modal.examId,
            seriesName: modal.seriesName.trim(),
            description: modal.description.trim() || undefined,
            badge: modal.badge.trim() || undefined,
            testIds: [],
            isActive: modal.isActive,
            order: siblingCount,
          });
          triggerAdminToast("add", "Test name series created", modal.seriesName.trim());
        }
      }
      setModal(null);
      await loadAll();
    } finally {
      setSavingModal(false);
    }
  };

  // ── Reorder Handlers ───────────────────────────────────────────────────────
  const moveCoaching = async (id: string, dir: -1 | 1) => {
    const next = moveItemById(orderedCoachings, id, dir);
    if (next === orderedCoachings) return;
    setCoachings(next.map((c, idx) => ({ ...c, order: idx })));
    if (typeof hierarchyStorage.reorderCoachings === "function") {
      await hierarchyStorage.reorderCoachings(next.map((c) => c.id));
    } else {
      for (let i = 0; i < next.length; i++) {
        await hierarchyStorage.updateCoaching(next[i].id, { order: i });
      }
    }
    triggerAdminToast("edit", "Order updated", "Exam order saved");
  };

  const moveExam = async (id: string, dir: -1 | 1) => {
    if (!activeCoaching) return;
    const next = moveItemById(orderedExams, id, dir);
    if (next === orderedExams) return;
    const rank = new Map(next.map((e, idx) => [e.id, idx]));
    setExams((prev) => prev.map((e) => (rank.has(e.id) ? { ...e, order: rank.get(e.id)! } : e)));
    if (typeof hierarchyStorage.reorderCoachingExams === "function") {
      await hierarchyStorage.reorderCoachingExams(activeCoaching.id, next.map((e) => e.id));
    } else {
      for (let i = 0; i < next.length; i++) {
        await hierarchyStorage.updateCoachingExam(next[i].id, { order: i });
      }
    }
    triggerAdminToast("edit", "Order updated", "Test series order saved");
  };

  const moveSeries = async (id: string, dir: -1 | 1) => {
    if (!activeCoaching || !activeExam) return;
    const next = moveItemById(orderedSeries, id, dir);
    if (next === orderedSeries) return;
    const rank = new Map(next.map((s, idx) => [s.id, idx]));
    setSeriesList((prev) => prev.map((s) => (rank.has(s.id) ? { ...s, order: rank.get(s.id)! } : s)));
    if (typeof hierarchyStorage.reorderCoachingTestSeries === "function") {
      await hierarchyStorage.reorderCoachingTestSeries(
        activeCoaching.id,
        activeExam.id,
        next.map((s) => s.id)
      );
    } else {
      for (let i = 0; i < next.length; i++) {
        await hierarchyStorage.updateCoachingTestSeries(next[i].id, { order: i });
      }
    }
    triggerAdminToast("edit", "Order updated", "Test name series order saved");
  };

  const moveDirectTestInExam = async (testId: string, dir: -1 | 1) => {
    if (!activeExam) return;
    const next = moveItemById(activeExamDirectTests, testId, dir);
    if (next === activeExamDirectTests) return;
    const nextIds = next.map((t) => t.id);
    setExams((prev) =>
      prev.map((e) => (e.id === activeExam.id ? { ...e, directTestIds: nextIds } : e))
    );
    await hierarchyStorage.updateCoachingExam(activeExam.id, { directTestIds: nextIds });
    triggerAdminToast("edit", "Test order updated", activeExam.examName);
  };

  const moveTestInSeries = async (testId: string, dir: -1 | 1) => {
    if (!activeSeries) return;
    const next = moveItemById(activeSeriesTests, testId, dir);
    if (next === activeSeriesTests) return;
    const nextIds = next.map((t) => t.id);
    setSeriesList((prev) =>
      prev.map((s) => (s.id === activeSeries.id ? { ...s, testIds: nextIds } : s))
    );
    await hierarchyStorage.updateCoachingTestSeries(activeSeries.id, { testIds: nextIds });
    triggerAdminToast("edit", "Test order updated", activeSeries.seriesName);
  };

  // ── Visibility Toggles ─────────────────────────────────────────────────────
  const toggleCoachingActive = async (c: Coaching) => {
    await hierarchyStorage.updateCoaching(c.id, { isActive: !c.isActive });
    await loadAll();
    triggerAdminToast("edit", c.isActive ? "Hidden" : "Visible", c.name);
  };

  const toggleExamActive = async (e: CoachingExam) => {
    await hierarchyStorage.updateCoachingExam(e.id, { isActive: !e.isActive });
    await loadAll();
    triggerAdminToast("edit", e.isActive ? "Hidden" : "Visible", e.examName);
  };

  const toggleSeriesActive = async (s: CoachingTestSeries) => {
    await hierarchyStorage.updateCoachingTestSeries(s.id, { isActive: !s.isActive });
    await loadAll();
    triggerAdminToast("edit", s.isActive ? "Hidden" : "Visible", s.seriesName);
  };

  // ── Delete Confirmation ────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "coaching") {
        await hierarchyStorage.deleteCoaching(pendingDelete.id);
        if (selectedCoachingId === pendingDelete.id) goLevel1();
      } else if (pendingDelete.kind === "exam") {
        await hierarchyStorage.deleteCoachingExam(pendingDelete.id);
        if (selectedExamId === pendingDelete.id && selectedCoachingId) goLevel2(selectedCoachingId);
      } else {
        await hierarchyStorage.deleteCoachingTestSeries(pendingDelete.id);
        if (selectedSeriesId === pendingDelete.id && selectedCoachingId && selectedExamId) {
          goLevel3(selectedCoachingId, selectedExamId);
        }
      }
      triggerAdminToast("delete", "Deleted", `${pendingDelete.label} removed`);
      await loadAll();
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  // ── Link / Unlink / Move Tests (Direct L2 or Grouped L3) ───────────────────
  const handleLinkDirectTest = async () => {
    if (!activeExam || !linkTestId) return;
    const test = liveTests.find((t) => t.id === linkTestId);
    if (!test) return;
    const orderedIds = Array.from(new Set([...activeExamDirectTests.map((t) => t.id), test.id]));
    await hierarchyStorage.updateCoachingExam(activeExam.id, { directTestIds: orderedIds });
    await saveLiveTest({
      ...test,
      coachingId: activeExam.coachingId,
      examId: activeExam.id,
      seriesId: undefined,
    });
    setLinkTestId("");
    setShowLinkPicker(false);
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("add", "Test linked", `"${test.title}" added to ${activeExam.examName}`);
  };

  const handleUnlinkDirectTest = async (test: LiveTest) => {
    if (!activeExam) return;
    const remainingIds = activeExamDirectTests.filter((t) => t.id !== test.id).map((t) => t.id);
    await hierarchyStorage.updateCoachingExam(activeExam.id, { directTestIds: remainingIds });
    if (test.examId === activeExam.id && !test.seriesId) {
      await saveLiveTest({
        ...test,
        coachingId: undefined,
        examId: undefined,
        seriesId: undefined,
      });
    }
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("delete", "Test unlinked", `"${test.title}" removed`);
  };

  const handleLinkTestToSeries = async () => {
    if (!activeSeries || !linkTestId) return;
    const test = liveTests.find((t) => t.id === linkTestId);
    if (!test) return;
    const orderedIds = Array.from(new Set([...activeSeriesTests.map((t) => t.id), test.id]));
    await hierarchyStorage.updateCoachingTestSeries(activeSeries.id, { testIds: orderedIds });
    await saveLiveTest({
      ...test,
      coachingId: activeSeries.coachingId,
      examId: activeSeries.examId,
      seriesId: activeSeries.id,
    });
    setLinkTestId("");
    setShowLinkPicker(false);
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("add", "Test linked", `"${test.title}" added to ${activeSeries.seriesName}`);
  };

  const handleUnlinkTestFromSeries = async (test: LiveTest) => {
    if (!activeSeries) return;
    const remainingIds = activeSeriesTests.filter((t) => t.id !== test.id).map((t) => t.id);
    await hierarchyStorage.updateCoachingTestSeries(activeSeries.id, { testIds: remainingIds });
    if (test.seriesId === activeSeries.id) {
      await saveLiveTest({
        ...test,
        coachingId: undefined,
        examId: undefined,
        seriesId: undefined,
      });
    }
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("delete", "Test unlinked", `"${test.title}" removed`);
  };

  const handleMoveTest = async () => {
    if (!movingTest || !movingTest.targetKey) return;
    const test = liveTests.find((t) => t.id === movingTest.testId);
    if (!test) {
      setMovingTest(null);
      return;
    }

    const [kind, targetId] = movingTest.targetKey.split(":");
    if (!targetId) {
      setMovingTest(null);
      return;
    }

    // Remove from current container
    if (activeSeries) {
      const fromRemaining = activeSeriesTests.filter((t) => t.id !== test.id).map((t) => t.id);
      await hierarchyStorage.updateCoachingTestSeries(activeSeries.id, { testIds: fromRemaining });
    } else if (activeExam) {
      const fromRemaining = activeExamDirectTests.filter((t) => t.id !== test.id).map((t) => t.id);
      await hierarchyStorage.updateCoachingExam(activeExam.id, { directTestIds: fromRemaining });
    }

    if (kind === "series") {
      const targetSeries = seriesList.find((s) => s.id === targetId);
      if (!targetSeries || targetSeries.id === activeSeries?.id) {
        setMovingTest(null);
        return;
      }
      const targetIds = Array.from(
        new Set([...linkedTestsForSeries(targetSeries).map((t) => t.id), test.id])
      );
      await hierarchyStorage.updateCoachingTestSeries(targetSeries.id, { testIds: targetIds });
      await saveLiveTest({
        ...test,
        coachingId: targetSeries.coachingId,
        examId: targetSeries.examId,
        seriesId: targetSeries.id,
      });
      triggerAdminToast("edit", "Test moved", `"${test.title}" → ${targetSeries.seriesName}`);
    } else if (kind === "exam") {
      const targetExam = exams.find((e) => e.id === targetId);
      if (!targetExam || (!activeSeries && targetExam.id === activeExam?.id)) {
        setMovingTest(null);
        return;
      }
      const targetDirectIds = Array.from(
        new Set([...directTestsForExam(targetExam).map((t) => t.id), test.id])
      );
      await hierarchyStorage.updateCoachingExam(targetExam.id, { directTestIds: targetDirectIds });
      await saveLiveTest({
        ...test,
        coachingId: targetExam.coachingId,
        examId: targetExam.id,
        seriesId: undefined,
      });
      triggerAdminToast("edit", "Test moved", `"${test.title}" → ${targetExam.examName}`);
    }

    setMovingTest(null);
    onTestsChanged?.();
    await loadAll();
  };

  if (loading) {
    return (
      <div className="py-12 flex flex-col items-center gap-2 text-xs font-semibold text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin text-disha-purple" /> Loading premium test series…
      </div>
    );
  }

  const unlinkedTestsForSeries = activeSeries
    ? liveTests.filter((t) => !testBelongsToSeries(t, activeSeries.id, activeSeries.testIds || []))
    : [];

  const unlinkedTestsForExamDirect = activeExam
    ? liveTests.filter((t) => {
        const childIds = childSeriesTestIdsForExam(activeExam.id);
        return !testBelongsDirectlyToExamSeries(t, activeExam.id, activeExam.directTestIds || [], childIds);
      })
    : [];

  // Move target options (both Test Series Names directly and optional Test Name Series folders)
  const moveTargets = (() => {
    const opts: { key: string; label: string }[] = [];
    for (const ex of exams) {
      const cName = coachings.find((c) => c.id === ex.coachingId)?.name || "";
      const isSameDirect = !activeSeries && activeExam?.id === ex.id;
      if (!isSameDirect) {
        opts.push({ key: `exam:${ex.id}`, label: `${cName} › ${ex.examName} (Direct)` });
      }
      for (const s of seriesList.filter((sr) => sr.examId === ex.id)) {
        if (activeSeries?.id === s.id) continue;
        opts.push({ key: `series:${s.id}`, label: `${cName} › ${ex.examName} › ${s.seriesName}` });
      }
    }
    return opts;
  })();

  const renderPageHeader = (opts: {
    onBack?: () => void;
    eyebrow?: string;
    title: string;
    subtitle: string;
    actions?: React.ReactNode;
  }) => (
    <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl px-3.5 py-3 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {opts.onBack && (
          <button
            type="button"
            onClick={opts.onBack}
            aria-label="Go back"
            className="h-9 w-9 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-disha-purple/50 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          {opts.eyebrow && (
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 truncate">
              {opts.eyebrow}
            </p>
          )}
          <h3 className="text-[15px] font-black text-slate-900 dark:text-white truncate leading-tight">
            {opts.title}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {opts.subtitle}
          </p>
        </div>
      </div>
      {opts.actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{opts.actions}</div>}
    </div>
  );

  const renderTestCardList = (
    tests: LiveTest[],
    opts: {
      onMoveOrder: (testId: string, dir: -1 | 1) => void;
      onUnlink: (test: LiveTest) => void;
    }
  ) => (
    <div className="space-y-2">
      {tests.map((test, idx) => (
        <div
          key={test.id}
          className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl px-3.5 py-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-mono font-bold text-slate-400 tabular-nums">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {test.title}
                </h4>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    test.status === "draft"
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      : test.status === "live"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                        : "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-300"
                  }`}
                >
                  {test.status === "draft" ? "Draft · Hidden" : test.status}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {test.questionCount} Qs · {test.durationMinutes} min · {test.totalMarks} marks
                {test.status === "draft" ? " · Tap Publish so students can see it" : ""}
              </p>
            </div>

            {canManage && (
              <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                {test.status === "draft" ? (
                  <button
                    type="button"
                    aria-label={`Publish ${test.title}`}
                    title="Publish test so students can see it"
                    onClick={async () => {
                      await saveLiveTest({ ...test, status: "live", updatedAt: new Date().toISOString() });
                      onTestsChanged?.();
                      triggerAdminToast("edit", "Published", `"${test.title}" is now visible to students`);
                    }}
                    className="h-8 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> Publish
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Set ${test.title} as draft`}
                    title="Hide from students (set as draft)"
                    onClick={async () => {
                      await saveLiveTest({ ...test, status: "draft", updatedAt: new Date().toISOString() });
                      onTestsChanged?.();
                      triggerAdminToast("edit", "Set to Draft", `"${test.title}" is now hidden from students`);
                    }}
                    className={iconBtnCls}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => opts.onMoveOrder(test.id, -1)}
                  aria-label={`Move ${test.title} up`}
                  title="Move test up"
                  className={iconBtnCls}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === tests.length - 1}
                  onClick={() => opts.onMoveOrder(test.id, 1)}
                  aria-label={`Move ${test.title} down`}
                  title="Move test down"
                  className={iconBtnCls}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                {moveTargets.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setMovingTest({
                        testId: test.id,
                        targetKey: moveTargets[0].key,
                      })
                    }
                    aria-label={`Move ${test.title} to another series`}
                    title="Move to another series or group"
                    className={iconBtnCls}
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Unlink ${test.title}`}
                  title="Remove from series"
                  onClick={() => opts.onUnlink(test)}
                  className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                >
                  <Unlink className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {canManage && movingTest && movingTest.testId === test.id && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-ink-700">
              <select
                aria-label="Target series"
                value={movingTest.targetKey}
                onChange={(e) =>
                  setMovingTest((m) => (m ? { ...m, targetKey: e.target.value } : null))
                }
                className={`${inputCls} flex-1 min-w-[200px]`}
              >
                {moveTargets.map((mt) => (
                  <option key={mt.key} value={mt.key}>
                    {mt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleMoveTest}
                className="h-9 px-3.5 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Move Here
              </button>
              <button
                type="button"
                onClick={() => setMovingTest(null)}
                className="h-9 px-3 bg-slate-100 dark:bg-ink-900 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );

  // ── Create / Edit Form Modal ───────────────────────────────────────────────
  if (modal) {
    const formTitle =
      modal.kind === "coaching"
        ? modal.id
          ? "Edit Exam Name"
          : "New Exam Name"
        : modal.kind === "exam"
          ? modal.id
            ? "Edit Test Series Name"
            : "New Test Series Name"
          : modal.id
            ? "Edit Test Name Series"
            : "New Test Name Series (Optional)";

    const formEyebrow =
      modal.kind === "coaching"
        ? "Premium Test Series"
        : modal.kind === "exam"
          ? orderedCoachings.find((c) => c.id === modal.coachingId)?.name || "Exam"
          : `${orderedCoachings.find((c) => c.id === modal.coachingId)?.name || "Exam"} › ${exams.find((e) => e.id === modal.examId)?.examName || "Test Series"}`;

    return (
      <div className="space-y-3">
        {renderPageHeader({
          onBack: () => setModal(null),
          eyebrow: formEyebrow,
          title: formTitle,
          subtitle: "Fill details and save",
        })}

        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-4">
          {modal.kind === "coaching" && (
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Exam Name</label>
                <input
                  aria-label="Exam name"
                  value={modal.name}
                  onChange={(e) => setModal({ ...modal, name: e.target.value })}
                  placeholder="e.g. RAS Pre, REET Level 1, Patwar"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Description (optional)</label>
                <input
                  aria-label="Exam description"
                  value={modal.description}
                  onChange={(e) => setModal({ ...modal, description: e.target.value })}
                  placeholder="e.g. Prelims & Mains full-length mock tests"
                  className={inputCls}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modal.isActive}
                  onChange={(e) => setModal({ ...modal, isActive: e.target.checked })}
                />
                Visible to students
              </label>
            </div>
          )}

          {modal.kind === "exam" && (
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Exam Name</label>
                <select
                  aria-label="Parent exam"
                  value={modal.coachingId}
                  onChange={(e) => setModal({ ...modal, coachingId: e.target.value })}
                  className={inputCls}
                >
                  {orderedCoachings.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Test Series Name</label>
                <input
                  aria-label="Test series name"
                  value={modal.examName}
                  onChange={(e) => setModal({ ...modal, examName: e.target.value })}
                  placeholder="e.g. RAS Pre 2026 Premium Series"
                  className={inputCls}
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Badge (optional)</label>
                  <input
                    aria-label="Test series badge"
                    value={modal.badge}
                    onChange={(e) => setModal({ ...modal, badge: e.target.value })}
                    placeholder="e.g. New / 2026"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Description (optional)</label>
                  <input
                    aria-label="Test series description"
                    value={modal.description}
                    onChange={(e) => setModal({ ...modal, description: e.target.value })}
                    placeholder="e.g. 20 Full Mock Papers"
                    className={inputCls}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modal.isActive}
                  onChange={(e) => setModal({ ...modal, isActive: e.target.checked })}
                />
                Visible to students
              </label>
            </div>
          )}

          {modal.kind === "series" && (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Exam Name</label>
                  <select
                    aria-label="Group exam"
                    value={modal.coachingId}
                    onChange={(e) => {
                      const nextCid = e.target.value;
                      const nextExams = exams.filter((ex) => ex.coachingId === nextCid);
                      setModal({
                        ...modal,
                        coachingId: nextCid,
                        examId: nextExams[0]?.id || "",
                      });
                    }}
                    className={inputCls}
                  >
                    {orderedCoachings.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Test Series Name</label>
                  <select
                    aria-label="Group test series"
                    value={modal.examId}
                    onChange={(e) => setModal({ ...modal, examId: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">Select test series</option>
                    {exams
                      .filter((ex) => ex.coachingId === modal.coachingId)
                      .map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.examName}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Test Name Series</label>
                <input
                  aria-label="Test name series"
                  value={modal.seriesName}
                  onChange={(e) => setModal({ ...modal, seriesName: e.target.value })}
                  placeholder="e.g. Phase 1 / Full Length / Subject Wise"
                  className={inputCls}
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Badge (optional)</label>
                  <input
                    aria-label="Test name series badge"
                    value={modal.badge}
                    onChange={(e) => setModal({ ...modal, badge: e.target.value })}
                    placeholder="e.g. New / Popular"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Description (optional)</label>
                  <input
                    aria-label="Test name series description"
                    value={modal.description}
                    onChange={(e) => setModal({ ...modal, description: e.target.value })}
                    placeholder="e.g. 10 Full Mocks"
                    className={inputCls}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modal.isActive}
                  onChange={(e) => setModal({ ...modal, isActive: e.target.checked })}
                />
                Visible to students
              </label>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-ink-700">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-ink-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingModal}
              onClick={handleSaveModal}
              className="h-9 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" /> {modal.id ? "Save Changes" : "Create"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* ── LEVEL 1: EXAM NAMES ────────────────────────────────────────────── */}
      {currentLevel === 1 && (
        <>
          {renderPageHeader({
            title: "Premium Test Series",
            subtitle: `${orderedCoachings.length} exam folders`,
            actions: canManage && (
              <button
                type="button"
                onClick={() =>
                  setModal({
                    kind: "coaching",
                    id: null,
                    name: "",
                    description: "",
                    isActive: true,
                  })
                }
                className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> New Exam
              </button>
            ),
          })}

          {orderedCoachings.length === 0 ? (
            <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
              <Folder className="w-9 h-9 text-disha-purple mx-auto opacity-75" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">No exams yet</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create your first exam folder (e.g., RAS Pre, REET, Patwar) to organize premium test series.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {orderedCoachings.map((examFolder, idx) => {
                const tsCount = exams.filter((e) => e.coachingId === examFolder.id).length;
                const groupCount = seriesList.filter((s) => s.coachingId === examFolder.id).length;

                return (
                  <div
                    key={examFolder.id}
                    className={`bg-white dark:bg-ink-800 border rounded-2xl px-3.5 py-3 flex flex-col gap-2.5 transition-ui hover:border-disha-purple/40 ${
                      examFolder.isActive
                        ? "border-slate-200 dark:border-ink-600"
                        : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => goLevel2(examFolder.id)}
                      className="flex items-center gap-3 text-left w-full cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 group-hover:bg-disha-purple/15">
                        <Folder className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums">#{idx + 1}</span>
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {examFolder.name}
                          </h4>
                          {!examFolder.isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                              Hidden
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {examFolder.description ? `${examFolder.description} · ` : ""}
                          {tsCount} test series
                          {groupCount > 0 ? ` · ${groupCount} sub-series` : ""}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-disha-purple shrink-0" />
                    </button>

                    {canManage && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-ink-700">
                        <button
                          type="button"
                          onClick={() => goLevel2(examFolder.id)}
                          className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer inline-flex items-center gap-1"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Open Test Series
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveCoaching(examFolder.id, -1)}
                            aria-label={`Move ${examFolder.name} up`}
                            title="Move up"
                            className={iconBtnCls}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedCoachings.length - 1}
                            onClick={() => moveCoaching(examFolder.id, 1)}
                            aria-label={`Move ${examFolder.name} down`}
                            title="Move down"
                            className={iconBtnCls}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCoachingActive(examFolder)}
                            aria-label={examFolder.isActive ? `Hide ${examFolder.name}` : `Show ${examFolder.name}`}
                            className={iconBtnCls}
                          >
                            {examFolder.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-500" />}
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${examFolder.name}`}
                            onClick={() =>
                              setModal({
                                kind: "coaching",
                                id: examFolder.id,
                                name: examFolder.name,
                                description: examFolder.description || "",
                                isActive: examFolder.isActive,
                              })
                            }
                            className={iconBtnCls}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${examFolder.name}`}
                            onClick={() =>
                              setPendingDelete({ kind: "coaching", id: examFolder.id, label: examFolder.name })
                            }
                            className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ── LEVEL 2: TEST SERIES NAMES ─────────────────────────────────────── */}
      {currentLevel === 2 && activeCoaching && (
        <>
          {renderPageHeader({
            onBack: handleBack,
            eyebrow: "Test Series Name",
            title: activeCoaching.name,
            subtitle: `${orderedExams.length} test series`,
            actions: canManage && (
              <button
                type="button"
                onClick={() =>
                  setModal({
                    kind: "exam",
                    id: null,
                    coachingId: activeCoaching.id,
                    examName: "",
                    description: "",
                    badge: "",
                    isActive: true,
                  })
                }
                className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> New Test Series
              </button>
            ),
          })}

          {orderedExams.length === 0 ? (
            <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
              <Layers className="w-9 h-9 text-disha-purple mx-auto opacity-75" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No test series in {activeCoaching.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Create a test series inside this exam, then add tests directly or group them into optional Test Name Series folders.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {orderedExams.map((ts, idx) => {
                const subCount = seriesList.filter((s) => s.examId === ts.id).length;
                const testCount = totalTestsForExam(ts);

                return (
                  <div
                    key={ts.id}
                    className={`bg-white dark:bg-ink-800 border rounded-2xl px-3.5 py-3 flex flex-col gap-2.5 transition-ui hover:border-disha-purple/40 ${
                      ts.isActive
                        ? "border-slate-200 dark:border-ink-600"
                        : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => goLevel3(activeCoaching.id, ts.id)}
                      className="flex items-center gap-3 text-left w-full cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums">#{idx + 1}</span>
                          <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {ts.examName}
                          </h4>
                          {ts.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black">
                              {ts.badge}
                            </span>
                          )}
                          {!ts.isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                              Hidden
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {ts.description ? `${ts.description} · ` : ""}
                          {subCount > 0 ? `${subCount} sub-series · ` : ""}
                          {testCount} {testCount === 1 ? "test" : "tests"}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-disha-purple shrink-0" />
                    </button>

                    {canManage && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-ink-700">
                        <button
                          type="button"
                          onClick={() => goLevel3(activeCoaching.id, ts.id)}
                          className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer inline-flex items-center gap-1"
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Manage
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveExam(ts.id, -1)}
                            aria-label={`Move ${ts.examName} up`}
                            title="Move up"
                            className={iconBtnCls}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedExams.length - 1}
                            onClick={() => moveExam(ts.id, 1)}
                            aria-label={`Move ${ts.examName} down`}
                            title="Move down"
                            className={iconBtnCls}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleExamActive(ts)}
                            aria-label={ts.isActive ? `Hide ${ts.examName}` : `Show ${ts.examName}`}
                            className={iconBtnCls}
                          >
                            {ts.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-500" />}
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit ${ts.examName}`}
                            onClick={() =>
                              setModal({
                                kind: "exam",
                                id: ts.id,
                                coachingId: ts.coachingId,
                                examName: ts.examName,
                                description: ts.description || "",
                                badge: ts.badge || "",
                                isActive: ts.isActive,
                              })
                            }
                            className={iconBtnCls}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${ts.examName}`}
                            onClick={() =>
                              setPendingDelete({ kind: "exam", id: ts.id, label: ts.examName })
                            }
                            className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ── LEVEL 3: HYBRID — OPTIONAL TEST NAME SERIES + DIRECT TESTS ────── */}
      {currentLevel === 3 && activeCoaching && activeExam && (
        <div className="space-y-4">
          {renderPageHeader({
            onBack: handleBack,
            eyebrow: activeCoaching.name,
            title: activeExam.examName,
            subtitle: `${orderedSeries.length} sub-series · ${activeExamDirectTests.length} direct ${activeExamDirectTests.length === 1 ? "test" : "tests"}`,
            actions: canManage && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      kind: "series",
                      id: null,
                      coachingId: activeCoaching.id,
                      examId: activeExam.id,
                      seriesName: "",
                      description: "",
                      badge: "",
                      isActive: true,
                    })
                  }
                  className="h-9 px-3 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 hover:border-disha-purple/50"
                >
                  <Plus className="w-3.5 h-3.5" /> New Test Name Series
                </button>
                <button
                  type="button"
                  onClick={() => setShowLinkPicker((v) => !v)}
                  className="h-9 px-3 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 hover:border-disha-purple/50"
                >
                  <Link2 className="w-3.5 h-3.5" /> Link Test
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateTestInSeries({
                      coachingId: activeCoaching.id,
                      examId: activeExam.id,
                    })
                  }
                  className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <FlaskConical className="w-3.5 h-3.5" /> New Test
                </button>
              </>
            ),
          })}

          {canManage && showLinkPicker && (
            <div className="bg-white dark:bg-ink-800 border-2 border-disha-purple/30 rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Test to link"
                value={linkTestId}
                onChange={(e) => setLinkTestId(e.target.value)}
                className={`${inputCls} flex-1 min-w-[200px]`}
              >
                <option value="">Select an existing live test to add directly…</option>
                {unlinkedTestsForExamDirect.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.questionCount} Qs)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!linkTestId}
                onClick={handleLinkDirectTest}
                className="h-9 px-4 bg-disha-purple disabled:opacity-45 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" /> Link Directly
              </button>
              <button
                type="button"
                onClick={() => setShowLinkPicker(false)}
                className="h-9 px-3 bg-slate-100 dark:bg-ink-900 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Section A: Optional Test Name Series sub-folders */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-1">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Test Name Series (Optional)
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Group tests into sub-series folders, or skip and add tests directly below.
                </p>
              </div>
            </div>

            {orderedSeries.length === 0 ? (
              <div className="bg-white/60 dark:bg-ink-800/60 border border-dashed border-slate-200 dark:border-ink-600 rounded-2xl px-4 py-4 text-center">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  No optional sub-series folders yet.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {orderedSeries.map((series, idx) => {
                  const linkedCount = linkedTestsForSeries(series).length;

                  return (
                    <div
                      key={series.id}
                      className={`bg-white dark:bg-ink-800 border rounded-2xl px-3.5 py-3 space-y-2.5 transition-ui hover:border-disha-purple/40 ${
                        series.isActive
                          ? "border-slate-200 dark:border-ink-600"
                          : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => goLevel4(activeCoaching.id, activeExam.id, series.id)}
                        className="flex items-center gap-3 min-w-0 w-full text-left cursor-pointer group"
                      >
                        <div className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                          <Folder className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums">#{idx + 1}</span>
                            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {series.seriesName}
                            </h4>
                            {series.badge && (
                              <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black">
                                {series.badge}
                              </span>
                            )}
                            {!series.isActive && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                                Hidden
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {series.description ? `${series.description} · ` : ""}
                            {linkedCount} {linkedCount === 1 ? "test" : "tests"}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-disha-purple shrink-0" />
                      </button>

                      {canManage && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-ink-700">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => goLevel4(activeCoaching.id, activeExam.id, series.id)}
                              className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-ink-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-disha-purple cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <FileText className="w-3.5 h-3.5" /> Manage Tests ({linkedCount})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onCreateTestInSeries({
                                  coachingId: series.coachingId,
                                  examId: series.examId,
                                  seriesId: series.id,
                                })
                              }
                              className="h-8 px-3 rounded-xl bg-disha-purple text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1 hover:bg-disha-purple-deep"
                            >
                              <FlaskConical className="w-3.5 h-3.5" /> New Test
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSeries(series.id, -1)}
                              aria-label={`Move ${series.seriesName} up`}
                              title="Move up"
                              className={iconBtnCls}
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === orderedSeries.length - 1}
                              onClick={() => moveSeries(series.id, 1)}
                              aria-label={`Move ${series.seriesName} down`}
                              title="Move down"
                              className={iconBtnCls}
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleSeriesActive(series)}
                              aria-label={series.isActive ? `Hide ${series.seriesName}` : `Show ${series.seriesName}`}
                              className={iconBtnCls}
                            >
                              {series.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-500" />}
                            </button>
                            <button
                              type="button"
                              aria-label={`Edit ${series.seriesName}`}
                              onClick={() =>
                                setModal({
                                  kind: "series",
                                  id: series.id,
                                  coachingId: series.coachingId,
                                  examId: series.examId,
                                  seriesName: series.seriesName,
                                  description: series.description || "",
                                  badge: series.badge || "",
                                  isActive: series.isActive,
                                })
                              }
                              className={iconBtnCls}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${series.seriesName}`}
                              onClick={() =>
                                setPendingDelete({ kind: "series", id: series.id, label: series.seriesName })
                              }
                              className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section B: Direct Tests inside Test Series Name */}
          <div className="space-y-2.5">
            <div className="px-1">
              <h4 className="text-xs font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Direct Tests ({activeExamDirectTests.length})
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tests shown directly under {activeExam.examName} without needing a sub-series folder.
              </p>
            </div>

            {activeExamDirectTests.length === 0 ? (
              <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-6 text-center space-y-1.5">
                <FileText className="w-8 h-8 text-disha-purple mx-auto opacity-75" />
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  No direct tests in {activeExam.examName} yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use &ldquo;New Test&rdquo; or &ldquo;Link Test&rdquo; above to add tests directly here.
                </p>
              </div>
            ) : (
              renderTestCardList(activeExamDirectTests, {
                onMoveOrder: moveDirectTestInExam,
                onUnlink: handleUnlinkDirectTest,
              })
            )}
          </div>
        </div>
      )}

      {/* ── LEVEL 4: TESTS INSIDE OPTIONAL TEST NAME SERIES ────────────────── */}
      {currentLevel === 4 && activeCoaching && activeExam && activeSeries && (
        <div className="space-y-3">
          {renderPageHeader({
            onBack: handleBack,
            eyebrow: `${activeCoaching.name} › ${activeExam.examName}`,
            title: activeSeries.seriesName,
            subtitle: `${activeSeriesTests.length} linked ${activeSeriesTests.length === 1 ? "test" : "tests"}`,
            actions: canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setShowLinkPicker((v) => !v)}
                  className="h-9 px-3 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 hover:border-disha-purple/50"
                >
                  <Link2 className="w-3.5 h-3.5" /> Link Test
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCreateTestInSeries({
                      coachingId: activeSeries.coachingId,
                      examId: activeSeries.examId,
                      seriesId: activeSeries.id,
                    })
                  }
                  className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <FlaskConical className="w-3.5 h-3.5" /> New Test
                </button>
              </>
            ),
          })}

          {canManage && showLinkPicker && (
            <div className="bg-white dark:bg-ink-800 border-2 border-disha-purple/30 rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Test to link"
                value={linkTestId}
                onChange={(e) => setLinkTestId(e.target.value)}
                className={`${inputCls} flex-1 min-w-[200px]`}
              >
                <option value="">Select an existing live test to add…</option>
                {unlinkedTestsForSeries.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.questionCount} Qs)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!linkTestId}
                onClick={handleLinkTestToSeries}
                className="h-9 px-4 bg-disha-purple disabled:opacity-45 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" /> Link to Group
              </button>
              <button
                type="button"
                onClick={() => setShowLinkPicker(false)}
                className="h-9 px-3 bg-slate-100 dark:bg-ink-900 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {activeSeriesTests.length === 0 ? (
            <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
              <FileText className="w-9 h-9 text-disha-purple mx-auto opacity-75" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No tests in {activeSeries.seriesName} yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use &ldquo;New Test&rdquo; or &ldquo;Link Test&rdquo; above to add tests here.
              </p>
            </div>
          ) : (
            renderTestCardList(activeSeriesTests, {
              onMoveOrder: moveTestInSeries,
              onUnlink: handleUnlinkTestFromSeries,
            })
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete Folder / Series"
        message={
          pendingDelete?.kind === "coaching"
            ? `Delete "${pendingDelete.label}"? All test series and sub-series inside this exam will also be removed.`
            : pendingDelete?.kind === "exam"
              ? `Delete "${pendingDelete.label}"? All optional test name series inside it will also be removed (linked tests themselves are kept).`
              : `Delete "${pendingDelete?.label || "this test name series"}"? Linked live tests themselves will not be deleted.`
        }
        isDeleting={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};
