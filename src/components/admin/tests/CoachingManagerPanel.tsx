import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  BookOpen,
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
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  Eye,
  EyeOff,
  Check,
  X,
  ArrowRightLeft,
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

const inputCls =
  "w-full px-3 py-2 rounded-xl bg-white dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple";
const labelCls = "text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1";
const iconBtnCls =
  "h-7 w-7 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-disha-purple/50 hover:text-disha-purple disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-ui";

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
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);

  // Expanded folders
  const [expandedCoachings, setExpandedCoachings] = useState<Set<string>>(new Set());
  const [expandedExams, setExpandedExams] = useState<Set<string>>(new Set());
  const [hasInitializedExpand, setHasInitializedExpand] = useState(false);

  // Scoped create/edit forms
  const [showAddCoaching, setShowAddCoaching] = useState(false);
  const [coachingForm, setCoachingForm] = useState<{
    id: string | null;
    name: string;
    description: string;
    isActive: boolean;
  }>({ id: null, name: "", description: "", isActive: true });

  const [examForm, setExamForm] = useState<{
    openForCoachingId: string | null;
    id: string | null;
    coachingId: string;
    examName: string;
    description: string;
    isActive: boolean;
  }>({
    openForCoachingId: null,
    id: null,
    coachingId: "",
    examName: "",
    description: "",
    isActive: true,
  });

  const [seriesForm, setSeriesForm] = useState<{
    openForExamId: string | null;
    id: string | null;
    coachingId: string;
    examId: string;
    seriesName: string;
    description: string;
    badge: string;
    isActive: boolean;
  }>({
    openForExamId: null,
    id: null,
    coachingId: "",
    examId: "",
    seriesName: "",
    description: "",
    badge: "",
    isActive: true,
  });

  // Linking & moving tests inside a series
  const [linkSeriesId, setLinkSeriesId] = useState<string | null>(null);
  const [linkTestId, setLinkTestId] = useState("");
  const [movingTest, setMovingTest] = useState<{
    fromSeriesId: string;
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
      const sortedCoachings = [...c].sort((a, b) => (a.order || 0) - (b.order || 0));
      const sortedExams = [...e].sort((a, b) => (a.order || 0) - (b.order || 0));
      const sortedSeries = [...s].sort((a, b) => (a.order || 0) - (b.order || 0));
      setCoachings(sortedCoachings);
      setExams(sortedExams);
      setSeriesList(sortedSeries);

      if (!hasInitializedExpand && sortedCoachings.length > 0) {
        const firstCoachingId = sortedCoachings[0].id;
        setExpandedCoachings(new Set([firstCoachingId]));
        const firstExam = sortedExams.find((ex) => ex.coachingId === firstCoachingId);
        if (firstExam) {
          setExpandedExams(new Set([firstExam.id]));
        }
        setHasInitializedExpand(true);
      }
    } finally {
      setLoading(false);
    }
  }, [hasInitializedExpand]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const orderedCoachings = useMemo(
    () => [...coachings].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [coachings]
  );

  const examsByCoaching = useMemo(() => {
    const map = new Map<string, CoachingExam[]>();
    for (const ex of [...exams].sort((a, b) => (a.order || 0) - (b.order || 0))) {
      const list = map.get(ex.coachingId) || [];
      list.push(ex);
      map.set(ex.coachingId, list);
    }
    return map;
  }, [exams]);

  const seriesByExam = useMemo(() => {
    const map = new Map<string, CoachingTestSeries[]>();
    for (const sr of [...seriesList].sort((a, b) => (a.order || 0) - (b.order || 0))) {
      const list = map.get(sr.examId) || [];
      list.push(sr);
      map.set(sr.examId, list);
    }
    return map;
  }, [seriesList]);

  const toggleCoachingExpand = (id: string) => {
    setExpandedCoachings((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExamExpand = (id: string) => {
    setExpandedExams((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedCoachings(new Set(coachings.map((c) => c.id)));
    setExpandedExams(new Set(exams.map((e) => e.id)));
  };

  const collapseAll = () => {
    setExpandedCoachings(new Set());
    setExpandedExams(new Set());
  };

  // ── Coaching CRUD & Reorder ────────────────────────────────────────────────
  const saveCoaching = async () => {
    if (!coachingForm.name.trim()) return;
    if (coachingForm.id) {
      await hierarchyStorage.updateCoaching(coachingForm.id, {
        name: coachingForm.name.trim(),
        description: coachingForm.description.trim() || undefined,
        isActive: coachingForm.isActive,
      });
      triggerAdminToast("edit", "Coaching updated", coachingForm.name.trim());
    } else {
      const created = await hierarchyStorage.addCoaching({
        name: coachingForm.name.trim(),
        description: coachingForm.description.trim() || undefined,
        isActive: coachingForm.isActive,
        order: coachings.length,
      });
      setExpandedCoachings((prev) => new Set(prev).add(created.id));
      triggerAdminToast("add", "Coaching folder added", coachingForm.name.trim());
    }
    setCoachingForm({ id: null, name: "", description: "", isActive: true });
    setShowAddCoaching(false);
    await loadAll();
  };

  const moveCoaching = async (id: string, dir: -1 | 1) => {
    const next = moveItemById(orderedCoachings, id, dir);
    if (next === orderedCoachings) return;
    const optimistic = next.map((c, idx) => ({ ...c, order: idx }));
    setCoachings(optimistic);
    if (typeof hierarchyStorage.reorderCoachings === "function") {
      await hierarchyStorage.reorderCoachings(next.map((c) => c.id));
    } else {
      for (let i = 0; i < next.length; i++) {
        await hierarchyStorage.updateCoaching(next[i].id, { order: i });
      }
    }
    triggerAdminToast("edit", "Order updated", "Coaching folder order saved");
  };

  const toggleCoachingActive = async (c: Coaching) => {
    await hierarchyStorage.updateCoaching(c.id, { isActive: !c.isActive });
    await loadAll();
    triggerAdminToast("edit", c.isActive ? "Hidden from students" : "Visible to students", c.name);
  };

  // ── Exam CRUD & Reorder ────────────────────────────────────────────────────
  const saveExam = async () => {
    if (!examForm.examName.trim() || !examForm.coachingId) return;
    if (examForm.id) {
      await hierarchyStorage.updateCoachingExam(examForm.id, {
        examName: examForm.examName.trim(),
        coachingId: examForm.coachingId,
        description: examForm.description.trim() || undefined,
        isActive: examForm.isActive,
      });
      triggerAdminToast("edit", "Exam folder updated", examForm.examName.trim());
    } else {
      const siblingCount = (examsByCoaching.get(examForm.coachingId) || []).length;
      const created = await hierarchyStorage.addCoachingExam({
        coachingId: examForm.coachingId,
        examName: examForm.examName.trim(),
        description: examForm.description.trim() || undefined,
        isActive: examForm.isActive,
        order: siblingCount,
      });
      setExpandedCoachings((prev) => new Set(prev).add(examForm.coachingId));
      setExpandedExams((prev) => new Set(prev).add(created.id));
      triggerAdminToast("add", "Exam folder added", examForm.examName.trim());
    }
    setExamForm({
      openForCoachingId: null,
      id: null,
      coachingId: "",
      examName: "",
      description: "",
      isActive: true,
    });
    await loadAll();
  };

  const moveExam = async (coachingId: string, examId: string, dir: -1 | 1) => {
    const siblings = examsByCoaching.get(coachingId) || [];
    const next = moveItemById(siblings, examId, dir);
    if (next === siblings) return;
    const rank = new Map(next.map((e, idx) => [e.id, idx]));
    setExams((prev) =>
      prev.map((e) => (rank.has(e.id) ? { ...e, order: rank.get(e.id)! } : e))
    );
    if (typeof hierarchyStorage.reorderCoachingExams === "function") {
      await hierarchyStorage.reorderCoachingExams(coachingId, next.map((e) => e.id));
    } else {
      for (let i = 0; i < next.length; i++) {
        await hierarchyStorage.updateCoachingExam(next[i].id, { order: i });
      }
    }
    triggerAdminToast("edit", "Order updated", "Exam folder order saved");
  };

  const toggleExamActive = async (e: CoachingExam) => {
    await hierarchyStorage.updateCoachingExam(e.id, { isActive: !e.isActive });
    await loadAll();
    triggerAdminToast("edit", e.isActive ? "Hidden from students" : "Visible to students", e.examName);
  };

  // ── Series CRUD & Reorder ──────────────────────────────────────────────────
  const saveSeries = async () => {
    if (!seriesForm.seriesName.trim() || !seriesForm.coachingId || !seriesForm.examId) return;
    if (seriesForm.id) {
      await hierarchyStorage.updateCoachingTestSeries(seriesForm.id, {
        seriesName: seriesForm.seriesName.trim(),
        coachingId: seriesForm.coachingId,
        examId: seriesForm.examId,
        description: seriesForm.description.trim() || undefined,
        badge: seriesForm.badge.trim() || undefined,
        isActive: seriesForm.isActive,
      });
      triggerAdminToast("edit", "Test series updated", seriesForm.seriesName.trim());
    } else {
      const siblingCount = (seriesByExam.get(seriesForm.examId) || []).length;
      await hierarchyStorage.addCoachingTestSeries({
        coachingId: seriesForm.coachingId,
        examId: seriesForm.examId,
        seriesName: seriesForm.seriesName.trim(),
        description: seriesForm.description.trim() || undefined,
        badge: seriesForm.badge.trim() || undefined,
        testIds: [],
        isActive: seriesForm.isActive,
        order: siblingCount,
      });
      setExpandedCoachings((prev) => new Set(prev).add(seriesForm.coachingId));
      setExpandedExams((prev) => new Set(prev).add(seriesForm.examId));
      triggerAdminToast("add", "Test series added", seriesForm.seriesName.trim());
    }
    setSeriesForm({
      openForExamId: null,
      id: null,
      coachingId: "",
      examId: "",
      seriesName: "",
      description: "",
      badge: "",
      isActive: true,
    });
    await loadAll();
  };

  const moveSeries = async (coachingId: string, examId: string, seriesId: string, dir: -1 | 1) => {
    const siblings = seriesByExam.get(examId) || [];
    const next = moveItemById(siblings, seriesId, dir);
    if (next === siblings) return;
    const rank = new Map(next.map((s, idx) => [s.id, idx]));
    setSeriesList((prev) =>
      prev.map((s) => (rank.has(s.id) ? { ...s, order: rank.get(s.id)! } : s))
    );
    if (typeof hierarchyStorage.reorderCoachingTestSeries === "function") {
      await hierarchyStorage.reorderCoachingTestSeries(
        coachingId,
        examId,
        next.map((s) => s.id)
      );
    } else {
      for (let i = 0; i < next.length; i++) {
        await hierarchyStorage.updateCoachingTestSeries(next[i].id, { order: i });
      }
    }
    triggerAdminToast("edit", "Order updated", "Test series order saved");
  };

  const toggleSeriesActive = async (s: CoachingTestSeries) => {
    await hierarchyStorage.updateCoachingTestSeries(s.id, { isActive: !s.isActive });
    await loadAll();
    triggerAdminToast("edit", s.isActive ? "Hidden from students" : "Visible to students", s.seriesName);
  };

  // ── Delete Confirmation ────────────────────────────────────────────────────
  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "coaching") await hierarchyStorage.deleteCoaching(pendingDelete.id);
      else if (pendingDelete.kind === "exam") await hierarchyStorage.deleteCoachingExam(pendingDelete.id);
      else await hierarchyStorage.deleteCoachingTestSeries(pendingDelete.id);
      triggerAdminToast("delete", "Deleted", `${pendingDelete.label} removed`);
      await loadAll();
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  // ── Tests inside Series (Link, Unlink, Reorder, Move) ──────────────────────
  const linkedTestsForSeries = (series: CoachingTestSeries): LiveTest[] => {
    const matched = liveTests.filter((t) => testBelongsToSeries(t, series.id, series.testIds || []));
    return sortTestsBySeriesOrder(matched, series.testIds || []);
  };

  const handleLink = async (series: CoachingTestSeries) => {
    const test = liveTests.find((t) => t.id === linkTestId);
    if (!test) return;
    const orderedIds = Array.from(
      new Set([
        ...linkedTestsForSeries(series).map((t) => t.id),
        test.id,
      ])
    );
    await hierarchyStorage.updateCoachingTestSeries(series.id, {
      testIds: orderedIds,
    });
    await saveLiveTest({
      ...test,
      coachingId: series.coachingId,
      examId: series.examId,
      seriesId: series.id,
    });
    setLinkTestId("");
    setLinkSeriesId(null);
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("add", "Test linked", `"${test.title}" added to ${series.seriesName}`);
  };

  const handleUnlink = async (series: CoachingTestSeries, test: LiveTest) => {
    const remainingIds = linkedTestsForSeries(series)
      .filter((t) => t.id !== test.id)
      .map((t) => t.id);
    await hierarchyStorage.updateCoachingTestSeries(series.id, {
      testIds: remainingIds,
    });
    if (test.seriesId === series.id) {
      await saveLiveTest({
        ...test,
        coachingId: undefined,
        examId: undefined,
        seriesId: undefined,
      });
    }
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("delete", "Test unlinked", `"${test.title}" removed from ${series.seriesName}`);
  };

  const moveTestInSeries = async (series: CoachingTestSeries, testId: string, dir: -1 | 1) => {
    const currentOrdered = linkedTestsForSeries(series);
    const next = moveItemById(currentOrdered, testId, dir);
    if (next === currentOrdered) return;
    const nextIds = next.map((t) => t.id);
    setSeriesList((prev) =>
      prev.map((s) => (s.id === series.id ? { ...s, testIds: nextIds } : s))
    );
    await hierarchyStorage.updateCoachingTestSeries(series.id, { testIds: nextIds });
    triggerAdminToast("edit", "Test order updated", series.seriesName);
  };

  const handleMoveTestToSeries = async () => {
    if (!movingTest || !movingTest.targetSeriesId) return;
    const fromSeries = seriesList.find((s) => s.id === movingTest.fromSeriesId);
    const targetSeries = seriesList.find((s) => s.id === movingTest.targetSeriesId);
    const test = liveTests.find((t) => t.id === movingTest.testId);
    if (!fromSeries || !targetSeries || !test || fromSeries.id === targetSeries.id) {
      setMovingTest(null);
      return;
    }

    const fromRemaining = linkedTestsForSeries(fromSeries)
      .filter((t) => t.id !== test.id)
      .map((t) => t.id);
    await hierarchyStorage.updateCoachingTestSeries(fromSeries.id, { testIds: fromRemaining });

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
      <div className="py-10 flex flex-col items-center gap-2 text-xs font-semibold text-slate-400">
        <RefreshCw className="w-5 h-5 animate-spin text-disha-purple" /> Loading coaching hierarchy…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Folder Manager Header */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-disha-purple" /> Coaching Folder Hierarchy
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {orderedCoachings.length} Coachings · {exams.length} Exam Folders · {seriesList.length} Test Series
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {orderedCoachings.length > 0 && (
            <>
              <button
                type="button"
                onClick={expandAll}
                className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-ink-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-disha-purple cursor-pointer"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-ink-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-disha-purple cursor-pointer"
              >
                Collapse All
              </button>
            </>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setCoachingForm({ id: null, name: "", description: "", isActive: true });
                setShowAddCoaching((v) => !v);
              }}
              className="h-8 px-3 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 shadow-sm hover:bg-disha-purple-deep transition-ui"
            >
              <Plus className="w-3.5 h-3.5" /> New Coaching Folder
            </button>
          )}
        </div>
      </div>

      {/* Add / Edit Coaching Form */}
      {canManage && (showAddCoaching || coachingForm.id) && (
        <section className="bg-white dark:bg-ink-800 border-2 border-disha-purple/30 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-disha-purple" />
              {coachingForm.id ? "Edit Coaching Folder" : "Create Coaching Folder"}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowAddCoaching(false);
                setCoachingForm({ id: null, name: "", description: "", isActive: true });
              }}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Close coaching form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-end">
            <div>
              <label className={labelCls}>Institute Name</label>
              <input
                aria-label="Coaching name"
                value={coachingForm.name}
                onChange={(e) => setCoachingForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Utkarsh Classes"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Description (optional)</label>
              <input
                aria-label="Coaching description"
                value={coachingForm.description}
                onChange={(e) => setCoachingForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="e.g. RAS, REET & Rajasthan GK Mock Tests"
                className={inputCls}
              />
            </div>
            <button
              type="button"
              onClick={saveCoaching}
              disabled={!coachingForm.name.trim()}
              className="h-9 px-4 bg-disha-purple disabled:opacity-40 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" /> {coachingForm.id ? "Save Changes" : "Create Folder"}
            </button>
          </div>
        </section>
      )}

      {/* Folder Tree */}
      {orderedCoachings.length === 0 ? (
        <div className="bg-white dark:bg-ink-800 border border-dashed border-slate-300 dark:border-ink-600 rounded-2xl p-8 text-center space-y-2">
          <Building2 className="w-8 h-8 text-disha-purple mx-auto opacity-80" />
          <p className="text-sm font-bold text-slate-900 dark:text-white">No coaching folders yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click &ldquo;New Coaching Folder&rdquo; above to create your first institute folder, then add exam folders and test series inside it.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orderedCoachings.map((coaching, cIdx) => {
            const isCoachingExpanded = expandedCoachings.has(coaching.id);
            const coachingExams = examsByCoaching.get(coaching.id) || [];
            const totalSeriesInCoaching = coachingExams.reduce(
              (sum, ex) => sum + (seriesByExam.get(ex.id) || []).length,
              0
            );

            return (
              <div
                key={coaching.id}
                className={`bg-white dark:bg-ink-800 border rounded-2xl overflow-hidden transition-ui ${
                  coaching.isActive
                    ? "border-slate-200 dark:border-ink-600"
                    : "border-amber-300/60 dark:border-amber-500/30 opacity-80"
                }`}
              >
                {/* LEVEL 1: COACHING FOLDER HEADER */}
                <div className="px-3.5 py-3 flex items-center gap-2.5 bg-slate-50/70 dark:bg-ink-900/50">
                  <button
                    type="button"
                    onClick={() => toggleCoachingExpand(coaching.id)}
                    aria-label={isCoachingExpanded ? `Collapse ${coaching.name}` : `Expand ${coaching.name}`}
                    className="w-7 h-7 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-500 hover:text-disha-purple cursor-pointer shrink-0"
                  >
                    {isCoachingExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleCoachingExpand(coaching.id)}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      {isCoachingExpanded ? <FolderOpen className="w-4 h-4" /> : <Folder className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-400 tabular-nums">#{cIdx + 1}</span>
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {coaching.name}
                        </h4>
                        {!coaching.isActive && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            Hidden
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {coaching.description ? `${coaching.description} · ` : ""}
                        {coachingExams.length} exam folders · {totalSeriesInCoaching} series
                      </p>
                    </div>
                  </button>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={cIdx === 0}
                        onClick={() => moveCoaching(coaching.id, -1)}
                        aria-label={`Move ${coaching.name} up`}
                        title="Move up"
                        className={iconBtnCls}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={cIdx === orderedCoachings.length - 1}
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
                        title={coaching.isActive ? "Visible to students" : "Hidden from students"}
                        className={iconBtnCls}
                      >
                        {coaching.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-500" />}
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${coaching.name}`}
                        onClick={() => {
                          setShowAddCoaching(false);
                          setCoachingForm({
                            id: coaching.id,
                            name: coaching.name,
                            description: coaching.description || "",
                            isActive: coaching.isActive,
                          });
                        }}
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
                        className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* LEVEL 2: EXAM FOLDERS INSIDE COACHING */}
                {isCoachingExpanded && (
                  <div className="p-3.5 pt-2.5 space-y-2.5 border-t border-slate-100 dark:border-ink-700">
                    <div className="flex items-center justify-between gap-2 pl-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Exam Folders inside {coaching.name}
                      </span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() =>
                            setExamForm({
                              openForCoachingId: coaching.id,
                              id: null,
                              coachingId: coaching.id,
                              examName: "",
                              description: "",
                              isActive: true,
                            })
                          }
                          className="h-7 px-2.5 rounded-lg bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold hover:bg-disha-purple/15 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Exam Folder
                        </button>
                      )}
                    </div>

                    {/* Inline Exam Create/Edit Form scoped to this coaching */}
                    {canManage &&
                      (examForm.openForCoachingId === coaching.id ||
                        (examForm.id && exams.find((x) => x.id === examForm.id)?.coachingId === coaching.id)) && (
                        <div className="ml-2 p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-disha-purple/30 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                              <BookOpen className="w-3.5 h-3.5 text-disha-purple" />
                              {examForm.id ? "Edit Exam Folder" : `New Exam Folder in ${coaching.name}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExamForm({
                                  openForCoachingId: null,
                                  id: null,
                                  coachingId: "",
                                  examName: "",
                                  description: "",
                                  isActive: true,
                                })
                              }
                              className="text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end">
                            <div>
                              <label className={labelCls}>Coaching Folder</label>
                              <select
                                aria-label="Exam coaching"
                                value={examForm.coachingId}
                                onChange={(e) => setExamForm((f) => ({ ...f, coachingId: e.target.value }))}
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
                              <label className={labelCls}>Exam Name</label>
                              <input
                                aria-label="Exam name"
                                value={examForm.examName}
                                onChange={(e) => setExamForm((f) => ({ ...f, examName: e.target.value }))}
                                placeholder="e.g. RAS Pre"
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <label className={labelCls}>Description (optional)</label>
                              <input
                                aria-label="Exam description"
                                value={examForm.description}
                                onChange={(e) => setExamForm((f) => ({ ...f, description: e.target.value }))}
                                placeholder="Optional note"
                                className={inputCls}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={saveExam}
                              disabled={!examForm.examName.trim()}
                              className="h-9 px-3.5 bg-disha-purple disabled:opacity-40 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> {examForm.id ? "Update" : "Add"}
                            </button>
                          </div>
                        </div>
                      )}

                    {coachingExams.length === 0 ? (
                      <p className="ml-2 text-xs text-slate-400 py-2">
                        No exam folders in {coaching.name} yet.
                      </p>
                    ) : (
                      <div className="ml-2 pl-3 border-l-2 border-disha-purple/20 space-y-2.5">
                        {coachingExams.map((exam, eIdx) => {
                          const isExamExpanded = expandedExams.has(exam.id);
                          const examSeries = seriesByExam.get(exam.id) || [];

                          return (
                            <div
                              key={exam.id}
                              className={`rounded-xl border overflow-hidden ${
                                exam.isActive
                                  ? "border-slate-200 dark:border-ink-600 bg-slate-50/50 dark:bg-ink-900/40"
                                  : "border-amber-300/60 dark:border-amber-500/30 bg-amber-50/20 dark:bg-ink-900/40 opacity-80"
                              }`}
                            >
                              {/* EXAM FOLDER HEADER */}
                              <div className="px-3 py-2.5 flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleExamExpand(exam.id)}
                                  aria-label={isExamExpanded ? `Collapse ${exam.examName}` : `Expand ${exam.examName}`}
                                  className="w-6 h-6 rounded-md bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-500 hover:text-disha-purple cursor-pointer shrink-0"
                                >
                                  {isExamExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => toggleExamExpand(exam.id)}
                                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                    <BookOpen className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                        {eIdx + 1}.
                                      </span>
                                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                        {exam.examName}
                                      </span>
                                      {!exam.isActive && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                                          Hidden
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate">
                                      {exam.description ? `${exam.description} · ` : ""}
                                      {examSeries.length} test series
                                    </p>
                                  </div>
                                </button>

                                {canManage && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={eIdx === 0}
                                      onClick={() => moveExam(coaching.id, exam.id, -1)}
                                      aria-label={`Move ${exam.examName} up`}
                                      title="Move up"
                                      className={iconBtnCls}
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={eIdx === coachingExams.length - 1}
                                      onClick={() => moveExam(coaching.id, exam.id, 1)}
                                      aria-label={`Move ${exam.examName} down`}
                                      title="Move down"
                                      className={iconBtnCls}
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleExamActive(exam)}
                                      aria-label={exam.isActive ? `Hide ${exam.examName}` : `Show ${exam.examName}`}
                                      className={iconBtnCls}
                                    >
                                      {exam.isActive ? (
                                        <Eye className="w-3 h-3" />
                                      ) : (
                                        <EyeOff className="w-3 h-3 text-amber-500" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Edit ${exam.examName}`}
                                      onClick={() =>
                                        setExamForm({
                                          openForCoachingId: coaching.id,
                                          id: exam.id,
                                          coachingId: exam.coachingId,
                                          examName: exam.examName,
                                          description: exam.description || "",
                                          isActive: exam.isActive,
                                        })
                                      }
                                      className={iconBtnCls}
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Delete ${exam.examName}`}
                                      onClick={() =>
                                        setPendingDelete({ kind: "exam", id: exam.id, label: exam.examName })
                                      }
                                      className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* LEVEL 3: TEST SERIES INSIDE EXAM FOLDER */}
                              {isExamExpanded && (
                                <div className="px-3 pb-3 pt-2 border-t border-slate-200/70 dark:border-ink-700 space-y-2.5 bg-white/70 dark:bg-ink-800/40">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                      Test Series in {exam.examName}
                                    </span>
                                    {canManage && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSeriesForm({
                                            openForExamId: exam.id,
                                            id: null,
                                            coachingId: coaching.id,
                                            examId: exam.id,
                                            seriesName: "",
                                            description: "",
                                            badge: "",
                                            isActive: true,
                                          })
                                        }
                                        className="h-7 px-2.5 rounded-lg bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold hover:bg-disha-purple/15 cursor-pointer inline-flex items-center gap-1"
                                      >
                                        <Plus className="w-3 h-3" /> Add Test Series
                                      </button>
                                    )}
                                  </div>

                                  {/* Inline Series Create/Edit Form */}
                                  {canManage &&
                                    (seriesForm.openForExamId === exam.id ||
                                      (seriesForm.id &&
                                        seriesList.find((x) => x.id === seriesForm.id)?.examId === exam.id)) && (
                                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-disha-purple/30 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                          <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                                            <Layers className="w-3.5 h-3.5 text-disha-purple" />
                                            {seriesForm.id ? "Edit Test Series" : `New Test Series in ${exam.examName}`}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSeriesForm({
                                                openForExamId: null,
                                                id: null,
                                                coachingId: "",
                                                examId: "",
                                                seriesName: "",
                                                description: "",
                                                badge: "",
                                                isActive: true,
                                              })
                                            }
                                            className="text-slate-400 hover:text-slate-600 cursor-pointer"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                                          <div>
                                            <label className={labelCls}>Coaching Folder</label>
                                            <select
                                              aria-label="Series coaching"
                                              value={seriesForm.coachingId}
                                              onChange={(e) => {
                                                const nextCid = e.target.value;
                                                const nextExams = examsByCoaching.get(nextCid) || [];
                                                setSeriesForm((f) => ({
                                                  ...f,
                                                  coachingId: nextCid,
                                                  examId: nextExams[0]?.id || "",
                                                }));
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
                                              value={seriesForm.examId}
                                              onChange={(e) =>
                                                setSeriesForm((f) => ({ ...f, examId: e.target.value }))
                                              }
                                              className={inputCls}
                                            >
                                              <option value="">Select exam</option>
                                              {(examsByCoaching.get(seriesForm.coachingId) || []).map((ex) => (
                                                <option key={ex.id} value={ex.id}>
                                                  {ex.examName}
                                                </option>
                                              ))}
                                            </select>
                                          </div>
                                          <div>
                                            <label className={labelCls}>Series Name</label>
                                            <input
                                              aria-label="Series name"
                                              value={seriesForm.seriesName}
                                              onChange={(e) =>
                                                setSeriesForm((f) => ({ ...f, seriesName: e.target.value }))
                                              }
                                              placeholder="e.g. RAS Pre 2026 Batch"
                                              className={inputCls}
                                            />
                                          </div>
                                          <div>
                                            <label className={labelCls}>Badge (optional)</label>
                                            <input
                                              aria-label="Series badge"
                                              value={seriesForm.badge}
                                              onChange={(e) =>
                                                setSeriesForm((f) => ({ ...f, badge: e.target.value }))
                                              }
                                              placeholder="e.g. New / 2026"
                                              className={inputCls}
                                            />
                                          </div>
                                        </div>
                                        <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-end">
                                          <div>
                                            <label className={labelCls}>Description (optional)</label>
                                            <input
                                              aria-label="Series description"
                                              value={seriesForm.description}
                                              onChange={(e) =>
                                                setSeriesForm((f) => ({ ...f, description: e.target.value }))
                                              }
                                              placeholder="e.g. 15 full-length tests with detailed solutions"
                                              className={inputCls}
                                            />
                                          </div>
                                          <button
                                            type="button"
                                            onClick={saveSeries}
                                            disabled={!seriesForm.seriesName.trim() || !seriesForm.examId}
                                            className="h-9 px-4 bg-disha-purple disabled:opacity-40 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                                          >
                                            <Check className="w-3.5 h-3.5" /> {seriesForm.id ? "Update Series" : "Add Series"}
                                          </button>
                                        </div>
                                      </div>
                                    )}

                                  {examSeries.length === 0 ? (
                                    <p className="text-xs text-slate-400 py-1.5">
                                      No test series in {exam.examName} yet.
                                    </p>
                                  ) : (
                                    <div className="space-y-2">
                                      {examSeries.map((series, sIdx) => {
                                        const linked = linkedTestsForSeries(series);
                                        const unlinked = liveTests.filter(
                                          (t) => !testBelongsToSeries(t, series.id, series.testIds || [])
                                        );
                                        const otherSeries = seriesList.filter((s) => s.id !== series.id);

                                        return (
                                          <div
                                            key={series.id}
                                            className={`p-3 rounded-xl border space-y-2.5 ${
                                              series.isActive
                                                ? "border-slate-200 dark:border-ink-600 bg-slate-50/70 dark:bg-ink-900"
                                                : "border-amber-300/60 dark:border-amber-500/30 bg-amber-50/20 dark:bg-ink-900 opacity-80"
                                            }`}
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                                    {sIdx + 1}.
                                                  </span>
                                                  <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                                    {series.seriesName}
                                                  </span>
                                                  {series.badge && (
                                                    <span className="px-1.5 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black">
                                                      {series.badge}
                                                    </span>
                                                  )}
                                                  {!series.isActive && (
                                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 text-[10px] font-bold">
                                                      Hidden
                                                    </span>
                                                  )}
                                                </div>
                                                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                                  {series.description ? `${series.description} · ` : ""}
                                                  {linked.length} {linked.length === 1 ? "test" : "tests"}
                                                </p>
                                              </div>

                                              {canManage && (
                                                <div className="flex items-center gap-1 shrink-0 flex-wrap">
                                                  <button
                                                    type="button"
                                                    onClick={() => onCreateTestInSeries(series)}
                                                    className="h-7 px-2.5 rounded-lg bg-disha-purple text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1 hover:bg-disha-purple-deep"
                                                  >
                                                    <FlaskConical className="w-3.5 h-3.5" /> New Test
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={sIdx === 0}
                                                    onClick={() =>
                                                      moveSeries(coaching.id, exam.id, series.id, -1)
                                                    }
                                                    aria-label={`Move ${series.seriesName} up`}
                                                    title="Move up"
                                                    className={iconBtnCls}
                                                  >
                                                    <ArrowUp className="w-3 h-3" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    disabled={sIdx === examSeries.length - 1}
                                                    onClick={() =>
                                                      moveSeries(coaching.id, exam.id, series.id, 1)
                                                    }
                                                    aria-label={`Move ${series.seriesName} down`}
                                                    title="Move down"
                                                    className={iconBtnCls}
                                                  >
                                                    <ArrowDown className="w-3 h-3" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => toggleSeriesActive(series)}
                                                    aria-label={
                                                      series.isActive
                                                        ? `Hide ${series.seriesName}`
                                                        : `Show ${series.seriesName}`
                                                    }
                                                    className={iconBtnCls}
                                                  >
                                                    {series.isActive ? (
                                                      <Eye className="w-3 h-3" />
                                                    ) : (
                                                      <EyeOff className="w-3 h-3 text-amber-500" />
                                                    )}
                                                  </button>
                                                  <button
                                                    type="button"
                                                    aria-label={`Edit ${series.seriesName}`}
                                                    onClick={() =>
                                                      setSeriesForm({
                                                        openForExamId: exam.id,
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
                                                    <Edit2 className="w-3 h-3" />
                                                  </button>
                                                  <button
                                                    type="button"
                                                    aria-label={`Delete ${series.seriesName}`}
                                                    onClick={() =>
                                                      setPendingDelete({
                                                        kind: "series",
                                                        id: series.id,
                                                        label: series.seriesName,
                                                      })
                                                    }
                                                    className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer hover:bg-rose-500/20"
                                                  >
                                                    <Trash2 className="w-3 h-3" />
                                                  </button>
                                                </div>
                                              )}
                                            </div>

                                            {/* LEVEL 4: ORDERED TESTS INSIDE SERIES */}
                                            {linked.length > 0 && (
                                              <div className="space-y-1.5 pt-1">
                                                {linked.map((t, tIdx) => (
                                                  <div
                                                    key={t.id}
                                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 text-xs"
                                                  >
                                                    <div className="min-w-0 flex-1 flex items-center gap-2">
                                                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                                                        {tIdx + 1}.
                                                      </span>
                                                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                                        {t.title}
                                                      </span>
                                                      <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                                                        {t.questionCount} Qs
                                                      </span>
                                                      {t.status === "draft" && (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-ink-900 text-slate-500 text-[10px] font-bold shrink-0">
                                                          Draft
                                                        </span>
                                                      )}
                                                    </div>
                                                    {canManage && (
                                                      <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                          type="button"
                                                          disabled={tIdx === 0}
                                                          onClick={() => moveTestInSeries(series, t.id, -1)}
                                                          aria-label={`Move ${t.title} up`}
                                                          title="Move test up"
                                                          className="h-6 w-6 rounded bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-500 hover:text-disha-purple disabled:opacity-30 cursor-pointer"
                                                        >
                                                          <ArrowUp className="w-3 h-3" />
                                                        </button>
                                                        <button
                                                          type="button"
                                                          disabled={tIdx === linked.length - 1}
                                                          onClick={() => moveTestInSeries(series, t.id, 1)}
                                                          aria-label={`Move ${t.title} down`}
                                                          title="Move test down"
                                                          className="h-6 w-6 rounded bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-500 hover:text-disha-purple disabled:opacity-30 cursor-pointer"
                                                        >
                                                          <ArrowDown className="w-3 h-3" />
                                                        </button>
                                                        {otherSeries.length > 0 && (
                                                          <button
                                                            type="button"
                                                            onClick={() =>
                                                              setMovingTest({
                                                                fromSeriesId: series.id,
                                                                testId: t.id,
                                                                targetSeriesId: otherSeries[0].id,
                                                              })
                                                            }
                                                            aria-label={`Move ${t.title} to another series`}
                                                            title="Move to another series"
                                                            className="h-6 w-6 rounded bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-500 hover:text-disha-purple cursor-pointer"
                                                          >
                                                            <ArrowRightLeft className="w-3 h-3" />
                                                          </button>
                                                        )}
                                                        <button
                                                          type="button"
                                                          aria-label={`Unlink ${t.title}`}
                                                          title="Remove from series"
                                                          onClick={() => handleUnlink(series, t)}
                                                          className="h-6 w-6 rounded bg-rose-500/10 text-rose-500 hover:text-rose-700 flex items-center justify-center cursor-pointer"
                                                        >
                                                          <Unlink className="w-3 h-3" />
                                                        </button>
                                                      </div>
                                                    )}
                                                  </div>
                                                ))}
                                              </div>
                                            )}

                                            {/* Move test to another series inline picker */}
                                            {canManage &&
                                              movingTest &&
                                              movingTest.fromSeriesId === series.id && (
                                                <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-white dark:bg-ink-800 border border-disha-purple/30">
                                                  <select
                                                    aria-label="Target series"
                                                    value={movingTest.targetSeriesId}
                                                    onChange={(e) =>
                                                      setMovingTest((m) =>
                                                        m ? { ...m, targetSeriesId: e.target.value } : null
                                                      )
                                                    }
                                                    className={`${inputCls} flex-1 min-w-[180px]`}
                                                  >
                                                    {otherSeries.map((os) => {
                                                      const cName =
                                                        coachings.find((c) => c.id === os.coachingId)?.name ||
                                                        "";
                                                      const eName =
                                                        exams.find((e) => e.id === os.examId)?.examName || "";
                                                      return (
                                                        <option key={os.id} value={os.id}>
                                                          {cName} → {eName} → {os.seriesName}
                                                        </option>
                                                      );
                                                    })}
                                                  </select>
                                                  <button
                                                    type="button"
                                                    onClick={handleMoveTestToSeries}
                                                    className="h-8 px-3 bg-disha-purple text-white rounded-lg text-[11px] font-bold cursor-pointer"
                                                  >
                                                    Move Here
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setMovingTest(null)}
                                                    className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 rounded-lg text-[11px] font-bold cursor-pointer"
                                                  >
                                                    Cancel
                                                  </button>
                                                </div>
                                              )}

                                            {/* Link existing test */}
                                            {canManage && (
                                              linkSeriesId === series.id ? (
                                                <div className="flex flex-wrap gap-2">
                                                  <select
                                                    aria-label="Test to link"
                                                    value={linkTestId}
                                                    onChange={(e) => setLinkTestId(e.target.value)}
                                                    className={`${inputCls} flex-1 min-w-[180px]`}
                                                  >
                                                    <option value="">Select an existing live test…</option>
                                                    {unlinked.map((t) => (
                                                      <option key={t.id} value={t.id}>
                                                        {t.title} ({t.questionCount} Qs)
                                                      </option>
                                                    ))}
                                                  </select>
                                                  <button
                                                    type="button"
                                                    disabled={!linkTestId}
                                                    onClick={() => handleLink(series)}
                                                    className="h-9 px-3 bg-disha-purple disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1 shrink-0"
                                                  >
                                                    <Link2 className="w-3.5 h-3.5" /> Link
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => setLinkSeriesId(null)}
                                                    className="h-9 px-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                                                  >
                                                    Cancel
                                                  </button>
                                                </div>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setLinkSeriesId(series.id);
                                                    setLinkTestId("");
                                                  }}
                                                  className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer inline-flex items-center gap-1"
                                                >
                                                  <Link2 className="w-3.5 h-3.5" /> Link existing test
                                                </button>
                                              )
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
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
