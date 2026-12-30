import React, { useMemo, useState } from "react";
import { ArrowLeft, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Chapter, Coaching, CoachingExam, CoachingTestSeries, LiveTest, PYQFolder, PYQPaper, Question, Subject } from "../../../types";
import { fetchExamCategories } from "../../../utils/categoryStorage";
import { saveLiveTest } from "../../../utils/liveTestStorage";
import { savePYQPaper } from "../../../utils/pyqStorage";
import { fetchPYQFolders } from "../../../utils/pyqFolderStorage";
import { updateCoachingExam, updateCoachingTestSeries } from "../../../utils/coachingHierarchyStorage";
import { triggerAdminToast } from "../../../utils/adminToast";
import { ConfirmDialog } from "../ConfirmDialog";
import { TestQuestionManager } from "./TestQuestionManager";
import { validateTestDraft } from "./testManagementUtils";

export interface TestEditorPreset {
  coachingId?: string;
  examId?: string;
  seriesId?: string;
}

interface TestEditorModalProps {
  kind: "live" | "pyq";
  initial?: LiveTest | PYQPaper | null;
  presetTags?: TestEditorPreset;
  chapters?: Chapter[];
  subjects?: Subject[];
  coachings?: Coaching[];
  exams?: CoachingExam[];
  seriesList?: CoachingTestSeries[];
  onClose: () => void;
  onSaved: () => void;
}

const inputCls =
  "w-full px-3 py-2.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-xs font-bold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46] cursor-pointer";
const textInputCls =
  "w-full px-3.5 py-2.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-xs font-semibold text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]";
const labelCls = "text-[11px] font-bold text-[#7D7C76] block mb-1";

