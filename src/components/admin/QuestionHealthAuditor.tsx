import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Search,
  Filter,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  Check,
  X,
  FileText,
  ArrowRight,
  Download,
  Brain,
  Layers,
  Edit3,
  Trash2,
  Clock,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  Zap,
  HelpCircle,
  BarChart3,
  CheckCircle,
} from "lucide-react";
import { Question, Chapter, UserQuestionsStore } from "../../types";
import {
  auditQuestionBank,
  auditQuestionHealth,
  auditQuestionWithAI,
  applyAuditFixToQuestion,
  autoFixSafeFormatting,
  loadHealthAuditCache,
  saveHealthAuditCache,
  ContentHealthSummary,
  QuestionHealthResult,
  ContentIssueType,
  ContentIssue,
  AISuggestedCorrection,
} from "../../services/contentHealthAuditorService";
import {
  loadUserQuestionsStore,
  getCombinedChapters,
  getCombinedQuestions,
  saveUserQuestionsStore,
} from "../../utils/questionsStorage";
import { loadPerformanceStore } from "../../utils/performanceStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import { AdminCard } from "./AdminCard";
import { RichText } from "../RichText";

interface QuestionHealthAuditorProps {
  questionsStore?: UserQuestionsStore;
  chapters?: Chapter[];
  onStoreUpdated?: (updatedStore: UserQuestionsStore) => void;
  className?: string;
}

