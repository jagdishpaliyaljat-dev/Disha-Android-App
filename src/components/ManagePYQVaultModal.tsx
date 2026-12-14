import React, { useState, useEffect, useMemo } from "react";
import { PYQPaper, Question, ExamCategory, Chapter, Subject } from "../types";
import { ConfirmDialog } from "./admin/ConfirmDialog";
import { fetchPYQPapers, savePYQPaper, deletePYQPaper } from "../utils/pyqStorage";
import { fetchExamCategories } from "../utils/categoryStorage";
import { loadUserQuestionsStore, deduplicateQuestions } from "../utils/questionsStorage";
import { triggerDatabaseSavedToast, triggerAdminToast } from "../utils/adminToast";
import { AIImportModal } from "./AIImportModal";
import { HTMLImportMCQModal } from "./admin/HTMLImportMCQModal";
import {
  X,
  Plus,
  Edit2,
  Trash2,
  FileText,
  Sparkles,
  Save,
  AlertCircle,
  RefreshCw,
  FileCode,
  Search,
  ArrowLeft,
  CheckCircle2,
  Archive,
} from "lucide-react";

interface ManagePYQVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPYQUpdated?: () => void;
  chapters?: Chapter[];
  subjects?: Subject[];
}

type PaperStatusFilter = "all" | "published" | "draft";

