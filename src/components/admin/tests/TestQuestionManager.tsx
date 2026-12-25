import React, { useMemo, useState } from "react";
import {
  X, ArrowLeft, Plus, Trash2, Edit2, ChevronUp, ChevronDown, Search, Database,
  FileSpreadsheet, FileCode, Sparkles, Zap, AlertTriangle, Check,
} from "lucide-react";
import { Chapter, Question, Subject } from "../../../types";
import { ConfirmDialog } from "../ConfirmDialog";
import { AddQuestionsModal } from "../../AddQuestionsModal";
import { AIImportModal } from "../../AIImportModal";
import { HTMLImportMCQModal } from "../HTMLImportMCQModal";
import { ExcelCsvQuestionImporter } from "../ExcelCsvQuestionImporter";
import { deduplicateQuestions, loadUserQuestionsStore } from "../../../utils/questionsStorage";
import {
  buildManualQuestion,
  findDuplicateQuestionIds,
  moveQuestion,
  validateQuestionDraft,
} from "./testManagementUtils";

interface TestQuestionManagerProps {
  questions: Question[];
  onChange: (questions: Question[]) => void;
  chapters?: Chapter[];
  subjects?: Subject[];
  /** Used by the HTML importer to attach questions to the test being edited. */
  htmlImportTestId?: string;
  /**
   * Premium Test Series tags of the test being edited. When examId or seriesId
   * is present, the HTML/AI importers open directly on the
   * "Premium Test Series" destination with these preselected.
   */
  presetTags?: { coachingId?: string; examId?: string; seriesId?: string };
  onImportQuestions?: (newQuestions: Question[]) => void;
}

interface QuestionDraft {
  text: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const emptyDraft = (): QuestionDraft => ({
  text: "",
  options: ["", "", "", ""],
  correctIndex: 0,
  explanation: "",
});

export const TestQuestionManager: React.FC<TestQuestionManagerProps> = ({
  questions,
  onChange,
  chapters = [],
  subjects = [],
  htmlImportTestId,
  presetTags,
  onImportQuestions,
}) => {
  const isCoachingTest = Boolean(presetTags?.examId || presetTags?.seriesId);
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualDraft, setManualDraft] = useState<QuestionDraft>(emptyDraft());
  const [manualError, setManualError] = useState<string | null>(null);

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<QuestionDraft>(emptyDraft());
  const [editError, setEditError] = useState<string | null>(null);

  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [pendingDeleteIndexes, setPendingDeleteIndexes] = useState<number[] | null>(null);

  const [showPicker, setShowPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerSubjectId, setPickerSubjectId] = useState("");
  const [pickerChapterId, setPickerChapterId] = useState("");
  const [pickerTopicId, setPickerTopicId] = useState("");
  const [pickerStaged, setPickerStaged] = useState<Question[]>([]);

  const [showBulkImport, setShowBulkImport] = useState(false);
  const [importMethod, setImportMethod] = useState<"paste" | "manual">("paste");
  const [showAIImport, setShowAIImport] = useState(false);
  const [showHTMLImport, setShowHTMLImport] = useState(false);
  const [showExcelImport, setShowExcelImport] = useState(false);

  const duplicateIds = useMemo(() => findDuplicateQuestionIds(questions), [questions]);

  const appendQuestions = (incoming: Question[]) => {
    if (!incoming || incoming.length === 0) return;
    onChange(deduplicateQuestions([...questions, ...incoming]));
    onImportQuestions?.(incoming);
  };

  const handleAddManual = () => {
    const candidate = buildManualQuestion({
      text: manualDraft.text,
      options: manualDraft.options,
      correctIndex: manualDraft.correctIndex,
      explanation: manualDraft.explanation,
    });
    const err = validateQuestionDraft(candidate);
    if (err) {
      setManualError(err);
      return;
    }
    setManualError(null);
    onChange([...questions, candidate]);
    setManualDraft(emptyDraft());
  };

  const startEdit = (index: number) => {
    const q = questions[index];
    setEditingIndex(index);
    setEditError(null);
    const opts = [...(q.options || [])].slice(0, 5);
    while (opts.length < 4) opts.push("");
    setEditDraft({
      text: q.text || q.question || "",
      options: opts,
      correctIndex: typeof q.correctIndex === "number" ? q.correctIndex : 0,
      explanation: q.explanation || "",
    });
  };

