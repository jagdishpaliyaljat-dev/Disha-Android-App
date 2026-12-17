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
  X,
  Search,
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
  testBelongsToSeries,
} from "./testManagementUtils";

interface CoachingManagerPanelProps {
  liveTests: LiveTest[];
  canManage: boolean;
  onTestsChanged?: () => void;
  onCreateTestInSeries: (series: CoachingTestSeries) => void;
}

type PendingDelete =
  | { kind: "coaching"; id: string; label: string }
  | { kind: "exam"; id: string; label: string }
  | { kind: "series"; id: string; label: string }
  | null;

type ModalState =
  | { kind: "coaching"; id: string | null; name: string; description: string; isActive: boolean }
  | { kind: "exam"; id: string | null; coachingId: string; examName: string; description: string; isActive: boolean }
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

const inputCls =
  "w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple";
const labelCls = "text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1.5";
const iconBtnCls =
  "h-8 w-8 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-disha-purple/50 hover:text-disha-purple disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-ui";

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

  // 4-Level Folder Drill-Down Navigation
  const [selectedCoachingId, setSelectedCoachingId] = useState<string | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Modals & Actions
  const [modal, setModal] = useState<ModalState>(null);
  const [savingModal, setSavingModal] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);

  // Level 4: Link / Move Test
  const [showLinkPicker, setShowLinkPicker] = useState(false);
  const [linkTestId, setLinkTestId] = useState("");
  const [movingTest, setMovingTest] = useState<{
    testId: string;
    targetSeriesId: string;
  } | null>(null);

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

  const currentLevel: 1 | 2 | 3 | 4 = activeSeries
    ? 4
    : activeExam
      ? 3
      : activeCoaching
        ? 2
        : 1;

  // Filtered views by searchQuery
  const q = searchQuery.trim().toLowerCase();
  const visibleCoachings = useMemo(
    () =>
      !q
        ? orderedCoachings
        : orderedCoachings.filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              (c.description || "").toLowerCase().includes(q)
          ),
    [orderedCoachings, q]
  );

  const visibleExams = useMemo(
    () =>
      !q
        ? orderedExams
        : orderedExams.filter(
            (e) =>
              e.examName.toLowerCase().includes(q) ||
              (e.description || "").toLowerCase().includes(q)
          ),
    [orderedExams, q]
  );

  const visibleSeries = useMemo(
    () =>
      !q
        ? orderedSeries
        : orderedSeries.filter(
            (s) =>
              s.seriesName.toLowerCase().includes(q) ||
              (s.description || "").toLowerCase().includes(q) ||
              (s.badge || "").toLowerCase().includes(q)
          ),
    [orderedSeries, q]
  );

  const activeSeriesTests = useMemo(() => {
    if (!activeSeries) return [];
    return linkedTestsForSeries(activeSeries);
  }, [activeSeries, linkedTestsForSeries]);

  const visibleTests = useMemo(
    () =>
      !q
        ? activeSeriesTests
        : activeSeriesTests.filter(
            (t) =>
              t.title.toLowerCase().includes(q) ||
              (t.examCategory || "").toLowerCase().includes(q)
          ),
    [activeSeriesTests, q]
  );

  // Navigation handlers
  const goLevel1 = () => {
    setSelectedCoachingId(null);
    setSelectedExamId(null);
    setSelectedSeriesId(null);
    setSearchQuery("");
    setShowLinkPicker(false);
    setMovingTest(null);
  };

  const goLevel2 = (coachingId: string) => {
    setSelectedCoachingId(coachingId);
    setSelectedExamId(null);
    setSelectedSeriesId(null);
    setSearchQuery("");
    setShowLinkPicker(false);
    setMovingTest(null);
  };

  const goLevel3 = (coachingId: string, examId: string) => {
    setSelectedCoachingId(coachingId);
    setSelectedExamId(examId);
    setSelectedSeriesId(null);
    setSearchQuery("");
    setShowLinkPicker(false);
    setMovingTest(null);
  };

  const goLevel4 = (coachingId: string, examId: string, seriesId: string) => {
    setSelectedCoachingId(coachingId);
    setSelectedExamId(examId);
    setSelectedSeriesId(seriesId);
    setSearchQuery("");
    setShowLinkPicker(false);
    setMovingTest(null);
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
          triggerAdminToast("edit", "Coaching folder updated", modal.name.trim());
        } else {
          await hierarchyStorage.addCoaching({
            name: modal.name.trim(),
            description: modal.description.trim() || undefined,
            isActive: modal.isActive,
            order: coachings.length,
          });
          triggerAdminToast("add", "Coaching folder created", modal.name.trim());
        }
      } else if (modal.kind === "exam") {
        if (!modal.examName.trim() || !modal.coachingId) return;
        if (modal.id) {
          await hierarchyStorage.updateCoachingExam(modal.id, {
            examName: modal.examName.trim(),
            coachingId: modal.coachingId,
            description: modal.description.trim() || undefined,
            isActive: modal.isActive,
          });
          triggerAdminToast("edit", "Exam folder updated", modal.examName.trim());
        } else {
          const siblingCount = exams.filter((e) => e.coachingId === modal.coachingId).length;
          await hierarchyStorage.addCoachingExam({
            coachingId: modal.coachingId,
            examName: modal.examName.trim(),
            description: modal.description.trim() || undefined,
            isActive: modal.isActive,
            order: siblingCount,
          });
          triggerAdminToast("add", "Exam folder created", modal.examName.trim());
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
          triggerAdminToast("edit", "Test series updated", modal.seriesName.trim());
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
          triggerAdminToast("add", "Test series created", modal.seriesName.trim());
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
    triggerAdminToast("edit", "Order updated", "Coaching folder order saved");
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
    triggerAdminToast("edit", "Order updated", "Exam folder order saved");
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
    triggerAdminToast("edit", "Order updated", "Test series order saved");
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

  // ── Link / Unlink / Move Tests ─────────────────────────────────────────────
  const handleLinkTest = async () => {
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

  const handleUnlinkTest = async (test: LiveTest) => {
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

  const handleMoveTestToSeries = async () => {
    if (!activeSeries || !movingTest || !movingTest.targetSeriesId) return;
    const targetSeries = seriesList.find((s) => s.id === movingTest.targetSeriesId);
    const test = liveTests.find((t) => t.id === movingTest.testId);
    if (!targetSeries || !test || targetSeries.id === activeSeries.id) {
      setMovingTest(null);
      return;
    }

    const fromRemaining = activeSeriesTests.filter((t) => t.id !== test.id).map((t) => t.id);
    await hierarchyStorage.updateCoachingTestSeries(activeSeries.id, { testIds: fromRemaining });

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

    setMovingTest(null);
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("edit", "Test moved", `"${test.title}" → ${targetSeries.seriesName}`);
  };

  if (loading) {
    return (
      <div className="py-12 flex flex-col items-center gap-2 text-xs font-semibold text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin text-disha-purple" /> Loading coaching folders…
      </div>
    );
  }

  const unlinkedTests = activeSeries
    ? liveTests.filter((t) => !testBelongsToSeries(t, activeSeries.id, activeSeries.testIds || []))
    : [];
  const otherSeries = activeSeries ? seriesList.filter((s) => s.id !== activeSeries.id) : [];

  return (
    <div className="space-y-3.5">
      {/* ── TOP BREADCRUMB + SEARCH + CONTEXTUAL CTA ──────────────────────── */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3.5 space-y-3">
        {/* Breadcrumb & Primary Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {currentLevel > 1 && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="h-9 w-9 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-disha-purple/50 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <nav aria-label="Folder breadcrumb" className="flex items-center gap-1 flex-wrap text-xs font-bold min-w-0">
              <button
                type="button"
                onClick={goLevel1}
                className={`px-2 py-1 rounded-lg cursor-pointer transition-ui ${
                  currentLevel === 1
                    ? "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Coaching Folders
              </button>

              {activeCoaching && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                  <button
                    type="button"
                    onClick={() => goLevel2(activeCoaching.id)}
                    className={`px-2 py-1 rounded-lg truncate max-w-[160px] cursor-pointer transition-ui ${
                      currentLevel === 2
                        ? "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {activeCoaching.name}
                  </button>
                </>
              )}

              {activeCoaching && activeExam && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                  <button
                    type="button"
                    onClick={() => goLevel3(activeCoaching.id, activeExam.id)}
                    className={`px-2 py-1 rounded-lg truncate max-w-[160px] cursor-pointer transition-ui ${
                      currentLevel === 3
                        ? "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {activeExam.examName}
                  </button>
                </>
              )}

              {activeSeries && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                  <span className="px-2 py-1 rounded-lg bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light truncate max-w-[180px]">
                    {activeSeries.seriesName}
                  </span>
                </>
              )}
            </nav>
          </div>

          {canManage && (
            <div className="flex items-center gap-2 shrink-0">
              {currentLevel === 1 && (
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
                  <Plus className="w-3.5 h-3.5" /> New Coaching Folder
                </button>
              )}
              {currentLevel === 2 && activeCoaching && (
                <button
                  type="button"
                  onClick={() =>
                    setModal({
                      kind: "exam",
                      id: null,
                      coachingId: activeCoaching.id,
                      examName: "",
                      description: "",
                      isActive: true,
                    })
                  }
                  className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" /> New Exam Folder
                </button>
              )}
              {currentLevel === 3 && activeCoaching && activeExam && (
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
                  className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" /> New Test Series
                </button>
              )}
              {currentLevel === 4 && activeSeries && (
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
                    onClick={() => onCreateTestInSeries(activeSeries)}
                    className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <FlaskConical className="w-3.5 h-3.5" /> New Test
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Search & Summary Strip */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                currentLevel === 1
                  ? "Search coaching folders…"
                  : currentLevel === 2
                    ? `Search exam folders in ${activeCoaching?.name}…`
                    : currentLevel === 3
                      ? `Search test series in ${activeExam?.examName}…`
                      : `Search tests in ${activeSeries?.seriesName}…`
              }
              className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
            />
          </div>
          <span className="text-[11px] font-bold text-slate-400 tabular-nums px-1">
            {currentLevel === 1 && `${orderedCoachings.length} Coachings · ${exams.length} Exams · ${seriesList.length} Series`}
            {currentLevel === 2 && `${orderedExams.length} Exam Folders`}
            {currentLevel === 3 && `${orderedSeries.length} Test Series`}
            {currentLevel === 4 && `${activeSeriesTests.length} Linked Tests`}
          </span>
        </div>
      </div>

      {/* ── LEVEL 1: COACHING INSTITUTE FOLDERS ──────────────────────────── */}
      {currentLevel === 1 && (
        visibleCoachings.length === 0 ? (
          <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
            <Folder className="w-9 h-9 text-disha-purple mx-auto opacity-75" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {q ? "No matching coaching folders" : "No coaching folders yet"}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {q ? "Try a different search term." : "Create your first coaching institute folder to organize exams and test series."}
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {visibleCoachings.map((coaching, idx) => {
              const examCount = exams.filter((e) => e.coachingId === coaching.id).length;
              const seriesCount = seriesList.filter((s) => s.coachingId === coaching.id).length;

              return (
                <div
                  key={coaching.id}
                  className={`bg-white dark:bg-ink-800 border rounded-2xl p-3.5 flex flex-col justify-between gap-3 transition-ui hover:border-disha-purple/40 ${
                    coaching.isActive
                      ? "border-slate-200 dark:border-ink-600"
                      : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => goLevel2(coaching.id)}
                    className="flex items-center gap-3 text-left w-full cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 group-hover:bg-disha-purple/15">
                      <Folder className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">#{idx + 1}</span>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {coaching.name}
                        </h4>
                        {!coaching.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                            Hidden
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {coaching.description ? `${coaching.description} · ` : ""}
                        {examCount} exam folders · {seriesCount} series
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-disha-purple shrink-0" />
                  </button>

                  {canManage && (
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-ink-700">
                      <button
                        type="button"
                        onClick={() => goLevel2(coaching.id)}
                        className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <FolderOpen className="w-3.5 h-3.5" /> Open Folder
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || Boolean(q)}
                          onClick={() => moveCoaching(coaching.id, -1)}
                          aria-label={`Move ${coaching.name} up`}
                          title="Move up"
                          className={iconBtnCls}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === visibleCoachings.length - 1 || Boolean(q)}
                          onClick={() => moveCoaching(coaching.id, 1)}
                          aria-label={`Move ${coaching.name} down`}
                          title="Move down"
                          className={iconBtnCls}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCoachingActive(coaching)}
                          aria-label={coaching.isActive ? `Hide ${coaching.name}` : `Show ${coaching.name}`}
                          className={iconBtnCls}
                        >
                          {coaching.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-500" />}
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${coaching.name}`}
                          onClick={() =>
                            setModal({
                              kind: "coaching",
                              id: coaching.id,
                              name: coaching.name,
                              description: coaching.description || "",
                              isActive: coaching.isActive,
                            })
                          }
                          className={iconBtnCls}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${coaching.name}`}
                          onClick={() =>
                            setPendingDelete({ kind: "coaching", id: coaching.id, label: coaching.name })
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
        )
      )}

      {/* ── LEVEL 2: EXAM FOLDERS INSIDE SELECTED COACHING ───────────────── */}
      {currentLevel === 2 && activeCoaching && (
        visibleExams.length === 0 ? (
          <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
            <Folder className="w-9 h-9 text-indigo-500 mx-auto opacity-75" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {q ? "No matching exam folders" : `No exam folders in ${activeCoaching.name}`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add exam folders like RAS Pre, REET, Patwar inside this coaching folder.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {visibleExams.map((exam, idx) => {
              const sCount = seriesList.filter((s) => s.examId === exam.id).length;

              return (
                <div
                  key={exam.id}
                  className={`bg-white dark:bg-ink-800 border rounded-2xl p-3.5 flex flex-col justify-between gap-3 transition-ui hover:border-disha-purple/40 ${
                    exam.isActive
                      ? "border-slate-200 dark:border-ink-600"
                      : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => goLevel3(activeCoaching.id, exam.id)}
                    className="flex items-center gap-3 text-left w-full cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Folder className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">#{idx + 1}</span>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {exam.examName}
                        </h4>
                        {!exam.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                            Hidden
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {exam.description ? `${exam.description} · ` : ""}
                        {sCount} test series
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-disha-purple shrink-0" />
                  </button>

                  {canManage && (
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-ink-700">
                      <button
                        type="button"
                        onClick={() => goLevel3(activeCoaching.id, exam.id)}
                        className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <FolderOpen className="w-3.5 h-3.5" /> Open Exam
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || Boolean(q)}
                          onClick={() => moveExam(exam.id, -1)}
                          aria-label={`Move ${exam.examName} up`}
                          title="Move up"
                          className={iconBtnCls}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === visibleExams.length - 1 || Boolean(q)}
                          onClick={() => moveExam(exam.id, 1)}
                          aria-label={`Move ${exam.examName} down`}
                          title="Move down"
                          className={iconBtnCls}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExamActive(exam)}
                          aria-label={exam.isActive ? `Hide ${exam.examName}` : `Show ${exam.examName}`}
                          className={iconBtnCls}
                        >
                          {exam.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-500" />}
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${exam.examName}`}
                          onClick={() =>
                            setModal({
                              kind: "exam",
                              id: exam.id,
                              coachingId: exam.coachingId,
                              examName: exam.examName,
                              description: exam.description || "",
                              isActive: exam.isActive,
                            })
                          }
                          className={iconBtnCls}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${exam.examName}`}
                          onClick={() =>
                            setPendingDelete({ kind: "exam", id: exam.id, label: exam.examName })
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
        )
      )}

      {/* ── LEVEL 3: TEST SERIES INSIDE SELECTED EXAM FOLDER ─────────────── */}
      {currentLevel === 3 && activeCoaching && activeExam && (
        visibleSeries.length === 0 ? (
          <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
            <Layers className="w-9 h-9 text-disha-purple mx-auto opacity-75" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {q ? "No matching test series" : `No test series in ${activeExam.examName}`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Create a test series inside this exam folder, then add or link live tests.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleSeries.map((series, idx) => {
              const linkedCount = linkedTestsForSeries(series).length;

              return (
                <div
                  key={series.id}
                  className={`bg-white dark:bg-ink-800 border rounded-2xl p-3.5 space-y-3 transition-ui hover:border-disha-purple/40 ${
                    series.isActive
                      ? "border-slate-200 dark:border-ink-600"
                      : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => goLevel4(activeCoaching.id, activeExam.id, series.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <div className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                        <Layers className="w-5 h-5" />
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
                  </div>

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
                          onClick={() => onCreateTestInSeries(series)}
                          className="h-8 px-3 rounded-xl bg-disha-purple text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1 hover:bg-disha-purple-deep"
                        >
                          <FlaskConical className="w-3.5 h-3.5" /> New Test
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || Boolean(q)}
                          onClick={() => moveSeries(series.id, -1)}
                          aria-label={`Move ${series.seriesName} up`}
                          title="Move up"
                          className={iconBtnCls}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === visibleSeries.length - 1 || Boolean(q)}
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
        )
      )}

      {/* ── LEVEL 4: TESTS INSIDE SELECTED TEST SERIES ───────────────────── */}
      {currentLevel === 4 && activeSeries && (
        <div className="space-y-3">
          {canManage && showLinkPicker && (
            <div className="bg-white dark:bg-ink-800 border-2 border-disha-purple/30 rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Test to link"
                value={linkTestId}
                onChange={(e) => setLinkTestId(e.target.value)}
                className={`${inputCls} flex-1 min-w-[200px]`}
              >
                <option value="">Select an existing live test to add…</option>
                {unlinkedTests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.questionCount} Qs)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!linkTestId}
                onClick={handleLinkTest}
                className="h-9 px-4 bg-disha-purple disabled:opacity-45 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5" /> Link to Series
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

          {visibleTests.length === 0 ? (
            <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
              <FileText className="w-9 h-9 text-disha-purple mx-auto opacity-75" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {q ? "No matching tests" : `No tests in ${activeSeries.seriesName} yet`}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Use &ldquo;New Test&rdquo; or &ldquo;Link Test&rdquo; above to add tests here.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {visibleTests.map((test, idx) => (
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
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-900 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-300">
                          {test.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {test.questionCount} Qs · {test.durationMinutes} min · {test.totalMarks} marks
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0 || Boolean(q)}
                          onClick={() => moveTestInSeries(test.id, -1)}
                          aria-label={`Move ${test.title} up`}
                          title="Move test up"
                          className={iconBtnCls}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === visibleTests.length - 1 || Boolean(q)}
                          onClick={() => moveTestInSeries(test.id, 1)}
                          aria-label={`Move ${test.title} down`}
                          title="Move test down"
                          className={iconBtnCls}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {otherSeries.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setMovingTest({
                                testId: test.id,
                                targetSeriesId: otherSeries[0].id,
                              })
                            }
                            aria-label={`Move ${test.title} to another series`}
                            title="Move to another series"
                            className={iconBtnCls}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Unlink ${test.title}`}
                          title="Remove from series"
                          onClick={() => handleUnlinkTest(test)}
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
                        value={movingTest.targetSeriesId}
                        onChange={(e) =>
                          setMovingTest((m) => (m ? { ...m, targetSeriesId: e.target.value } : null))
                        }
                        className={`${inputCls} flex-1 min-w-[200px]`}
                      >
                        {otherSeries.map((os) => {
                          const cName = coachings.find((c) => c.id === os.coachingId)?.name || "";
                          const eName = exams.find((e) => e.id === os.examId)?.examName || "";
                          return (
                            <option key={os.id} value={os.id}>
                              {cName} › {eName} › {os.seriesName}
                            </option>
                          );
                        })}
                      </select>
                      <button
                        type="button"
                        onClick={handleMoveTestToSeries}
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
          )}
        </div>
      )}

      {/* ── CREATE / EDIT MODAL (COACHING / EXAM / SERIES) ───────────────── */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl shadow-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                {modal.kind === "coaching" && <Folder className="w-4 h-4 text-disha-purple" />}
                {modal.kind === "exam" && <Folder className="w-4 h-4 text-indigo-500" />}
                {modal.kind === "series" && <Layers className="w-4 h-4 text-disha-purple" />}
                {modal.kind === "coaching"
                  ? modal.id
                    ? "Edit Coaching Folder"
                    : "New Coaching Folder"
                  : modal.kind === "exam"
                    ? modal.id
                      ? "Edit Exam Folder"
                      : "New Exam Folder"
                    : modal.id
                      ? "Edit Test Series"
                      : "New Test Series"}
              </h4>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modal.kind === "coaching" && (
              <div className="space-y-3">
                <div>
                  <label className={labelCls}>Institute Name</label>
                  <input
                    aria-label="Coaching name"
                    value={modal.name}
                    onChange={(e) => setModal({ ...modal, name: e.target.value })}
                    placeholder="e.g. Utkarsh Classes"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Description (optional)</label>
                  <input
                    aria-label="Coaching description"
                    value={modal.description}
                    onChange={(e) => setModal({ ...modal, description: e.target.value })}
                    placeholder="e.g. RAS, REET & Rajasthan GK Mock Tests"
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
                  <label className={labelCls}>Coaching Folder</label>
                  <select
                    aria-label="Exam coaching"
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
                  <label className={labelCls}>Exam Folder Name</label>
                  <input
                    aria-label="Exam name"
                    value={modal.examName}
                    onChange={(e) => setModal({ ...modal, examName: e.target.value })}
                    placeholder="e.g. RAS Pre"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Description (optional)</label>
                  <input
                    aria-label="Exam description"
                    value={modal.description}
                    onChange={(e) => setModal({ ...modal, description: e.target.value })}
                    placeholder="Optional note"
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

            {modal.kind === "series" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls}>Coaching Folder</label>
                    <select
                      aria-label="Series coaching"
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
                    <label className={labelCls}>Exam Folder</label>
                    <select
                      aria-label="Series exam"
                      value={modal.examId}
                      onChange={(e) => setModal({ ...modal, examId: e.target.value })}
                      className={inputCls}
                    >
                      <option value="">Select exam</option>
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
                  <label className={labelCls}>Series Name</label>
                  <input
                    aria-label="Series name"
                    value={modal.seriesName}
                    onChange={(e) => setModal({ ...modal, seriesName: e.target.value })}
                    placeholder="e.g. RAS Pre 2026 Batch"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls}>Badge (optional)</label>
                    <input
                      aria-label="Series badge"
                      value={modal.badge}
                      onChange={(e) => setModal({ ...modal, badge: e.target.value })}
                      placeholder="e.g. New / 2026"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Description (optional)</label>
                    <input
                      aria-label="Series description"
                      value={modal.description}
                      onChange={(e) => setModal({ ...modal, description: e.target.value })}
                      placeholder="e.g. 15 Full Mocks"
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

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-ink-700">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-ink-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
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
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete Folder / Series"
        message={
          pendingDelete?.kind === "coaching"
            ? `Delete "${pendingDelete.label}"? All exam folders and test series inside it will also be removed.`
            : pendingDelete?.kind === "exam"
              ? `Delete "${pendingDelete.label}"? All test series inside this exam folder will also be removed.`
              : `Delete "${pendingDelete?.label || "this series"}"? Linked live tests themselves will not be deleted.`
        }
        isDeleting={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};
