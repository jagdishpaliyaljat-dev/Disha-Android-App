import * as React from "react";
import {
  Users,
  Image as ImageIcon,
  RefreshCw,
  ChevronRight,
  Activity,
  Database,
  ArrowUpRight,
  Bot,
  Swords,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { UserProfile, AppBanner, UserQuestionsStore } from "../../types";
import {
  fetchRegisteredUsers,
  getLocalUsersDirectory,
  fetchRegisteredUserCounts,
} from "../../utils/userManagementStorage";
import { fetchAllBanners, getLocalBanners } from "../../utils/bannerStorage";
import { supabase } from "../../lib/supabase";
import { RecentActivityWidget } from "./RecentActivityWidget";
import { DatabaseStatusWidget, DatabaseInventoryCounts } from "./DatabaseStatusWidget";
import { ContentLoader } from "../ui/LoadingScreen";
import { getTotalDisplayCount } from "../../utils/questionsStorage";
import {
  getAIUsageSummary,
  fetchLiveAIUsageSummary,
  AIUsageSummary,
} from "../../utils/aiUsageTracker";
import {
  getBattleAnalyticsSummary,
  fetchLiveBattleAnalyticsSummary,
  BattleAnalyticsSummary,
  initGlobalBattleMonitor,
} from "../../utils/battleTracker";
import { AdminLiveUserPulseStrip } from "./AdminLiveUserPulseStrip";

interface AdminDashboardSectionProps {
  onNavigateSection?: (
    section:
      | "dashboard"
      | "users"
      | "banners"
      | "curriculum"
      | "health"
      | "ai-api"
      | "analytics"
      | "news"
      | "messages"
      | "tests"
      | "battle"
  ) => void;
  onSelectUser?: (user: UserProfile) => void;
  onOpenQARunner?: () => void;
  questionsStore: UserQuestionsStore;
}

export const AdminDashboardSection: React.FC<AdminDashboardSectionProps> = ({
  onNavigateSection,
  onSelectUser,
  questionsStore,
}) => {
  const cachedUsers = getLocalUsersDirectory();
  const cachedBanners = getLocalBanners();
  const [users, setUsers] = React.useState<UserProfile[]>(() => cachedUsers);
  const [banners, setBanners] = React.useState<AppBanner[]>(() => cachedBanners);
  const [totalUserCount, setTotalUserCount] = React.useState<number>(() => cachedUsers.length);
  const [databaseCounts, setDatabaseCounts] = React.useState<DatabaseInventoryCounts | null>(null);
  const [refreshTrigger, setRefreshTrigger] = React.useState<number>(0);
  const [loading, setLoading] = React.useState(
    () => cachedUsers.length === 0 && cachedBanners.length === 0
  );
  const [refreshing, setRefreshing] = React.useState(false);
  const [aiSummary, setAiSummary] = React.useState<AIUsageSummary>(() =>
    getAIUsageSummary("7days")
  );
  const [battleSummary, setBattleSummary] = React.useState<BattleAnalyticsSummary>(() =>
    getBattleAnalyticsSummary()
  );
  const [healthStatus, setHealthStatus] = React.useState<{
    success: boolean;
    latencyMs: number;
    error?: string;
  } | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = React.useState(false);
  const [healthCooldown, setHealthCooldown] = React.useState(0);

  const loadData = async (isManual = false) => {
    if (isManual) {
      setRefreshing(true);
      setRefreshTrigger((prev) => prev + 1);
    } else if (users.length === 0 && banners.length === 0) {
      setLoading(true);
    }

    try {
      const [usersRes, bannersRes, userCountsRes, aiRes, battleRes] =
        await Promise.allSettled([
          fetchRegisteredUsers(),
          fetchAllBanners(),
          fetchRegisteredUserCounts(),
          fetchLiveAIUsageSummary("7days"),
          fetchLiveBattleAnalyticsSummary(),
        ]);
      if (usersRes.status === "fulfilled") setUsers(usersRes.value.users);
      if (bannersRes.status === "fulfilled") setBanners(bannersRes.value);
      if (
        userCountsRes.status === "fulfilled" &&
        userCountsRes.value.totalRegistered > 0
      ) {
        setTotalUserCount(userCountsRes.value.totalRegistered);
      }
      if (aiRes.status === "fulfilled") setAiSummary(aiRes.value);
      if (battleRes.status === "fulfilled") setBattleSummary(battleRes.value);
    } catch (err) {
      console.warn("Failed to load dashboard metrics", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const checkHealth = async () => {
    if (healthCooldown > 0 || isCheckingHealth) return;
    setIsCheckingHealth(true);
    const start = performance.now();
    try {
      const { error } = await supabase.from("subjects").select("id").limit(1);
      const latency = Math.round(performance.now() - start);
      setHealthStatus({
        success: !error,
        latencyMs: latency,
        error: error?.message,
      });
    } catch (err: any) {
      setHealthStatus({ success: false, latencyMs: 0, error: err.message });
    } finally {
      setIsCheckingHealth(false);
      setHealthCooldown(60);
    }
  };

  React.useEffect(() => {
    if (healthCooldown <= 0) return;
    const timer = setInterval(
      () => setHealthCooldown((prev) => Math.max(0, prev - 1)),
      1000
    );
    return () => clearInterval(timer);
  }, [healthCooldown]);

  React.useEffect(() => {
    loadData();
    const unsubBattle = initGlobalBattleMonitor(() => {
      fetchLiveBattleAnalyticsSummary().then(setBattleSummary).catch(() => {});
    });
    return () => {
      unsubBattle();
    };
  }, []);

  const storeQuestionCount = React.useMemo(
    () => getTotalDisplayCount(questionsStore),
    [questionsStore]
  );
  const effectiveQuestionCount = Math.max(
    storeQuestionCount,
    databaseCounts?.mcqs ?? 0
  );
  const effectiveUserCount = Math.max(users.length, totalUserCount);
  const activeBannersCount = React.useMemo(
    () => banners.filter((b) => b.isActive !== false).length,
    [banners]
  );
  const recentUsers = React.useMemo(() => users.slice(0, 5), [users]);

  const kpiCards = [
    {
      label: "Question Bank",
      val: effectiveQuestionCount.toLocaleString(),
      sub: "Canonical MCQs",
      icon: Database,
      action: () => onNavigateSection?.("curriculum"),
      badge: "Live",
    },
    {
      label: "Students",
      val: effectiveUserCount.toLocaleString(),
      sub: "Registered profiles",
      icon: Users,
      action: () => onNavigateSection?.("users"),
      badge: "Directory",
    },
    {
      label: "Banners",
      val: `${activeBannersCount}/${banners.length}`,
      sub: "Active promotions",
      icon: ImageIcon,
      action: () => onNavigateSection?.("banners"),
      badge: "Active",
    },
    {
      label: "Cloud DB",
      val: healthStatus
        ? healthStatus.success
          ? `${healthStatus.latencyMs}ms`
          : "Error"
        : "Online",
      sub: "Tap to ping Supabase",
      icon: Activity,
      action: checkHealth,
      badge: healthStatus?.success === false ? "Check" : "OK",
    },
  ];

  return (
    <div className="space-y-4">
      {/* Minimalist Top Bar */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
            Overview
          </h2>
          {healthStatus && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                healthStatus.success
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
              }`}
            >
              {healthStatus.success ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertCircle className="w-3 h-3" />
              )}
              {healthStatus.success ? `${healthStatus.latencyMs}ms` : "Offline"}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          aria-label="Refresh dashboard"
          className="h-9 px-3 rounded-xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#7045D8]" : ""}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Live Student Pulse */}
      <AdminLiveUserPulseStrip
        onNavigateSection={(sec) => onNavigateSection?.(sec)}
      />

      {/* Quick Jump Strip (Mobile & Desktop 1-Tap Navigation) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {[
          { label: "Syllabus", sec: "curriculum" as const },
          { label: "Students", sec: "users" as const },
          { label: "AI Engine", sec: "ai-api" as const },
          { label: "Battles", sec: "battle" as const },
          { label: "Banners", sec: "banners" as const },
          { label: "Health", sec: "health" as const },
        ].map((item) => (
          <button
            key={item.sec}
            type="button"
            onClick={() => onNavigateSection?.(item.sec)}
            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8]/60 text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer active:scale-95"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 4 Premium Minimal KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.action}
              className="text-left p-4 rounded-2xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-[#7045D8]/60 transition-all cursor-pointer group active:scale-[0.99]"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center group-hover:bg-[#7045D8] group-hover:text-white transition-colors">
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#130E26] text-slate-500 dark:text-slate-400">
                  {card.badge}
                </span>
              </div>
              <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {card.val}
              </p>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5 truncate">
                {card.label}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{card.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Balanced 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Recent Enrolments + Cloud Inventory */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-[#31275E] flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                  Recent Enrolments
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection?.("users")}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#130E26] hover:bg-[#7045D8]/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#7045D8] transition-colors cursor-pointer shrink-0"
              >
                View All
              </button>
            </div>

            <div className="p-2">
              {loading ? (
                <ContentLoader
                  message="Loading students..."
                  submessage="Syncing directory"
                  minHeight="min-h-[120px]"
                  size="sm"
                />
              ) : recentUsers.length === 0 ? (
                <div className="py-10 text-center text-xs font-semibold text-slate-400">
                  No recent student records.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#31275E]/50">
                  {recentUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => onSelectUser?.(user)}
                      className="w-full text-left flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-[#241D48]/50 transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center font-black text-xs shrink-0 uppercase">
                          {user.name?.slice(0, 1) || "S"}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                            {user.name || "Unknown Student"}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {user.email || "No email"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            user.status === "blocked"
                              ? "bg-rose-500/15 text-rose-600"
                              : "bg-emerald-500/15 text-emerald-600"
                          }`}
                        >
                          {user.role === "admin"
                            ? "Admin"
                            : user.status === "blocked"
                              ? "Blocked"
                              : "Active"}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#7045D8]" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DatabaseStatusWidget
            refreshTrigger={refreshTrigger}
            onCountsLoaded={setDatabaseCounts}
          />
        </div>

        {/* Right: AI Telemetry + Live Battle + Recent Activity */}
        <div className="lg:col-span-5 space-y-4">
          {/* Disha AI Telemetry */}
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl p-4 sm:p-5 text-slate-900 dark:text-white border border-slate-200 dark:border-[#31275E] space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 dark:bg-[#7045D8]/25 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center">
                  <Bot className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-black">Disha AI</h4>
                  <span className="text-[10px] text-slate-400">7-day telemetry</span>
                </div>
              </div>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                Live
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] text-slate-400 block">Queries</span>
                <span className="text-sm font-black tabular-nums">
                  {aiSummary.totalMessages}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] text-slate-400 block">Tokens</span>
                <span className="text-sm font-black text-amber-600 dark:text-amber-300 tabular-nums">
                  {(aiSummary.totalTokens / 1000).toFixed(1)}k
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] text-slate-400 block">Cost</span>
                <span className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  ₹{aiSummary.totalCostInr}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateSection?.("ai-api")}
              className="w-full h-9 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>Open AI Engine</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Live Battle Telemetry */}
          <div className="bg-white dark:bg-[#1B1536] rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-[#31275E] space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Swords className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    Live Battles
                  </h4>
                  <span className="text-[10px] text-slate-400">Real-time PvP</span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {battleSummary.liveNowPlayersCount} Live
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] text-slate-400 block">Rooms</span>
                <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                  {battleSummary.liveNowRoomsCount}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] text-slate-400 block">Today</span>
                <span className="text-sm font-black text-emerald-600 tabular-nums">
                  +{battleSummary.todayBattlesCount}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#130E26]">
                <span className="text-[10px] text-slate-400 block">Accuracy</span>
                <span className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                  {battleSummary.avgAccuracyPercent}%
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateSection?.("battle")}
              className="w-full h-9 rounded-xl bg-slate-100 dark:bg-[#241D48] hover:bg-amber-500 hover:text-white text-slate-800 dark:text-slate-100 text-xs font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>Open Battle Monitor</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <RecentActivityWidget refreshTrigger={refreshTrigger} />
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardSection;
