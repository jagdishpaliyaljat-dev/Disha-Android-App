import React, { useState } from "react";
import {
  ExamPaperAnalysis,
  ExamQuestionMatch,
  MCQSession,
} from "../../types";
import { calculateCoverageMetrics } from "../../utils/examMatcher";
import { generateExamAnalysisPDF } from "../../utils/examPdfReport";
import { canAccess } from "../../services/payment/featureAccessService";
import { loadUserProfile } from "../../utils/userProfileStorage";
import {
  Download,
  ChevronRight,
  AlertTriangle,
  Play,
  RotateCcw,
  BookOpen,
  History,
  RefreshCw,
} from "lucide-react";

interface AnalysisReportViewProps {
  analysis: ExamPaperAnalysis;
  onOpenQuestionComparison: (match: ExamQuestionMatch) => void;
  onStartSession?: (session: MCQSession) => void;
  onNewAnalysis: () => void;
  onOpenHistory: () => void;
}

export const AnalysisReportView: React.FC<AnalysisReportViewProps> = ({
  analysis,
  onOpenQuestionComparison,
  onStartSession,
  onNewAnalysis,
  onOpenHistory,
}) => {
  const [filterCategory, setFilterCategory] = useState<"all" | "matched" | "needs_review" | "unmatched">("all");
  const [activeTab, setActiveTab] = useState<"questions" | "breakdowns">("questions");
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const coverage = calculateCoverageMetrics(analysis.questions);
  const pdfAccess = canAccess("pdf_export", loadUserProfile());
  const matchedTotal = coverage.exact + coverage.nearExact + coverage.similar + coverage.concept;
  const closeTotal = coverage.nearExact + coverage.similar;

  // Filter questions (4 clear buckets)
  const filteredQuestions = analysis.questions.filter((q) => {
    if (filterCategory === "all") return true;
    if (filterCategory === "matched") return q.primaryMatchCategory !== "unmatched";
    if (filterCategory === "needs_review") return q.processingStatus === "needs_review";
    return q.primaryMatchCategory === "unmatched";
  });

  // Practice only matched questions
  const handlePracticeMatched = () => {
    if (!onStartSession) return;
    const matchedQIds = analysis.questions
      .filter((q) => q.bestMatchQuestionId && q.primaryMatchCategory !== "unmatched")
      .map((q) => q.bestMatchQuestionId as string);

    if (matchedQIds.length === 0) return;

    onStartSession({
      title: `${analysis.examName} (${analysis.paperYear}) Matched Practice`,
      subtitle: `${matchedQIds.length} Questions from Question Bank`,
      questionIds: matchedQIds,
      source: "full-exam",
      isTestMode: false,
    });
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Report header */}
      <div className="bg-[var(--disha-bg-surface)] rounded-[20px] p-4 sm:p-5 border border-[var(--disha-border-subtle)] shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple-deep dark:text-disha-purple-light text-xs font-bold">
              Paper Analysis
            </span>
            <h1 className="text-xl font-bold tracking-tight text-[var(--disha-text-primary)] mt-2 leading-tight">
              {analysis.examName} <span className="text-[var(--disha-text-muted)]">({analysis.paperYear})</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--disha-text-secondary)] mt-1">
              {analysis.paperName}{analysis.shiftCode ? ` • ${analysis.shiftCode}` : ""} • {new Date(analysis.createdAt).toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:border-disha-purple/40 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Scan History"
              title="Scan History"
            >
              <History className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
              <span className="hidden sm:inline">History</span>
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={async () => {
                if (!pdfAccess.allowed) {
                  window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "pdf_export", message: pdfAccess.message } }));
                  return;
                }
                setIsExportingPdf(true);
                try {
                  await Promise.resolve(generateExamAnalysisPDF(analysis));
                } finally {
                  setIsExportingPdf(false);
                }
              }}
              className="min-h-[44px] px-3 py-2 rounded-xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-primary)] text-xs font-bold inline-flex items-center gap-1.5 hover:border-disha-purple/40 disabled:opacity-60 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              title="Download PDF Report"
              aria-label={pdfAccess.allowed ? "Download PDF Report" : "Download PDF Report (VIP)"}
            >
              {isExportingPdf ? (
                <RefreshCw className="w-4 h-4 text-disha-purple animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
              )}
              <span>PDF</span>
              {!pdfAccess.allowed && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-xs font-semibold leading-none">
                  VIP
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Consolidated Match Summary Card */}
      <section aria-label="Paper Match Summary" className="bg-[var(--disha-bg-surface)] rounded-[20px] p-4 border border-[var(--disha-border-subtle)] shadow-xs space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-[var(--disha-text-secondary)] block">
              Question Bank Coverage
            </span>
            <p className="text-xs text-[var(--disha-text-muted)] mt-0.5">
              {matchedTotal} of {coverage.total} paper questions matched in DishaPYQ
            </p>
          </div>
          <span className="text-2xl font-bold font-mono tabular-nums text-disha-purple dark:text-disha-purple-light shrink-0">
            {coverage.relatedCoverage}%
          </span>
        </div>

        {coverage.total > 0 && (
          <div className="h-2.5 w-full rounded-full bg-[var(--disha-bg-subtle)] overflow-hidden flex" aria-hidden="true">
            {coverage.exact > 0 && (
              <div style={{ width: `${(coverage.exact / coverage.total) * 100}%` }} className="h-full bg-emerald-600" />
            )}
            {closeTotal > 0 && (
              <div style={{ width: `${(closeTotal / coverage.total) * 100}%` }} className="h-full bg-disha-purple" />
            )}
            {coverage.concept > 0 && (
              <div style={{ width: `${(coverage.concept / coverage.total) * 100}%` }} className="h-full bg-disha-purple-light" />
            )}
            {coverage.unmatched > 0 && (
              <div style={{ width: `${(coverage.unmatched / coverage.total) * 100}%` }} className="h-full bg-slate-300 dark:bg-ink-600" />
            )}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-2.5 rounded-xl bg-[var(--disha-bg-subtle)] flex items-center justify-between gap-2">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">Exact</span>
            <span className="font-bold font-mono tabular-nums text-[var(--disha-text-primary)]">{coverage.exact}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--disha-bg-subtle)] flex items-center justify-between gap-2">
            <span className="font-semibold text-disha-purple dark:text-disha-purple-light">Close</span>
            <span className="font-bold font-mono tabular-nums text-[var(--disha-text-primary)]">{closeTotal}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--disha-bg-subtle)] flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--disha-text-secondary)]">Concept</span>
            <span className="font-bold font-mono tabular-nums text-[var(--disha-text-primary)]">{coverage.concept}</span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--disha-bg-subtle)] flex items-center justify-between gap-2">
            <span className="font-semibold text-[var(--disha-text-muted)]">Unmatched</span>
            <span className="font-bold font-mono tabular-nums text-[var(--disha-text-primary)]">{coverage.unmatched}</span>
          </div>
        </div>

        {coverage.needsReview > 0 && (
          <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-500/10 rounded-xl px-3 py-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <span>
              <strong>{coverage.needsReview}</strong> scanned items need review due to lower OCR or match confidence — tap any card to verify side-by-side.
            </span>
          </p>
        )}
      </section>

      {/* Action Buttons: Practice & New Analysis */}
      <div className="flex items-center gap-2">
        {matchedTotal > 0 && onStartSession && (
          <button
            type="button"
            onClick={handlePracticeMatched}
            className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-ui cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
            <span>Practice Matched ({matchedTotal})</span>
          </button>
        )}

        <button
          type="button"
          onClick={onNewAnalysis}
          className="min-h-[44px] py-2.5 px-3.5 rounded-xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] hover:border-disha-purple text-[var(--disha-text-primary)] font-bold text-xs flex items-center gap-1.5 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
        >
          <RotateCcw className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
          <span>New Paper</span>
        </button>
      </div>

      {/* Tabs: Questions List vs Breakdowns */}
      <div role="tablist" aria-label="Paper Analysis Sections" className="flex border-b border-[var(--disha-border-subtle)]">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "questions"}
          onClick={() => setActiveTab("questions")}
          className={`min-h-[44px] py-2 px-4 text-xs font-semibold border-b-2 transition-ui cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
            activeTab === "questions"
              ? "border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light"
              : "border-transparent text-[var(--disha-text-muted)] hover:text-[var(--disha-text-primary)]"
          }`}
        >
          Questions List ({analysis.questions.length})
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "breakdowns"}
          onClick={() => setActiveTab("breakdowns")}
          className={`min-h-[44px] py-2 px-4 text-xs font-semibold border-b-2 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
            activeTab === "breakdowns"
              ? "border-disha-purple dark:border-disha-purple-light text-disha-purple dark:text-disha-purple-light"
              : "border-transparent text-[var(--disha-text-muted)] hover:text-[var(--disha-text-primary)]"
          }`}
        >
          Subject &amp; Chapter Breakdown
        </button>
      </div>

      {activeTab === "questions" && (
        <div className="space-y-3">
          {/* 4-Pill Category Filter Controls */}
          <div role="tablist" aria-label="Filter paper questions" className="grid grid-cols-4 gap-1 p-1 bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] rounded-2xl">
            {[
              { id: "all" as const, label: "All" },
              { id: "matched" as const, label: "Matched" },
              { id: "needs_review" as const, label: "Review" },
              { id: "unmatched" as const, label: "Unmatched" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filterCategory === f.id}
                onClick={() => setFilterCategory(f.id)}
                className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  filterCategory === f.id
                    ? "bg-disha-purple text-white shadow-xs"
                    : "text-[var(--disha-text-secondary)] hover:text-disha-purple dark:hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Question Match Cards */}
          {filteredQuestions.length === 0 ? (
            <div className="bg-[var(--disha-bg-surface)] rounded-[20px] border border-[var(--disha-border-subtle)] p-6 text-center space-y-3">
              <p className="text-xs font-semibold text-[var(--disha-text-secondary)]">
                No questions match this filter.
              </p>
              <button
                type="button"
                onClick={() => setFilterCategory("all")}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold transition-ui cursor-pointer"
              >
                Show All Questions
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredQuestions.map((q, idx) => {
                let categoryTextColor = "text-[var(--disha-text-muted)]";
                let badgeText = "Unmatched";

                if (q.primaryMatchCategory === "exact") {
                  categoryTextColor = "text-emerald-700 dark:text-emerald-400";
                  badgeText = "Exact Match";
                } else if (q.primaryMatchCategory === "near_exact") {
                  categoryTextColor = "text-disha-purple dark:text-disha-purple-light";
                  badgeText = "Near-Exact Match";
                } else if (q.primaryMatchCategory === "similar") {
                  categoryTextColor = "text-disha-purple-deep dark:text-disha-purple-light";
                  badgeText = "Similar Question";
                } else if (q.primaryMatchCategory === "concept_related") {
                  categoryTextColor = "text-disha-purple dark:text-disha-purple-light";
                  badgeText = "Related Concept";
                }

                return (
                  <button
                    key={q.examQuestionId || idx}
                    type="button"
                    onClick={() => onOpenQuestionComparison(q)}
                    className="w-full text-left p-4 rounded-[20px] bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] shadow-2xs hover:border-disha-purple dark:hover:border-disha-purple-light hover:shadow-xs transition-ui cursor-pointer group space-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center flex-wrap gap-1.5 text-xs min-w-0">
                        <span className="px-2 py-0.5 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light font-bold font-mono text-xs tabular-nums shrink-0">
                          Q{q.originalQuestionNumber || idx + 1}
                        </span>
                        <span className={`font-semibold ${categoryTextColor}`}>
                          {badgeText}
                        </span>
                        {q.matchScore > 0 && (
                          <span className="text-[var(--disha-text-muted)] font-semibold text-xs font-mono tabular-nums">
                            · {q.matchScore}%
                          </span>
                        )}
                        <span className="text-[var(--disha-text-muted)] text-xs font-mono tabular-nums">
                          · P.{q.sourcePageNumber}
                        </span>
                        {q.processingStatus === "needs_review" && (
                          <span className="text-amber-700 dark:text-amber-400 text-xs font-bold inline-flex items-center gap-0.5">
                            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                            Review
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-xs font-bold text-disha-purple dark:text-disha-purple-light shrink-0">
                        <span>Compare</span>
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>

                    <p className="text-xs font-medium text-[var(--disha-text-primary)] line-clamp-2 leading-relaxed">
                      {q.originalText}
                    </p>

                    {q.bestMatchQuestion && (
                      <div className="p-2.5 rounded-xl bg-[var(--disha-bg-subtle)] text-xs text-[var(--disha-text-secondary)] flex items-start gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-disha-purple dark:text-disha-purple-light mr-1">
                            Bank Match:
                          </span>
                          <span className="italic line-clamp-1">
                            &ldquo;{q.bestMatchQuestion.text}&rdquo;
                          </span>
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "breakdowns" && (
        <div className="space-y-4">
          {/* Chapter / Subject Breakdown Table */}
          {analysis.chapterBreakdown && Object.keys(analysis.chapterBreakdown).length > 0 ? (
            <div className="bg-[var(--disha-bg-surface)] rounded-[20px] p-4 border border-[var(--disha-border-subtle)] shadow-xs space-y-3">
              <h3 className="text-xs font-semibold uppercase text-disha-purple dark:text-disha-purple-light tracking-wider">
                Chapter-Wise Coverage Breakdown
              </h3>

              <div className="space-y-2">
                {Object.entries(analysis.chapterBreakdown).map(([chId, stats]) => (
                  <div
                    key={chId}
                    className="p-3 rounded-xl bg-[var(--disha-bg-subtle)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-[var(--disha-text-primary)] truncate">
                        {stats.name || chId}
                      </h4>
                      <p className="text-xs text-[var(--disha-text-muted)] mt-0.5 font-mono tabular-nums">
                        Exact: {stats.exact} • Close: {stats.nearExact + stats.similar} • Concept: {stats.concept}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-semibold font-mono tabular-nums text-disha-purple dark:text-disha-purple-light">
                        {stats.total} Qs
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-[var(--disha-text-muted)] bg-[var(--disha-bg-surface)] rounded-[20px] border border-[var(--disha-border-subtle)]">
              <p className="text-xs font-medium">Chapter breakdown will appear when questions are mapped to syllabus.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
