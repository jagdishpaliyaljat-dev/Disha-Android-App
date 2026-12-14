import * as React from "react";
import {
  Target,
  Search,
  Filter,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  BarChart3,
  BookOpen,
  ChevronRight,
  Eye,
  X,
  FileQuestion,
} from "lucide-react";
import { AdminCard } from "./AdminCard";
import {
  calculateTopicAccuracyMetrics,
  downloadAccuracyHeatmapCSV,
  TopicAccuracyMetric,
  AccuracyHeatmapSummary,
  HealthTier,
} from "../../utils/accuracyHeatmapService";
import {
  loadUserQuestionsStore,
  getCombinedSubjects,
  getCombinedChapters,
} from "../../utils/questionsStorage";
import { loadPerformanceStore } from "../../utils/performanceStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import { isSupabaseConfigured, supabase } from "../../lib/supabase";
import { Chapter, Question, Subject } from "../../types";

export interface SubjectTopicAccuracyHeatmapProps {
  onInspectTopic?: (topicId: string, chapterId: string, subjectId: string) => void;
  className?: string;
}

export const SubjectTopicAccuracyHeatmap: React.FC<SubjectTopicAccuracyHeatmapProps> = ({
  onInspectTopic,
  className = "",
}) => {
  // Data resolution
  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  const [chapters, setChapters] = React.useState<Chapter[]>([]);
  const [summary, setSummary] = React.useState<AccuracyHeatmapSummary | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  // Filter & Search states
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedSubject, setSelectedSubject] = React.useState<string>("all");
  const [selectedTier, setSelectedTier] = React.useState<"all" | HealthTier>("all");
  const [sortBy, setSortBy] = React.useState<"accuracy_asc" | "accuracy_desc" | "attempts" | "questions">("accuracy_asc");

  // Topic Inspector modal
  const [inspectingMetric, setInspectingMetric] = React.useState<TopicAccuracyMetric | null>(null);
  const perfStoreRef = React.useRef<Record<string, any>>({});

  // Load and aggregate data from local store + Supabase
  const loadHeatmapData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const store = loadUserQuestionsStore();
      const loadedSubjects = getCombinedSubjects(store);
      const loadedChapters = getCombinedChapters(store);
      const perfStore = loadPerformanceStore();
      perfStoreRef.current = perfStore;

      setSubjects(loadedSubjects);
      setChapters(loadedChapters);

      let cloudAttemptLogs: Array<{
        questionId?: string;
        topicId?: string;
        chapterId?: string;
        subjectId?: string;
        isCorrect?: boolean;
        timeTakenSeconds?: number;
      }> = [];

      // Query multi-student attempts from Supabase (both attempts & quiz_attempts) when cloud is active
      if (isSupabaseConfigured()) {
        try {
          const [attRes, quizAttRes] = await Promise.allSettled([
            supabase
              .from("attempts")
              .select("topic_id, subject_id, score, total_questions, time_spent_seconds, answers")
              .limit(500),
            supabase
              .from("quiz_attempts")
              .select("topic_id, subject, total_q, correct_q, duration_sec")
              .limit(500),
          ]);

          const cloudAttempts = attRes.status === "fulfilled" ? attRes.value.data : null;
          if (cloudAttempts && Array.isArray(cloudAttempts)) {
            cloudAttempts.forEach((att) => {
              // Extract question answers if structured
              if (att.answers && typeof att.answers === "object") {
                Object.entries(att.answers).forEach(([qId, ans]: [string, any]) => {
                  cloudAttemptLogs.push({
                    questionId: qId,
                    topicId: att.topic_id || undefined,
                    subjectId: att.subject_id || undefined,
                    isCorrect: ans === true || ans?.isCorrect === true,
                    timeTakenSeconds: Number(ans?.timeSpent) || undefined,
                  });
                });
              } else if (att.topic_id && Number.isFinite(att.total_questions)) {
                // If question-level breakdown is absent, aggregate topic-level summary
                const score = Number(att.score) || 0;
                const total = Number(att.total_questions) || 1;
                for (let i = 0; i < total; i++) {
                  cloudAttemptLogs.push({
                    topicId: att.topic_id,
                    subjectId: att.subject_id || undefined,
                    isCorrect: i < score,
                    timeTakenSeconds: att.time_spent_seconds ? Math.round(att.time_spent_seconds / total) : undefined,
                  });
                }
              }
            });
          }

          const cloudQuizAttempts = quizAttRes.status === "fulfilled" ? quizAttRes.value.data : null;
          if (cloudQuizAttempts && Array.isArray(cloudQuizAttempts)) {
            cloudQuizAttempts.forEach((qa: any) => {
              const total = Number(qa.total_q) || 0;
              const correct = Number(qa.correct_q) || 0;
              if (qa.topic_id && total > 0) {
                for (let i = 0; i < total; i++) {
                  cloudAttemptLogs.push({
                    topicId: qa.topic_id,
                    subjectId: qa.subject || undefined,
                    isCorrect: i < correct,
                    timeTakenSeconds: qa.duration_sec ? Math.round(Number(qa.duration_sec) / total) : undefined,
                  });
                }
              }
            });
          }
        } catch (cloudErr) {
          console.warn("[Heatmap] Cloud attempts query note:", cloudErr);
        }
      }

      const computedSummary = calculateTopicAccuracyMetrics(
        loadedSubjects,
        loadedChapters,
        perfStore,
        cloudAttemptLogs
      );
      setSummary(computedSummary);
      return true;
    } catch (err) {
      console.error("[Heatmap] Failed to compute accuracy metrics:", err);
      triggerAdminToast("Failed to load accuracy heatmap data", "error");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadHeatmapData();
  }, [loadHeatmapData]);

  // Subscribe to asynchronous store hydration events
  React.useEffect(() => {
    const handleStoreUpdated = () => {
      loadHeatmapData();
    };
    window.addEventListener("disha2020_store_updated", handleStoreUpdated);
    return () => {
      window.removeEventListener("disha2020_store_updated", handleStoreUpdated);
    };
  }, [loadHeatmapData]);

  // Handle modal keyboard close (Escape)
  React.useEffect(() => {
    if (!inspectingMetric) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInspectingMetric(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspectingMetric]);

  // Filtered & Sorted Metrics
  const filteredMetrics = React.useMemo(() => {
    if (!summary?.metrics) return [];

    let list = summary.metrics.filter((m) => {
      // Subject filter
      if (selectedSubject !== "all" && m.subjectId !== selectedSubject) {
        return false;
      }
      // Health Tier filter
      if (selectedTier !== "all" && m.healthTier !== selectedTier) {
        return false;
      }
      // Search query filter (matches topic name, chapter name, or subject name with null safety)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTopic = String(m.topicName ?? "").toLowerCase().includes(q);
        const matchesChap = String(m.chapterName ?? "").toLowerCase().includes(q);
        const matchesSub = String(m.subjectName ?? "").toLowerCase().includes(q);
        if (!matchesTopic && !matchesChap && !matchesSub) return false;
      }
      return true;
    });

    // Apply sorting
    list = [...list].sort((a, b) => {
      if (sortBy === "accuracy_asc") {
        // Prioritize actual failures with attempts > 0 over unattempted
        if (a.totalAttempts > 0 && b.totalAttempts === 0) return -1;
        if (b.totalAttempts > 0 && a.totalAttempts === 0) return 1;
        return a.accuracyPercentage - b.accuracyPercentage;
      }
      if (sortBy === "accuracy_desc") {
        return b.accuracyPercentage - a.accuracyPercentage;
      }
      if (sortBy === "attempts") {
        return b.totalAttempts - a.totalAttempts;
      }
      if (sortBy === "questions") {
        return b.totalQuestions - a.totalQuestions;
      }
      return 0;
    });

    return list;
  }, [summary, selectedSubject, selectedTier, searchQuery, sortBy]);

  // Questions for topic inspector modal
  const inspectedTopicQuestions = React.useMemo(() => {
    if (!inspectingMetric) return [];
    const targetChap = chapters.find((c) => c.id === inspectingMetric.chapterId);
    if (!targetChap?.topics) return [];
    const targetTopic = targetChap.topics.find((t) => t.id === inspectingMetric.topicId);
    return targetTopic?.questions || [];
  }, [inspectingMetric, chapters]);

  // Export CSV handler
  const handleExportCSV = () => {
    if (!summary?.metrics || summary.metrics.length === 0) {
      triggerAdminToast("No metrics available to export", "info");
      return;
    }
    if (filteredMetrics.length === 0) {
      triggerAdminToast("No topics match your current filter to export", "info");
      return;
    }
    try {
      downloadAccuracyHeatmapCSV(filteredMetrics);
      triggerAdminToast(`Exported ${filteredMetrics.length} topics to CSV`, "success");
    } catch {
      triggerAdminToast("Failed to export CSV report", "error");
    }
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Top Banner / Actions */}
      <AdminCard
        title="Subject & Topic Accuracy Heatmap"
        subtitle="Content Quality Control Desk: Monitor student success rate, identify confusing questions, and fix low-scoring topics (<50%)."
        icon={Target}
        headerAction={
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-[#E2E8F0] dark:border-ink-600 bg-white dark:bg-ink-900 text-[#0F172A] dark:text-white hover:bg-neutral-50 dark:hover:bg-ink-600 transition-colors shadow-xs"
              title="Download CSV Audit Report"
            >
              <Download className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
            <button
              onClick={async () => {
                const ok = await loadHeatmapData();
                if (ok) triggerAdminToast("Telemetry refreshed", "success");
              }}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border border-[#E2E8F0] dark:border-ink-600 bg-white dark:bg-ink-900 text-[#0F172A] dark:text-white hover:bg-neutral-50 dark:hover:bg-ink-600 transition-colors shadow-xs"
              title="Refresh Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        }
      >
        {/* KPI Cards Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
          {/* Card 1: Overall Accuracy */}
          <div className="p-4 rounded-[20px] bg-[#F5F0FF] dark:bg-ink-800 border border-[#E2E8F0] dark:border-ink-600">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Platform Accuracy</span>
              <BarChart3 className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
            </div>
            <div className="text-2xl font-black text-[#0F172A] dark:text-white">
              {summary?.overallAccuracy ?? 0}%
            </div>
            <div className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-1 flex items-center gap-1 font-medium">
              <span>{summary?.totalAttempts ?? 0} total attempts</span>
            </div>
          </div>

          {/* Card 2: Monitored Topics */}
          <div className="p-4 rounded-[20px] bg-[#F5F0FF] dark:bg-ink-800 border border-[#E2E8F0] dark:border-ink-600">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Monitored Topics</span>
              <BookOpen className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
            </div>
            <div className="text-2xl font-black text-[#0F172A] dark:text-white">
              {summary?.totalTopics ?? 0}
            </div>
            <div className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-1 font-medium">
              Across {subjects.length} subjects
            </div>
          </div>

          {/* Card 3: Critical Attention (<50%) */}
          <div
            role="button"
            tabIndex={0}
            aria-pressed={selectedTier === "critical"}
            onClick={() => setSelectedTier(selectedTier === "critical" ? "all" : "critical")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                setSelectedTier(selectedTier === "critical" ? "all" : "critical");
              }
            }}
            className={`p-4 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
              selectedTier === "critical"
                ? "bg-rose-100 dark:bg-rose-950/60 border-rose-500 shadow-sm"
                : "bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 hover:border-rose-400"
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-rose-800 dark:text-rose-300">Critical Review</span>
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </div>
            <div className="text-2xl font-black text-rose-700 dark:text-rose-300">
              {summary?.criticalCount ?? 0}
            </div>
            <div className="text-[11px] text-rose-700/80 dark:text-rose-400/80 mt-1 font-medium">
              Accuracy &lt; 50% (High Error)
            </div>
          </div>

          {/* Card 4: High Mastery (>70%) */}
          <div
            role="button"
            tabIndex={0}
            aria-pressed={selectedTier === "healthy"}
            onClick={() => setSelectedTier(selectedTier === "healthy" ? "all" : "healthy")}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                setSelectedTier(selectedTier === "healthy" ? "all" : "healthy");
              }
            }}
            className={`p-4 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
              selectedTier === "healthy"
                ? "bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500 shadow-sm"
                : "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 hover:border-emerald-400"
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">High Mastery</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
              {summary?.healthyCount ?? 0}
            </div>
            <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 mt-1 font-medium">
              Accuracy &gt; 70% (Well Understood)
            </div>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="p-3.5 sm:p-4 rounded-[20px] bg-[#F5F0FF]/60 dark:bg-ink-800/60 border border-[#E2E8F0] dark:border-ink-600 space-y-3 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="sm:col-span-5 relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search topic, chapter, or subject..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] dark:border-ink-600 bg-white dark:bg-ink-900 text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple/20 dark:focus:ring-disha-purple-light/20"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search input"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Subject Selector */}
            <div className="sm:col-span-4">
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] dark:border-ink-600 bg-white dark:bg-ink-900 text-[#0F172A] dark:text-white focus:outline-none"
              >
                <option value="all">All Subjects ({subjects.length})</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.hindiName || sub.name || sub.id}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Selector */}
            <div className="sm:col-span-3">
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#E2E8F0] dark:border-ink-600 bg-white dark:bg-ink-900 text-[#0F172A] dark:text-white focus:outline-none"
                >
                  <option value="accuracy_asc">Lowest Accuracy (Audit)</option>
                  <option value="accuracy_desc">Highest Accuracy</option>
                  <option value="attempts">Most Attempted</option>
                  <option value="questions">Most Questions</option>
                </select>
              </div>
            </div>
          </div>

          {/* Health Tier Filter Pills (Horizontal scroll on mobile, wrap on desktop) */}
          <div className="flex items-center gap-2 pt-1 overflow-x-auto no-scrollbar sm:flex-wrap">
            <span className="text-[11px] font-bold text-[#475569] dark:text-[#94A3B8] flex items-center gap-1">
              <Filter className="w-3 h-3" /> Status:
            </span>
            <button
              onClick={() => setSelectedTier("all")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
                selectedTier === "all"
                  ? "bg-disha-purple text-white dark:bg-disha-purple-light dark:text-neutral-900 shadow-xs"
                  : "bg-white dark:bg-ink-900 text-[#475569] dark:text-[#CBD5E1] border border-[#E2E8F0] dark:border-ink-600"
              }`}
            >
              All Topics ({summary?.totalTopics ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("critical")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
                selectedTier === "critical"
                  ? "bg-rose-600 text-white shadow-xs"
                  : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Critical &lt;50% ({summary?.criticalCount ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("moderate")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
                selectedTier === "moderate"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50"
              }`}
            >
              Moderate 50-70% ({summary?.moderateCount ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("healthy")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
                selectedTier === "healthy"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50"
              }`}
            >
              Mastered &gt;70% ({summary?.healthyCount ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("unattempted")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
                selectedTier === "unattempted"
                  ? "bg-slate-700 text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
              }`}
            >
              Unattempted ({summary?.unattemptedCount ?? 0})
            </button>

            {(selectedSubject !== "all" || selectedTier !== "all" || searchQuery) && (
              <button
                onClick={() => {
                  setSelectedSubject("all");
                  setSelectedTier("all");
                  setSearchQuery("");
                }}
                className="ml-auto text-[11px] font-bold text-disha-purple dark:text-disha-purple-light hover:underline"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Heatmap Grid */}
        {filteredMetrics.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-[#E2E8F0] dark:border-ink-600 rounded-[20px]">
            <HelpCircle className="w-8 h-8 mx-auto text-[#94A3B8] mb-2 opacity-60" />
            <h4 className="text-sm font-bold text-[#0F172A] dark:text-white">No topics found</h4>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8] mt-1 max-w-sm mx-auto">
              No topics matched your search or filter criteria. Try clearing filters or searching for another keyword.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {filteredMetrics.map((item) => {
              const isCrit = item.healthTier === "critical";
              const isMod = item.healthTier === "moderate";
              const isUnattempted = item.healthTier === "unattempted";

              const badgeColor = isCrit
                ? "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
                : isMod
                ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                : isUnattempted
                ? "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                : "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800";

              const meterColor = isCrit
                ? "bg-rose-500"
                : isMod
                ? "bg-amber-500"
                : isUnattempted
                ? "bg-slate-300 dark:bg-slate-600"
                : "bg-emerald-500";

              return (
                <div
                  key={`${item.chapterId}-${item.topicId}`}
                  className={`p-4 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] flex flex-col justify-between ${
                    isCrit
                      ? "bg-white dark:bg-ink-800 border-rose-300/80 dark:border-rose-900/60 shadow-xs hover:border-rose-500"
                      : "bg-white dark:bg-ink-800 border-[#E2E8F0] dark:border-ink-600 shadow-xs hover:border-disha-purple/40 dark:hover:border-disha-purple-light/40"
                  }`}
                >
                  <div>
                    {/* Header: Subject & Chapter */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F5F0FF] dark:bg-ink-900 text-[#475569] dark:text-[#CBD5E1] border border-[#E2E8F0]/60 dark:border-ink-600 truncate max-w-[150px]">
                        {item.subjectName}
                      </span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${badgeColor}`}>
                        {isUnattempted ? "No Attempts Yet" : `${item.accuracyPercentage}% Accuracy`}
                      </span>
                    </div>

                    {/* Topic Name */}
                    <h4 className="text-sm font-black text-[#0F172A] dark:text-white line-clamp-2 font-hindi mb-1">
                      {item.topicName}
                    </h4>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate mb-3">
                      {item.chapterName}
                    </p>

                    {/* Visual Accuracy Meter */}
                    <div className="space-y-1 mb-3">
                      <div className="h-2 w-full rounded-full bg-neutral-100 dark:bg-ink-900 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-ui duration-500 ${meterColor}`}
                          style={{
                            width: isUnattempted
                              ? "0%"
                              : `${Math.min(100, Math.max(4, item.accuracyPercentage))}%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between items-center text-[10px] text-[#94A3B8]">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Numerical Stats Pills */}
                    <div className="grid grid-cols-3 gap-2 py-2 px-2.5 rounded-xl bg-[#F5F0FF]/70 dark:bg-ink-800/70 border border-[#E2E8F0]/60 dark:border-ink-600 text-center text-[11px] mb-3">
                      <div>
                        <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">Attempts</div>
                        <div className="font-black text-[#0F172A] dark:text-white">{item.totalAttempts}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">Correct/Wrong</div>
                        <div className="font-bold text-[#0F172A] dark:text-white">
                          <span className="text-emerald-600 dark:text-emerald-400">{item.correctAttempts}</span> /{" "}
                          <span className="text-rose-600 dark:text-rose-400">{item.wrongAttempts}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#475569] dark:text-[#94A3B8]">Questions</div>
                        <div className="font-black text-[#0F172A] dark:text-white">{item.totalQuestions}</div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 border-t border-[#E2E8F0]/50 dark:border-ink-600/50 flex items-center justify-between gap-2">
                    <button
                      onClick={() => setInspectingMetric(item)}
                      className="flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold bg-[#F5F0FF] dark:bg-ink-900 text-[#0F172A] dark:text-white border border-[#E2E8F0] dark:border-ink-600 hover:bg-neutral-50 dark:hover:bg-ink-600 transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                      <span>Inspect ({item.totalQuestions})</span>
                    </button>

                    {onInspectTopic && (
                      <button
                        onClick={() => onInspectTopic(item.topicId, item.chapterId, item.subjectId)}
                        className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 shrink-0 ${
                          isCrit
                            ? "bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                            : "bg-disha-purple hover:bg-[#B91C1C] dark:bg-disha-purple-light dark:hover:bg-[#D97706] text-white dark:text-neutral-900 shadow-xs"
                        }`}
                        title="Audit Questions for this topic"
                      >
                        <span>Audit</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AdminCard>

      {/* Inline Topic Questions Inspector Modal */}
      {inspectingMetric && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="topic-inspector-title"
          onClick={() => setInspectingMetric(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-ink-800 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col border border-[#E2E8F0] dark:border-ink-600 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#E2E8F0] dark:border-ink-600 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F5F0FF] dark:bg-ink-900 text-disha-purple dark:text-disha-purple-light border border-[#E2E8F0] dark:border-ink-600">
                    {inspectingMetric.subjectName}
                  </span>
                  <span className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {inspectingMetric.chapterName}
                  </span>
                </div>
                <h3 id="topic-inspector-title" className="text-base sm:text-lg font-black text-[#0F172A] dark:text-white font-hindi">
                  {inspectingMetric.topicName}
                </h3>
              </div>
              <button
                onClick={() => setInspectingMetric(null)}
                aria-label="Close Inspector Modal"
                className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-ink-900 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body: Question List */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 divide-y divide-[#E2E8F0]/50 dark:divide-ink-600/50">
              {inspectedTopicQuestions.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#475569] dark:text-[#94A3B8] flex flex-col items-center gap-2">
                  <FileQuestion className="w-8 h-8 text-[#94A3B8] opacity-60" />
                  <span>No questions currently loaded in this topic store.</span>
                </div>
              ) : (
                inspectedTopicQuestions.map((q: Question, idx: number) => {
                  const qPerf = perfStoreRef.current[q.id];
                  const qAttempts = qPerf?.attemptCount ?? 0;
                  const qAccuracy = qPerf?.accuracy ?? (qAttempts > 0 ? Math.round(((qPerf?.correctCount ?? 0) / qAttempts) * 100) : null);

                  return (
                    <div key={q.id || idx} className={idx > 0 ? "pt-4" : ""}>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-disha-purple dark:text-disha-purple-light">
                            Q{idx + 1}.
                          </span>
                          {qAttempts > 0 && qAccuracy !== null && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                qAccuracy < 50
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                  : qAccuracy <= 70
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              }`}
                            >
                              {qAccuracy}% Acc ({qAttempts} att)
                            </span>
                          )}
                        </div>
                        {q.difficulty && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-ink-900 text-[#475569] dark:text-[#CBD5E1]">
                            {q.difficulty}
                          </span>
                        )}
                      </div>

                      {/* Question Text with compatibility fallback */}
                      <p className="text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-white font-hindi mb-2.5 leading-relaxed">
                        {q.text || q.question || "Untitled Question"}
                      </p>

                      {/* Options Preview */}
                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mb-2.5">
                          {q.options.map((opt: string, optIdx: number) => {
                            const isCorrect =
                              q.correctIndex === optIdx ||
                              q.correct_answer === optIdx;
                            return (
                              <div
                                key={optIdx}
                                className={`px-2.5 py-1.5 rounded-xl text-xs border font-hindi ${
                                  isCorrect
                                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold"
                                    : "bg-neutral-50 dark:bg-ink-900/50 border-neutral-200 dark:border-ink-600 text-neutral-700 dark:text-neutral-300"
                                }`}
                              >
                                <span className="font-mono font-bold mr-1.5 text-neutral-400">
                                  {String.fromCharCode(65 + optIdx)}.
                                </span>
                                {opt}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Explanation preview if present */}
                      {q.explanation && (
                        <div className="p-2.5 rounded-xl bg-[#F5F0FF] dark:bg-ink-800 border border-[#E2E8F0]/60 dark:border-ink-600 text-[11px] text-[#475569] dark:text-[#CBD5E1] font-hindi">
                          <span className="font-bold text-disha-purple dark:text-disha-purple-light mr-1">
                            व्याख्या:
                          </span>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-4 border-t border-[#E2E8F0] dark:border-ink-600 bg-[#F5F0FF]/40 dark:bg-ink-800/40 flex items-center justify-between">
              <span className="text-xs text-[#475569] dark:text-[#94A3B8] font-medium">
                Total {inspectedTopicQuestions.length} Questions
              </span>
              <button
                onClick={() => setInspectingMetric(null)}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-neutral-200 dark:bg-ink-600 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-300 dark:hover:bg-ink-600 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