function toLocalInputValue(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const TestEditorModal: React.FC<TestEditorModalProps> = ({
  kind,
  initial,
  presetTags,
  chapters = [],
  subjects = [],
  coachings = [],
  exams = [],
  seriesList = [],
  onClose,
  onSaved,
}) => {
  const isLive = kind === "live";
  const liveInitial = isLive ? (initial as LiveTest | null) : null;
  const pyqInitial = !isLive ? (initial as PYQPaper | null) : null;

  const [title, setTitle] = useState(initial?.title || "");
  const [hindiTitle, setHindiTitle] = useState(initial?.hindiTitle || "");
  const [examCategory, setExamCategory] = useState(liveInitial?.examCategory || "RAS Pre");
  const [status, setStatus] = useState<LiveTest["status"]>(
    liveInitial?.status || (presetTags?.examId || presetTags?.seriesId ? "live" : "draft")
  );
  const [startTime, setStartTime] = useState(toLocalInputValue(liveInitial?.startTime));
  const [endTime, setEndTime] = useState(toLocalInputValue(liveInitial?.endTime));
  const [durationMinutes, setDurationMinutes] = useState(liveInitial?.durationMinutes ?? pyqInitial?.durationMinutes ?? 180);
  const [totalMarks, setTotalMarks] = useState(liveInitial?.totalMarks ?? pyqInitial?.totalMarks ?? 200);
  const [marksPerQuestion, setMarksPerQuestion] = useState(liveInitial?.marksPerQuestion ?? pyqInitial?.marksPerQuestion ?? 2);
  const [negativeMarking, setNegativeMarking] = useState(liveInitial?.negativeMarking ?? pyqInitial?.negativeMarking ?? 0.66);
  const [instructions, setInstructions] = useState(liveInitial?.instructions || "");
  const [questions, setQuestions] = useState<Question[]>(initial?.questions || []);
  const [categories, setCategories] = useState<{ id: string; name: string; hindiName?: string }[]>([]);

  // PYQ-only fields
  const [examBoard, setExamBoard] = useState(pyqInitial?.examBoard || "RPSC");
  const [paperYear, setPaperYear] = useState(pyqInitial?.paperYear || String(new Date().getFullYear()));
  const [examDate, setExamDate] = useState(pyqInitial?.examDate || "");
  const [pyqCategory, setPyqCategory] = useState(pyqInitial?.category || "General Studies");
  const [description, setDescription] = useState(pyqInitial?.description || "");
  const [isPublished, setIsPublished] = useState(pyqInitial ? pyqInitial.isPublished !== false : true);
  const [sortOrder, setSortOrder] = useState<string>(
    pyqInitial?.sortOrder && pyqInitial.sortOrder > 0 ? String(pyqInitial.sortOrder) : ""
  );
  const [folderId, setFolderId] = useState<string>(pyqInitial?.folderId || "");
  const [pyqFolders, setPyqFolders] = useState<PYQFolder[]>([]);

  // Coaching tags (live tests only)
  const [coachingId, setCoachingId] = useState(liveInitial?.coachingId || presetTags?.coachingId || "");
  const [examId, setExamId] = useState(liveInitial?.examId || presetTags?.examId || "");
  const [seriesId, setSeriesId] = useState(liveInitial?.seriesId || presetTags?.seriesId || "");

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  React.useEffect(() => {
    let cancelled = false;
    fetchExamCategories()
      .then((cats) => {
        if (!cancelled) setCategories(cats);
      })
      .catch(() => {});
    if (!isLive) {
      fetchPYQFolders()
        .then((f) => {
          if (!cancelled) setPyqFolders(f);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const examsForCoaching = useMemo(
    () => (coachingId ? exams.filter((e) => e.coachingId === coachingId) : exams),
    [exams, coachingId]
  );
  const seriesForExam = useMemo(
    () =>
      seriesList.filter(
        (s) =>
          (!coachingId || s.coachingId === coachingId) && (!examId || s.examId === examId)
      ),
    [seriesList, coachingId, examId]
  );

  const handleSave = async () => {
    const errors = validateTestDraft({ title, questions });
    if (errors.length > 0) {
      setErrorMsg(errors.join(" "));
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      if (isLive) {
        const now = new Date().toISOString();
        const testToSave: LiveTest = {
          id: liveInitial?.id || `live-test-${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          title: title.trim(),
          hindiTitle: hindiTitle.trim() || title.trim(),
          examCategory,
          status,
          startTime: startTime ? new Date(startTime).toISOString() : undefined,
          endTime: endTime ? new Date(endTime).toISOString() : undefined,
          durationMinutes: Number(durationMinutes) || 120,
          totalMarks: Number(totalMarks) || 200,
          marksPerQuestion: Number(marksPerQuestion) || 2,
          negativeMarking: Number(negativeMarking) || 0,
          questionCount: questions.length,
          questions,
          instructions: instructions.trim(),
          coachingId: coachingId || undefined,
          examId: examId || undefined,
          seriesId: seriesId || undefined,
          participantCount: liveInitial?.participantCount || 0,
          createdAt: liveInitial?.createdAt || now,
          updatedAt: now,
        };
        await saveLiveTest(testToSave);
        const prevSeriesId = liveInitial?.seriesId;
        const prevExamId = liveInitial?.examId;

        if (prevSeriesId && prevSeriesId !== seriesId) {
          const prevSeries = seriesList.find((s) => s.id === prevSeriesId);
          if (prevSeries && (prevSeries.testIds || []).includes(testToSave.id)) {
            await updateCoachingTestSeries(prevSeries.id, {
              testIds: (prevSeries.testIds || []).filter((id) => id !== testToSave.id),
            });
          }
        } else if (!prevSeriesId && prevExamId && (prevExamId !== examId || Boolean(seriesId))) {
          const prevExam = exams.find((e) => e.id === prevExamId);
          if (prevExam && (prevExam.directTestIds || []).includes(testToSave.id)) {
            await updateCoachingExam(prevExam.id, {
              directTestIds: (prevExam.directTestIds || []).filter((id) => id !== testToSave.id),
            });
          }
        }

        if (seriesId) {
          const targetSeries = seriesList.find((s) => s.id === seriesId);
          if (targetSeries && !(targetSeries.testIds || []).includes(testToSave.id)) {
            await updateCoachingTestSeries(targetSeries.id, {
              testIds: Array.from(new Set([...(targetSeries.testIds || []), testToSave.id])),
            });
          }
        } else if (examId) {
          const targetExam = exams.find((e) => e.id === examId);
          if (targetExam && !(targetExam.directTestIds || []).includes(testToSave.id)) {
            await updateCoachingExam(targetExam.id, {
              directTestIds: Array.from(new Set([...(targetExam.directTestIds || []), testToSave.id])),
            });
          }
        }
      } else {
        const now = new Date().toISOString();
        const paper: PYQPaper = {
          id: pyqInitial?.id || `pyq-${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          title: title.trim(),
          hindiTitle: hindiTitle.trim(),
          examBoard,
          paperYear: paperYear.trim(),
          examDate: examDate || undefined,
          category: pyqCategory.trim(),
          description: description.trim(),
          durationMinutes: Number(durationMinutes) || 180,
          totalMarks: Number(totalMarks) || 200,
          marksPerQuestion: Number(marksPerQuestion) || 2,
          negativeMarking: Number(negativeMarking) || 0,
          questionCount: questions.length,
          questions,
          isPublished,
          sortOrder: sortOrder.trim() ? Math.max(0, parseInt(sortOrder, 10) || 0) : undefined,
          folderId: folderId || undefined,
          officialKeyReleased: pyqInitial?.officialKeyReleased || false,
          attemptStats: pyqInitial?.attemptStats || { totalAttempts: 0, averageScore: 0, highestScore: 0 },
          createdAt: pyqInitial?.createdAt || now,
          updatedAt: now,
        };
        await savePYQPaper(paper);
      }
      triggerAdminToast("add", isLive ? "Live test saved" : "PYQ paper saved", title.trim());
      onSaved();
      onClose();
    } catch (err: any) {
      setErrorMsg(`Save failed: ${err?.message || "Check network/permissions"}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-studio fixed inset-0 z-[200] bg-[#FAF9F7] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="px-[22px] pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-3.5 sm:px-6 bg-[#FAF9F7] border-b-[0.75px] border-[#E8E5DF] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setShowDiscardConfirm(true)}
            aria-label="Back"
            className="w-10 h-10 rounded-full bg-[#F1EFEA] hover:bg-[#E8E5DF] text-[#111110] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-[#111110] tracking-tight truncate">
              {initial ? `Edit ${isLive ? "Live Test" : "PYQ Paper"}` : `Create ${isLive ? "Live Test" : "PYQ Paper"}`}
            </h2>
            <p className="text-[11px] text-[#7D7C76] truncate">
              {isLive ? "Timed mock exam with ranking & negative marking" : "Official previous-year paper with answer key"}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 pt-3 shrink-0">
          <div className="px-3.5 py-2.5 rounded-xl flex items-center gap-2 text-xs font-bold border bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]">
            <AlertTriangle className="w-4 h-4 shrink-0" /> <span>{errorMsg}</span>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5">
        <div className="max-w-5xl mx-auto w-full space-y-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border-[0.75px] border-[#E8E5DF] space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className={labelCls}>Test Title *</label>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isLive ? "e.g. RAS Pre Official Live Mock Test 2026" : "e.g. RPSC RAS Pre Paper 2024"} className={textInputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Hindi Title</label>
                <input type="text" value={hindiTitle} onChange={(e) => setHindiTitle(e.target.value)} placeholder="हिंदी शीर्षक (optional)" className={textInputCls} />
              </div>

              {isLive ? (
                <>
                  <div>
                    <label className={labelCls}>Exam Category</label>
                    <select value={examCategory} onChange={(e) => setExamCategory(e.target.value)} className={inputCls}>
                      {categories.length > 0 ? (
                        categories.map((cat) => (
                          <option key={cat.id} value={cat.name}>{cat.name} {cat.hindiName ? `(${cat.hindiName})` : ""}</option>
                        ))
                      ) : (
                        <>
                          <option value="RAS Pre">RAS Pre</option>
                          <option value="RPSC EO/RO">RPSC EO/RO</option>
                          <option value="RSMSSB CET">RSMSSB CET</option>
                          <option value="RPSC Assistant Professor">RPSC Assistant Professor</option>
                          <option value="SI Exam">SI Exam</option>
                        </>
                      )}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Status</label>
                    <select value={status} onChange={(e) => setStatus(e.target.value as LiveTest["status"])} className={inputCls}>
                      <option value="live">Live Now</option>
                      <option value="upcoming">Upcoming (Scheduled)</option>
                      <option value="ended">Ended</option>
                      <option value="draft">Draft (Admin Only)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Start Date &amp; Time</label>
                    <input type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>End Date &amp; Time</label>
                    <input type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Exam Name (optional)</label>
                    <select value={coachingId} onChange={(e) => { setCoachingId(e.target.value); setExamId(""); setSeriesId(""); }} className={inputCls}>
                      <option value="">Standalone test</option>
                      {coachings.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Test Series Name (optional)</label>
                    <select value={examId} disabled={!coachingId} onChange={(e) => { setExamId(e.target.value); setSeriesId(""); }} className={inputCls}>
                      <option value="">Select test series</option>
                      {examsForCoaching.map((e) => (<option key={e.id} value={e.id}>{e.examName}</option>))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Test Name Series (optional)</label>
                    <select value={seriesId} disabled={!examId} onChange={(e) => setSeriesId(e.target.value)} className={inputCls}>
                      <option value="">Direct in Test Series (no sub-series)</option>
                      {seriesForExam.map((s) => (<option key={s.id} value={s.id}>{s.seriesName}</option>))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className={labelCls}>Exam Board</label>
                    <select value={examBoard} onChange={(e) => setExamBoard(e.target.value)} className={inputCls}>
                      <option value="RPSC">RPSC</option>
                      <option value="RSMSSB">RSMSSB</option>
                      <option value="UPSC">UPSC</option>
                      <option value="State Board">State Board</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Paper Year</label>
                    <input type="text" value={paperYear} onChange={(e) => setPaperYear(e.target.value)} placeholder="2024" className={textInputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Exam Date</label>
                    <input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Category</label>
                    <input type="text" value={pyqCategory} onChange={(e) => setPyqCategory(e.target.value)} className={textInputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Publish</label>
                    <select value={isPublished ? "published" : "draft"} onChange={(e) => setIsPublished(e.target.value === "published")} className={inputCls}>
                      <option value="published">Published</option>
                      <option value="draft">Draft (Admin Only)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Serial #</label>
                    <input
                      type="number"
                      min={1}
                      value={sortOrder}
                      onChange={(e) => setSortOrder(e.target.value)}
                      placeholder="Auto (1, 2, 3…)"
                      className={textInputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Exam Folder</label>
                    <select value={folderId} onChange={(e) => setFolderId(e.target.value)} className={inputCls}>
                      <option value="">Auto (from Category)</option>
                      {pyqFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}{f.examBoard ? ` (${f.examBoard})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className={labelCls}>Duration (Mins)</label>
                <input type="number" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className={textInputCls} />
              </div>
              <div>
                <label className={labelCls}>Total Marks</label>
                <input type="number" value={totalMarks} onChange={(e) => setTotalMarks(Number(e.target.value))} className={textInputCls} />
              </div>
              <div>
                <label className={labelCls}>Marks / Q</label>
                <input type="number" step="0.1" value={marksPerQuestion} onChange={(e) => setMarksPerQuestion(Number(e.target.value))} className={textInputCls} />
              </div>
              <div>
                <label className={labelCls}>Negative Mark</label>
                <input type="number" step="0.01" value={negativeMarking} onChange={(e) => setNegativeMarking(Number(e.target.value))} className={textInputCls} />
              </div>
            </div>

            {isLive ? (
              <div>
                <label className={labelCls}>Instructions</label>
                <textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Official Live Exam Test. Complete all questions within the time limit." className={`${textInputCls} resize-none`} />
              </div>
            ) : (
              <div>
                <label className={labelCls}>Description</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={`${textInputCls} resize-none`} />
              </div>
            )}
          </div>

          <div className="p-4 sm:p-5 bg-white rounded-2xl border-[0.75px] border-[#E8E5DF]">
            <TestQuestionManager
              questions={questions}
              onChange={setQuestions}
              chapters={chapters}
              subjects={subjects}
              htmlImportTestId={initial?.id}
              presetTags={
                isLive
                  ? {
                      coachingId: coachingId || undefined,
                      examId: examId || undefined,
                      seriesId: seriesId || undefined,
                    }
                  : undefined
              }
            />
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-3 bg-white border-t border-[#E8E5DF] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-5xl mx-auto w-full flex items-center gap-2.5">
          <button type="button" onClick={() => setShowDiscardConfirm(true)} className="flex-1 h-10 bg-white border-[0.75px] border-[#E8E5DF] text-[#4A4A46] rounded-xl text-xs font-bold cursor-pointer">
            Cancel
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="flex-[2] h-10 bg-[#111110] hover:bg-[#111110] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            {saving ? "Saving…" : initial ? "Save Changes" : `Create ${isLive ? "Live Test" : "PYQ Paper"}`}
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Discard changes?"
        message="Unsaved changes in this test draft will be lost."
        confirmText="Discard"
        onConfirm={() => { setShowDiscardConfirm(false); onClose(); }}
        onClose={() => setShowDiscardConfirm(false)}
      />
    </div>
  );
};