  const saveEdit = () => {
    if (editingIndex === null) return;
    const original = questions[editingIndex];
    const candidate: Question = {
      ...original,
      text: editDraft.text.trim(),
      question: editDraft.text.trim(),
      options: editDraft.options.map((o) => o.trim()).filter(Boolean),
      correctIndex: editDraft.correctIndex,
      correct_answer: editDraft.correctIndex,
      explanation: editDraft.explanation.trim(),
      updatedAt: new Date().toISOString(),
    };
    const err = validateQuestionDraft(candidate);
    if (err) {
      setEditError(err);
      return;
    }
    const next = [...questions];
    next[editingIndex] = candidate;
    onChange(next);
    setEditingIndex(null);
    setEditError(null);
  };

  const confirmDelete = () => {
    if (!pendingDeleteIndexes) return;
    const remove = new Set(pendingDeleteIndexes);
    onChange(questions.filter((_, i) => !remove.has(i)));
    setSelectedIndexes(new Set());
    setPendingDeleteIndexes(null);
    if (editingIndex !== null && remove.has(editingIndex)) setEditingIndex(null);
  };

  // Bank questions flattened from syllabus chapters.
  const bankQuestions = useMemo(() => {
    const list: Question[] = [];
    chapters.forEach((ch) =>
      (ch.topics || []).forEach((t) => {
        if (t && Array.isArray(t.questions)) list.push(...t.questions);
        (t?.subTopics || []).forEach((st) => {
          if (st && Array.isArray(st.questions)) list.push(...st.questions);
        });
      })
    );
    return deduplicateQuestions(list);
  }, [chapters]);

  const pickerChapters = useMemo(
    () => (pickerSubjectId ? chapters.filter((c) => c.subjectId === pickerSubjectId) : chapters),
    [chapters, pickerSubjectId]
  );
  const pickerTopics = useMemo(() => {
    const topics: { id: string; title: string }[] = [];
    pickerChapters.forEach((ch) => {
      if (pickerChapterId && ch.id !== pickerChapterId) return;
      (ch.topics || []).forEach((t) => topics.push({ id: t.id, title: t.title }));
    });
    return topics;
  }, [pickerChapters, pickerChapterId]);

