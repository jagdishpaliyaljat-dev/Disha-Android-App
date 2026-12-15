import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, BookOpen, Layers, Plus, Edit2, Trash2, Link2, Unlink, RefreshCw, FlaskConical } from "lucide-react";
import { Coaching, CoachingExam, CoachingTestSeries, LiveTest } from "../../../types";
import {
  fetchCoachings, addCoaching, updateCoaching, deleteCoaching,
  fetchCoachingExams, addCoachingExam, updateCoachingExam, deleteCoachingExam,
  fetchCoachingTestSeries, addCoachingTestSeries, updateCoachingTestSeries, deleteCoachingTestSeries,
} from "../../../utils/coachingHierarchyStorage";
import { saveLiveTest } from "../../../utils/liveTestStorage";
import { triggerAdminToast } from "../../../utils/adminToast";
import { ConfirmDialog } from "../ConfirmDialog";
import { testBelongsToSeries } from "./testManagementUtils";

interface CoachingManagerPanelProps {
  liveTests: LiveTest[];
  canManage: boolean;
  onTestsChanged?: () => void;
  onCreateTestInSeries: (series: CoachingTestSeries) => void;
}

type PendingDelete =
  | { kind: "coaching"; id: string }
  | { kind: "exam"; id: string }
  | { kind: "series"; id: string }
  | null;

const inputCls =
  "w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple";
