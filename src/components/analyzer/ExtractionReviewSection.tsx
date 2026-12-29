import React, { useState } from "react";
import { AppIcon } from "../ui/AppIcon";
import { motion } from "motion/react";
import { ExtractedQuestionDraft } from "../../types";
import {
  AlertTriangle,
  Edit2,
  Trash2,
  Plus,
  ArrowLeft,
  FileCheck,
} from "lucide-react";

interface ExtractionReviewSectionProps {
  questions: ExtractedQuestionDraft[];
  totalPages: number;
  onProceedToMatch: (reviewedQuestions: ExtractedQuestionDraft[]) => void;
  onBackToUpload: () => void;
  isMatching: boolean;
}

export const ExtractionReviewSection: React.FC<ExtractionReviewSectionProps> = ({
  questions: initialQuestions,
  totalPages: _totalPages,
  onProceedToMatch,
  onBackToUpload,
  isMatching,
}) => {
  const [questions, setQuestions] = useState<ExtractedQuestionDraft[]>(initialQuestions);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editOptions, setEditOptions] = useState<string[]>([]);

  const handleStartEdit = (q: ExtractedQuestionDraft) => {
    setEditingId(q.tempId);
    setEditText(q.originalText);
    setEditOptions(q.extractedOptions || ["Option A", "Option B", "Option C", "Option D"]);
  };

  const handleSaveEdit = (tempId: string) => {
    setQuestions((prev) =>
      prev.map((q) => {
        if (q.tempId === tempId) {
          return {
            ...q,
            originalText: editText.trim(),
            extractedOptions: editOptions.map((o) => o.trim()),
            ocrStatus: "edited",
            isFlaggedForReview: false,
          };
        }
        return q;
      })
    );
    setEditingId(null);
  };

  const handleDelete = (tempId: string) => {
    setQuestions((prev) => prev.filter((q) => q.tempId !== tempId));
  };

  const handleAddNewQuestion = () => {
    const newQ: ExtractedQuestionDraft = {
      tempId: `manual-q-${Date.now()}`,
      originalQuestionNumber: questions.length + 1,
      sourcePageNumber: 1,
      originalText: "New question statement...",
      extractedOptions: ["Option A", "Option B", "Option C", "Option D"],
      ocrStatus: "edited",
      ocrConfidence: 1.0,
      questionType: "standard",
      isFlaggedForReview: false,
    };
    setQuestions((prev) => [...prev, newQ]);
    handleStartEdit(newQ);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="bg-[var(--disha-bg-surface)] rounded-3xl p-4 sm:p-5 border border-[var(--disha-border-subtle)] shadow-xs flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-disha-purple dark:text-disha-purple-light">
            <FileCheck className="w-3.5 h-3.5" />
            <span>Review</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--disha-text-primary)] mt-1 tracking-tight">
            {questions.length} questions mile
          </h2>
          <p className="text-sm text-[var(--disha-text-secondary)] mt-1">
            Match se pehle text/option check kar lo. Galat ho to edit karo.
          </p>
        </div>
        <button
          onClick={handleAddNewQuestion}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-xs font-bold hover:bg-disha-purple/15 transition-ui"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Add</span>
        </button>
      </div>

      <div className="space-y-3">
        {questions.map((q, idx) => {
          const isEditing = editingId === q.tempId;
          return (
            <motion.div
              key={q.tempId}
              layout
              className={`p-4 rounded-3xl border transition-ui ${
                q.isFlaggedForReview
                  ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50"
                  : "bg-[var(--disha-bg-surface)] border-[var(--disha-border-subtle)]"
              }`}
            >
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light font-semibold text-xs flex items-center justify-center shrink-0 tabular-nums">
                    {q.originalQuestionNumber || idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--disha-text-secondary)]">Page {q.sourcePageNumber}</p>
                    <div className="flex items-center gap-2 text-xs">
                      {q.isFlaggedForReview && (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Check karein
                        </span>
                      )}
                      {q.ocrStatus === "edited" && <span className="text-disha-purple dark:text-disha-purple-light font-semibold">Edited</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!isEditing && (
                    <button onClick={() => handleStartEdit(q)} className="p-2 rounded-xl text-[var(--disha-text-muted)] hover:text-disha-purple hover:bg-disha-purple/8 transition-ui" title="Edit">
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}
                  <button onClick={() => handleDelete(q.tempId)} className="p-2 rounded-xl text-[var(--disha-text-muted)] hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-ui" title="Delete">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isEditing ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wide text-[var(--disha-text-muted)] block mb-1.5">Question</label>
                    <textarea
                      rows={3}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="w-full p-3 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wide text-[var(--disha-text-muted)] block">Options</label>
                    {editOptions.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <span className="w-6 text-xs font-semibold text-disha-purple dark:text-disha-purple-light">{String.fromCharCode(65 + optIdx)}</span>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const updated = [...editOptions];
                            updated[optIdx] = e.target.value;
                            setEditOptions(updated);
                          }}
                          className="flex-1 px-3 py-2.5 rounded-xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-sm text-[var(--disha-text-primary)] focus:outline-hidden focus:ring-2 focus:ring-disha-purple/25 focus:border-disha-purple"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button onClick={() => setEditingId(null)} className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[var(--disha-text-secondary)] hover:bg-[var(--disha-bg-subtle)]">Cancel</button>
                    <button onClick={() => handleSaveEdit(q.tempId)} className="px-4 py-2.5 rounded-xl bg-disha-purple text-white text-sm font-bold">Save</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-[var(--disha-text-primary)] leading-relaxed whitespace-pre-line">{q.originalText}</p>
                  {q.extractedOptions && q.extractedOptions.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.extractedOptions.map((opt, i) => (
                        <div key={i} className="px-3 py-2 rounded-xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-xs text-[var(--disha-text-secondary)] flex gap-2">
                          <span className="font-semibold text-disha-purple dark:text-disha-purple-light shrink-0">{String.fromCharCode(65 + i)}.</span>
                          <span className="min-w-0 break-words">{opt}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      <div className="fixed left-0 right-0 bottom-0 z-20 bg-[var(--disha-bg-surface)]/95 md:backdrop-blur-xs border-t border-[var(--disha-border-subtle)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <button
            onClick={onBackToUpload}
            className="px-4 py-3 rounded-2xl text-sm font-bold text-[var(--disha-text-secondary)] bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <button
            onClick={() => onProceedToMatch(questions)}
            disabled={isMatching || questions.length === 0}
            className="flex-1 py-3.5 px-5 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-ui disabled:opacity-60"
          >
            {isMatching ? (
              <>
                <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Match ho raha hai...</span>
              </>
            ) : (
              <>
                <AppIcon name="paper-scan" size={16} />
                <span>Question Bank se match karein</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