  const filteredBankQuestions = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return bankQuestions.filter((item) => {
      if (pickerSubjectId && item.subjectId && item.subjectId !== pickerSubjectId) return false;
      if (pickerChapterId && item.chapterId !== pickerChapterId) return false;
      if (pickerTopicId && item.topicId !== pickerTopicId) return false;
      if (!q) return true;
      return (item.text || item.question || "").toLowerCase().includes(q);
    });
  }, [bankQuestions, pickerSearch, pickerSubjectId, pickerChapterId, pickerTopicId]);

  const openPicker = () => {
    setPickerStaged([]);
    setPickerSearch("");
    setShowPicker(true);
  };

  const renderDraftForm = (
    draft: QuestionDraft,
    setDraft: React.Dispatch<React.SetStateAction<QuestionDraft>>,
    error: string | null,
    onSave: () => void,
    saveLabel: string,
    onCancel?: () => void
  ) => (
    <div className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600">
      <textarea
        aria-label="Question text"
        rows={2}
        value={draft.text}
        onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
        placeholder="Question text..."
        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple resize-none"
      />
      <div className="space-y-1.5">
        {draft.options.map((opt, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <label className="flex items-center gap-1 shrink-0" title="Mark correct">
              <input
                type="radio"
                name={`correct-${saveLabel}-${i}`}
                checked={draft.correctIndex === i}
                onChange={() => setDraft((d) => ({ ...d, correctIndex: i }))}
                aria-label={`Option ${String.fromCharCode(65 + i)} is correct`}
                className="accent-disha-purple"
              />
              <span className="text-[11px] font-bold text-slate-500">{String.fromCharCode(65 + i)}</span>
            </label>
            <input
              type="text"
              value={opt}
              onChange={(e) =>
                setDraft((d) => {
                  const options = [...d.options];
                  options[i] = e.target.value;
                  return { ...d, options };
                })
              }
              placeholder={`Option ${String.fromCharCode(65 + i)}`}
              className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
            />
            {draft.options.length > 2 && (
              <button
                type="button"
                aria-label={`Remove option ${String.fromCharCode(65 + i)}`}
                onClick={() =>
                  setDraft((d) => {
                    const options = d.options.filter((_, oi) => oi !== i);
                    return {
                      ...d,
                      options,
                      correctIndex: d.correctIndex >= i ? Math.max(0, d.correctIndex - 1) : d.correctIndex,
                    };
                  })
                }
                className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
      {draft.options.length < 5 && (
        <button
          type="button"
          onClick={() => setDraft((d) => ({ ...d, options: [...d.options, ""] }))}
          className="text-[11px] font-bold text-disha-purple hover:underline cursor-pointer"
        >
          + Add option
        </button>
      )}
      <textarea
        aria-label="Explanation"
        rows={2}
        value={draft.explanation}
        onChange={(e) => setDraft((d) => ({ ...d, explanation: e.target.value }))}
        placeholder="Explanation (optional)..."
        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple resize-none"
      />
      {error && (
        <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
          <AlertTriangle className="w-3.5 h-3.5" /> {error}
        </p>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          className="h-8 px-3 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
        >
          <Check className="w-3.5 h-3.5" /> {saveLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-lg text-[11px] font-bold cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black text-slate-900 dark:text-white">
          Questions ({questions.length})
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={openPicker} className="h-8 px-2.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
            <Database className="w-3.5 h-3.5" /> From Bank
          </button>
          <button type="button" onClick={() => setShowManualAdd((v) => !v)} className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Single
          </button>
          <button type="button" onClick={() => { setImportMethod("paste"); setShowBulkImport(true); }} className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-emerald-500" /> Bulk Paste
          </button>
          <button type="button" onClick={() => setShowExcelImport(true)} className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Excel/CSV
          </button>
          <button type="button" onClick={() => setShowHTMLImport(true)} className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
            <FileCode className="w-3.5 h-3.5 text-amber-500" /> HTML
          </button>
          <button type="button" onClick={() => setShowAIImport(true)} className="h-8 px-2.5 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] font-bold cursor-pointer inline-flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-disha-purple" /> AI Import
          </button>
        </div>
      </div>

      {duplicateIds.length > 0 && (
        <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2 flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {duplicateIds.length} duplicate question(s) detected in this test.
        </p>
      )}

      {showManualAdd && (
        <div className="fixed inset-0 z-[230] bg-[#F8FAFC] dark:bg-ink-900 flex flex-col w-full h-[100dvh] overflow-hidden">
          <div className="px-4 py-3.5 sm:px-6 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowManualAdd(false)}
              aria-label="Back to paper editor"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                Add Single Question
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Enter question text, options, correct answer, and explanation
              </p>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-3xl mx-auto w-full">
              {renderDraftForm(manualDraft, setManualDraft, manualError, handleAddManual, "Add Question", () =>
                setShowManualAdd(false)
              )}
            </div>
          </div>
        </div>
      )}

      {selectedIndexes.size > 0 && (
        <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-disha-purple/10 border border-disha-purple/30">
          <span className="text-[11px] font-bold text-disha-purple">{selectedIndexes.size} selected</span>
          <button
            type="button"
            onClick={() => setPendingDeleteIndexes(Array.from(selectedIndexes))}
            className="h-7 px-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete selected
          </button>
        </div>
      )}

      {questions.length > 0 ? (
        <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
          {questions.map((q, idx) => (
            <div key={`${q.id}-${idx}`}>
              <div
                className={`px-3 py-2 rounded-xl border text-xs flex items-start gap-2 ${
                  duplicateIds.includes(q.id)
                    ? "bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800"
                    : "bg-slate-50 dark:bg-ink-900 border-slate-200/80 dark:border-ink-600"
                }`}
              >
                <input
                  type="checkbox"
                  aria-label={`Select question ${idx + 1}`}
                  checked={selectedIndexes.has(idx)}
                  onChange={(e) =>
                    setSelectedIndexes((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(idx);
                      else next.delete(idx);
                      return next;
                    })
                  }
                  className="mt-0.5 rounded accent-disha-purple shrink-0"
                />
                <span className="flex-1 min-w-0 font-semibold text-slate-800 dark:text-slate-200">
                  <strong className="text-disha-purple dark:text-disha-purple-light mr-1.5">Q{idx + 1}.</strong>
                  <span className="line-clamp-2">{q.text || q.question}</span>
                  <span className="block text-[10px] font-medium text-slate-400 mt-0.5">
                    {(q.options || []).length} options · Correct: {String.fromCharCode(65 + (q.correctIndex ?? 0))}
                  </span>
                </span>
                <span className="flex items-center gap-0.5 shrink-0">
                  <button type="button" aria-label={`Move question ${idx + 1} up`} disabled={idx === 0} onClick={() => onChange(moveQuestion(questions, idx, -1))} className="p-1 text-slate-400 hover:text-disha-purple disabled:opacity-30 cursor-pointer">
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button type="button" aria-label={`Move question ${idx + 1} down`} disabled={idx === questions.length - 1} onClick={() => onChange(moveQuestion(questions, idx, 1))} className="p-1 text-slate-400 hover:text-disha-purple disabled:opacity-30 cursor-pointer">
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button type="button" aria-label={`Edit question ${idx + 1}`} onClick={() => startEdit(idx)} className="p-1 text-slate-400 hover:text-disha-purple cursor-pointer">
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" aria-label={`Delete question ${idx + 1}`} onClick={() => setPendingDeleteIndexes([idx])} className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </span>
              </div>
              {editingIndex === idx && (
                <div className="fixed inset-0 z-[230] bg-[#F8FAFC] dark:bg-ink-900 flex flex-col w-full h-[100dvh] overflow-hidden">
                  <div className="px-4 py-3.5 sm:px-6 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingIndex(null);
                        setEditError(null);
                      }}
                      aria-label="Back to paper editor"
                      className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                        Edit Question #{idx + 1}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Update question text, options, correct answer, and explanation
                      </p>
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                    <div className="max-w-3xl mx-auto w-full">
                      {renderDraftForm(editDraft, setEditDraft, editError, saveEdit, "Save Question", () => {
                        setEditingIndex(null);
                        setEditError(null);
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        !showManualAdd && (
          <p className="text-xs text-slate-400 py-3 text-center">
            No questions added yet. Pick from Bank, add a single question, or import above.
          </p>
        )
      )}

      {/* QUESTION BANK PICKER — FULL-SCREEN PAGE */}
      {showPicker && (
        <div className="fixed inset-0 z-[230] bg-[#F8FAFC] dark:bg-ink-900 flex flex-col w-full h-[100dvh] overflow-hidden">
          <div className="px-4 py-3.5 sm:px-6 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                aria-label="Back to paper editor"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  Pick Questions from Bank
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {pickerStaged.length} staged · {filteredBankQuestions.length} matching questions
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="max-w-4xl mx-auto w-full space-y-3.5">
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3.5 space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Search question bank..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select aria-label="Filter by subject" value={pickerSubjectId} onChange={(e) => { setPickerSubjectId(e.target.value); setPickerChapterId(""); setPickerTopicId(""); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <option value="">All Subjects</option>
                    {subjects.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
                  </select>
                  <select aria-label="Filter by chapter" value={pickerChapterId} onChange={(e) => { setPickerChapterId(e.target.value); setPickerTopicId(""); }} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <option value="">All Chapters</option>
                    {pickerChapters.map((c) => (<option key={c.id} value={c.id}>{c.title}</option>))}
                  </select>
                  <select aria-label="Filter by topic" value={pickerTopicId} onChange={(e) => setPickerTopicId(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-900 dark:text-white cursor-pointer">
                    <option value="">All Topics</option>
                    {pickerTopics.map((t) => (<option key={t.id} value={t.id}>{t.title}</option>))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                {filteredBankQuestions.slice(0, 200).map((q, idx) => {
                  const alreadyInTest = questions.some((tq) => tq.id === q.id);
                  const isStaged = pickerStaged.some((sq) => sq.id === q.id);
                  return (
                    <button
                      key={`${q.id}-${idx}`}
                      type="button"
                      disabled={alreadyInTest}
                      onClick={() =>
                        setPickerStaged((prev) =>
                          isStaged ? prev.filter((sq) => sq.id !== q.id) : deduplicateQuestions([...prev, q])
                        )
                      }
                      className={`w-full text-left p-3.5 rounded-2xl border text-xs cursor-pointer flex items-start gap-3 transition-ui ${
                        alreadyInTest
                          ? "opacity-40 bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600"
                          : isStaged
                            ? "bg-disha-purple/10 border-disha-purple font-semibold"
                            : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600"
                      }`}
                    >
                      <input type="checkbox" checked={isStaged || alreadyInTest} readOnly className="mt-0.5 rounded accent-disha-purple" />
                      <span className="flex-1 leading-relaxed">
                        {q.text || q.question}
                        {alreadyInTest && <span className="block text-[10px] text-slate-400 font-bold mt-1">Already in test</span>}
                      </span>
                    </button>
                  );
                })}
                {filteredBankQuestions.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-12 font-semibold bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
                    No bank questions match the filters.
                  </p>
                )}
                {filteredBankQuestions.length > 200 && (
                  <p className="text-[11px] text-slate-400 text-center py-2">Showing first 200 — narrow the search/filters.</p>
                )}
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-6 py-3 bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="max-w-4xl mx-auto w-full flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowPicker(false)}
                className="flex-1 h-10 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => { appendQuestions(pickerStaged); setShowPicker(false); }}
                className="flex-[2] h-10 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Add Selected ({pickerStaged.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {showBulkImport && (
        <AddQuestionsModal
          chapters={chapters}
          subjects={subjects}
          initialMethod={importMethod}
          fullScreen
          onClose={() => setShowBulkImport(false)}
          onImportQuestions={(newQs) => appendQuestions(newQs)}
        />
      )}
      {showAIImport && (
        <AIImportModal
          isOpen={showAIImport}
          onClose={() => setShowAIImport(false)}
          questionsStore={loadUserQuestionsStore()}
          chapters={chapters}
          subjects={subjects}
          onImportQuestions={(newQs) => appendQuestions(newQs)}
          initialDestination={isCoachingTest ? "coaching" : "live"}
          initialCoachingId={presetTags?.coachingId}
          initialExamId={presetTags?.examId}
          initialSeriesId={presetTags?.seriesId}
          initialCoachingTestId={htmlImportTestId || "current_form"}
          onImportToCoachingSeries={(newQs) => appendQuestions(newQs)}
        />
      )}
      {showHTMLImport && (
        <HTMLImportMCQModal
          isOpen={showHTMLImport}
          onClose={() => setShowHTMLImport(false)}
          questionsStore={loadUserQuestionsStore()}
          chapters={chapters}
          subjects={subjects}
          initialTargetType={isCoachingTest ? "coaching_series" : "live_test"}
          initialLiveTestId={htmlImportTestId || "current_form"}
          initialCoachingId={presetTags?.coachingId}
          initialExamId={presetTags?.examId}
          initialSeriesId={presetTags?.seriesId}
          initialCoachingTestId={htmlImportTestId || "current_form"}
          onImportQuestions={(newQs) => appendQuestions(newQs)}
          onImportToLiveTest={(newQs) => appendQuestions(newQs)}
          onImportToCoachingSeries={(newQs) => appendQuestions(newQs)}
        />
      )}
      {showExcelImport && (
        <ExcelCsvQuestionImporter
          subjects={subjects}
          chapters={chapters}
          fullScreen
          onClose={() => setShowExcelImport(false)}
          onImportQuestions={async (newQuestions: any[]) => appendQuestions(newQuestions as Question[])}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteIndexes)}
        title={pendingDeleteIndexes && pendingDeleteIndexes.length > 1 ? "Delete Selected Questions" : "Delete Question"}
        message={
          pendingDeleteIndexes && pendingDeleteIndexes.length > 1
            ? `Are you sure you want to remove ${pendingDeleteIndexes.length} questions from this test draft?`
            : "Are you sure you want to remove this question from the test draft?"
        }
        onConfirm={confirmDelete}
        onClose={() => setPendingDeleteIndexes(null)}
      />
    </div>
  );
};
