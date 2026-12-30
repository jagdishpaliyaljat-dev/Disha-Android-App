import React, { useState, useEffect, useRef } from "react";
import {
  Subject,
  Chapter,
  Question,
  MCQSession,
  ExamPaperAnalysis,
  ExtractedQuestionDraft,
  ExamQuestionMatch,
  ExamMatchCategory,
} from "../../types";
import { PaperUploadSection, UploadedFileItem, ExamMetadata } from "./PaperUploadSection";
import { ExtractionReviewSection } from "./ExtractionReviewSection";
import { AnalysisReportView } from "./AnalysisReportView";
import { QuestionComparisonModal } from "./QuestionComparisonModal";
import { AnalysesHistoryModal } from "./AnalysesHistoryModal";
import {
  saveExamAnalysis,
  getAnalysesHistory,
  deleteLocalAnalysis,
  clearAllLocalAnalyses,
  updateQuestionMatchReview,
} from "../../utils/examPaperStorage";
import {
  extractQuestionsFromText,
} from "../../utils/examOcrExtractor";
import {
  matchQuestionAgainstBank,
  calculateCoverageMetrics,
} from "../../utils/examMatcher";
import { apiFetch } from "../../utils/api";
import { recordAIUsage } from "../../utils/aiUsageTracker";
import {
  X,
  ArrowLeft,
  History,
  AlertCircle,
  ScanLine,
  FileSearch,
  BarChart3,
} from "lucide-react";
import { InlineSpinner } from "../ui/LoadingScreen";

interface ExamPaperAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects: Subject[];
  chapters: Chapter[];
  questions: Question[];
  onStartSession?: (session: MCQSession) => void;
  onNavigateToChapter?: (chapterId: string) => void;
}

const STEPS = [
  { id: "upload" as const, label: "Upload", icon: ScanLine },
  { id: "review_extracted" as const, label: "Review", icon: FileSearch },
  { id: "report" as const, label: "Report", icon: BarChart3 },
];

