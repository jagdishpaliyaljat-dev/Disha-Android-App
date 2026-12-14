import React from "react";
import { motion } from "motion/react";
import { Coaching, CoachingExam, CoachingTestSeries, LiveTest } from "../../types";
import {
  fetchCoachings,
  addCoaching,
  updateCoaching,
  deleteCoaching,
  fetchCoachingExams,
  addCoachingExam,
  updateCoachingExam,
  deleteCoachingExam,
  fetchCoachingTestSeries,
  addCoachingTestSeries,
  updateCoachingTestSeries,
  deleteCoachingTestSeries,
} from "../../utils/coachingHierarchyStorage";
import { triggerHaptic } from "../../utils/audioFeedback";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  X,
  Plus,
  Edit2,
  Trash2,
  Building2,
  BookOpen,
  Layers,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Search,
} from "lucide-react";

interface ManageCoachingHierarchyModalProps {
  isOpen: boolean;
  onClose: () => void;
  liveTests?: LiveTest[];
}

export const ManageCoachingHierarchyModal: React.FC<ManageCoachingHierarchyModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = React.useState<"coaching" | "exam" | "series">("coaching");

  // Data State
  const [coachings, setCoachings] = React.useState<Coaching[]>([]);
  const [exams, setExams] = React.useState<CoachingExam[]>([]);
  const [seriesList, setSeriesList] = React.useState<CoachingTestSeries[]>([]);

  const [loading, setLoading] = React.useState<boolean>(false);
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [actionMessage, setActionMessage] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Selected Filters
  const [selectedCoachingId, setSelectedCoachingId] = React.useState<string>("");
  const [selectedExamId, setSelectedExamId] = React.useState<string>("");

  // Form State - Coaching
  const [editingCoachingId, setEditingCoachingId] = React.useState<string | null>(null);
  const [coachingName, setCoachingName] = React.useState<string>("");
  const [coachingDesc, setCoachingDesc] = React.useState<string>("");

  // Form State - Exam
  const [editingExamId, setEditingExamId] = React.useState<string | null>(null);
  const [examName, setExamName] = React.useState<string>("");
  const [examDesc, setExamDesc] = React.useState<string>("");

  // Form State - Series
  const [editingSeriesId, setEditingSeriesId] = React.useState<string | null>(null);
  const [seriesName, setSeriesName] = React.useState<string>("");
  const [seriesDesc, setSeriesDesc] = React.useState<string>("");
  const [seriesBadge, setSeriesBadge] = React.useState<string>("");
  const [selectedTestIds, setSelectedTestIds] = React.useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = React.useState<{
    type: "coaching" | "exam" | "series";
    id: string;
  } | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const cList = await fetchCoachings();
      setCoachings(cList);
      if (cList.length > 0 && !selectedCoachingId) {
        setSelectedCoachingId(cList[0].id);
      }

      const eList = await fetchCoachingExams();
      setExams(eList);
      if (eList.length > 0 && !selectedExamId) {
        setSelectedExamId(eList[0].id);
      }

      const sList = await fetchCoachingTestSeries();
      setSeriesList(sList);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedCoachingId, selectedExamId]);

  React.useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, loadData]);

  const filteredCoachings = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return coachings;
    return coachings.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description || "").toLowerCase().includes(q)
    );
  }, [coachings, searchQuery]);

  const filteredExams = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((eItem) => {
      if (selectedCoachingId && eItem.coachingId !== selectedCoachingId) return false;
      if (!q) return true;
      return (
        eItem.examName.toLowerCase().includes(q) ||
        (eItem.description || "").toLowerCase().includes(q)
      );
    });
  }, [exams, selectedCoachingId, searchQuery]);

  const filteredSeries = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seriesList.filter((sItem) => {
      if (selectedCoachingId && sItem.coachingId !== selectedCoachingId) return false;
      if (selectedExamId && sItem.examId !== selectedExamId) return false;
      if (!q) return true;
      return (
        sItem.seriesName.toLowerCase().includes(q) ||
        (sItem.description || "").toLowerCase().includes(q) ||
        (sItem.badge || "").toLowerCase().includes(q)
      );
    });
  }, [seriesList, selectedCoachingId, selectedExamId, searchQuery]);

  if (!isOpen) return null;

  // COACHING ACTIONS
  const handleSaveCoaching = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coachingName.trim()) return;

    if (editingCoachingId) {
      await updateCoaching(editingCoachingId, {
        name: coachingName.trim(),
        description: coachingDesc.trim(),
      });
      setActionMessage({ type: "success", text: "Coaching updated successfully." });
    } else {
      await addCoaching({
        name: coachingName.trim(),
        description: coachingDesc.trim(),
        isActive: true,
        order: coachings.length + 1,
      });
      setActionMessage({ type: "success", text: "New Coaching institute added." });
    }

    setCoachingName("");
    setCoachingDesc("");
    setEditingCoachingId(null);
    loadData();
  };

  const handleEditCoachingClick = (c: Coaching) => {
    setEditingCoachingId(c.id);
    setCoachingName(c.name);
    setCoachingDesc(c.description || "");
  };

  const handleToggleCoachingActive = async (c: Coaching) => {
    await updateCoaching(c.id, { isActive: !c.isActive });
    loadData();
  };

  const handleDeleteCoachingClick = (id: string) => {
    setPendingDelete({ type: "coaching", id });
  };

  // EXAM ACTIONS
  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examName.trim() || !selectedCoachingId) return;

    if (editingExamId) {
      await updateCoachingExam(editingExamId, {
        examName: examName.trim(),
        description: examDesc.trim(),
      });
      setActionMessage({ type: "success", text: "Exam updated successfully." });
    } else {
      await addCoachingExam({
        coachingId: selectedCoachingId,
        examName: examName.trim(),
        description: examDesc.trim(),
        isActive: true,
        order: exams.filter((x) => x.coachingId === selectedCoachingId).length + 1,
      });
      setActionMessage({ type: "success", text: "New Exam added under Coaching." });
    }

    setExamName("");
    setExamDesc("");
    setEditingExamId(null);
    loadData();
  };

  const handleEditExamClick = (eItem: CoachingExam) => {
    setEditingExamId(eItem.id);
    setExamName(eItem.examName);
    setExamDesc(eItem.description || "");
    setSelectedCoachingId(eItem.coachingId);
  };

  const handleToggleExamActive = async (eItem: CoachingExam) => {
    await updateCoachingExam(eItem.id, { isActive: !eItem.isActive });
    loadData();
  };

  const handleDeleteExamClick = (id: string) => {
    setPendingDelete({ type: "exam", id });
  };

  // SERIES ACTIONS
  const handleSaveSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!seriesName.trim() || !selectedCoachingId || !selectedExamId) return;

    if (editingSeriesId) {
      await updateCoachingTestSeries(editingSeriesId, {
        seriesName: seriesName.trim(),
        description: seriesDesc.trim(),
        badge: seriesBadge.trim(),
        testIds: selectedTestIds,
      });
      setActionMessage({ type: "success", text: "Test Series updated successfully." });
    } else {
      await addCoachingTestSeries({
        coachingId: selectedCoachingId,
        examId: selectedExamId,
        seriesName: seriesName.trim(),
        description: seriesDesc.trim(),
        badge: seriesBadge.trim(),
        testIds: selectedTestIds,
        isActive: true,
        order: seriesList.filter((s) => s.examId === selectedExamId).length + 1,
      });
      setActionMessage({ type: "success", text: "New Test Series created under Exam." });
    }

    setSeriesName("");
    setSeriesDesc("");
    setSeriesBadge("");
    setSelectedTestIds([]);
    setEditingSeriesId(null);
    loadData();
  };

  const handleEditSeriesClick = (sItem: CoachingTestSeries) => {
    setEditingSeriesId(sItem.id);
    setSeriesName(sItem.seriesName);
    setSeriesDesc(sItem.description || "");
    setSeriesBadge(sItem.badge || "");
    setSelectedTestIds(sItem.testIds || []);
    setSelectedCoachingId(sItem.coachingId);
    setSelectedExamId(sItem.examId);
  };

  const handleToggleSeriesActive = async (sItem: CoachingTestSeries) => {
    await updateCoachingTestSeries(sItem.id, { isActive: !sItem.isActive });
    loadData();
  };

  const handleDeleteSeriesClick = (id: string) => {
    setPendingDelete({ type: "series", id });
  };

  const confirmDeleteAction = async () => {
    if (!pendingDelete) return;
    const res =
      pendingDelete.type === "coaching"
        ? await deleteCoaching(pendingDelete.id)
        : pendingDelete.type === "exam"
        ? await deleteCoachingExam(pendingDelete.id)
        : await deleteCoachingTestSeries(pendingDelete.id);
    setActionMessage({
      type: res.success ? "success" : "error",
      text: res.message,
    });
    setPendingDelete(null);
    if (res.success) loadData();
  };

  const renderRowActions = (
    isActive: boolean,
    onToggle: () => void,
    onEdit: () => void,
    onDelete: () => void
  ) => (
    <div className="flex items-center justify-end gap-1.5 shrink-0">
      <button
        type="button"
        onClick={onToggle}
        className={`h-8 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
          isActive
            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
            : "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400"
        }`}
      >
        {isActive ? "Live" : "Paused"}
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label="Edit item"
        className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple flex items-center justify-center cursor-pointer transition-colors"
      >
        <Edit2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete item"
        className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex flex-col justify-end sm:justify-center p-0 sm:p-4 overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ type: "spring", stiffness: 260, damping: 28 }}
        className="admin-shadow-pop bg-[#F8FAFC] dark:bg-ink-900 border-t sm:border admin-border rounded-t-3xl sm:rounded-3xl w-full max-w-3xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
      >
        {/* Minimal Header */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 admin-subtle border-b admin-border flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Building2 className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
                Coaching Hierarchy
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Institute → Exam → Test Series
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadData}
              aria-label="Refresh hierarchy"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:border-disha-purple flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-disha-purple" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {actionMessage && (
          <div
            className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between border shrink-0 ${
              actionMessage.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {actionMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{actionMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              aria-label="Dismiss"
              className="p-1 hover:opacity-70 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Segmented Step Bar + Search */}
        <div className="px-4 pt-3 space-y-2.5 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
            {[
              { id: "coaching", label: "Coachings", icon: Building2, count: coachings.length },
              { id: "exam", label: "Exams", icon: BookOpen, count: exams.length },
              { id: "series", label: "Series", icon: Layers, count: seriesList.length },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab(tab.id as any);
                  }}
                  className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-ui flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer ${
                    isActive
                      ? "bg-disha-purple text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {tab.label} ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeTab === "coaching" ? "institutes" : activeTab === "exam" ? "exams" : "test series"}...`}
              className="w-full pl-9 pr-3 py-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
            />
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 flex-1 overflow-y-auto space-y-4">
          {/* TAB 1: COACHING MANAGEMENT */}
          {activeTab === "coaching" && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveCoaching}
                className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-slate-900 dark:text-white">
                    {editingCoachingId ? "Edit Coaching Institute" : "Add Coaching Institute"}
                  </h3>
                  {editingCoachingId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCoachingId(null);
                        setCoachingName("");
                        setCoachingDesc("");
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Institute name *"
                    value={coachingName}
                    onChange={(e) => setCoachingName(e.target.value)}
                    required
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                  <input
                    type="text"
                    placeholder="Tagline / description (optional)"
                    value={coachingDesc}
                    onChange={(e) => setCoachingDesc(e.target.value)}
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="h-9 px-4 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingCoachingId ? "Update Coaching" : "Add Coaching"}</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {filteredCoachings.length === 0 ? (
                  <div className="py-10 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-dashed border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-400">
                    No coaching institutes found.
                  </div>
                ) : (
                  filteredCoachings.map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {c.name}
                        </h4>
                        {c.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {c.description}
                          </p>
                        )}
                      </div>

                      {renderRowActions(
                        Boolean(c.isActive),
                        () => handleToggleCoachingActive(c),
                        () => handleEditCoachingClick(c),
                        () => handleDeleteCoachingClick(c.id)
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 2: EXAM MANAGEMENT */}
          {activeTab === "exam" && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveExam}
                className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-slate-900 dark:text-white">
                    {editingExamId ? "Edit Exam" : "Add Exam Under Coaching"}
                  </h3>
                  {editingExamId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingExamId(null);
                        setExamName("");
                        setExamDesc("");
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                    Parent Coaching Institute
                  </label>
                  <select
                    value={selectedCoachingId}
                    onChange={(e) => setSelectedCoachingId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  >
                    <option value="">-- Choose Coaching Institute --</option>
                    {coachings.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Exam name (e.g. RAS Preliminary 2026) *"
                    value={examName}
                    onChange={(e) => setExamName(e.target.value)}
                    required
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                  <input
                    type="text"
                    placeholder="Description (optional)"
                    value={examDesc}
                    onChange={(e) => setExamDesc(e.target.value)}
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="h-9 px-4 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingExamId ? "Update Exam" : "Add Exam"}</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {filteredExams.length === 0 ? (
                  <div className="py-10 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-dashed border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-400">
                    No exams found for this selection.
                  </div>
                ) : (
                  filteredExams.map((eItem) => {
                    const parentCoaching = coachings.find((c) => c.id === eItem.coachingId);
                    return (
                      <div
                        key={eItem.id}
                        className="p-3.5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {eItem.examName}
                            </h4>
                            <span className="text-[10px] font-bold text-disha-purple dark:text-disha-purple-light bg-disha-purple/10 px-2 py-0.5 rounded-full">
                              {parentCoaching?.name || eItem.coachingId}
                            </span>
                          </div>
                          {eItem.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {eItem.description}
                            </p>
                          )}
                        </div>

                        {renderRowActions(
                          Boolean(eItem.isActive),
                          () => handleToggleExamActive(eItem),
                          () => handleEditExamClick(eItem),
                          () => handleDeleteExamClick(eItem.id)
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3: TEST SERIES MANAGEMENT */}
          {activeTab === "series" && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveSeries}
                className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-slate-900 dark:text-white">
                    {editingSeriesId ? "Edit Test Series" : "Create Test Series"}
                  </h3>
                  {editingSeriesId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSeriesId(null);
                        setSeriesName("");
                        setSeriesDesc("");
                        setSeriesBadge("");
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Coaching Institute
                    </label>
                    <select
                      value={selectedCoachingId}
                      onChange={(e) => setSelectedCoachingId(e.target.value)}
                      required
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    >
                      <option value="">-- Choose Coaching --</option>
                      {coachings.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Associated Exam
                    </label>
                    <select
                      value={selectedExamId}
                      onChange={(e) => setSelectedExamId(e.target.value)}
                      required
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    >
                      <option value="">-- Choose Exam --</option>
                      {exams
                        .filter((x) => !selectedCoachingId || x.coachingId === selectedCoachingId)
                        .map((eItem) => (
                          <option key={eItem.id} value={eItem.id}>
                            {eItem.examName}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Test series name (e.g. Full Length Mock Series 2026) *"
                    value={seriesName}
                    onChange={(e) => setSeriesName(e.target.value)}
                    required
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                  <input
                    type="text"
                    placeholder="Badge / tag (e.g. Bestseller)"
                    value={seriesBadge}
                    onChange={(e) => setSeriesBadge(e.target.value)}
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                </div>

                <input
                  type="text"
                  placeholder="Series description (optional)"
                  value={seriesDesc}
                  onChange={(e) => setSeriesDesc(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="h-9 px-4 bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingSeriesId ? "Update Series" : "Create Test Series"}</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {filteredSeries.length === 0 ? (
                  <div className="py-10 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-dashed border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-400">
                    No test series found for this selection.
                  </div>
                ) : (
                  filteredSeries.map((sItem) => {
                    const pCoaching = coachings.find((c) => c.id === sItem.coachingId);
                    const pExam = exams.find((e) => e.id === sItem.examId);
                    return (
                      <div
                        key={sItem.id}
                        className="p-3.5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                              {sItem.seriesName}
                            </h4>
                            {sItem.badge && (
                              <span className="text-[10px] font-black uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full">
                                {sItem.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {pCoaching?.name || "Coaching"} → {pExam?.examName || "Exam"}
                          </p>
                        </div>

                        {renderRowActions(
                          Boolean(sItem.isActive),
                          () => handleToggleSeriesActive(sItem),
                          () => handleEditSeriesClick(sItem),
                          () => handleDeleteSeriesClick(sItem.id)
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title={
          pendingDelete?.type === "coaching"
            ? "Delete Coaching Institute"
            : pendingDelete?.type === "exam"
            ? "Delete Exam"
            : "Delete Test Series"
        }
        message={
          pendingDelete?.type === "coaching"
            ? "Are you sure you want to delete this coaching institute?"
            : pendingDelete?.type === "exam"
            ? "Are you sure you want to delete this exam?"
            : "Are you sure you want to delete this test series?"
        }
        onConfirm={confirmDeleteAction}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};

export default ManageCoachingHierarchyModal;
