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

          if (attRes.status === "fulfilled" && attRes.value.error) {
            console.warn("[Heatmap] attempts query error:", attRes.value.error.message);
          }
          if (quizAttRes.status === "fulfilled" && quizAttRes.value.error) {
            console.warn("[Heatmap] quiz_attempts query error:", quizAttRes.value.error.message);
          }

          const META_KEYS = new Set(["_student_meta", "wrong", "correct", "skipped"]);
          const cloudAttempts = attRes.status === "fulfilled" ? attRes.value.data : null;
          if (cloudAttempts && Array.isArray(cloudAttempts)) {
            cloudAttempts.forEach((att) => {
              // Extract question answers if structured
              const answerEntries =
                att.answers && typeof att.answers === "object"
                  ? Object.entries(att.answers).filter(([k]) => !META_KEYS.has(k))
                  : [];
              if (answerEntries.length > 0) {
                answerEntries.forEach(([qId, ans]: [string, any]) => {
                  const selected = typeof ans === "string" ? ans : ans?.selectedOption;
                  if (selected === "E" || selected === "4") return;
                  cloudAttemptLogs.push({
                    questionId: qId,
                    topicId: att.topic_id || undefined,
                    subjectId: att.subject_id || undefined,
                    isCorrect: ans === true || ans?.isCorrect === true,
                    timeTakenSeconds:
                      Number(ans?.timeSpentSeconds ?? ans?.timeSpent) || undefined,
                  });
                });
              } else if (att.topic_id && Number.isFinite(att.total_questions) && Number(att.total_questions) > 0) {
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-[#111110] hover:bg-[#FAF9F7] transition-colors"
              title="Download CSV Audit Report"
            >
              <Download className="w-3.5 h-3.5 text-[#0E5A46]" />
              <span className="hidden sm:inline">Export CSV</span>
            </button>
            <button
              onClick={async () => {
                const ok = await loadHeatmapData();
                if (ok) triggerAdminToast("Telemetry refreshed", "success");
              }}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-[#111110] hover:bg-[#FAF9F7] transition-colors"
              title="Refresh Data"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0E5A46] ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        }
      >
        {/* KPI Cards Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
          {/* Card 1: Overall Accuracy */}
          <div className="p-4 rounded-[20px] bg-[#EAF2EF] border-[0.75px] border-[#E8E5DF]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#4A4A46]">Platform Accuracy</span>
              <BarChart3 className="w-4 h-4 text-[#0E5A46]" />
            </div>
            <div className="text-2xl font-black text-[#111110]">
              {summary?.overallAccuracy ?? 0}%
            </div>
            <div className="text-[11px] text-[#4A4A46] mt-1 flex items-center gap-1 font-medium">
              <span>{summary?.totalAttempts ?? 0} total attempts</span>
            </div>
          </div>

          {/* Card 2: Monitored Topics */}
          <div className="p-4 rounded-[20px] bg-[#EAF2EF] border-[0.75px] border-[#E8E5DF]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#4A4A46]">Monitored Topics</span>
              <BookOpen className="w-4 h-4 text-[#0E5A46]" />
            </div>
            <div className="text-2xl font-black text-[#111110]">
              {summary?.totalTopics ?? 0}
            </div>
            <div className="text-[11px] text-[#4A4A46] mt-1 font-medium">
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
 ? "bg-[#FCEEEB] border-[#B8422B]"
 : "bg-[#FCEEEB]/70 border-[#EBC8C0] hover:border-[#B8422B]"
 }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#B8422B]">Critical Review</span>
              <AlertTriangle className="w-4 h-4 text-[#B8422B]" />
            </div>
            <div className="text-2xl font-black text-[#B8422B]">
              {summary?.criticalCount ?? 0}
            </div>
            <div className="text-[11px] text-[#B8422B]/80 mt-1 font-medium">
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
 ? "bg-[#EAF2EF] border-[#0E5A46]"
 : "bg-[#EAF2EF]/70 border-[#C9DDD5] hover:border-[#0E5A46]"
 }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-[#093E30]">High Mastery</span>
              <CheckCircle2 className="w-4 h-4 text-[#0E5A46]" />
            </div>
            <div className="text-2xl font-black text-[#093E30]">
              {summary?.healthyCount ?? 0}
            </div>
            <div className="text-[11px] text-[#093E30]/80 mt-1 font-medium">
              Accuracy &gt; 70% (Well Understood)
            </div>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="p-3.5 sm:p-4 rounded-[20px] bg-[#EAF2EF]/60 border-[0.75px] border-[#E8E5DF] space-y-3 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="sm:col-span-5 relative">
              <Search className="w-4 h-4 text-[#AAA8A1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search topic, chapter, or subject..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]/20"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search input"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#AAA8A1] hover:text-[#4A4A46]"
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
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-[#111110] focus:outline-none"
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
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-[#111110] focus:outline-none"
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
            <span className="text-[11px] font-bold text-[#4A4A46] flex items-center gap-1">
              <Filter className="w-3 h-3" /> Status:
            </span>
            <button
              onClick={() => setSelectedTier("all")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
 selectedTier === "all"
 ? "bg-[#111110] text-white"
 : "bg-white text-[#4A4A46] border-[0.75px] border-[#E8E5DF]"
 }`}
            >
              All Topics ({summary?.totalTopics ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("critical")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 ${
 selectedTier === "critical"
 ? "bg-[#B8422B] text-white"
 : "bg-[#FCEEEB] text-[#B8422B] border border-[#EBC8C0]"
 }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#B8422B]" />
              Critical &lt;50% ({summary?.criticalCount ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("moderate")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
 selectedTier === "moderate"
 ? "bg-[#9E6312] text-white"
 : "bg-[#FBF2E1] text-[#9E6312] border border-[#E8D5B0]"
 }`}
            >
              Moderate 50-70% ({summary?.moderateCount ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("healthy")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
 selectedTier === "healthy"
 ? "bg-[#0E5A46] text-white"
 : "bg-[#EAF2EF] text-[#093E30] border border-[#C9DDD5]"
 }`}
            >
              Mastered &gt;70% ({summary?.healthyCount ?? 0})
            </button>
            <button
              onClick={() => setSelectedTier("unattempted")}
              className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${
 selectedTier === "unattempted"
 ? "bg-[#4A4A46] text-white"
 : "bg-[#F1EFEA] text-[#4A4A46] border-[0.75px] border-[#E8E5DF]"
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
                className="ml-auto text-[11px] font-bold text-[#0E5A46] hover:underline"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Heatmap Grid */}
        {filteredMetrics.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-[#E8E5DF] rounded-[20px]">
            <HelpCircle className="w-8 h-8 mx-auto text-[#AAA8A1] mb-2 opacity-60" />
            <h4 className="text-sm font-bold text-[#111110]">No topics found</h4>
            <p className="text-xs text-[#4A4A46] mt-1 max-w-sm mx-auto">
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
                ? "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]"
                : isMod
                ? "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]"
                : isUnattempted
                ? "bg-[#F1EFEA] text-[#4A4A46] border-[#E8E5DF]"
                : "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]";

              const meterColor = isCrit
                ? "bg-[#B8422B]"
                : isMod
                ? "bg-[#9E6312]"
                : isUnattempted
                ? "bg-[#E6E3DC]"
                : "bg-[#1F8A68]";

              return (
                <div
                  key={`${item.chapterId}-${item.topicId}`}
                  className={`p-4 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] flex flex-col justify-between ${
 isCrit
 ? "bg-white border-[#EBC8C0]/80 hover:border-[#B8422B]"
 : "bg-white border-[#E8E5DF] hover:border-[#0E5A46]/40"
 }`}
                >
                  <div>
                    {/* Header: Subject & Chapter */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#EAF2EF] text-[#4A4A46] border-[0.75px] border-[#E8E5DF]/60 truncate max-w-[150px]">
                        {item.subjectName}
                      </span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${badgeColor}`}>
                        {isUnattempted ? "No Attempts Yet" : `${item.accuracyPercentage}% Accuracy`}
                      </span>
                    </div>

                    {/* Topic Name */}
                    <h4 className="text-sm font-black text-[#111110] line-clamp-2 font-hindi mb-1">
                      {item.topicName}
                    </h4>
                    <p className="text-[11px] text-[#4A4A46] truncate mb-3">
                      {item.chapterName}
                    </p>

                    {/* Visual Accuracy Meter */}
                    <div className="space-y-1 mb-3">
                      <div className="h-2 w-full rounded-full bg-[#F1EFEA] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-ui duration-500 ${meterColor}`}
                          style={{
                            width: isUnattempted
                              ? "0%"
                              : `${Math.min(100, Math.max(4, item.accuracyPercentage))}%`,
                          }}
                        />
                      </div>
                      <div className="flex justify-between items-center text-[10px] text-[#AAA8A1]">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    {/* Numerical Stats Pills */}
                    <div className="grid grid-cols-3 gap-2 py-2 px-2.5 rounded-xl bg-[#EAF2EF]/70 border-[0.75px] border-[#E8E5DF]/60 text-center text-[11px] mb-3">
                      <div>
                        <div className="text-[10px] text-[#4A4A46]">Attempts</div>
                        <div className="font-black text-[#111110]">{item.totalAttempts}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#4A4A46]">Correct/Wrong</div>
                        <div className="font-bold text-[#111110]">
                          <span className="text-[#0E5A46]">{item.correctAttempts}</span> /{" "}
                          <span className="text-[#B8422B]">{item.wrongAttempts}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#4A4A46]">Questions</div>
                        <div className="font-black text-[#111110]">{item.totalQuestions}</div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 border-t border-[#E8E5DF]/50 flex items-center justify-between gap-2">
                    <button
                      onClick={() => setInspectingMetric(item)}
                      className="flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold bg-[#EAF2EF] text-[#111110] border-[0.75px] border-[#E8E5DF] hover:bg-[#FAF9F7] transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#0E5A46]" />
                      <span>Inspect ({item.totalQuestions})</span>
                    </button>

                    {onInspectTopic && (
                      <button
                        onClick={() => onInspectTopic(item.topicId, item.chapterId, item.subjectId)}
                        className={`py-1.5 px-3 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 shrink-0 ${
 isCrit
 ? "bg-[#B8422B] hover:bg-[#B8422B] text-white"
 : "bg-[#111110] hover:bg-[#B8422B] text-white"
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

      {/* Full-Page Topic Questions Inspector */}
      {inspectingMetric && (
        <div
          role="region"
          aria-labelledby="topic-inspector-title"
          className="admin-studio fixed inset-0 z-[180] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden"
        >
          <div className="bg-[#FAF9F7] w-full h-full flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-4 border-b-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="as-eyebrow px-2.5 py-0.5 rounded-full bg-[#EAF2EF] text-[#093E30] border-[0.75px] border-[#C9DDD5]">
                    {inspectingMetric.subjectName}
                  </span>
                  <span className="as-label-md text-[#7D7C76] truncate">
                    {inspectingMetric.chapterName}
                  </span>
                </div>
                <h3 id="topic-inspector-title" className="as-headline-sm text-[#111110] truncate">
                  {inspectingMetric.topicName}
                </h3>
              </div>
              <button
                onClick={() => setInspectingMetric(null)}
                aria-label="Close Inspector"
                className="w-10 h-10 rounded-full bg-[#F1EFEA] text-[#4A4A46] hover:text-[#111110] hover:bg-[#E8E5DF] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body: Question List */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 divide-y divide-[#E8E5DF]/50">
              {inspectedTopicQuestions.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#4A4A46] flex flex-col items-center gap-2">
                  <FileQuestion className="w-8 h-8 text-[#AAA8A1] opacity-60" />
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
                          <span className="text-xs font-black text-[#0E5A46]">
                            Q{idx + 1}.
                          </span>
                          {qAttempts > 0 && qAccuracy !== null && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
 qAccuracy < 50
 ? "bg-[#FCEEEB] text-[#B8422B]"
 : qAccuracy <= 70
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#EAF2EF] text-[#093E30]"
 }`}
                            >
                              {qAccuracy}% Acc ({qAttempts} att)
                            </span>
                          )}
                        </div>
                        {q.difficulty && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F1EFEA] text-[#4A4A46]">
                            {q.difficulty}
                          </span>
                        )}
                      </div>

                      {/* Question Text with compatibility fallback */}
                      <p className="text-xs sm:text-sm font-semibold text-[#111110] font-hindi mb-2.5 leading-relaxed">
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
 ? "bg-[#EAF2EF] border-[#C9DDD5] text-[#093E30] font-bold"
 : "bg-[#FAF9F7] border-[#E8E5DF] text-[#4A4A46]"
 }`}
                              >
                                <span className="font-mono font-bold mr-1.5 text-[#AAA8A1]">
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
                        <div className="p-2.5 rounded-xl bg-[#EAF2EF] border-[0.75px] border-[#E8E5DF]/60 text-[11px] text-[#4A4A46] font-hindi">
                          <span className="font-bold text-[#0E5A46] mr-1">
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
            <div className="p-3.5 sm:p-4 border-t border-[#E8E5DF] bg-[#EAF2EF]/40 flex items-center justify-between">
              <span className="text-xs text-[#4A4A46] font-medium">
                Total {inspectedTopicQuestions.length} Questions
              </span>
              <button
                onClick={() => setInspectingMetric(null)}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-[#E8E5DF] text-[#111110] hover:bg-[#E6E3DC] transition-colors"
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