export const ExamPaperAnalyzerModal: React.FC<ExamPaperAnalyzerModalProps> = ({
  isOpen,
  onClose,
  subjects,
  chapters,
  questions,
  onStartSession,
  onNavigateToChapter,
}) => {
  const [currentStep, setCurrentStep] = useState<"upload" | "review_extracted" | "report">("upload");
  const [extractedQuestions, setExtractedQuestions] = useState<ExtractedQuestionDraft[]>([]);
  const [activeAnalysis, setActiveAnalysis] = useState<ExamPaperAnalysis | null>(null);
  const [savedAnalyses, setSavedAnalyses] = useState<ExamPaperAnalysis[]>([]);

  const [selectedMatchForComparison, setSelectedMatchForComparison] = useState<ExamQuestionMatch | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState("");
  const [extractionError, setExtractionError] = useState<string | null>(null);
  const [extractionWarning, setExtractionWarning] = useState<string | null>(null);
  const extractionCancelledRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      extractionCancelledRef.current = true;
    }
    return () => {
      extractionCancelledRef.current = true;
    };
  }, [isOpen]);
  const [isMatching, setIsMatching] = useState(false);
  const [matchingStatusText, setMatchingStatusText] = useState("");
  const [activeMetadata, setActiveMetadata] = useState<ExamMetadata | null>(null);

  useEffect(() => {
    if (isOpen) {
      getAnalysesHistory().then((list) => {
        setSavedAnalyses(list);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartAnalysis = async (
    files: UploadedFileItem[],
    rawText: string,
    metadata: ExamMetadata
  ) => {
    setActiveMetadata(metadata);
    const extractionStartTime = Date.now();
    setIsExtracting(true);
    setExtractionError(null);
    setExtractionWarning(null);
    extractionCancelledRef.current = false;
    setExtractionProgress("Paper scan shuru ho raha hai...");

    const allQuestions: ExtractedQuestionDraft[] = [];
    const failedPages: number[] = [];
    const emptyPages: number[] = [];
    let lastUsedModel = "server-default";

    try {
      if (files && files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          if (extractionCancelledRef.current) break;
          const file = files[i];
          const pageLabel = file.pageNumber || i + 1;
          setExtractionProgress(
            files.length > 1
              ? `Page ${i + 1}/${files.length} scan ho raha hai...`
              : "Paper scan ho raha hai..."
          );

          const lightFile = {
            id: file.id,
            name: file.name,
            mimeType: file.mimeType,
            pageNumber: file.pageNumber || i + 1,
            base64Data: file.base64Data,
          };

          const response = await apiFetch("/api/exam-paper/extract", {
            method: "POST",
            body: JSON.stringify({
              files: [lightFile],
              examMetadata: metadata,
            }),
          }).catch((err) => {
            console.warn(`Extraction request failed for page ${i + 1}:`, err);
            return null;
          });

          if (!response || !response.ok) {
            failedPages.push(pageLabel);
            continue;
          }

          const questionsBeforePage = allQuestions.length;
          const data = await response.json();
          if (typeof data?.model === "string" && data.model.trim()) {
            lastUsedModel = data.model.trim();
          }
          if (data.requiresApiKey) {
            setExtractionError(
              data.error || "AI extraction abhi uplabdh nahi hai. Thodi der baad try karein."
            );
            setIsExtracting(false);
            return;
          }

          if (Array.isArray(data.questions) && data.questions.length > 0) {
            allQuestions.push(...data.questions);
          }
          if (allQuestions.length === questionsBeforePage) {
            emptyPages.push(pageLabel);
          }
        }
      }

      if (rawText && rawText.trim()) {
        setExtractionProgress("Questions read kiye ja rahe hain...");

        const response = await apiFetch("/api/exam-paper/extract", {
          method: "POST",
          body: JSON.stringify({
            rawText,
            examMetadata: metadata,
          }),
        }).catch((err) => {
          console.warn("Server text extraction notice:", err);
          return null;
        });

        if (response && response.ok) {
          const data = await response.json();
          if (typeof data?.model === "string" && data.model.trim()) {
            lastUsedModel = data.model.trim();
          }
          if (Array.isArray(data.questions) && data.questions.length > 0) {
            allQuestions.push(...data.questions);
          }
        }

        if (allQuestions.length === 0) {
          const localParsed = await extractQuestionsFromText(rawText);
          if (localParsed.length > 0) {
            allQuestions.push(...localParsed);
          }
        }
      }

      const partialNotes: string[] = [];
      if (failedPages.length > 0) {
        partialNotes.push(`${failedPages.length} page scan nahi ho paya (page ${failedPages.join(", ")})`);
      }
      if (emptyPages.length > 0) {
        partialNotes.push(`page ${emptyPages.join(", ")} par question nahi mile`);
      }
      if (extractionCancelledRef.current) {
        partialNotes.push("scan beech me ruk gaya");
      }
      const partialWarning =
        partialNotes.length > 0
          ? `Kuch pages poore nahi hue: ${partialNotes.join("; ")}. Zarurat ho to un pages ko dobara upload karein.`
          : null;
      if (partialWarning) setExtractionWarning(partialWarning);

      if (allQuestions.length > 0) {
        const normalized = allQuestions.map((q, idx) => ({
          ...q,
          originalQuestionNumber: q.originalQuestionNumber || idx + 1,
        }));
        setExtractedQuestions(normalized);
        setCurrentStep("review_extracted");

        recordAIUsage({
          queryType: "exam_ocr_extraction",
          model: lastUsedModel,
          latencyMs: Date.now() - extractionStartTime,
          inputChars: rawText ? rawText.length : 1500,
          outputChars: JSON.stringify(normalized).length,
          status: "success",
          promptSnippet: `Exam paper extraction: ${files.length} files, ${normalized.length} questions`,
          responseSnippet: `Extracted ${normalized.length} questions`,
        });
      } else {
        const failureDetail =
          failedPages.length > 0
            ? ` ${failedPages.length}/${files.length} page scan fail hua — dobara try karein.`
            : emptyPages.length > 0
              ? ` ${emptyPages.length} page par readable question nahi mila.`
              : "";
        setExtractionError(
          (files && files.length > 0
            ? "Paper se questions read nahi ho paye. Clear photo, seedha page, achhi light me dobara try karein — ya 'Paste Text' use karein."
            : "Text se MCQ parse nahi ho paye. Question aur options (A, B, C, D) saaf hon.") + failureDetail
        );
      }
    } catch (err: any) {
      console.warn("Scan AI extraction error:", err);
      if (rawText && rawText.trim()) {
        const localParsed = await extractQuestionsFromText(rawText);
        if (localParsed.length > 0) {
          setExtractedQuestions(localParsed);
          setCurrentStep("review_extracted");
          return;
        }
      }

      setExtractionError(
        err?.message || "Paper process karte waqt error aaya. Network check karke dobara try karein."
      );
    } finally {
      setIsExtracting(false);
      setExtractionProgress("");
    }
  };

  const handleProceedToMatch = async (reviewedDrafts: ExtractedQuestionDraft[]) => {
    setIsMatching(true);
    setMatchingStatusText("Question bank se match ho raha hai...");

    let targetBank = questions;
    if (activeMetadata?.selectedSubjectId && activeMetadata.selectedSubjectId !== "all") {
      targetBank = questions.filter(
        (q) => (q.subjectId || "economics") === activeMetadata.selectedSubjectId
      );
    }

    try {
      const response = await apiFetch("/api/exam-paper/match", {
        method: "POST",
        body: JSON.stringify({
          extractedQuestions: reviewedDrafts,
          questionBank: targetBank,
          examMetadata: activeMetadata || {},
        }),
      }).catch((fetchErr) => {
        console.warn("API match fetch unavailable, using client-side matcher:", fetchErr);
        return null;
      });

      if (response && response.ok) {
        const data = await response.json();
        if (data.analysis) {
          setActiveAnalysis(data.analysis);
          await saveExamAnalysis(data.analysis);
          setSavedAnalyses((prev) => [data.analysis, ...prev]);
          setCurrentStep("report");
          setIsMatching(false);
          return;
        }
      }

      const localMatches: ExamQuestionMatch[] = reviewedDrafts.map((draft) =>
        matchQuestionAgainstBank(draft, targetBank)
      );

      const coverage = calculateCoverageMetrics(localMatches);
      const localAnalysis: ExamPaperAnalysis = {
        analysisId: `analysis-local-${Date.now()}`,
        userId: "local-user",
        examId: activeMetadata?.examId || "exam",
        examName: activeMetadata?.examName || "Real Examination Paper",
        paperYear: activeMetadata?.paperYear || "2023",
        paperDate: activeMetadata?.paperDate || new Date().toISOString().split("T")[0],
        paperName: activeMetadata?.paperName || "General Paper",
        shiftCode: activeMetadata?.shiftCode || "",
        status: "completed",
        totalPages: 1,
        detectedQuestionCount: localMatches.length,
        analyzedQuestionCount: localMatches.length,
        exactMatchCount: coverage.exact,
        nearExactMatchCount: coverage.nearExact,
        similarMatchCount: coverage.similar,
        conceptMatchCount: coverage.concept,
        unmatchedCount: coverage.unmatched,
        needsReviewCount: coverage.needsReview,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        schemaVersion: 1,
        questions: localMatches,
      };

      setActiveAnalysis(localAnalysis);
      await saveExamAnalysis(localAnalysis);
      setSavedAnalyses((prev) => [localAnalysis, ...prev]);
      setCurrentStep("report");
    } catch (err) {
      console.warn("Matching fallback triggered:", err);
      const localMatches: ExamQuestionMatch[] = reviewedDrafts.map((draft) =>
        matchQuestionAgainstBank(draft, targetBank)
      );
      const coverage = calculateCoverageMetrics(localMatches);
      const localAnalysis: ExamPaperAnalysis = {
        analysisId: `analysis-local-${Date.now()}`,
        userId: "local-user",
        examId: activeMetadata?.examId || "exam",
        examName: activeMetadata?.examName || "Real Examination Paper",
        paperYear: activeMetadata?.paperYear || "2023",
        paperDate: activeMetadata?.paperDate || new Date().toISOString().split("T")[0],
        paperName: activeMetadata?.paperName || "General Paper",
        shiftCode: activeMetadata?.shiftCode || "",
        status: "completed",
        totalPages: 1,
        detectedQuestionCount: localMatches.length,
        analyzedQuestionCount: localMatches.length,
        exactMatchCount: coverage.exact,
        nearExactMatchCount: coverage.nearExact,
        similarMatchCount: coverage.similar,
        conceptMatchCount: coverage.concept,
        unmatchedCount: coverage.unmatched,
        needsReviewCount: coverage.needsReview,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        schemaVersion: 1,
        questions: localMatches,
      };
      setActiveAnalysis(localAnalysis);
      await saveExamAnalysis(localAnalysis);
      setSavedAnalyses((prev) => [localAnalysis, ...prev]);
      setCurrentStep("report");
    } finally {
      setIsMatching(false);
    }
  };

  const handleUpdateCategory = async (
    examQuestionId: string,
    newCategory: ExamMatchCategory,
    notes?: string
  ) => {
    if (!activeAnalysis) return;
    const updated = await updateQuestionMatchReview(
      activeAnalysis.analysisId,
      examQuestionId,
      newCategory,
      notes
    );
    if (updated) {
      setActiveAnalysis({ ...updated });
    }
  };

  const handleOpenInQuestionBank = (questionId: string) => {
    if (!onStartSession) return;
    const found = questions.find((q) => q.id === questionId);
    if (found) {
      onStartSession({
        title: `Question Bank View`,
        subtitle: `Exam Matched Question`,
        questionIds: [questionId],
        source: "topic",
        topicId: found.topicId,
        chapterId: found.chapterId,
        subjectId: found.subjectId,
        isTestMode: false,
      });
      onClose();
    }
  };

  const handleDeleteAnalysis = (analysisId: string) => {
    deleteLocalAnalysis(analysisId);
    setSavedAnalyses((prev) => prev.filter((a) => a.analysisId !== analysisId));
    if (activeAnalysis?.analysisId === analysisId) {
      setActiveAnalysis(null);
      setCurrentStep("upload");
    }
  };

  const handleClearAllAnalyses = async () => {
    await clearAllLocalAnalyses();
    setSavedAnalyses([]);
    setActiveAnalysis(null);
    setCurrentStep("upload");
  };

  const stepIndex = STEPS.findIndex((s) => s.id === currentStep);

  return (
    <div className="fixed inset-0 z-[60] bg-[var(--disha-bg-canvas)] flex flex-col">
      {/* Header */}
      <header className="shrink-0 bg-[var(--disha-bg-surface)]/95 md:backdrop-blur-xs border-b border-[var(--disha-border-subtle)] pt-[calc(0.5rem+env(safe-area-inset-top,0px))]">
        <div className="max-w-3xl mx-auto px-4 pb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => {
                  if (currentStep === "report") setCurrentStep("review_extracted");
                  else if (currentStep === "review_extracted") setCurrentStep("upload");
                  else onClose();
                }}
                className="w-10 h-10 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-primary)] flex items-center justify-center hover:border-disha-purple/40 active:scale-95 transition-ui shrink-0"
                aria-label="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-disha-purple dark:text-disha-purple-light">
                  Disha PYQ
                </p>
                <h1 className="text-base sm:text-lg font-bold text-[var(--disha-text-primary)] tracking-tight truncate">
                  Exam Analyzer
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowHistoryModal(true)}
                className="w-10 h-10 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-secondary)] flex items-center justify-center hover:text-disha-purple hover:border-disha-purple/40 active:scale-95 transition-ui"
                aria-label="History"
                title="History"
              >
                <History className="w-4.5 h-4.5" />
              </button>
              <button
                onClick={onClose}
                className="w-10 h-10 rounded-2xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-secondary)] flex items-center justify-center hover:text-rose-500 hover:border-rose-200 active:scale-95 transition-ui"
                aria-label="Close"
                title="Close"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>

          {/* Stepper */}
          <div className="mt-3 flex items-center gap-2">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              const active = i === stepIndex;
              const done = i < stepIndex;
              return (
                <React.Fragment key={step.id}>
                  <div
                    className={`flex items-center gap-2 px-3 py-2 rounded-2xl text-xs font-bold transition-ui ${
                      active
                        ? "bg-disha-purple text-white shadow-sm"
                        : done
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "bg-[var(--disha-bg-subtle)] text-[var(--disha-text-muted)]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{step.label}</span>
                    <span className="sm:hidden">{i + 1}</span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className={`h-px flex-1 ${i < stepIndex ? "bg-emerald-400/60" : "bg-[var(--disha-border-subtle)]"}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-4 pb-8 sm:pb-10 space-y-3">
          {isExtracting && extractionProgress && (
            <div className="p-4 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/20 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-disha-purple/10 flex items-center justify-center shrink-0">
                <InlineSpinner size="md" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[var(--disha-text-primary)]">{extractionProgress}</p>
                <p className="text-xs text-[var(--disha-text-muted)]">Hindi + English questions auto-detect ho rahe hain</p>
              </div>
            </div>
          )}

          {extractionError && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{extractionError}</p>
                <p className="text-xs text-rose-600/80 dark:text-rose-300/80 mt-1">Clear, seedhi, achhi light wali photo sabse behtar result deti hai.</p>
              </div>
              <button onClick={() => setExtractionError(null)} className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/40" aria-label="Dismiss">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {extractionWarning && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200 flex-1">{extractionWarning}</p>
              <button onClick={() => setExtractionWarning(null)} className="p-1.5 rounded-lg text-amber-400 hover:text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900/40" aria-label="Dismiss">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {isMatching && matchingStatusText && (
            <div className="p-4 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/20 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-disha-purple/10 flex items-center justify-center shrink-0">
                <InlineSpinner size="md" />
              </div>
              <p className="text-sm font-bold text-[var(--disha-text-primary)]">{matchingStatusText}</p>
            </div>
          )}

          {currentStep === "upload" && (
            <PaperUploadSection
              subjects={subjects}
              onStartAnalysis={handleStartAnalysis}
              isLoading={isExtracting}
              onOpenHistory={() => setShowHistoryModal(true)}
            />
          )}

          {currentStep === "review_extracted" && (
            <ExtractionReviewSection
              questions={extractedQuestions}
              totalPages={1}
              onProceedToMatch={handleProceedToMatch}
              onBackToUpload={() => setCurrentStep("upload")}
              isMatching={isMatching}
            />
          )}

          {currentStep === "report" && activeAnalysis && (
            <AnalysisReportView
              analysis={activeAnalysis}
              onOpenQuestionComparison={(match) => setSelectedMatchForComparison(match)}
              onStartSession={onStartSession}
              onNewAnalysis={() => setCurrentStep("upload")}
              onOpenHistory={() => setShowHistoryModal(true)}
            />
          )}
        </div>
      </div>

      {selectedMatchForComparison && (
        <QuestionComparisonModal
          questionMatch={selectedMatchForComparison}
          onClose={() => setSelectedMatchForComparison(null)}
          onOpenInQuestionBank={handleOpenInQuestionBank}
          onUpdateCategory={handleUpdateCategory}
          availableQuestions={questions}
        />
      )}

      {showHistoryModal && (
        <AnalysesHistoryModal
          analyses={savedAnalyses}
          onSelectAnalysis={(a) => {
            setActiveAnalysis(a);
            setCurrentStep("report");
          }}
          onDeleteAnalysis={handleDeleteAnalysis}
          onClearAll={handleClearAllAnalyses}
          onClose={() => setShowHistoryModal(false)}
        />
      )}
    </div>
  );
};
