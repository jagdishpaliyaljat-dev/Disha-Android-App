import * as React from "react";
import {
  UserPlus,
  Radio,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Smartphone,
  Globe,
  Flame,
  Target,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import {
  subscribeToAdminLivePresence,
  LivePresenceSummary,
} from "../../utils/presenceService";
import {
  fetchDailyUserVelocityMetrics,
  DailyUserVelocityMetrics,
} from "../../utils/userManagementStorage";
import { triggerHaptic } from "../../utils/audioFeedback";

interface AdminLiveUserPulseStripProps {
  onNavigateSection?: (section: any) => void;
  className?: string;
}

export const AdminLiveUserPulseStrip: React.FC<AdminLiveUserPulseStripProps> = ({
  onNavigateSection,
  className = "",
}) => {
  const [livePresence, setLivePresence] = React.useState<LivePresenceSummary>({
    onlineCount: 0,
    mobileCount: 0,
    desktopCount: 0,
    appCount: 0,
    webCount: 0,
    pageBreakdown: {},
    activeUsers: [],
  });

  const [velocity, setVelocity] = React.useState<DailyUserVelocityMetrics>({
    todayRegistered: 0,
    yesterdayRegistered: 0,
    todayActive: 0,
    yesterdayActive: 0,
    totalRegistered: 0,
    registrationGrowthPct: 0,
    activeGrowthPct: 0,
    todayQuestionsAttempted: 0,
    yesterdayQuestionsAttempted: 0,
    dauHistory: [],
  });

  const [loading, setLoading] = React.useState<boolean>(true);
  const [showLiveBreakdown, setShowLiveBreakdown] = React.useState<boolean>(false);
  const [showRegBreakdown, setShowRegBreakdown] = React.useState<boolean>(false);
  const [showQuestionBreakdown, setShowQuestionBreakdown] = React.useState<boolean>(false);
  const [chartMetric, setChartMetric] = React.useState<"dau" | "questions">("dau");

  const loadVelocityData = React.useCallback(async () => {
    try {
      const data = await fetchDailyUserVelocityMetrics();
      setVelocity(data);
    } catch (err) {
      console.warn("[AdminLiveUserPulseStrip] Error loading velocity:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadVelocityData();
    // Auto-refresh velocity counts every 5 minutes (live WebSocket presence handles real-time counts)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      loadVelocityData();
    }, 5 * 60_000);

    // Subscribe to live websocket presence
    let unsubscribe = () => {};
    try {
      unsubscribe = subscribeToAdminLivePresence((summary) => {
        setLivePresence(summary);
      });
    } catch (err) {
      console.warn("[AdminLiveUserPulseStrip] Presence error:", err);
    }

    return () => {
      clearInterval(interval);
      try {
        unsubscribe();
      } catch {}
    };
  }, [loadVelocityData]);

  const pagesArray = React.useMemo(() => {
    return Object.entries(livePresence.pageBreakdown || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [livePresence.pageBreakdown]);

  const hasQuestionHistory = React.useMemo(() => {
    return velocity.dauHistory.some((point) => typeof point.questionsAttempted === "number");
  }, [velocity.dauHistory]);

  const activeChartMode: "dau" | "questions" =
    chartMetric === "questions" && hasQuestionHistory ? "questions" : "dau";

  const maxChartValue = React.useMemo(() => {
    return Math.max(
      1,
      ...velocity.dauHistory.map((point) =>
        activeChartMode === "questions" ? point.questionsAttempted ?? 0 : point.activeStudents
      )
    );
  }, [velocity.dauHistory, activeChartMode]);

  return (
    <div className={`space-y-3 ${className}`}>
      {/* ── 4 Main Pulse & Velocity KPI Cards ──────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Live Users (Right Now) */}
        <div className="p-3.5 sm:p-5 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#C9DDD5] transition-ui relative overflow-hidden flex flex-col justify-between min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center font-black shrink-0">
              <Radio className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowLiveBreakdown((prev) => !prev);
              }}
              aria-expanded={showLiveBreakdown}
              className="shrink-0 whitespace-nowrap min-h-[30px] px-2 sm:px-2.5 py-1 rounded-full bg-[#EAF2EF] hover:bg-[#DCEAE4] text-[#093E30] text-[11px] sm:text-xs font-bold border border-[#C9DDD5] flex items-center gap-1 transition-ui cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46]"
              title="Toggle live page breakdown"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#1F8A68] inline-block shrink-0" />
              <span>Live</span>
              <ChevronDown
                size={12}
                className={`transition-transform duration-200 shrink-0 ${showLiveBreakdown ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection?.("analytics")}
            className="text-left w-full cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46] rounded-lg"
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#111110] tabular-nums tracking-tight">
                {livePresence.onlineCount}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-[#0E5A46]">
                Online
              </span>
            </div>

            <p className="text-xs font-bold text-[#4A4A46] mt-1 group-hover:text-[#0E5A46] transition-ui">
              Active Students
            </p>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-2 pt-2 border-t border-[#F1EFEA] text-[11px] sm:text-xs text-[#7D7C76] font-semibold">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Smartphone size={12} className="text-[#AAA8A1]" />
                <span>{livePresence.appCount} App</span>
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Globe size={12} className="text-[#AAA8A1]" />
                <span>{livePresence.webCount} Web</span>
              </span>
            </div>
          </button>
        </div>

        {/* Card 2: Today vs Yesterday Registered (App vs Website split) */}
        <div className="p-4 sm:p-5 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#0E5A46]/50 transition-ui relative overflow-hidden flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center font-black shrink-0">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowRegBreakdown((prev) => !prev);
              }}
              aria-expanded={showRegBreakdown}
              className={`shrink-0 whitespace-nowrap min-h-[30px] flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold border cursor-pointer transition-ui focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46] ${
                velocity.registrationGrowthPct >= 0
                  ? "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]"
                  : "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]"
              }`}
              title="Toggle App vs Web registration breakdown"
            >
              {velocity.registrationGrowthPct >= 0 ? (
                <TrendingUp size={12} />
              ) : (
                <TrendingDown size={12} />
              )}
              <span>{loading ? "—" : velocity.registrationGrowthPct >= 0 ? `+${velocity.registrationGrowthPct}%` : `${velocity.registrationGrowthPct}%`}</span>
              {velocity.registrationBreakdown && (
                <ChevronDown
                  size={12}
                  className={`transition-transform duration-200 ${showRegBreakdown ? "rotate-180" : ""}`}
                />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection?.("users")}
            className="text-left w-full cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46] rounded-lg"
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#111110] tabular-nums tracking-tight">
                {loading ? "—" : velocity.todayRegistered}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-[#0E5A46]">
                Today
              </span>
            </div>

            <p className="text-xs font-bold text-[#4A4A46] mt-1 group-hover:text-[#0E5A46] transition-ui">
              New Signups
            </p>

            {velocity.registrationBreakdown && !loading ? (
              <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-2 pt-2 border-t border-[#F1EFEA] text-[11px] sm:text-xs text-[#7D7C76] font-semibold">
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <Smartphone size={12} className="text-[#0E5A46]" />
                  <span><strong className="text-[#111110] tabular-nums">{velocity.registrationBreakdown.today.android}</strong> App</span>
                </span>
                <span>•</span>
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <Globe size={12} className="text-[#0E5A46]" />
                  <span><strong className="text-[#111110] tabular-nums">{velocity.registrationBreakdown.today.web}</strong> Web</span>
                </span>
                {velocity.registrationBreakdown.today.unknown > 0 && (
                  <span className="text-[11px] text-[#AAA8A1] tabular-nums">
                    +{velocity.registrationBreakdown.today.unknown}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-1 mt-2 pt-2 border-t border-[#F1EFEA] text-[11px] sm:text-xs text-[#7D7C76] font-semibold">
                <span>Yesterday: <strong className="text-[#111110] tabular-nums">{loading ? "—" : velocity.yesterdayRegistered}</strong></span>
                <span>Total: <strong className="text-[#111110] tabular-nums">{loading ? "—" : velocity.totalRegistered.toLocaleString()}</strong></span>
              </div>
            )}
          </button>
        </div>

        {/* Card 3: Active Students Today (DAU) */}
        <button
          type="button"
          onClick={() => onNavigateSection?.("activity")}
          className="text-left p-3.5 sm:p-5 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#E8D5B0] transition-ui cursor-pointer group relative overflow-hidden min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46]"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#FBF2E1] text-[#9E6312] flex items-center justify-center font-black shrink-0">
              <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div
              className={`shrink-0 whitespace-nowrap min-h-[30px] flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold border ${
                velocity.activeGrowthPct >= 0
                  ? "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]"
                  : "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]"
              }`}
            >
              {velocity.activeGrowthPct >= 0 ? (
                <TrendingUp size={12} />
              ) : (
                <TrendingDown size={12} />
              )}
              <span>{loading ? "—" : velocity.activeGrowthPct >= 0 ? `+${velocity.activeGrowthPct}%` : `${velocity.activeGrowthPct}%`}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-2xl sm:text-3xl font-black text-[#111110] tabular-nums tracking-tight">
              {loading ? "—" : velocity.todayActive}
            </span>
            <span className="text-[11px] sm:text-xs font-bold text-[#9E6312]">
              DAU
            </span>
          </div>

          <p className="text-xs font-bold text-[#4A4A46] mt-1">
            Daily Active
          </p>

          <div className="flex flex-wrap items-center justify-between gap-1 mt-2 pt-2 border-t border-[#F1EFEA] text-[11px] sm:text-xs text-[#7D7C76] font-semibold">
            <span className="whitespace-nowrap">Yesterday: <strong className="text-[#111110] tabular-nums">{loading ? "—" : velocity.yesterdayActive}</strong></span>
            <span className="whitespace-nowrap text-[#9E6312] font-bold">Active</span>
          </div>
        </button>

        {/* Card 4: Questions Today (All Users: Practice + Test + PYQ) */}
        <div className="p-3.5 sm:p-5 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] hover:border-[#0E5A46]/50 transition-ui relative overflow-hidden flex flex-col justify-between min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2.5">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-[#0E5A46]/15 text-[#093E30] flex items-center justify-center font-black shrink-0">
              <Target className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setShowQuestionBreakdown((prev) => !prev);
              }}
              aria-expanded={showQuestionBreakdown}
              className="shrink-0 whitespace-nowrap min-h-[30px] px-2 sm:px-2.5 py-1 rounded-full bg-[#0E5A46]/10 hover:bg-[#0E5A46]/20 text-[#093E30] text-[11px] sm:text-xs font-bold border border-[#0E5A46]/20 flex items-center gap-1 transition-ui cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46]"
              title="Toggle Practice / Test / PYQ breakdown"
            >
              <span>Modes</span>
              <ChevronDown
                size={12}
                className={`transition-transform duration-200 ${showQuestionBreakdown ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigateSection?.("analytics")}
            className="text-left w-full cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46] rounded-lg"
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-2xl sm:text-3xl font-black text-[#111110] tabular-nums tracking-tight">
                {loading ? "—" : velocity.todayQuestionsAttempted.toLocaleString()}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-[#093E30]">
                MCQs
              </span>
            </div>

            <p className="text-xs font-bold text-[#4A4A46] mt-1 group-hover:text-[#0E5A46] transition-ui">
              Questions Today
            </p>

            <div className="flex flex-wrap items-center justify-between gap-1 mt-2 pt-2 border-t border-[#F1EFEA] text-[11px] sm:text-xs text-[#7D7C76] font-semibold">
              <span className="whitespace-nowrap">Yesterday: <strong className="text-[#111110] tabular-nums">{loading ? "—" : velocity.yesterdayQuestionsAttempted.toLocaleString()}</strong></span>
              <span className="whitespace-nowrap text-[#093E30] font-bold">All Modes</span>
            </div>
          </button>
        </div>
      </div>

      {/* ── Expandable Live Page Breakdown ─────────────────────────── */}
      {showLiveBreakdown && (
        <div className="p-4 sm:p-5 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between pb-2 border-b border-[#F1EFEA]">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="text-[#0E5A46]" />
              <h4 className="text-xs font-black uppercase tracking-wider text-[#111110]">
                Current Live Student Page Activity (Real-Time)
              </h4>
            </div>
            <span className="text-xs font-semibold text-[#7D7C76]">
              {livePresence.onlineCount} active students across pages
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
            {pagesArray.length > 0 ? (
              pagesArray.map(([page, count], idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-[#FAF9F7] text-center"
                >
                  <p className="text-lg font-black text-[#111110] tabular-nums">
                    {count}
                  </p>
                  <p className="text-xs font-bold text-[#4A4A46] truncate mt-0.5" title={page}>
                    {page}
                  </p>
                  <span className="text-xs text-[#0E5A46] font-semibold">
                    online now
                  </span>
                </div>
              ))
            ) : (
              <div className="col-span-full py-4 text-center text-xs font-semibold text-[#7D7C76]">
                {livePresence.onlineCount === 0
                  ? "No students online right now."
                  : "All active students are currently on Home or the main Question Bank."}
              </div>
            )}
          </div>

          {livePresence.activeUsers.length > 0 && (
            <div className="pt-2 border-t border-[#F1EFEA] space-y-1.5">
              <p className="text-xs font-black uppercase tracking-wider text-[#7D7C76]">
                Online Students Right Now ({livePresence.activeUsers.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {livePresence.activeUsers.slice(0, 12).map((u, idx) => {
                  const isApp = u.platform ? u.platform === "app" : u.device !== "desktop";
                  return (
                    <div
                      key={u.userId || u.visitorId || idx}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF9F7] text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#111110] truncate">
                          {u.userName || "Student"}
                        </p>
                        <p className="text-xs text-[#7D7C76] truncate">
                          {u.page || "Home"}{u.targetExam ? ` • ${u.targetExam}` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-bold uppercase ${
 isApp
 ? "bg-[#EAF2EF] text-[#093E30]"
 : "bg-[#EAF2EF] text-[#0E5A46]"
 }`}
                      >
                        {isApp ? "App" : "Web"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Expandable Registrations Breakdown (App vs Website) ────── */}
      {showRegBreakdown && velocity.registrationBreakdown && (
        <div className="p-3.5 sm:p-4 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-[#111110] flex items-center gap-1.5">
              <UserPlus size={13} className="text-[#0E5A46]" />
              Registrations: App vs Website
            </span>
            <span className="text-xs font-semibold text-[#7D7C76] tabular-nums">
              Total: {velocity.totalRegistered.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[#EAF2EF]">
              <p className="text-[11px] font-bold text-[#7D7C76] mb-1">Today</p>
              <p className="text-xs font-bold text-[#093E30] tabular-nums">
                App: {velocity.registrationBreakdown.today.android}
              </p>
              <p className="text-xs font-bold text-[#093E30] tabular-nums">
                Web: {velocity.registrationBreakdown.today.web}
              </p>
              {velocity.registrationBreakdown.today.unknown > 0 && (
                <p className="text-[10px] font-semibold text-[#AAA8A1] tabular-nums">
                  Legacy: {velocity.registrationBreakdown.today.unknown}
                </p>
              )}
            </div>
            <div className="p-2.5 rounded-xl bg-[#7D7C76]/8">
              <p className="text-[11px] font-bold text-[#7D7C76] mb-1">Yesterday</p>
              <p className="text-xs font-bold text-[#093E30] tabular-nums">
                App: {velocity.registrationBreakdown.yesterday.android}
              </p>
              <p className="text-xs font-bold text-[#093E30] tabular-nums">
                Web: {velocity.registrationBreakdown.yesterday.web}
              </p>
              {velocity.registrationBreakdown.yesterday.unknown > 0 && (
                <p className="text-[10px] font-semibold text-[#AAA8A1] tabular-nums">
                  Legacy: {velocity.registrationBreakdown.yesterday.unknown}
                </p>
              )}
            </div>
            <div className="p-2.5 rounded-xl bg-[#EAF2EF]">
              <p className="text-[11px] font-bold text-[#7D7C76] mb-1">All Time</p>
              <p className="text-xs font-bold text-[#093E30] tabular-nums">
                App: {velocity.registrationBreakdown.total.android.toLocaleString()}
              </p>
              <p className="text-xs font-bold text-[#093E30] tabular-nums">
                Web: {velocity.registrationBreakdown.total.web.toLocaleString()}
              </p>
              {velocity.registrationBreakdown.total.unknown > 0 && (
                <p className="text-[10px] font-semibold text-[#AAA8A1] tabular-nums">
                  Legacy: {velocity.registrationBreakdown.total.unknown.toLocaleString()}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Expandable Questions Today Breakdown (Practice • Test • PYQ) ── */}
      {showQuestionBreakdown && (
        <div className="p-3.5 sm:p-4 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF] animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-[#111110] flex items-center gap-1.5">
              <Target size={13} className="text-[#0E5A46]" />
              Questions Today Breakdown
            </span>
            <span className="text-xs font-semibold text-[#7D7C76] tabular-nums">
              Total: {velocity.todayQuestionsAttempted.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2.5 rounded-xl bg-[#0E5A46]/8 text-center">
              <p className="text-base sm:text-lg font-black text-[#111110] tabular-nums">
                {(velocity.todayQuestionBreakdown?.practice ?? 0).toLocaleString()}
              </p>
              <p className="text-xs font-bold text-[#093E30]">
                Practice
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#EAF2EF] text-center">
              <p className="text-base sm:text-lg font-black text-[#111110] tabular-nums">
                {(velocity.todayQuestionBreakdown?.test ?? 0).toLocaleString()}
              </p>
              <p className="text-xs font-bold text-[#0E5A46]">
                Test / Live
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FBF2E1] text-center">
              <p className="text-base sm:text-lg font-black text-[#111110] tabular-nums">
                {(velocity.todayQuestionBreakdown?.pyq ?? 0).toLocaleString()}
              </p>
              <p className="text-xs font-bold text-[#9E6312]">
                PYQ
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Real 7-Day History Chart (DAU | Questions toggle) ──────── */}
      {velocity.dauHistory.length > 0 && (
        <div className="p-4 sm:p-5 rounded-[20px] bg-white border-[0.75px] border-[#E8E5DF]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <BarChart3
                size={14}
                className={activeChartMode === "questions" ? "text-[#0E5A46]" : "text-[#9E6312]"}
              />
              <h4 className="text-xs font-black uppercase tracking-wider text-[#111110]">
                {activeChartMode === "questions"
                  ? "Daily Questions Attended • Last 7 Days"
                  : "Daily Active Students • Last 7 Days"}
              </h4>
            </div>
            <div className="flex items-center gap-2">
              {hasQuestionHistory ? (
                <div className="inline-flex rounded-xl bg-[#F1EFEA] p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setChartMetric("dau");
                    }}
                    className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46] ${
 activeChartMode === "dau"
 ? "bg-white text-[#9E6312] shadow-2xs"
 : "text-[#7D7C76]"
 }`}
                  >
                    DAU
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setChartMetric("questions");
                    }}
                    className={`min-h-[44px] sm:min-h-[36px] px-3 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0E5A46] ${
 activeChartMode === "questions"
 ? "bg-white text-[#093E30] shadow-2xs"
 : "text-[#7D7C76]"
 }`}
                  >
                    Questions
                  </button>
                </div>
              ) : (
                <span className="text-xs font-semibold text-[#7D7C76]">
                  Unique students
                </span>
              )}
            </div>
          </div>

          <div className="flex items-end justify-between gap-1.5 h-24">
            {velocity.dauHistory.map((point, idx) => {
              const value =
                activeChartMode === "questions"
                  ? point.questionsAttempted ?? 0
                  : point.activeStudents;
              const height = value > 0
                ? Math.max(4, Math.round((value / maxChartValue) * 52))
                : 3;
              const isToday = idx === velocity.dauHistory.length - 1;
              const weekday = new Date(`${point.date}T12:00:00`).toLocaleDateString("en-IN", {
                weekday: "short",
              });

              const barTone =
                activeChartMode === "questions"
                  ? isToday
                    ? "bg-[#0E5A46]"
                    : "bg-[#0E5A46]/40"
                  : isToday
                    ? "bg-[#9E6312]"
                    : "bg-[#D8AC59]/65";

              const todayTextTone =
                activeChartMode === "questions"
                  ? "text-[#093E30]"
                  : "text-[#9E6312]";

              return (
                <div
                  key={point.date}
                  className="flex-1 flex flex-col items-center justify-end gap-1 h-full"
                  title={
                    activeChartMode === "questions"
                      ? `${point.date}: ${value} question${value === 1 ? "" : "s"} attended`
                      : `${point.date}: ${value} active student${value === 1 ? "" : "s"}`
                  }
                >
                  <span className="text-xs font-bold text-[#4A4A46] tabular-nums">
                    {value}
                  </span>
                  <div
                    className={`w-full max-w-7 rounded-t-md ${barTone}`}
                    style={{ height: `${height}px` }}
                  />
                  <span
                    className={`text-xs font-bold ${
 isToday
 ? todayTextTone
 : "text-[#7D7C76]"
 }`}
                  >
                    {isToday ? "Today" : weekday}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
