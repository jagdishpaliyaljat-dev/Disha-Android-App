import React, { useState, useEffect, useMemo } from "react";
import { LiveTest, LiveTestSubmission, Question, Chapter, ExamCategory, Subject } from "../types";
import { ConfirmDialog } from "./admin/ConfirmDialog";
import {
  fetchLiveTests,
  saveLiveTest,
  deleteLiveTest,
  fetchLiveTestSubmissions,
  hydrateLiveTestForAdmin,
} from "../utils/liveTestStorage";
import { fetchExamCategories } from "../utils/categoryStorage";
import { loadUserQuestionsStore, deduplicateQuestions } from "../utils/questionsStorage";
import { triggerDatabaseSavedToast, triggerAdminToast } from "../utils/adminToast";
import {
  X,
  Plus,
  Edit2,
  Trash2,
  Radio,
  Zap,
  AlertTriangle,
  Search,
  RefreshCw,
  Trophy,
  Sparkles,
  FileCode,
  ArrowLeft,
  Clock,
  CheckCircle2,
  Database,
} from "lucide-react";
import { AIImportModal } from "./AIImportModal";
import { AddQuestionsModal } from "./AddQuestionsModal";
import { HTMLImportMCQModal } from "./admin/HTMLImportMCQModal";

interface ManageLiveTestsModalProps {
  chapters?: Chapter[];
  subjects?: Subject[];
  onClose: () => void;
  onImportQuestions?: (newQuestions: Question[]) => void;
}

type StatusFilter = "all" | "live" | "upcoming" | "ended" | "draft";

