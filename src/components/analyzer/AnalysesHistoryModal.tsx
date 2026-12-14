import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { ExamPaperAnalysis } from "../../types";
import { generateExamAnalysisPDF } from "../../utils/examPdfReport";
import { canAccess } from "../../services/payment/featureAccessService";
import { loadUserProfile } from "../../utils/userProfileStorage";
import { ConfirmDialog } from "../admin/ConfirmDialog";
import {
  X,
  History,
  Trash2,
  Download,
  ChevronRight,
  Sparkles,
  Calendar,
  Layers,
  ShieldCheck,
} from "lucide-react";

interface AnalysesHistoryModalProps {
  analyses: ExamPaperAnalysis[];
  onSelectAnalysis: (analysis: ExamPaperAnalysis) => void;
  onDeleteAnalysis: (analysisId: string) => void;
  onClearAll?: () => void;
  onClose: () => void;
}

export const AnalysesHistoryModal: React.FC<AnalysesHistoryModalProps> = ({
  analyses,
  onSelectAnalysis,
  onDeleteAnalysis,
  onClearAll,
  onClose,
}) => {
  const [showClearConfirm, setShowClearConfirm] = React.useState(false);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="bg-[#F8FAFC] dark:bg-ink-800 rounded-3xl max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-ink-600 overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between shrink-0 bg-white dark:bg-ink-700">
            <div className="flex items-center gap-2">
              <History className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-slate-50">
                  Past Exam Paper Analyses
                </h3>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Revisit your previously matched examination papers
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-[#F8FAFC] dark:hover:bg-ink-700 text-slate-500 hover:text-disha-purple dark:hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Local Device Privacy Banner */}
          <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200/60 dark:border-emerald-900/40 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-[10.5px] font-semibold">
                Stored strictly on your local device (IndexedDB/LocalStorage) • Zero cloud sync
              </span>
            </div>
            {analyses.length > 0 && onClearAll && (
              <button
                type="button"
                onClick={() => setShowClearConfirm(true)}
                className="text-[11px] font-bold text-rose-600 hover:text-rose-800 dark:text-rose-400 hover:underline shrink-0 cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          {/* List */}
          <div className="p-4 overflow-y-auto space-y-3">
            {analyses.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400 space-y-2">
                <History className="w-8 h-8 mx-auto text-disha-purple dark:text-disha-purple-light" />
                <p className="text-xs font-bold text-slate-900 dark:text-slate-50">
                  No previous analyses found
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Scan or upload an exam paper to view coverage matches here.
                </p>
              </div>
            ) : (
              analyses.map((a) => {
                const total = a.detectedQuestionCount || a.questions?.length || 1;
                const relatedCount =
                  a.exactMatchCount +
                  a.nearExactMatchCount +
                  a.similarMatchCount +
                  a.conceptMatchCount;
                const relatedPct = Math.round((relatedCount / total) * 100);

                return (
                  <div
                    key={a.analysisId}
                    className="p-4 rounded-[20px] bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light transition-ui space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        onClick={() => {
                          onSelectAnalysis(a);
                          onClose();
                        }}
                        className="cursor-pointer flex-1 min-w-0"
                      >
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-50 leading-tight">
                          {a.examName} ({a.paperYear})
                        </h4>
                        <div className="flex items-center gap-2 mt-1 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-disha-purple" />
                            {new Date(a.createdAt).toLocaleDateString()}
                          </span>
                          <span>•</span>
                          <span>{total} Questions</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const access = canAccess("pdf_export", loadUserProfile());
                            if (!access.allowed) {
                              window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "pdf_export", message: access.message } }));
                              return;
                            }
                            generateExamAnalysisPDF(a);
                          }}
                          className="p-2 rounded-xl text-slate-500 hover:text-disha-purple dark:hover:text-disha-purple-light hover:bg-[#F8FAFC] dark:hover:bg-ink-700 transition-colors"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteAnalysis(a.analysisId);
                          }}
                          className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          title="Delete Analysis"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* KPI badges */}
                    <div
                      onClick={() => {
                        onSelectAnalysis(a);
                        onClose();
                      }}
                      className="cursor-pointer grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-ink-600 tabular-nums"
                    >
                      <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
                        Exact Matches: {a.exactMatchCount}
                      </div>

                      <div className="px-2.5 py-1.5 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold">
                        Related Coverage: {relatedPct}%
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </motion.div>
      </div>

      <ConfirmDialog
        isOpen={showClearConfirm}
        title="Delete Local Analyses"
        message="Are you sure you want to delete all local exam analyses from this device?"
        confirmText="Delete All"
        onConfirm={() => {
          setShowClearConfirm(false);
          onClearAll?.();
        }}
        onClose={() => setShowClearConfirm(false)}
      />
    </AnimatePresence>
  );
};