const labelCls = "text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1";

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
  const [linkSeriesId, setLinkSeriesId] = useState<string | null>(null);
  const [linkTestId, setLinkTestId] = useState("");

  // Forms
  const [coachingForm, setCoachingForm] = useState<{ id: string | null; name: string; description: string }>({ id: null, name: "", description: "" });
  const [examForm, setExamForm] = useState<{ id: string | null; coachingId: string; examName: string; description: string }>({ id: null, coachingId: "", examName: "", description: "" });
  const [seriesForm, setSeriesForm] = useState<{ id: string | null; coachingId: string; examId: string; seriesName: string; description: string; badge: string }>({ id: null, coachingId: "", examId: "", seriesName: "", description: "", badge: "" });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [c, e, s] = await Promise.all([fetchCoachings(), fetchCoachingExams(), fetchCoachingTestSeries()]);
      setCoachings(c);
      setExams(e);
      setSeriesList(s);
      setExamForm((f) => (f.coachingId ? f : { ...f, coachingId: c[0]?.id || "" }));
      setSeriesForm((f) => (f.coachingId ? f : { ...f, coachingId: c[0]?.id || "" }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const examsForSeriesForm = useMemo(
    () => exams.filter((e) => !seriesForm.coachingId || e.coachingId === seriesForm.coachingId),
    [exams, seriesForm.coachingId]
  );

  const saveCoaching = async () => {
    if (!coachingForm.name.trim()) return;
    if (coachingForm.id) {
      await updateCoaching(coachingForm.id, { name: coachingForm.name.trim(), description: coachingForm.description.trim() || undefined });
    } else {
      await addCoaching({ name: coachingForm.name.trim(), description: coachingForm.description.trim() || undefined, isActive: true, order: coachings.length });
    }
    setCoachingForm({ id: null, name: "", description: "" });
    await loadAll();
    triggerAdminToast("add", "Coaching saved", coachingForm.name);
  };

  const saveExam = async () => {
    if (!examForm.examName.trim() || !examForm.coachingId) return;
    if (examForm.id) {
      await updateCoachingExam(examForm.id, { examName: examForm.examName.trim(), coachingId: examForm.coachingId, description: examForm.description.trim() || undefined });
    } else {
      await addCoachingExam({ coachingId: examForm.coachingId, examName: examForm.examName.trim(), description: examForm.description.trim() || undefined, isActive: true, order: exams.length });
    }
    setExamForm((f) => ({ id: null, coachingId: f.coachingId, examName: "", description: "" }));
    await loadAll();
    triggerAdminToast("add", "Exam saved", examForm.examName);
  };

  const saveSeries = async () => {
    if (!seriesForm.seriesName.trim() || !seriesForm.coachingId || !seriesForm.examId) return;
    if (seriesForm.id) {
      await updateCoachingTestSeries(seriesForm.id, {
        seriesName: seriesForm.seriesName.trim(),
        coachingId: seriesForm.coachingId,
        examId: seriesForm.examId,
        description: seriesForm.description.trim() || undefined,
        badge: seriesForm.badge.trim() || undefined,
      });
    } else {
      await addCoachingTestSeries({
        coachingId: seriesForm.coachingId,
        examId: seriesForm.examId,
        seriesName: seriesForm.seriesName.trim(),
        description: seriesForm.description.trim() || undefined,
        badge: seriesForm.badge.trim() || undefined,
        testIds: [],
        isActive: true,
        order: seriesList.length,
      });
    }
    setSeriesForm((f) => ({ id: null, coachingId: f.coachingId, examId: f.examId, seriesName: "", description: "", badge: "" }));
    await loadAll();
    triggerAdminToast("add", "Test series saved", seriesForm.seriesName);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "coaching") await deleteCoaching(pendingDelete.id);
      else if (pendingDelete.kind === "exam") await deleteCoachingExam(pendingDelete.id);
      else await deleteCoachingTestSeries(pendingDelete.id);
      triggerAdminToast("delete", "Deleted", "Item removed successfully");
      await loadAll();
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const linkedTestsForSeries = (series: CoachingTestSeries) =>
    liveTests.filter((t) => testBelongsToSeries(t, series.id, series.testIds || []));

  const handleLink = async (series: CoachingTestSeries) => {
    const test = liveTests.find((t) => t.id === linkTestId);
    if (!test) return;
    await updateCoachingTestSeries(series.id, {
      testIds: Array.from(new Set([...(series.testIds || []), test.id])),
    });
    await saveLiveTest({ ...test, coachingId: series.coachingId, examId: series.examId, seriesId: series.id });
    setLinkTestId("");
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("add", "Test linked", `"${test.title}" added to ${series.seriesName}`);
  };

  const handleUnlink = async (series: CoachingTestSeries, test: LiveTest) => {
    await updateCoachingTestSeries(series.id, {
      testIds: (series.testIds || []).filter((id) => id !== test.id),
    });
    if (test.seriesId === series.id) {
      await saveLiveTest({ ...test, coachingId: undefined, examId: undefined, seriesId: undefined });
    }
    onTestsChanged?.();
    await loadAll();
    triggerAdminToast("delete", "Test unlinked", `"${test.title}" removed from ${series.seriesName}`);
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
      {/* Coaching form + list */}
      <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Building2 className="w-4 h-4 text-disha-purple" /> Coaching Institutes
        </h3>
        {canManage && (
          <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-2">
            <input aria-label="Coaching name" value={coachingForm.name} onChange={(e) => setCoachingForm((f) => ({ ...f, name: e.target.value }))} placeholder="Institute name (e.g. Utkarsh)" className={inputCls} />
            <input aria-label="Coaching description" value={coachingForm.description} onChange={(e) => setCoachingForm((f) => ({ ...f, description: e.target.value }))} placeholder="Description (optional)" className={inputCls} />
            <button type="button" onClick={saveCoaching} className="h-9 px-3.5 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> {coachingForm.id ? "Update" : "Add"}
            </button>
          </div>
        )}
        {coachings.length === 0 ? (
          <p className="text-xs text-slate-400">No coaching institutes yet. Add the first institute above.</p>
        ) : (
          coachings.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{c.description || "No description"} · {exams.filter((e) => e.coachingId === c.id).length} exams · {seriesList.filter((s) => s.coachingId === c.id).length} series</p>
              </div>
              {canManage && (
                <span className="flex gap-1 shrink-0">
                  <button type="button" aria-label={`Edit ${c.name}`} onClick={() => setCoachingForm({ id: c.id, name: c.name, description: c.description || "" })} className="h-7 w-7 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button type="button" aria-label={`Delete ${c.name}`} onClick={() => setPendingDelete({ kind: "coaching", id: c.id })} className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </span>
              )}
            </div>
          ))
        )}
      </section>

      {/* Exam form + list */}
      <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-disha-purple" /> Exams (per institute)
        </h3>
        {canManage && coachings.length > 0 && (
          <div className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-2">
            <select aria-label="Exam coaching" value={examForm.coachingId} onChange={(e) => setExamForm((f) => ({ ...f, coachingId: e.target.value }))} className={inputCls}>
              {coachings.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
            <input aria-label="Exam name" value={examForm.examName} onChange={(e) => setExamForm((f) => ({ ...f, examName: e.target.value }))} placeholder="Exam name (e.g. RAS Pre)" className={inputCls} />
            <input aria-label="Exam description" value={examForm.description} onChange={(e) => setExamForm((f) => ({ ...f, description: e.target.value }))} placeholder="Description (optional)" className={inputCls} />
            <button type="button" onClick={saveExam} className="h-9 px-3.5 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> {examForm.id ? "Update" : "Add"}
            </button>
          </div>
        )}
        {exams.length === 0 ? (
          <p className="text-xs text-slate-400">No exams yet.</p>
        ) : (
          exams.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{e.examName}</p>
                <p className="text-[11px] text-slate-400 truncate">{coachings.find((c) => c.id === e.coachingId)?.name || "—"} · {seriesList.filter((s) => s.examId === e.id).length} series</p>
              </div>
              {canManage && (
                <span className="flex gap-1 shrink-0">
                  <button type="button" aria-label={`Edit ${e.examName}`} onClick={() => setExamForm({ id: e.id, coachingId: e.coachingId, examName: e.examName, description: e.description || "" })} className="h-7 w-7 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                  <button type="button" aria-label={`Delete ${e.examName}`} onClick={() => setPendingDelete({ kind: "exam", id: e.id })} className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </span>
              )}
            </div>
          ))
        )}
      </section>

      {/* Series form + list with test linking */}
      <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Layers className="w-4 h-4 text-disha-purple" /> Test Series
        </h3>
        {canManage && coachings.length > 0 && exams.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] gap-2">
            <div>
              <label className={labelCls}>Institute</label>
              <select aria-label="Series coaching" value={seriesForm.coachingId} onChange={(e) => setSeriesForm((f) => ({ ...f, coachingId: e.target.value, examId: "" }))} className={inputCls}>
                {coachings.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Exam</label>
              <select aria-label="Series exam" value={seriesForm.examId} onChange={(e) => setSeriesForm((f) => ({ ...f, examId: e.target.value }))} className={inputCls}>
                <option value="">Select exam</option>
                {examsForSeriesForm.map((e) => (<option key={e.id} value={e.id}>{e.examName}</option>))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Series name</label>
              <input aria-label="Series name" value={seriesForm.seriesName} onChange={(e) => setSeriesForm((f) => ({ ...f, seriesName: e.target.value }))} placeholder="e.g. RAS Pre 2026 Batch" className={inputCls} />
            </div>
            <div className="flex items-end gap-2">
              <input aria-label="Series badge" value={seriesForm.badge} onChange={(e) => setSeriesForm((f) => ({ ...f, badge: e.target.value }))} placeholder="Badge (optional)" className={inputCls} />
              <button type="button" onClick={saveSeries} className="h-9 px-3.5 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                <Plus className="w-3.5 h-3.5" /> {seriesForm.id ? "Update" : "Add"}
              </button>
            </div>
          </div>
        )}
        {seriesList.length === 0 ? (
          <p className="text-xs text-slate-400">No test series yet. Add institute + exam first, then create a series.</p>
        ) : (
          seriesList.map((s) => {
            const linked = linkedTestsForSeries(s);
            const unlinked = liveTests.filter((t) => !testBelongsToSeries(t, s.id, s.testIds || []));
            return (
              <div key={s.id} className="px-3 py-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {s.seriesName}
                      {s.badge && <span className="ml-2 px-1.5 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple text-[10px] font-black">{s.badge}</span>}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {coachings.find((c) => c.id === s.coachingId)?.name || "—"} · {exams.find((e) => e.id === s.examId)?.examName || "—"} · {linked.length} tests
                    </p>
                  </div>
                  {canManage && (
                    <span className="flex gap-1 shrink-0">
                      <button type="button" onClick={() => onCreateTestInSeries(s)} className="h-7 px-2 rounded-lg bg-disha-purple text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
                        <FlaskConical className="w-3.5 h-3.5" /> New Test
                      </button>
                      <button type="button" aria-label={`Edit ${s.seriesName}`} onClick={() => setSeriesForm({ id: s.id, coachingId: s.coachingId, examId: s.examId, seriesName: s.seriesName, description: s.description || "", badge: s.badge || "" })} className="h-7 w-7 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center cursor-pointer"><Edit2 className="w-3.5 h-3.5" /></button>
                      <button type="button" aria-label={`Delete ${s.seriesName}`} onClick={() => setPendingDelete({ kind: "series", id: s.id })} className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </span>
                  )}
                </div>

                {linked.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {linked.map((t) => (
                      <span key={t.id} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        {t.title}
                        {canManage && (
                          <button type="button" aria-label={`Unlink ${t.title}`} onClick={() => handleUnlink(s, t)} className="text-rose-500 hover:text-rose-700 cursor-pointer"><Unlink className="w-3 h-3" /></button>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {canManage && (
                  linkSeriesId === s.id ? (
                    <div className="flex gap-2">
                      <select aria-label="Test to link" value={linkTestId} onChange={(e) => setLinkTestId(e.target.value)} className={inputCls}>
                        <option value="">Select a live test…</option>
                        {unlinked.map((t) => (<option key={t.id} value={t.id}>{t.title} ({t.questionCount} Qs)</option>))}
                      </select>
                      <button type="button" disabled={!linkTestId} onClick={() => handleLink(s)} className="h-9 px-3 bg-disha-purple disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                        <Link2 className="w-3.5 h-3.5" /> Link
                      </button>
                      <button type="button" onClick={() => setLinkSeriesId(null)} className="h-9 px-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold cursor-pointer shrink-0">Cancel</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => { setLinkSeriesId(s.id); setLinkTestId(""); }} className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer inline-flex items-center gap-1">
                      <Link2 className="w-3.5 h-3.5" /> Link existing test
                    </button>
                  )
                )}
              </div>
            );
          })
        )}
      </section>

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete Item"
        message={
          pendingDelete?.kind === "coaching"
            ? "Delete this coaching institute? Its exams and series will also be removed."
            : pendingDelete?.kind === "exam"
              ? "Delete this exam? Its test series will also be removed."
              : "Delete this test series? Linked tests themselves will not be deleted."
        }
        isDeleting={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};