export const QuestionHealthAuditor: React.FC<QuestionHealthAuditorProps> = ({
  questionsStore: propsStore,
  chapters: propsChapters,
  onStoreUpdated,
  className = "",
}) => {
  // Store & chapters resolution
  const [localStore, setLocalStore] = useState<UserQuestionsStore>(() => propsStore || loadUserQuestionsStore());
  useEffect(() => {
    if (propsStore) {
      setLocalStore(propsStore);
    }
  }, [propsStore]);
  const chapters = useMemo(() => propsChapters || getCombinedChapters(localStore), [propsChapters, localStore]);

  // All combined active questions
  const allQuestions = useMemo(() => {
    return getCombinedQuestions(chapters, localStore);
  }, [chapters, localStore]);

  // Catalog total (includes R2 lazy-loaded topics whose questions haven't been hydrated locally yet)
  const catalogQuestionCount = useMemo(() => {
    let total = 0;
    for (const ch of chapters) {
      for (const t of ch.topics || []) {
        const inlineCount = (t.questions || []).length;
        total += inlineCount > 0 ? inlineCount : Number(t.questionCount) || 0;
      }
    }
    return total;
  }, [chapters]);

  // Auditor summary & scan state
  const [summary, setSummary] = useState<ContentHealthSummary | null>(() => loadHealthAuditCache());
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);

  // Active view filters
  const [activeTab, setActiveTab] = useState<"overview" | "issues" | "anomalies">("overview");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRatingFilter, setSelectedRatingFilter] = useState<"all" | "critical" | "needs_review" | "good" | "optimal">("all");
  const [selectedIssueFilter, setSelectedIssueFilter] = useState<"all" | ContentIssueType>("all");
  const [selectedChapterFilter, setSelectedChapterFilter] = useState<string>("all");

  // AI Review & Approval Modal state
  const [activeReviewItem, setActiveReviewItem] = useState<QuestionHealthResult | null>(null);
  const [isAILoading, setIsAILoading] = useState(false);
  const [aiCorrection, setAiCorrection] = useState<AISuggestedCorrection | null>(null);
  const [editForm, setEditForm] = useState<{
    correctIndex: number;
    explanation: string;
    options: string[];
    text: string;
  } | null>(null);
  const [isApplyingFix, setIsApplyingFix] = useState(false);

  // Auto-Fix state
  const [isAutoFixing, setIsAutoFixing] = useState(false);

  // Run or refresh full audit in chunks for silky-smooth UI response
  const runFullAudit = useCallback(async () => {
    setIsScanning(true);
    setScanProgress(5);

    try {
      await new Promise((r) => setTimeout(r, 60));
      const perfStore = loadPerformanceStore();

      const total = allQuestions.length;
      if (total === 0) {
        const emptySummary = auditQuestionBank([], perfStore);
        setSummary(emptySummary);
        setScanProgress(100);
        return;
      }

      const chunkSize = 40;
      const results: QuestionHealthResult[] = [];
      const issueCounts: Record<ContentIssueType, number> = {
        missing_field: 0,
        incomplete_match_table: 0,
        duplicate_options: 0,
        invalid_answer_key: 0,
        missing_explanation: 0,
        shallow_explanation: 0,
        broken_latex: 0,
        broken_image: 0,
        answer_key_contradiction: 0,
        performance_extreme_failure: 0,
        performance_fast_wrong: 0,
        performance_slow_confusion: 0,
        unmapped_syllabus: 0,
      };

      let totalScore = 0;
      let healthyCount = 0;
      let goodCount = 0;
      let needsReviewCount = 0;
      let criticalCount = 0;
      let performanceAnomalyCount = 0;

      for (let i = 0; i < total; i += chunkSize) {
        const slice = allQuestions.slice(i, i + chunkSize);
        for (const q of slice) {
          const res = auditQuestionHealth(q, perfStore);
          results.push(res);
          totalScore += res.score;
          if (res.rating === "optimal") healthyCount++;
          else if (res.rating === "good") goodCount++;
          else if (res.rating === "needs_review") needsReviewCount++;
          else criticalCount++;

          if (res.performanceMetrics && res.performanceMetrics.anomalies.length > 0) {
            performanceAnomalyCount++;
          }

          res.issues.forEach((iss) => {
            if (issueCounts[iss.type] !== undefined) {
              issueCounts[iss.type]++;
            }
          });
        }

        const pct = Math.min(95, Math.round(((i + slice.length) / total) * 100));
        setScanProgress(pct);
        // Yield thread so React & DOM can render smoothly without locking up
        await new Promise((r) => setTimeout(r, 10));
      }

      const averageHealthScore = total > 0 ? Math.round(totalScore / total) : 100;
      const freshSummary: ContentHealthSummary = {
        totalAudited: total,
        averageHealthScore,
        healthyCount,
        goodCount,
        needsReviewCount,
        criticalCount,
        issueCounts,
        performanceAnomalyCount,
        questions: results,
        lastAuditedAt: new Date().toISOString(),
      };

      setScanProgress(100);
      setSummary(freshSummary);
      saveHealthAuditCache(freshSummary);

      triggerAdminToast({
        type: "success",
        title: "Audit Complete",
        message: `Audited ${total} questions. Bank Health Score: ${averageHealthScore}/100.`,
      });
    } catch (err: any) {
      console.error("Health audit failed:", err);
      triggerAdminToast({
        type: "error",
        title: "Audit Error",
        message: err?.message || "Failed to audit questions.",
      });
    } finally {
      setIsScanning(false);
      setScanProgress(0);
    }
  }, [allQuestions]);

  // Initial audit if no cache exists
  useEffect(() => {
    if (!summary && allQuestions.length > 0) {
      runFullAudit();
    }
  }, [summary, allQuestions.length, runFullAudit]);

  // Safe mechanical batch auto-fix for formatting & LaTeX
  const handleAutoFixSafeFormatting = () => {
    if (!summary) return;
    setIsAutoFixing(true);

    try {
      const { updatedStore, fixedCount, fixedQuestionIds } = autoFixSafeFormatting(allQuestions, localStore);
      if (fixedCount > 0) {
        saveUserQuestionsStore(updatedStore);
        setLocalStore(updatedStore);
        onStoreUpdated?.(updatedStore);

        triggerAdminToast({
          type: "success",
          title: "Auto-Fix Applied",
          message: `Successfully repaired unclosed LaTeX delimiters and formatting across ${fixedCount} questions.`,
        });

        // Re-audit with updated store
        const freshSummary = auditQuestionBank(getCombinedQuestions(chapters, updatedStore), loadPerformanceStore());
        setSummary(freshSummary);
        saveHealthAuditCache(freshSummary);
      } else {
        triggerAdminToast({
          type: "info",
          title: "Clean Formatting",
          message: "No mechanical LaTeX or spacing anomalies detected.",
        });
      }
    } catch (err: any) {
      console.error("Auto-fix failed:", err);
      triggerAdminToast({
        type: "error",
        title: "Auto-Fix Failed",
        message: err?.message || "Could not complete mechanical auto-fix.",
      });
    } finally {
      setIsAutoFixing(false);
    }
  };

  const openReviewReqRef = React.useRef(0);

  // Open question review drawer & trigger AI audit
  const handleOpenReview = async (item: QuestionHealthResult) => {
    const reqId = ++openReviewReqRef.current;
    setActiveReviewItem(item);
    setIsAILoading(true);

    // If item already had a pre-computed heuristic correction, preload it
    if (item.aiCorrection) {
      setAiCorrection(item.aiCorrection);
      setEditForm({
        correctIndex: item.aiCorrection.suggestedCorrectIndex ?? item.question.correctIndex ?? 0,
        explanation: item.aiCorrection.suggestedExplanation || item.question.explanation || "",
        options: item.aiCorrection.suggestedOptions || [...(item.question.options || [])],
        text: item.aiCorrection.suggestedText || item.question.text || "",
      });
    } else {
      setEditForm({
        correctIndex: item.question.correctIndex ?? 0,
        explanation: item.question.explanation || "",
        options: [...(item.question.options || [])],
        text: item.question.text || "",
      });
    }

    try {
      const correction = await auditQuestionWithAI(item.question, item.issues);
      if (reqId !== openReviewReqRef.current) return;
      setAiCorrection(correction);
      setEditForm({
        correctIndex: correction.suggestedCorrectIndex ?? item.question.correctIndex ?? 0,
        explanation: correction.suggestedExplanation || item.question.explanation || "",
        options: correction.suggestedOptions || [...(item.question.options || [])],
        text: correction.suggestedText || item.question.text || "",
      });
    } catch (err) {
      if (reqId !== openReviewReqRef.current) return;
      console.error("AI review audit failed:", err);
    } finally {
      if (reqId === openReviewReqRef.current) {
        setIsAILoading(false);
      }
    }
  };

  // Accept and apply suggested correction
  const handleApplyFix = async () => {
    if (!activeReviewItem || !editForm) return;
    setIsApplyingFix(true);

    try {
      const finalCorrection: AISuggestedCorrection = {
        suggestedCorrectIndex: editForm.correctIndex,
        suggestedExplanation: editForm.explanation,
        suggestedOptions: editForm.options,
        suggestedText: editForm.text,
        confidence: aiCorrection?.confidence || 0.95,
        reasoning: aiCorrection?.reasoning || "Correction approved by reviewer.",
        source: aiCorrection?.source || "ai",
      };

      const { updatedStore, updatedQuestion } = await applyAuditFixToQuestion(
        activeReviewItem.questionId,
        finalCorrection,
        localStore
      );

      saveUserQuestionsStore(updatedStore);
      setLocalStore(updatedStore);
      onStoreUpdated?.(updatedStore);

      const auditedItem = auditQuestionHealth(updatedQuestion, loadPerformanceStore());

      triggerAdminToast({
        type: "success",
        title: "Correction Applied",
        message: `Updated Question ${updatedQuestion.id}. Health score: ${auditedItem.score}.`,
      });

      // Update in local summary
      if (summary) {
        const updatedQuestions = summary.questions.map((q) => {
          if (q.questionId === activeReviewItem.questionId) {
            return auditedItem;
          }
          return q;
        });
        const total = updatedQuestions.length;
        const averageHealthScore =
          total > 0 ? Math.round(updatedQuestions.reduce((acc, q) => acc + q.score, 0) / total) : 100;
        const issueCounts = { ...summary.issueCounts };
        (Object.keys(issueCounts) as ContentIssueType[]).forEach((k) => {
          issueCounts[k] = 0;
        });
        updatedQuestions.forEach((q) => {
          q.issues.forEach((iss) => {
            if (issueCounts[iss.type] !== undefined) issueCounts[iss.type]++;
          });
        });
        const freshSummary = {
          ...summary,
          questions: updatedQuestions,
          averageHealthScore,
          issueCounts,
          criticalCount: updatedQuestions.filter((q) => q.rating === "critical").length,
          needsReviewCount: updatedQuestions.filter((q) => q.rating === "needs_review").length,
          goodCount: updatedQuestions.filter((q) => q.rating === "good").length,
          healthyCount: updatedQuestions.filter((q) => q.rating === "optimal").length,
        };
        setSummary(freshSummary);
        saveHealthAuditCache(freshSummary);
      }

      setActiveReviewItem(null);
      setAiCorrection(null);
      setEditForm(null);
    } catch (err: any) {
      console.error("Apply fix error:", err);
      triggerAdminToast({
        type: "error",
        title: "Update Failed",
        message: err?.message || "Could not apply correction to repository.",
      });
    } finally {
      setIsApplyingFix(false);
    }
  };

  // Export audit report
  const handleExportReport = () => {
    if (!summary) return;
    const reportData = {
      generatedAt: new Date().toISOString(),
      bankHealthScore: summary.averageHealthScore,
      totalAudited: summary.totalAudited,
      counts: {
        healthy: summary.healthyCount,
        good: summary.goodCount,
        needsReview: summary.needsReviewCount,
        critical: summary.criticalCount,
        performanceAnomalies: summary.performanceAnomalyCount,
      },
      issueBreakdown: summary.issueCounts,
      criticalQuestions: summary.questions
        .filter((q) => q.rating === "critical" || q.issues.length > 0)
        .map((q) => ({
          id: q.questionId,
          score: q.score,
          rating: q.rating,
          text: q.question.text,
          correctIndex: q.question.correctIndex,
          issues: q.issues.map((i) => `[${i.severity.toUpperCase()}] ${i.message}`),
          performance: q.performanceMetrics,
        })),
    };

    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `disha-question-health-report-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    triggerAdminToast({
      type: "success",
      title: "Report Exported",
      message: "Health audit report downloaded as JSON.",
    });
  };

  // Filtered list of questions
  const filteredQuestions = useMemo(() => {
    if (!summary) return [];

    return summary.questions.filter((item) => {
      // 1. Rating filter
      if (selectedRatingFilter !== "all" && item.rating !== selectedRatingFilter) {
        return false;
      }

      // 2. Tab filter
      if (activeTab === "issues" && item.issues.length === 0) {
        return false;
      }
      if (activeTab === "anomalies" && (!item.performanceMetrics || item.performanceMetrics.anomalies.length === 0)) {
        return false;
      }

      // 3. Issue type filter
      if (selectedIssueFilter !== "all") {
        if (!item.issues.some((i) => i.type === selectedIssueFilter)) {
          return false;
        }
      }

      // 4. Chapter filter
      if (selectedChapterFilter !== "all") {
        if (item.question.chapterId !== selectedChapterFilter && item.question.chapter !== selectedChapterFilter) {
          return false;
        }
      }

      // 5. Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const text = (item.question.text || item.question.question || "").toLowerCase();
        const id = (item.question.id || "").toLowerCase();
        const exp = (item.question.explanation || "").toLowerCase();
        if (!text.includes(q) && !id.includes(q) && !exp.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [summary, selectedRatingFilter, activeTab, selectedIssueFilter, selectedChapterFilter, searchQuery]);

  // Smooth client-side pagination to ensure instant rendering with zero thread locking
  const [visibleCount, setVisibleCount] = useState(25);

  useEffect(() => {
    setVisibleCount(25);
  }, [activeTab, searchQuery, selectedRatingFilter, selectedIssueFilter, selectedChapterFilter]);

  const pagedQuestions = useMemo(() => {
    return filteredQuestions.slice(0, visibleCount);
  }, [filteredQuestions, visibleCount]);

  // Overall Health Score Color Helper
  const getScoreColor = (score: number) => {
    if (score >= 90) return { bg: "bg-[#1F8A68]", text: "text-[#0E5A46]", border: "border-[#0E5A46]" };
    if (score >= 75) return { bg: "bg-[#0E5A46]", text: "text-[#0E5A46]", border: "border-[#0E5A46]" };
    if (score >= 50) return { bg: "bg-[#9E6312]", text: "text-[#9E6312]", border: "border-[#9E6312]" };
    return { bg: "bg-[#B8422B]", text: "text-[#B8422B]", border: "border-[#B8422B]" };
  };

  const overallColor = summary ? getScoreColor(summary.averageHealthScore) : { bg: "bg-[#7D7C76]", text: "text-[#7D7C76]", border: "border-[#7D7C76]" };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* 1. Header & Summary Hero Banner */}
      <AdminCard
        title="AI Content Health & Question Error Auditor"
        subtitle="Automated question scanner, AI answer-key auditor, and student performance anomaly detector."
        icon={Activity}
        headerAction={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleAutoFixSafeFormatting}
              disabled={isAutoFixing || isScanning}
              className="px-3 py-2 bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#9E6312] text-[#111110] text-xs font-bold rounded-xl transition-ui flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Automatically repairs unclosed LaTeX delimiters and trailing whitespaces"
            >
              <Wrench className={`w-3.5 h-3.5 text-[#9E6312] ${isAutoFixing ? "animate-spin" : ""}`} />
              <span>Auto-Fix LaTeX</span>
            </button>

            <button
              onClick={handleExportReport}
              disabled={!summary}
              className="px-3 py-2 bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#0E5A46] text-[#111110] text-xs font-bold rounded-xl transition-ui flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              title="Export Full Health Audit Report as JSON"
            >
              <Download className="w-3.5 h-3.5 text-[#0E5A46]" />
              <span>Export Report</span>
            </button>

            {isScanning ? (
              <div className="px-3.5 py-2 bg-[#FBF2E1] border border-[#E8D5B0] text-[#9E6312] text-xs font-bold rounded-xl flex items-center gap-2 shadow-2xs">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#9E6312]" />
                <span>Auditing Bank ({scanProgress}%)...</span>
              </div>
            ) : (
              <button
                onClick={() => runFullAudit()}
                className="px-4 py-2 bg-[#111110] hover:bg-[#242422] text-white text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                title="Run complete automated health and error audit across question bank"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{summary ? "Re-Scan Bank" : "Run Health Scan"}</span>
              </button>
            )}
          </div>
        }
      >
        {/* Progress Bar during scan */}
        {isScanning && (
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs font-bold mb-1 text-[#7D7C76]">
              <span>Scanning MCQ bank, testing LaTeX, checking answer keys & anomalies...</span>
              <span>{scanProgress}%</span>
            </div>
            <div className="w-full bg-[#F1EFEA] rounded-full h-2 overflow-hidden">
              <div
                className="h-2 bg-[#0E5A46] rounded-full transition-ui duration-300"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Metric Badges Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-1">
          {/* Main Bank Health Score */}
          <div className="col-span-2 sm:col-span-1 p-3.5 rounded-[20px] bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] flex items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl text-white ${overallColor.bg}`}>
              {summary ? summary.averageHealthScore : "--"}
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#AAA8A1]">Bank Health</p>
              <p className={`text-sm font-black ${overallColor.text}`}>
                {summary
                  ? summary.averageHealthScore >= 90
                    ? "Optimal (उत्कृष्ट)"
                    : summary.averageHealthScore >= 75
                    ? "Good (अच्छा)"
                    : summary.averageHealthScore >= 50
                    ? "Needs Review"
                    : "Critical (सुधार अपेक्षित)"
                  : "Not Scanned"}
              </p>
            </div>
          </div>

          {/* Total Questions Scanned */}
          <div className="p-3.5 rounded-[20px] bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#AAA8A1]">Total MCQs</p>
              <Layers className="w-4 h-4 text-[#AAA8A1]" />
            </div>
            <p className="text-xl font-black text-[#111110] mt-1 tabular-nums">
              {summary && summary.totalAudited > 0
                ? summary.totalAudited.toLocaleString("en-IN")
                : allQuestions.length > 0
                  ? allQuestions.length.toLocaleString("en-IN")
                  : catalogQuestionCount > 0
                    ? catalogQuestionCount.toLocaleString("en-IN")
                    : "0"}
            </p>
            <p className="text-[10px] text-[#7D7C76] font-medium">
              {allQuestions.length === 0 && catalogQuestionCount > 0
                ? "Catalog count (open topic to hydrate)"
                : "In active repository"}
            </p>
          </div>

          {/* Critical Issues */}
          <div
            onClick={() => {
              setActiveTab("issues");
              setSelectedRatingFilter("critical");
            }}
            className="p-3.5 rounded-[20px] bg-[#FCEEEB]/50 border border-[#EBC8C0] cursor-pointer hover:border-[#B8422B] transition-colors"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#B8422B]">Critical Issues</p>
              <ShieldAlert className="w-4 h-4 text-[#B8422B]" />
            </div>
            <p className="text-xl font-black text-[#B8422B] mt-1">
              {summary ? summary.criticalCount : 0}
            </p>
            <p className="text-[10px] text-[#B8422B] font-medium">Wrong keys / duplicates</p>
          </div>

          {/* Needs Review */}
          <div
            onClick={() => {
              setActiveTab("issues");
              setSelectedRatingFilter("needs_review");
            }}
            className="p-3.5 rounded-[20px] bg-[#FBF2E1]/50 border border-[#E8D5B0] cursor-pointer hover:border-[#9E6312] transition-colors"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9E6312]">Warnings</p>
              <AlertTriangle className="w-4 h-4 text-[#9E6312]" />
            </div>
            <p className="text-xl font-black text-[#9E6312] mt-1">
              {summary ? summary.needsReviewCount : 0}
            </p>
            <p className="text-[10px] text-[#9E6312] font-medium">Shallow explanations</p>
          </div>

          {/* Performance Anomalies */}
          <div
            onClick={() => {
              setActiveTab("anomalies");
              setSelectedRatingFilter("all");
            }}
            className="p-3.5 rounded-[20px] bg-[#EAF2EF]/50 border border-[#C9DDD5] cursor-pointer hover:border-[#0E5A46] transition-colors"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E5A46]">Anomalies</p>
              <Zap className="w-4 h-4 text-[#0E5A46]" />
            </div>
            <p className="text-xl font-black text-[#0E5A46] mt-1">
              {summary ? summary.performanceAnomalyCount : 0}
            </p>
            <p className="text-[10px] text-[#0E5A46] font-medium">Extreme failure / fast-wrong</p>
          </div>

          {/* Optimal MCQs */}
          <div
            onClick={() => {
              setActiveTab("overview");
              setSelectedRatingFilter("optimal");
            }}
            className="p-3.5 rounded-[20px] bg-[#EAF2EF]/50 border border-[#C9DDD5] cursor-pointer hover:border-[#0E5A46] transition-colors"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E5A46]">Optimal (90-100)</p>
              <ShieldCheck className="w-4 h-4 text-[#0E5A46]" />
            </div>
            <p className="text-xl font-black text-[#0E5A46] mt-1">
              {summary ? summary.healthyCount : 0}
            </p>
            <p className="text-[10px] text-[#0E5A46] font-medium">Verified & clean</p>
          </div>
        </div>
      </AdminCard>

      {/* 2. Controls Toolbar & Category Filters */}
      <div className="bg-white p-4 rounded-[20px] sm:rounded-3xl border-[0.75px] border-[#E8E5DF] space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Sub-tab view buttons */}
          <div className="flex items-center p-1 bg-[#F1EFEA] rounded-xl">
            <button
              onClick={() => {
                setActiveTab("overview");
                setSelectedRatingFilter("all");
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-ui cursor-pointer ${
 activeTab === "overview"
 ? "bg-white text-[#111110]"
 : "text-[#7D7C76] hover:text-[#111110]"
 }`}
            >
              All Questions ({summary?.totalAudited || 0})
            </button>
            <button
              onClick={() => {
                setActiveTab("issues");
                setSelectedRatingFilter("critical");
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-ui cursor-pointer flex items-center gap-1.5 ${
 activeTab === "issues"
 ? "bg-[#B8422B] text-white"
 : "text-[#7D7C76] hover:text-[#111110]"
 }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Issues Queue ({(summary?.criticalCount || 0) + (summary?.needsReviewCount || 0)})</span>
            </button>
            <button
              onClick={() => {
                setActiveTab("anomalies");
                setSelectedRatingFilter("all");
              }}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-ui cursor-pointer flex items-center gap-1.5 ${
 activeTab === "anomalies"
 ? "bg-[#111110] text-white"
 : "text-[#7D7C76] hover:text-[#111110]"
 }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Performance Anomalies ({summary?.performanceAnomalyCount || 0})</span>
            </button>
          </div>

          {/* Search bar */}
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#AAA8A1]" />
            <input
              id="admin-health-auditor-search"
              name="admin-health-auditor-search"
              type="text"
              aria-label="Search questions by text, formula, or ID"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search question text, formula, or ID..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl focus:outline-hidden focus:border-[#0E5A46]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#AAA8A1] hover:text-[#4A4A46] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Filter dropdowns row */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#F1EFEA] text-xs">
          {/* Specific Issue Type Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#AAA8A1]">Issue:</span>
            <select
              value={selectedIssueFilter}
              onChange={(e) => setSelectedIssueFilter(e.target.value as any)}
              className="px-2.5 py-1.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl font-medium text-[#4A4A46] text-xs focus:outline-hidden"
            >
              <option value="all">All Issues</option>
              <option value="answer_key_contradiction">Answer Key Contradiction</option>
              <option value="duplicate_options">Duplicate Options</option>
              <option value="broken_latex">Broken LaTeX / KaTeX</option>
              <option value="missing_field">Missing Mandatory Fields</option>
              <option value="incomplete_match_table">Incomplete Match Table (सूची-I / II)</option>
              <option value="missing_explanation">Missing Explanation</option>
              <option value="shallow_explanation">Shallow Explanation</option>
              <option value="broken_image">Missing / Broken Image</option>
              <option value="performance_extreme_failure">Extreme Failure (&lt;15%)</option>
              <option value="performance_fast_wrong">Fast-Wrong Trap (&lt;5s)</option>
              <option value="performance_slow_confusion">Slow Recall (&gt;85s)</option>
            </select>
          </div>

          {/* Rating Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#AAA8A1]">Rating:</span>
            <select
              value={selectedRatingFilter}
              onChange={(e) => setSelectedRatingFilter(e.target.value as any)}
              className="px-2.5 py-1.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl font-medium text-[#4A4A46] text-xs focus:outline-hidden"
            >
              <option value="all">All Ratings (0-100)</option>
              <option value="critical">Critical (&lt;50)</option>
              <option value="needs_review">Needs Review (50-74)</option>
              <option value="good">Good (75-89)</option>
              <option value="optimal">Optimal (90-100)</option>
            </select>
          </div>

          {/* Chapter Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#AAA8A1]">Chapter:</span>
            <select
              value={selectedChapterFilter}
              onChange={(e) => setSelectedChapterFilter(e.target.value)}
              className="px-2.5 py-1.5 max-w-[200px] truncate bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl font-medium text-[#4A4A46] text-xs focus:outline-hidden"
            >
              <option value="all">All Chapters</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title || (ch as any).name}
                </option>
              ))}
            </select>
          </div>

          {/* Clear Filters Reset */}
          {(selectedIssueFilter !== "all" || selectedRatingFilter !== "all" || selectedChapterFilter !== "all" || searchQuery) && (
            <button
              onClick={() => {
                setSelectedIssueFilter("all");
                setSelectedRatingFilter("all");
                setSelectedChapterFilter("all");
                setSearchQuery("");
              }}
              className="ml-auto text-[11px] font-bold text-[#0E5A46] hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* 3. Question Cards Feed */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-bold text-[#7D7C76]">
            Showing <span className="text-[#111110] font-black">{filteredQuestions.length}</span> question{filteredQuestions.length === 1 ? "" : "s"}
          </p>
          {summary && (
            <p className="text-[10px] text-[#AAA8A1]">
              Last audited: {new Date(summary.lastAuditedAt).toLocaleTimeString()}
            </p>
          )}
        </div>

        {filteredQuestions.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-dashed border-[#E6E3DC] space-y-3">
            <ShieldCheck className="w-10 h-10 text-[#0E5A46] mx-auto" />
            <h4 className="text-base font-black text-[#111110]">No Issues Found for Selected Filter</h4>
            <p className="text-xs text-[#7D7C76] max-w-sm mx-auto">
              All questions matching your filter criteria meet high pedagogical, formatting, and answer key accuracy standards.
            </p>
            <button
              onClick={() => {
                setSelectedIssueFilter("all");
                setSelectedRatingFilter("all");
                setSelectedChapterFilter("all");
                setSearchQuery("");
              }}
              className="px-4 py-2 bg-[#111110] text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Clear All Filters
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {pagedQuestions.map((item) => {
              const q = item.question;
              const scoreColor = getScoreColor(item.score);
              const correctIdx = q.correctIndex ?? 0;

              return (
                <div
                  key={item.questionId}
                  className={`p-4 sm:p-5 bg-white border rounded-[20px] sm:rounded-3xl transition-[border-color,background-color,box-shadow,transform] ${
 item.rating === "critical"
 ? "border-[#EBC8C0]"
 : item.rating === "needs_review"
 ? "border-[#E8D5B0]"
 : "border-[#E8E5DF]"
 }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    {/* Left: Score Badge + Metadata */}
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      {/* Health Score Pill */}
                      <div
                        className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center font-black text-white shrink-0 ${scoreColor.bg}`}
                        title={`Question Health Score: ${item.score}/100`}
                      >
                        <span className="text-sm leading-none">{item.score}</span>
                        <span className="text-[8px] uppercase tracking-tighter opacity-80 mt-0.5">Score</span>
                      </div>

                      {/* Content Overview */}
                      <div className="space-y-1.5 flex-1 min-w-0">
                        {/* Tags Bar */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="px-2 py-0.5 bg-[#F1EFEA] text-[#4A4A46] rounded-md font-mono font-bold">
                            #{q.id}
                          </span>
                          {q.chapter && (
                            <span className="px-2 py-0.5 bg-[#F1EFEA] text-[#4A4A46] rounded-md font-medium truncate max-w-[180px]">
                              {q.chapter}
                            </span>
                          )}
                          {q.examName && (
                            <span className="px-2 py-0.5 bg-[#FBF2E1] text-[#9E6312] rounded-md font-bold">
                              {q.examName} {q.year ? `(${q.year})` : ""}
                            </span>
                          )}
                          {/* Performance Telemetry Badge */}
                          {item.performanceMetrics && (
                            <span className="px-2 py-0.5 bg-[#EAF2EF] text-[#0E5A46] rounded-md font-bold flex items-center gap-1">
                              <BarChart3 className="w-3 h-3" />
                              <span>
                                {item.performanceMetrics.attemptCount} tries • {item.performanceMetrics.accuracy}% acc • {item.performanceMetrics.averageTimeSeconds}s
                              </span>
                            </span>
                          )}
                        </div>

                        {/* Question Text with KaTeX RichText */}
                        <div className="text-xs sm:text-sm font-bold text-[#111110] leading-relaxed">
                          <RichText text={q.text || q.question || ""} />
                        </div>

                        {/* Options preview with duplicate & correct answer markers */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                          {(q.options || []).map((opt, optIdx) => {
                            const isCorrect = optIdx === correctIdx;
                            const isDuplicate = item.issues.some(
                              (iss) => iss.type === "duplicate_options" && iss.message.includes(`Option ${String.fromCharCode(65 + optIdx)}`)
                            );

                            return (
                              <div
                                key={optIdx}
                                className={`px-2.5 py-1.5 rounded-xl text-xs flex items-center gap-2 border transition-ui ${
 isCorrect
 ? "bg-[#EAF2EF] border-[#C9DDD5] text-[#093E30] font-bold"
 : isDuplicate
 ? "bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]"
 : "bg-[#FAF9F7]/50 border-[#E8E5DF] text-[#4A4A46]"
 }`}
                              >
                                <span className={`w-5 h-5 rounded-md flex items-center justify-center font-black text-[10px] shrink-0 ${
 isCorrect ? "bg-[#0E5A46] text-white" : "bg-[#E8E5DF] text-[#4A4A46]"
 }`}>
                                  {String.fromCharCode(65 + optIdx)}
                                </span>
                                <div className="truncate flex-1">
                                  <RichText text={opt} inline />
                                </div>
                                {isCorrect && <Check className="w-3.5 h-3.5 text-[#0E5A46] shrink-0" />}
                                {isDuplicate && (
                                  <span className="text-[9px] font-black uppercase text-[#B8422B] px-1 py-0.5 bg-[#FCEEEB] rounded-sm shrink-0">
                                    Duplicate
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Explanation snippet if present */}
                        {q.explanation && (
                          <div className="p-2 bg-[#FAF9F7] rounded-xl border border-[#F1EFEA] text-xs text-[#4A4A46] space-y-0.5">
                            <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#AAA8A1] block">Current Explanation:</span>
                            <div className="line-clamp-2">
                              <RichText text={q.explanation} />
                            </div>
                          </div>
                        )}

                        {/* Issues Pill Tags */}
                        {item.issues.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {item.issues.map((issue) => (
                              <div
                                key={issue.id}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border ${
 issue.severity === "critical"
 ? "bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]"
 : issue.severity === "warning"
 ? "bg-[#FBF2E1] border-[#E8D5B0] text-[#9E6312]"
 : "bg-[#EAF2EF] border-[#0E5A46] text-[#0E5A46]"
 }`}
                              >
                                {issue.severity === "critical" ? (
                                  <ShieldAlert className="w-3 h-3 text-[#B8422B] shrink-0" />
                                ) : issue.severity === "warning" ? (
                                  <AlertTriangle className="w-3 h-3 text-[#9E6312] shrink-0" />
                                ) : (
                                  <HelpCircle className="w-3 h-3 text-[#0E5A46] shrink-0" />
                                )}
                                <span>{issue.message}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Action Buttons */}
                    <div className="flex sm:flex-col items-center gap-2 shrink-0 self-end sm:self-start pt-2 sm:pt-0">
                      <button
                        onClick={() => handleOpenReview(item)}
                        className="px-3.5 py-2 bg-[#111110] hover:bg-[#242422] text-white text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#E8D5B0]" />
                        <span>AI Review & Fix</span>
                      </button>

                      {item.aiCorrection && (
                        <span className="text-[10px] font-bold text-[#0E5A46] bg-[#EAF2EF] px-2 py-0.5 rounded-md">
                          Suggestion Ready
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Load More Pagination Trigger */}
            {filteredQuestions.length > visibleCount && (
              <div className="pt-2 text-center">
                <button
                  onClick={() => setVisibleCount((prev) => prev + 25)}
                  className="px-6 py-2.5 bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#0E5A46] text-[#111110] text-xs font-bold rounded-2xl transition-ui active:scale-95 cursor-pointer"
                >
                  Load More Questions (Showing {visibleCount} of {filteredQuestions.length})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Side-by-Side AI Review & Approval Modal / Drawer */}
      {activeReviewItem && editForm && (
        <div className="admin-studio fixed inset-0 z-[180] bg-[#FAF9F7] flex flex-col w-full h-[100dvh] overflow-hidden">
          <div className="bg-[#FAF9F7] w-full h-full flex flex-col overflow-hidden">
            {/* Full-Page Header */}
            <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-4 bg-[#FAF9F7] border-b-[0.75px] border-[#E8E5DF] text-[#111110] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[14px] bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
                  <Brain className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </div>
                <div className="min-w-0">
                  <h3 className="as-headline-sm text-[#111110] truncate">AI Answer-Key &amp; Explanation Auditor</h3>
                  <p className="as-body-sm text-[#7D7C76] truncate">
                    Side-by-side verification: Compare current question with AI suggested corrections
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setActiveReviewItem(null);
                  setAiCorrection(null);
                  setEditForm(null);
                }}
                aria-label="Close"
                className="w-10 h-10 rounded-full bg-[#F1EFEA] hover:bg-[#E8E5DF] transition-colors text-[#4A4A46] hover:text-[#111110] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {isAILoading && (
                <div className="p-3.5 bg-[#EAF2EF] rounded-[20px] border border-[#C9DDD5] flex items-center gap-3">
                  <Sparkles className="w-4 h-4 text-[#0E5A46] animate-spin" />
                  <span className="text-xs font-bold text-[#0E5A46]">
                    AI Auditor analyzing question against academic reference sources & KaTeX grammar...
                  </span>
                </div>
              )}

              {/* Side-by-Side Comparison Container */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left Column: Current Question */}
                <div className="p-4 rounded-[20px] bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E8E5DF]">
                    <span className="text-xs font-black uppercase tracking-wider text-[#7D7C76]">
                      Current Repository Question
                    </span>
                    <span className="text-xs font-black px-2 py-0.5 rounded-md bg-[#E8E5DF] text-[#4A4A46]">
                      Score: {activeReviewItem.score}/100
                    </span>
                  </div>

                  {/* Current Text */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-[#AAA8A1] uppercase">Question Stem:</span>
                    <div className="text-xs font-bold text-[#111110] leading-relaxed">
                      <RichText text={activeReviewItem.question.text || activeReviewItem.question.question || ""} />
                    </div>
                  </div>

                  {/* Current Options */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-[#AAA8A1] uppercase">Current Options:</span>
                    {(activeReviewItem.question.options || []).map((opt, i) => {
                      const isMarked = i === activeReviewItem.question.correctIndex;
                      return (
                        <div
                          key={i}
                          className={`p-2 rounded-xl text-xs flex items-center gap-2 border ${
 isMarked
 ? "bg-[#FBF2E1]/60 border-[#E8D5B0] font-bold"
 : "bg-white border-[#E8E5DF]"
 }`}
                        >
                          <span className={`w-5 h-5 rounded-md flex items-center justify-center font-bold text-[10px] shrink-0 ${
 isMarked ? "bg-[#9E6312] text-white" : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}>
                            {String.fromCharCode(65 + i)}
                          </span>
                          <span className="truncate flex-1">
                            <RichText text={opt} inline />
                          </span>
                          {isMarked && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 bg-[#9E6312] text-white rounded-md">
                              Marked
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Current Explanation */}
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-[#AAA8A1] uppercase">Current Explanation:</span>
                    <div className="p-2.5 bg-white rounded-xl border-[0.75px] border-[#E8E5DF] text-xs text-[#4A4A46]">
                      <RichText text={activeReviewItem.question.explanation || "(No explanation present)"} />
                    </div>
                  </div>

                  {/* Identified Issues */}
                  {activeReviewItem.issues.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <span className="text-[10px] font-bold text-[#B8422B] uppercase">Detected Issues:</span>
                      <div className="space-y-1">
                        {activeReviewItem.issues.map((iss) => (
                          <div key={iss.id} className="p-2 bg-[#FCEEEB] border border-[#EBC8C0] rounded-xl text-xs text-[#B8422B] font-medium">
                            {iss.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: AI Suggestion & Editable Fix Form */}
                <div className="p-4 rounded-[20px] bg-[#EAF2EF]/40 border border-[#C9DDD5] space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#C9DDD5]">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#0E5A46]" />
                      <span className="text-xs font-black uppercase tracking-wider text-[#0E5A46]">
                        AI Recommended Correction
                      </span>
                    </div>
                    {aiCorrection && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#EAF2EF] text-[#0E5A46]">
                        {Math.round(aiCorrection.confidence * 100)}% Confidence ({aiCorrection.source === "ai" ? "Gemini / AI" : "Heuristic Rule"})
                      </span>
                    )}
                  </div>

                  {/* AI Reasoning Notice */}
                  {aiCorrection && (
                    <div className="p-2.5 bg-white rounded-xl border border-[#EAF2EF] text-xs space-y-1">
                      <span className="text-[10px] font-extrabold uppercase text-[#0E5A46] block">
                        Auditor Rationale:
                      </span>
                      <p className="text-[#4A4A46] leading-relaxed font-medium">
                        {aiCorrection.reasoning}
                      </p>
                    </div>
                  )}

                  {/* Editable Correct Answer Selection */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold text-[#7D7C76] uppercase flex items-center justify-between">
                      <span>Verified Correct Option:</span>
                      <span className="text-[#0E5A46] font-bold">
                        Option {String.fromCharCode(65 + editForm.correctIndex)} selected
                      </span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {editForm.options.map((_, optIdx) => (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => setEditForm((prev) => prev ? { ...prev, correctIndex: optIdx } : null)}
                          className={`py-2 rounded-xl text-xs font-black transition-ui cursor-pointer border ${
 editForm.correctIndex === optIdx
 ? "bg-[#0E5A46] text-white border-[#0E5A46] scale-102"
 : "bg-white text-[#4A4A46] border-[#E8E5DF] hover:border-[#0E5A46]"
 }`}
                        >
                          Option {String.fromCharCode(65 + optIdx)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Editable Options */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold text-[#7D7C76] uppercase">Corrected Options:</span>
                    {editForm.options.map((optText, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-1.5">
                        <span className={`w-6 h-6 rounded-md flex items-center justify-center font-bold text-xs shrink-0 ${
 editForm.correctIndex === oIdx
 ? "bg-[#0E5A46] text-white"
 : "bg-[#E8E5DF] text-[#4A4A46]"
 }`}>
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <input
                          type="text"
                          value={optText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditForm((prev) => {
                              if (!prev) return null;
                              const nextOpts = [...prev.options];
                              nextOpts[oIdx] = val;
                              return { ...prev, options: nextOpts };
                            });
                          }}
                          className="flex-1 px-3 py-1.5 text-xs bg-white border-[0.75px] border-[#E8E5DF] rounded-xl focus:outline-hidden focus:border-[#0E5A46]"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Editable Enhanced Explanation */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-[#7D7C76] uppercase block">
                      Enhanced Bilingual Solution & Explanation:
                    </label>
                    <textarea
                      rows={5}
                      value={editForm.explanation}
                      onChange={(e) => setEditForm((prev) => prev ? { ...prev, explanation: e.target.value } : null)}
                      placeholder="Comprehensive explanation with LaTeX formulas..."
                      className="w-full px-3 py-2 text-xs bg-white border-[0.75px] border-[#E8E5DF] rounded-xl focus:outline-hidden focus:border-[#0E5A46] font-sans leading-relaxed"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="px-5 py-3.5 bg-[#FAF9F7] border-t border-[#E8E5DF] flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => {
                  setActiveReviewItem(null);
                  setAiCorrection(null);
                  setEditForm(null);
                }}
                className="px-4 py-2 text-xs font-bold text-[#4A4A46] hover:text-[#111110] cursor-pointer"
              >
                Dismiss / Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleApplyFix}
                  disabled={isApplyingFix}
                  className="px-5 py-2.5 bg-[#111110] hover:bg-[#242422] text-white text-xs font-semibold rounded-full transition-colors flex items-center gap-1.5 cursor-pointer active:scale-[0.98] disabled:opacity-50"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>{isApplyingFix ? "Applying Fix..." : "Accept & Apply Fix to Bank (Live)"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionHealthAuditor;