export const ManagePYQVaultModal: React.FC<ManagePYQVaultModalProps> = ({
  isOpen,
  onClose,
  onPYQUpdated,
  chapters = [],
  subjects = [],
}) => {
  const [papers, setPapers] = useState<PYQPaper[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [deletingPaperId, setDeletingPaperId] = useState<string | null>(null);

  // List Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<PaperStatusFilter>("all");

  // Edit / Create Form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [showAIImportModal, setShowAIImportModal] = useState(false);
  const [showHTMLImportModal, setShowHTMLImportModal] = useState(false);

  // Form Fields
  const [title, setTitle] = useState("");
  const [hindiTitle, setHindiTitle] = useState("");
  const [examBoard, setExamBoard] = useState("RPSC");
  const [paperYear, setPaperYear] = useState("2024");
  const [examDate, setExamDate] = useState("");
  const [category, setCategory] = useState("General Studies");
  const [description, setDescription] = useState("");
  const [hindiDescription, setHindiDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [totalMarks, setTotalMarks] = useState(200);
  const [marksPerQuestion, setMarksPerQuestion] = useState(1.33);
  const [negativeMarking, setNegativeMarking] = useState(0.44);
  const [isPublished, setIsPublished] = useState(true);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [categories, setCategories] = useState<ExamCategory[]>([]);

  // Question editing sub-form
  const [showQuestionForm, setShowQuestionForm] = useState(false);
  const [qText, setQText] = useState("");
  const [qOptA, setQOptA] = useState("");
  const [qOptB, setQOptB] = useState("");
  const [qOptC, setQOptC] = useState("");
  const [qOptD, setQOptD] = useState("");
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplanation, setQExplanation] = useState("");
  const [qConcept, setQConcept] = useState("");

  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; msg: string } | null>(
    null
  );
  const [pendingDeletePaperId, setPendingDeletePaperId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadPapers();
      loadCategories();
    }
  }, [isOpen]);

  const loadPapers = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchPYQPapers();
      setPapers(data);
    } catch (e: any) {
      console.error("Failed loading PYQ papers in admin:", e);
      setLoadError(e?.message || "Failed to load papers. Please retry.");
    } finally {
      setIsLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const cats = await fetchExamCategories();
      setCategories(cats);
      if (cats.length > 0 && !category) {
        setCategory(cats[0].name);
      }
    } catch (e) {
      console.warn("Failed loading categories in PYQ modal:", e);
    }
  };

  const filteredPapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return papers.filter((p) => {
      const pub = p.isPublished !== false;
      if (statusFilter === "published" && !pub) return false;
      if (statusFilter === "draft" && pub) return false;
      if (!q) return true;
      return (
        (p.title || "").toLowerCase().includes(q) ||
        (p.examBoard || "").toLowerCase().includes(q) ||
        (p.paperYear || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q)
      );
    });
  }, [papers, statusFilter, searchQuery]);

  if (!isOpen) return null;

  const handleOpenCreate = () => {
    setEditingPaperId(null);
    setTitle("");
    setHindiTitle("");
    setExamBoard("RPSC");
    setPaperYear("2024");
    setExamDate(new Date().toISOString().split("T")[0]);
    setCategory(categories[0]?.name || "General Studies");
    setDescription("");
    setHindiDescription("");
    setDurationMinutes(180);
    setTotalMarks(200);
    setMarksPerQuestion(1.33);
    setNegativeMarking(0.44);
    setIsPublished(true);
    setQuestions([]);
    setShowQuestionForm(false);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (paper: PYQPaper) => {
    setEditingPaperId(paper.id);
    setTitle(paper.title);
    setHindiTitle(paper.hindiTitle || "");
    setExamBoard(paper.examBoard || "RPSC");
    setPaperYear(paper.paperYear || "2024");
    setExamDate(paper.examDate || "");
    setCategory(paper.category || "General Studies");
    setDescription(paper.description || "");
    setHindiDescription(paper.hindiDescription || "");
    setDurationMinutes(paper.durationMinutes || 180);
    setTotalMarks(paper.totalMarks || 200);
    setMarksPerQuestion(paper.marksPerQuestion || 1.33);
    setNegativeMarking(paper.negativeMarking || 0.44);
    setIsPublished(paper.isPublished !== false);
    setQuestions(paper.questions || []);
    setShowQuestionForm(false);
    setIsFormOpen(true);
  };

  const handleAddQuestionToPaper = () => {
    if (!qText.trim()) {
      setToastMessage({ type: "error", msg: "Please enter question text." });
      return;
    }
    if (!qOptA.trim() || !qOptB.trim()) {
      setToastMessage({ type: "error", msg: "Please enter at least Option A and Option B." });
      return;
    }

    const newQ: Question = {
      id: `pyq-q-${Date.now()}-${questions.length + 1}`,
      topicId: "pyq-topic",
      chapterId: "pyq-chapter",
      subjectId: "economics",
      text: qText.trim(),
      options: [
        qOptA.trim(),
        qOptB.trim(),
        qOptC.trim() || "Option C",
        qOptD.trim() || "Option D",
      ],
      correctIndex: qCorrect,
      explanation: qExplanation.trim(),
      conceptName: qConcept.trim() || "Official PYQ Concept",
      difficulty: "medium",
    };

    setQuestions([...questions, newQ]);
    setQText("");
    setQOptA("");
    setQOptB("");
    setQOptC("");
    setQOptD("");
    setQCorrect(0);
    setQExplanation("");
    setQConcept("");
    setShowQuestionForm(false);
  };

  const handleDeleteQuestionFromPaper = (qId: string) => {
    setQuestions(questions.filter((q) => q.id !== qId));
  };

  const handleSavePaper = async () => {
    if (!title.trim()) {
      setToastMessage({ type: "error", msg: "Please enter a paper title." });
      return;
    }

    setIsSaving(true);
    setToastMessage(null);
    try {
      const paperToSave: PYQPaper = {
        id: editingPaperId || `pyq-${examBoard.toLowerCase()}-${paperYear}-${Date.now()}`,
        title: title.trim(),
        hindiTitle: hindiTitle.trim() || title.trim(),
        examBoard: examBoard.trim(),
        paperYear: paperYear.trim(),
        examDate: examDate || new Date().toISOString().split("T")[0],
        category: category.trim(),
        description: description.trim() || `${title} Question Paper`,
        hindiDescription: hindiDescription.trim(),
        durationMinutes: Number(durationMinutes) || 180,
        totalMarks: Number(totalMarks) || 200,
        marksPerQuestion: Number(marksPerQuestion) || 1,
        negativeMarking: Number(negativeMarking) || 0,
        questionCount: questions.length,
        questions,
        officialKeyReleased: true,
        isPublished,
        createdAt: new Date().toISOString(),
      };

      const updatedList = await savePYQPaper(paperToSave);
      setPapers(updatedList);
      setIsFormOpen(false);
      if (onPYQUpdated) onPYQUpdated();
      setToastMessage({ type: "success", msg: "Saved successfully!" });
      triggerDatabaseSavedToast({
        type: "add",
        title: "PYQ Paper Published to Supabase!",
        message: `Previous year paper "${paperToSave.title}" has been successfully published to Supabase and is now live in the student app.`,
        itemName: paperToSave.title,
      });
      setTimeout(() => setToastMessage(null), 5000);
    } catch (err: any) {
      console.error("Failed to save paper:", err);
      setToastMessage({
        type: "error",
        msg: "Failed to save: " + (err?.message || "Check network/permissions"),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePaper = (paperId: string) => {
    if (deletingPaperId) return;
    setPendingDeletePaperId(paperId);
  };

  const confirmDeletePaper = async () => {
    const paperId = pendingDeletePaperId;
    if (!paperId) return;
    setPendingDeletePaperId(null);

    setDeletingPaperId(paperId);
    setToastMessage(null);
    const previousPapers = [...papers];
    setPapers((prev) => prev.filter((p) => p.id !== paperId));

    try {
      await deletePYQPaper(paperId);
      if (onPYQUpdated) onPYQUpdated();
      setToastMessage({ type: "success", msg: "PYQ Paper deleted successfully!" });
      triggerAdminToast(
        "delete",
        "PYQ Paper Removed from Supabase",
        "The PYQ paper has been deleted from Supabase database and immediately removed from the student app."
      );
      setTimeout(() => setToastMessage(null), 5000);
    } catch (err: any) {
      console.error("Delete failed:", err);
      setPapers(previousPapers);
      let errorMsg = err?.message || "Please check connection";
      try {
        const parsed = JSON.parse(errorMsg);
        if (parsed.error) errorMsg = parsed.error;
      } catch {}
      setToastMessage({ type: "error", msg: `Failed to delete paper: ${errorMsg}` });
    } finally {
      setDeletingPaperId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex flex-col justify-end sm:justify-center p-0 sm:p-4 overflow-hidden">
      <div className="bg-[#F8FAFC] dark:bg-ink-900 border-t sm:border border-slate-200 dark:border-ink-600 rounded-t-3xl sm:rounded-3xl w-full max-w-4xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)]">
        {/* Minimal Header */}
        <div className="px-4 py-3.5 sm:px-5 sm:py-4 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Archive className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
                  PYQ Paper Vault
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black shrink-0">
                  {papers.length} Papers
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Official past year exam papers &amp; answer keys
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isFormOpen && (
              <>
                <button
                  type="button"
                  onClick={loadPapers}
                  aria-label="Refresh papers"
                  className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 hover:border-disha-purple flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-disha-purple" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-ui cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Paper</span>
                </button>
              </>
            )}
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
                <AlertCircle className="w-4 h-4 shrink-0" />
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

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {!isFormOpen ? (
            /* LIST VIEW */
            <div className="space-y-3">
              {/* Search & Segmented Status Bar */}
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3 space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search paper title, board, year..."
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

                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-ink-900 rounded-xl">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "published", label: "Published" },
                      { id: "draft", label: "Draft" },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-ui cursor-pointer truncate ${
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
                  <span>Loading papers...</span>
                </div>
              ) : loadError ? (
                <div className="p-6 text-center bg-rose-50 dark:bg-rose-950/30 rounded-2xl border border-rose-200 dark:border-rose-800 space-y-2">
                  <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{loadError}</p>
                  <button
                    type="button"
                    onClick={loadPapers}
                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry
                  </button>
                </div>
              ) : filteredPapers.length === 0 ? (
                <div className="py-12 px-4 text-center bg-white dark:bg-ink-800 rounded-2xl border border-dashed border-slate-200 dark:border-ink-600 space-y-2">
                  <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {papers.length === 0 ? "No PYQ papers in vault yet." : "No papers match your filter."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredPapers.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 sm:p-4 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                            {p.examBoard} {p.paperYear}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.isPublished !== false
                                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {p.isPublished !== false ? "Published" : "Draft"}
                          </span>
                          {p.category && (
                            <span className="text-[10px] font-semibold text-slate-400 truncate">
                              {p.category}
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {p.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {p.questionCount || (p.questions ? p.questions.length : 0)} Qs ·{" "}
                          {p.durationMinutes}m · {p.totalMarks} Marks
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="h-8 px-3 bg-slate-100 dark:bg-ink-900 text-slate-700 dark:text-slate-200 hover:text-disha-purple rounded-xl text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                          title="Edit Paper"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePaper(p.id)}
                          disabled={deletingPaperId === p.id}
                          className={`h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer ${
                            deletingPaperId === p.id ? "opacity-60 cursor-not-allowed" : ""
                          }`}
                          title="Delete Paper"
                          aria-label="Delete Paper"
                        >
                          {deletingPaperId === p.id ? (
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
          ) : (
            /* CREATE / EDIT FORM VIEW */
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-white dark:bg-ink-800 p-3.5 rounded-2xl border border-slate-200 dark:border-ink-600">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-disha-purple cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Papers</span>
                </button>
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  {editingPaperId ? "Edit PYQ Paper" : "New PYQ Paper"}
                </span>
              </div>

              {/* Paper Metadata Card */}
              <div className="bg-white dark:bg-ink-800 p-4 rounded-2xl border border-slate-200 dark:border-ink-600 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-semibold">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      English Paper Title *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. RAS Pre Examination 2023"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Hindi Paper Title
                    </label>
                    <input
                      type="text"
                      value={hindiTitle}
                      onChange={(e) => setHindiTitle(e.target.value)}
                      placeholder="e.g. RAS प्रारंभिक परीक्षा 2023"
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Exam Board / Body
                    </label>
                    <select
                      value={examBoard}
                      onChange={(e) => setExamBoard(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    >
                      <option value="RPSC">RPSC (Rajasthan Public Service Commission)</option>
                      <option value="RSMSSB">RSMSSB / RSSB (Subordinate Board)</option>
                      <option value="UPSC">UPSC</option>
                      <option value="State Board">State Board / Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Exam Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    >
                      {categories.length > 0 ? (
                        categories.map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name} {cat.hindiName ? `(${cat.hindiName})` : ""}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="General Studies">General Studies</option>
                          <option value="RAS Pre">RAS Pre</option>
                          <option value="RPSC EO/RO">RPSC EO/RO</option>
                          <option value="RSMSSB CET">RSMSSB CET</option>
                          <option value="SI Exam">SI Exam</option>
                        </>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs font-semibold">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Year
                    </label>
                    <input
                      type="text"
                      value={paperYear}
                      onChange={(e) => setPaperYear(e.target.value)}
                      placeholder="2024"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Duration (m)
                    </label>
                    <input
                      type="number"
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Total Marks
                    </label>
                    <input
                      type="number"
                      value={totalMarks}
                      onChange={(e) => setTotalMarks(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Marks / Q
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={marksPerQuestion}
                      onChange={(e) => setMarksPerQuestion(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Negative
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={negativeMarking}
                      onChange={(e) => setNegativeMarking(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Publish Switch */}
                <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-ink-900 rounded-xl border border-slate-200 dark:border-ink-600">
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Publish to Student PYQ Vault
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Make this paper visible to students immediately
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Toggle paper published status"
                    onClick={() => setIsPublished((v) => !v)}
                    className={`w-11 h-6 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                      isPublished ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        isPublished ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Questions Card */}
              <div className="p-4 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    Questions ({questions.length})
                  </span>
                  <div className="grid grid-cols-3 sm:flex items-center gap-1.5 w-full sm:w-auto">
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
                      onClick={() => setShowQuestionForm((v) => !v)}
                      className="h-8 px-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-[11px] font-bold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Q</span>
                    </button>
                  </div>
                </div>

                {/* Sub Question Creation Form */}
                {showQuestionForm && (
                  <div className="p-3.5 bg-slate-50 dark:bg-ink-900 rounded-xl border border-disha-purple/30 space-y-2.5 text-xs">
                    <span className="font-black text-disha-purple dark:text-disha-purple-light block">
                      Add Question to Paper
                    </span>
                    <textarea
                      rows={2}
                      value={qText}
                      onChange={(e) => setQText(e.target.value)}
                      placeholder="Question Text in Hindi or English..."
                      className="w-full p-2.5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white font-hindi focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Option A *"
                        value={qOptA}
                        onChange={(e) => setQOptA(e.target.value)}
                        className="p-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Option B *"
                        value={qOptB}
                        onChange={(e) => setQOptB(e.target.value)}
                        className="p-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Option C"
                        value={qOptC}
                        onChange={(e) => setQOptC(e.target.value)}
                        className="p-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Option D"
                        value={qOptD}
                        onChange={(e) => setQOptD(e.target.value)}
                        className="p-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={qCorrect}
                        onChange={(e) => setQCorrect(Number(e.target.value))}
                        className="p-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl font-bold text-slate-900 dark:text-white"
                      >
                        <option value={0}>Correct: Option A</option>
                        <option value={1}>Correct: Option B</option>
                        <option value={2}>Correct: Option C</option>
                        <option value={3}>Correct: Option D</option>
                      </select>

                      <input
                        type="text"
                        placeholder="Explanation & Key Notes (optional)"
                        value={qExplanation}
                        onChange={(e) => setQExplanation(e.target.value)}
                        className="p-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowQuestionForm(false)}
                        className="h-8 px-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 font-bold rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddQuestionToPaper}
                        className="h-8 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white font-bold rounded-lg cursor-pointer"
                      >
                        Add to Paper
                      </button>
                    </div>
                  </div>
                )}

                {/* Question List Preview */}
                {questions.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {questions.map((q, idx) => (
                      <div
                        key={q.id || idx}
                        className="px-3 py-2 bg-slate-50 dark:bg-ink-900 rounded-xl border border-slate-200/80 dark:border-ink-600 flex items-center justify-between text-xs gap-2"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-black text-disha-purple dark:text-disha-purple-light mr-1.5">
                            Q{idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 font-hindi">
                            {q.text}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove question"
                          onClick={() => handleDeleteQuestionFromPaper(q.id)}
                          className="text-slate-400 hover:text-rose-500 p-1 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    No questions added yet. Use HTML, AI Import or + Add Q above.
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-1 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="flex-1 h-10 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSavePaper}
                  disabled={isSaving}
                  className="flex-[2] h-10 bg-disha-purple hover:bg-disha-purple-deep text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? "Saving..." : "Save PYQ Paper"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {showAIImportModal && (
        <AIImportModal
          isOpen={showAIImportModal}
          onClose={() => setShowAIImportModal(false)}
          questionsStore={loadUserQuestionsStore()}
          chapters={chapters}
          subjects={subjects}
          onImportQuestions={(newQs) => {
            setQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
          }}
        />
      )}

      {showHTMLImportModal && (
        <HTMLImportMCQModal
          isOpen={showHTMLImportModal}
          onClose={() => setShowHTMLImportModal(false)}
          questionsStore={loadUserQuestionsStore()}
          chapters={chapters}
          subjects={subjects}
          initialTargetType="pyq_paper"
          initialPaperId={editingPaperId || (isFormOpen ? "current_form" : undefined)}
          onImportQuestions={(newQs) => {
            setQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
          }}
          onImportToPYQPaper={(newQs) => {
            setQuestions((prev) => deduplicateQuestions([...prev, ...newQs]));
            onPYQUpdated?.();
            loadPapers();
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeletePaperId)}
        title="Delete PYQ Paper"
        message="Are you sure you want to delete this PYQ paper from the vault?"
        isDeleting={Boolean(deletingPaperId)}
        onConfirm={confirmDeletePaper}
        onClose={() => setPendingDeletePaperId(null)}
      />
    </div>
  );
};