export const ManageLiveTestsModal: React.FC<ManageLiveTestsModalProps> = ({
  chapters = [],
  subjects = [],
  onClose,
  onImportQuestions,
}) => {
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [showAIImportModal, setShowAIImportModal] = useState(false);
  const [showHTMLImportModal, setShowHTMLImportModal] = useState(false);
  const [importMethod, setImportMethod] = useState<"paste" | "manual">("paste");
  const [tests, setTests] = useState<LiveTest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deletingTestId, setDeletingTestId] = useState<string | null>(null);
  const [editingTest, setEditingTest] = useState<LiveTest | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [categories, setCategories] = useState<ExamCategory[]>([]);

  // List Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // Submissions Modal
  const [viewingSubmissionsTest, setViewingSubmissionsTest] = useState<LiveTest | null>(null);
  const [testSubmissions, setTestSubmissions] = useState<LiveTestSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  // Form State
  const [title, setTitle] = useState("");
  const [hindiTitle, setHindiTitle] = useState("");
  const [examCategory, setExamCategory] = useState("RAS Pre");
  const [status, setStatus] = useState<"live" | "upcoming" | "ended" | "draft">("live");
  const [durationMinutes, setDurationMinutes] = useState<number>(180);
  const [totalMarks, setTotalMarks] = useState<number>(200);
  const [marksPerQuestion, setMarksPerQuestion] = useState<number>(2);
  const [negativeMarking, setNegativeMarking] = useState<number>(0.66);
  const [instructions, setInstructions] = useState("");
  const [selectedQuestions, setSelectedQuestions] = useState<Question[]>([]);

  // Question Selector Modal
  const [showQuestionPicker, setShowQuestionPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");

  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; msg: string } | null>(
    null
  );
  const [pendingDeleteTestId, setPendingDeleteTestId] = useState<string | null>(null);

  useEffect(() => {
    loadTests();
    loadCategories();
  }, []);

  const loadTests = () => {
    setIsLoading(true);
    setLoadError(null);
    fetchLiveTests()
      .then((data) => setTests(data))
      .catch((err: any) => {
        console.error("Failed to load live tests:", err);
        setLoadError(err?.message || "Failed to load live tests.");
      })
      .finally(() => setIsLoading(false));
  };

  const loadCategories = async () => {
    const cats = await fetchExamCategories();
    setCategories(cats);
    if (cats.length > 0 && !examCategory) {
      setExamCategory(cats[0].name);
    }
  };

  const handleOpenCreate = () => {
    setEditingTest(null);
    setTitle("");
    setHindiTitle("");
    setExamCategory(categories[0]?.name || "RAS Pre");
    setStatus("live");
    setDurationMinutes(180);
    setTotalMarks(200);
    setMarksPerQuestion(2);
    setNegativeMarking(0.66);
    setInstructions("Official Live Exam Test. Complete all questions within the time limit.");

    const allQuestions: Question[] = [];
    chapters.forEach((ch) =>
      (ch.topics || []).forEach((t) => allQuestions.push(...(t.questions || [])))
    );
    setSelectedQuestions(deduplicateQuestions(allQuestions).slice(0, 10));
    setIsCreating(true);
  };

  const handleOpenEdit = (test: LiveTest) => {
    setEditingTest(test);
    setTitle(test.title);
    setHindiTitle(test.hindiTitle || "");
    setExamCategory(test.examCategory);
    setStatus(test.status);
    setDurationMinutes(test.durationMinutes);
    setTotalMarks(test.totalMarks);
    setMarksPerQuestion(test.marksPerQuestion);
    setNegativeMarking(test.negativeMarking);
    setInstructions(test.instructions || "");
    setSelectedQuestions(test.questions || []);
    setIsCreating(true);
    hydrateLiveTestForAdmin(test)
      .then((hydrated) => {
        if (hydrated?.questions) {
          setSelectedQuestions(hydrated.questions);
        }
      })
      .catch(() => {});
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setToastMessage({ type: "error", msg: "Please enter a Live Test Title" });
      return;
    }

    setIsSaving(true);
    setToastMessage(null);
    try {
      const deduped = deduplicateQuestions(selectedQuestions);
      const testToSave: LiveTest = {
        id: editingTest ? editingTest.id : `live-test-${Date.now()}`,
        title: title.trim(),
        hindiTitle: hindiTitle.trim() || title.trim(),
        examCategory,
        status,
        durationMinutes: Number(durationMinutes) || 120,
        totalMarks: Number(totalMarks) || 200,
        marksPerQuestion: Number(marksPerQuestion) || 2,
        negativeMarking: Number(negativeMarking) || 0,
        questionCount: deduped.length,
        questions: deduped,
        instructions: instructions.trim(),
        createdAt: editingTest ? editingTest.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        participantCount: editingTest ? editingTest.participantCount : 0,
      };

      const updated = await saveLiveTest(testToSave);
      setTests(updated);
      setIsCreating(false);
      setEditingTest(null);
      setToastMessage({ type: "success", msg: "Live Test saved successfully!" });
      triggerDatabaseSavedToast({
        type: "add",
        title: "Live Test Published to Supabase!",
        message: `Live test "${testToSave.title}" has been successfully published to Supabase and is now live in the student app.`,
        itemName: testToSave.title,
      });
      setTimeout(() => setToastMessage(null), 5000);
    } catch (err: any) {
      console.error("Save live test failed:", err);
      setToastMessage({
        type: "error",
        msg: "Failed to save Live Test: " + (err?.message || "Check network/permissions"),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = (testId: string) => {
    if (deletingTestId) return;
    setPendingDeleteTestId(testId);
  };

  const confirmDeleteLiveTest = async () => {
    const testId = pendingDeleteTestId;
    if (!testId) return;
    setPendingDeleteTestId(null);

    setDeletingTestId(testId);
    setToastMessage(null);
    const previous = [...tests];
    setTests((prev) => prev.filter((t) => t.id !== testId));

    try {
      await deleteLiveTest(testId);
      setToastMessage({ type: "success", msg: "Live Test deleted successfully!" });
      triggerAdminToast(
        "delete",
        "Live Test Removed from Supabase",
        "The live test has been deleted from Supabase database and immediately removed from the student app."
      );
      setTimeout(() => setToastMessage(null), 5000);
    } catch (err: any) {
      console.error("Delete live test failed:", err);
      setTests(previous);
      let errorMsg = err?.message || "Please check connection";
      try {
        const parsed = JSON.parse(errorMsg);
        if (parsed.error) errorMsg = parsed.error;
      } catch {}
      setToastMessage({ type: "error", msg: `Failed to delete live test: ${errorMsg}` });
    } finally {
      setDeletingTestId(null);
    }
  };

  const handleViewSubmissions = async (test: LiveTest) => {
    setViewingSubmissionsTest(test);
    setLoadingSubmissions(true);
    try {
      const subs = await fetchLiveTestSubmissions(test.id);
      setTestSubmissions(subs);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const availableQuestionsList = useMemo(() => {
    const list: Question[] = [];
    chapters.forEach((ch) => {
      (ch.topics || []).forEach((t) => {
        if (t && Array.isArray(t.questions)) {
          list.push(...t.questions);
        }
      });
    });
    return deduplicateQuestions(list);
  }, [chapters]);

  const filteredPickerQuestions = useMemo(() => {
    if (!pickerSearch.trim()) return availableQuestionsList;
    const q = pickerSearch.toLowerCase();
    return availableQuestionsList.filter((item) => (item.text || "").toLowerCase().includes(q));
  }, [availableQuestionsList, pickerSearch]);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tests.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (t.title || "").toLowerCase().includes(q) ||
        (t.examCategory || "").toLowerCase().includes(q)
      );
    });
  }, [tests, statusFilter, searchQuery]);

  const liveCount = useMemo(() => tests.filter((t) => t.status === "live").length, [tests]);

  const toggleSelectQuestionInPicker = (q: Question) => {
    setSelectedQuestions((prev) => {
      const isSelected = prev.some((sq) => sq.id === q.id);
      if (isSelected) {
        return prev.filter((sq) => sq.id !== q.id);
      }
      return deduplicateQuestions([...prev, q]);
    });
  };

  const getStatusBadge = (st: LiveTest["status"]) => {
    switch (st) {
      case "live":
        return "bg-rose-500/15 text-rose-600 dark:text-rose-400";
      case "upcoming":
        return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
      case "ended":
        return "bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300";
      default:
        return "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400";
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex flex-col justify-end sm:justify-center p-0 sm:p-4 overflow-hidden">
      <div className="bg-[#F8FAFC] dark:bg-ink-900 border-t sm:border border-slate-200 dark:border-ink-600 rounded-t-3xl sm:rounded-3xl w-full max-w-4xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)]">
        {/* Minimalist Header */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Radio className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
                  Live Mock Tests
                </h2>
                {liveCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px] font-black shrink-0">
                    {liveCount} Live
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Manage timed mock exams &amp; leaderboards
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isCreating && (
              <>
                <button
                  type="button"
                  onClick={loadTests}
                  aria-label="Refresh live tests"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:border-disha-purple flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-disha-purple" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-ui active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Test</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {toastMessage && (
          <div
            className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl flex items-center justify-between text-xs font-bold border shrink-0 ${
              toastMessage.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {toastMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{toastMessage.msg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Dismiss"
              className="p-1 hover:opacity-70 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {isCreating ? (
            /* CREATE / EDIT FORM */
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-white dark:bg-ink-800 p-3.5 rounded-2xl border border-slate-200 dark:border-ink-600">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-disha-purple cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Tests</span>
                </button>
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  {editingTest ? "Edit Live Test" : "Create Live Test"}
                </span>
              </div>

              <div className="bg-white dark:bg-ink-800 p-4 rounded-2xl border border-slate-200 dark:border-ink-600 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Test Title *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. RAS Pre Official Live Mock Test 2026"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Exam Category
                    </label>
                    <select
                      value={examCategory}
                      onChange={(e) => setExamCategory(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    >
                      {categories.length > 0 ? (
                        categories.map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name} {cat.hindiName ? `(${cat.hindiName})` : ""}
                          </option>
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
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Live Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as any)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    >
                      <option value="live">Live Now (Active)</option>
                      <option value="upcoming">Upcoming (Scheduled)</option>
                      <option value="ended">Ended (Archive)</option>
                      <option value="draft">Draft (Admin Only)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Duration (Mins)
                    </label>
                    <input
                      type="number"
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Total Marks
                    </label>
                    <input
                      type="number"
                      value={totalMarks}
                      onChange={(e) => setTotalMarks(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Marks / Q
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={marksPerQuestion}
                      onChange={(e) => setMarksPerQuestion(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                      Negative Mark
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={negativeMarking}
                      onChange={(e) => setNegativeMarking(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block mb-1">
                    Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple resize-none"
                  />
                </div>
              </div>

              {/* Questions Card */}
              <div className="p-4 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    Questions ({selectedQuestions.length})
                  </span>

                  <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowQuestionPicker(true)}
                      className="h-8 px-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Database className="w-3.5 h-3.5" />
                      <span>From Bank</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHTMLImportModal(true)}
                      className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <FileCode className="w-3.5 h-3.5 text-amber-500" />
                      <span>HTML</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAIImportModal(true)}
                      className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                      <span>AI Import</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportMethod("manual");
                        setShowBulkImport(true);
                      }}
                      className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Single</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportMethod("paste");
                        setShowBulkImport(true);
                      }}
                      className="col-span-2 sm:col-span-1 h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Zap className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Bulk Paste</span>
                    </button>
                  </div>
                </div>

                {selectedQuestions.length > 0 ? (
                  <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                    {selectedQuestions.map((q, idx) => (
                      <div
                        key={`${q.id}-${idx}`}
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200/80 dark:border-ink-600 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          <strong className="text-disha-purple dark:text-disha-purple-light mr-1.5">
                            Q{idx + 1}.
                          </strong>
                          {q.text}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove question"
                          onClick={() =>
                            setSelectedQuestions(selectedQuestions.filter((sq) => sq.id !== q.id))
                          }
                          className="text-slate-400 hover:text-rose-500 cursor-pointer p-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    No questions added yet. Pick from Bank or import above.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="flex-1 h-10 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="flex-[2] h-10 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 transition-ui"
                >
                  {isSaving ? "Saving..." : "Save Live Test"}
                </button>
              </div>
            </div>
          ) : (
            /* LIST VIEW */
            <div className="space-y-3">
              {/* Search & Segmented Status Filter */}
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search live tests or exam category..."
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowHTMLImportModal(true)}
                    className="h-9 px-3 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:border-disha-purple rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <FileCode className="w-3.5 h-3.5 text-amber-500" />
                    <span>HTML Import</span>
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-ink-900 rounded-xl">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "live", label: "Live" },
                      { id: "upcoming", label: "Soon" },
                      { id: "ended", label: "Ended" },
                      { id: "draft", label: "Draft" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-ui cursor-pointer truncate ${
                        statusFilter === st.id
                          ? "bg-disha-purple text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading ? (
                <div className="py-12 text-center text-xs font-semibold text-slate-400 flex flex-col items-center gap-2 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
                  <RefreshCw className="w-5 h-5 text-disha-purple animate-spin" />
                  <span>Loading live tests...</span>
                </div>
              ) : loadError ? (
                <div className="p-6 text-center bg-rose-50 dark:bg-rose-950/30 rounded-2xl border border-rose-200 dark:border-rose-800 space-y-2">
                  <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{loadError}</p>
                  <button
                    type="button"
                    onClick={loadTests}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry
                  </button>
                </div>
              ) : filteredTests.length === 0 ? (
                <div className="py-12 px-4 text-center bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 rounded-2xl space-y-2">
                  <Radio className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {tests.length === 0 ? "No live tests created yet." : "No tests match your filter."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredTests.map((test) => (
                    <div
                      key={test.id}
                      className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${getStatusBadge(
                              test.status
                            )}`}
                          >
                            {test.status}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                            {test.examCategory}
                          </span>
                        </div>

                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {test.title}
                        </h3>

                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span>{test.questionCount} Qs</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {test.durationMinutes}m
                          </span>
                          <span>·</span>
                          <span>{test.totalMarks} Marks</span>
                          <span>·</span>
                          <span>{test.participantCount || 0} Attempts</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleViewSubmissions(test)}
                          className="h-8 px-2.5 bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple hover:text-white rounded-xl text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          <span>Results</span>
                        </button>
                        <button
                          type="button"
                          aria-label="Edit live test"
                          onClick={() => handleOpenEdit(test)}
                          className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete live test"
                          onClick={() => handleDelete(test.id)}
                          disabled={deletingTestId === test.id}
                          className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {deletingTestId === test.id ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* QUESTION PICKER MODAL */}
      {showQuestionPicker && (
        <div className="fixed inset-0 z-[220] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-ink-800 border-t sm:border border-slate-200 dark:border-ink-600 rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[85dvh] flex flex-col p-4 sm:p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-ink-600">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Pick Questions ({selectedQuestions.length} selected)
              </h3>
              <button
                type="button"
                onClick={() => setShowQuestionPicker(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search question bank..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {filteredPickerQuestions.map((q, idx) => {
                const isSelected = selectedQuestions.some((sq) => sq.id === q.id);
                return (
                  <button
                    key={`${q.id}-${idx}`}
                    type="button"
                    onClick={() => toggleSelectQuestionInPicker(q)}
                    className={`w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer flex items-start gap-2.5 transition-ui ${
                      isSelected
                        ? "bg-disha-purple/10 border-disha-purple text-slate-900 dark:text-white font-semibold"
                        : "bg-slate-50 dark:bg-ink-900 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      readOnly
                      className="mt-0.5 rounded text-disha-purple focus:ring-disha-purple"
                    />
                    <span className="flex-1 leading-snug">{q.text}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowQuestionPicker(false)}
              className="w-full h-10 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              Confirm Selection ({selectedQuestions.length})
            </button>
          </div>
        </div>
      )}

      {/* SUBMISSIONS MODAL */}
      {viewingSubmissionsTest && (
        <div className="fixed inset-0 z-[220] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-ink-800 border-t sm:border border-slate-200 dark:border-ink-600 rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[85dvh] flex flex-col p-4 sm:p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-ink-600">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Leaderboard &amp; Results
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {viewingSubmissionsTest.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSubmissionsTest(null)}
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {loadingSubmissions ? (
                <div className="py-8 flex justify-center">
                  <RefreshCw className="w-5 h-5 text-disha-purple animate-spin" />
                </div>
              ) : testSubmissions.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8 font-semibold">
                  No submissions yet for this test.
                </p>
              ) : (
                testSubmissions.map((sub, idx) => (
                  <div
                    key={sub.submissionId}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 text-center font-mono font-black text-disha-purple dark:text-disha-purple-light">
                        #{idx + 1}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">
                        {sub.userName || "Student"}
                      </span>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-black text-emerald-600 dark:text-emerald-400 block tabular-nums">
                        {sub.score} / {sub.totalMarks}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {sub.accuracy.toFixed(0)}% Acc
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* BULK IMPORT MODAL */}
      {showBulkImport && (
        <AddQuestionsModal
          chapters={chapters}
          subjects={subjects}
          initialMethod={importMethod}
          onClose={() => setShowBulkImport(false)}
          onImportQuestions={(newQs) => {
            setSelectedQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
            onImportQuestions?.(newQs);
          }}
        />
      )}

      {/* AI SMART IMPORT MODAL */}
      {showAIImportModal && (
        <AIImportModal
          isOpen={showAIImportModal}
          onClose={() => setShowAIImportModal(false)}
          questionsStore={loadUserQuestionsStore()}
          chapters={chapters}
          onImportQuestions={(newQs) => {
            setSelectedQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
            onImportQuestions?.(newQs);
          }}
        />
      )}

      {/* HTML IMPORT MCQ MODAL */}
      {showHTMLImportModal && (
        <HTMLImportMCQModal
          isOpen={showHTMLImportModal}
          onClose={() => setShowHTMLImportModal(false)}
          questionsStore={loadUserQuestionsStore()}
          chapters={chapters}
          subjects={subjects}
          initialTargetType="live_test"
          initialLiveTestId={editingTest?.id || (isCreating ? "current_form" : undefined)}
          onImportQuestions={(newQs) => {
            setSelectedQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
            onImportQuestions?.(newQs);
          }}
          onImportToLiveTest={(newQs) => {
            setSelectedQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
            onImportQuestions?.(newQs);
            loadTests();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteTestId)}
        title="Delete Live Test"
        message="Are you sure you want to delete this live test?"
        isDeleting={Boolean(deletingTestId)}
        onConfirm={confirmDeleteLiveTest}
        onClose={() => setPendingDeleteTestId(null)}
      />
    </div>
  );
};
