import * as React from "react";
import {
  Users,
  Image as ImageIcon,
  RefreshCw,
  ChevronRight,
  ArrowUpRight,
  Bot,
  Swords,
  Database,
} from "lucide-react";
import { UserProfile, AppBanner, UserQuestionsStore } from "../../types";
import {
  fetchRegisteredUsers,
  getLocalUsersDirectory,
  fetchRegisteredUserCounts,
  subscribeToProfilesChanges,
} from "../../utils/userManagementStorage";
import { fetchAllBanners, getLocalBanners } from "../../utils/bannerStorage";
import { supabase } from "../../lib/supabase";
import { motion } from "motion/react";
import { springs, motionGate } from "../../lib/motion-tokens";
import { AdminAnimatedNumber } from "./AdminAnimatedNumber";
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
      | "analytics"
      | "activity"
      | "curriculum"
      | "questions"
      | "users"
      | "banners"
      | "news"
      | "messages"
      | "tests"
      | "health"
      | "ai-api"
      | "battle"
  ) => void;
  onSelectUser?: (user: UserProfile) => void;
  onOpenQARunner?: () => void;
  questionsStore?: UserQuestionsStore;
}

export const AdminDashboardSection: React.FC<AdminDashboardSectionProps> = ({
  onNavigateSection,
  onSelectUser,
}) => {
  const [users, setUsers] = React.useState<UserProfile[]>([]);
  const [banners, setBanners] = React.useState<AppBanner[]>([]);
  const [userTotalCount, setUserTotalCount] = React.useState<number>(0);
  const [databaseCounts, setDatabaseCounts] =
    React.useState<DatabaseInventoryCounts | null>(null);
  const [localSubjectCount, setLocalSubjectCount] = React.useState(0);
  const [localQuestionCount, setLocalQuestionCount] = React.useState(0);
  const [liveTestsCount, setLiveTestsCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [refreshTrigger, setRefreshTrigger] = React.useState(0);

  // Live-refresh dashboard data when profiles change elsewhere (new signup, premium, role).
  // Throttled inside subscribeToProfilesChanges so last-active pings don't storm refetches.
  React.useEffect(() => {
    return subscribeToProfilesChanges(() => setRefreshTrigger((prev) => prev + 1));
  }, []);
  const [lastUpdatedAt, setLastUpdatedAt] = React.useState<Date>(new Date());

  const [aiSummary, setAiSummary] = React.useState<AIUsageSummary>(() =>
    getAIUsageSummary("7days")
  );
  const [battleSummary, setBattleSummary] = React.useState<BattleAnalyticsSummary>(() =>
    getBattleAnalyticsSummary()
  );

  React.useEffect(() => {
    let mounted = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const [usersRes, fetchedBanners, fetchedUserCounts] = await Promise.all([
          fetchRegisteredUsers(undefined, 120),
          fetchAllBanners(),
          fetchRegisteredUserCounts(),
        ]);
        const fetchedUsers = Array.isArray(usersRes?.users) ? usersRes.users : [];

        let resolvedLiveTestsCount = 0;
        try {
          const { count, error } = await supabase
            .from("live_tests")
            .select("id", { count: "exact", head: true });
          if (!error) resolvedLiveTestsCount = count || 0;
        } catch (err) {
          console.warn("[AdminDashboard] Failed to fetch live_tests count", err);
        }

        if (mounted) {
          setUsers(fetchedUsers);
          setUserTotalCount(fetchedUserCounts.totalRegistered || 0);
          setBanners(fetchedBanners);
          setLiveTestsCount(resolvedLiveTestsCount);
          setLastUpdatedAt(new Date());
        }
      } catch (e) {
        console.error("Failed to load dashboard data", e);
        if (mounted) {
          setUsers(getLocalUsersDirectory());
          setUserTotalCount(0);
          setBanners(getLocalBanners());
          setLiveTestsCount(0);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadData();
    return () => {
      mounted = false;
    };
  }, [refreshTrigger]);

  React.useEffect(() => {
    let mounted = true;

    const refreshPulse = async () => {
      try {
        const [liveAiSummary, liveBattleSummary] = await Promise.all([
          fetchLiveAIUsageSummary("7days"),
          fetchLiveBattleAnalyticsSummary(),
        ]);
        if (!mounted) return;
        setAiSummary(liveAiSummary);
        setBattleSummary(liveBattleSummary);
      } catch (err) {
        console.warn("[AdminDashboard] Failed to refresh live pulse cards", err);
      }
    };

    refreshPulse();
    const timer = window.setInterval(refreshPulse, 15000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [refreshTrigger]);

  React.useEffect(() => {
    const unsubscribe = initGlobalBattleMonitor(() => {
      fetchLiveBattleAnalyticsSummary().then(setBattleSummary).catch(() => {});
    });
    return () => {
      unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem("disha_questions_store");
      if (!raw) {
        setLocalSubjectCount(0);
        setLocalQuestionCount(0);
        return;
      }
      const parsed = JSON.parse(raw) as UserQuestionsStore;
      const subjectCount = (parsed?.customSubjects || []).length;
      const questionCount = getTotalDisplayCount(parsed);
      setLocalSubjectCount(subjectCount);
      setLocalQuestionCount(questionCount);
    } catch {
      setLocalSubjectCount(0);
      setLocalQuestionCount(0);
    }
  }, [refreshTrigger]);

  const handleRefresh = () => setRefreshTrigger((prev) => prev + 1);

  const totalUsers = Math.max(userTotalCount, users.length);
  const activeBanners = banners.filter((b) => b.isActive).length;
  const totalQuestionsDisplay = Math.max(databaseCounts?.mcqs ?? 0, localQuestionCount);
  const totalSubjectsDisplay = Math.max(databaseCounts?.subjects ?? 0, localSubjectCount);

  const recentUsers = [...users]
    .sort(
      (a, b) =>
        new Date(b.lastLoginAt || b.createdAt || 0).getTime() -
        new Date(a.lastLoginAt || a.createdAt || 0).getTime()
    )
    .slice(0, 5);

  const lastUpdatedLabel = lastUpdatedAt.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const kpiCards = [
    {
      label: "Students",
      num: totalUsers,
      val: totalUsers.toLocaleString("en-IN"),
      icon: Users,
      tint: "text-[#7045D8] dark:text-[#A78BFA]",
      bg: "bg-[#7045D8]/10 dark:bg-[#7045D8]/18",
      action: () => onNavigateSection?.("users"),
    },
    {
      label: "Questions",
      num: totalQuestionsDisplay,
      val: totalQuestionsDisplay.toLocaleString("en-IN"),
      icon: Database,
      tint: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-500/10 dark:bg-emerald-500/15",
      action: () => onNavigateSection?.("curriculum"),
    },
    {
      label: "Live Tests",
      num: liveTestsCount,
      val: liveTestsCount.toLocaleString("en-IN"),
      icon: Swords,
      tint: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-500/10 dark:bg-amber-500/15",
      action: () => onNavigateSection?.("battle"),
    },
    {
      label: "Banners",
      num: activeBanners,
      val: activeBanners.toLocaleString("en-IN"),
      icon: ImageIcon,
      tint: "text-sky-600 dark:text-sky-400",
      bg: "bg-sky-500/10 dark:bg-sky-500/15",
      action: () => onNavigateSection?.("banners"),
    },
  ] as const;

  const quickLinks = [
    { label: "Syllabus", sec: "curriculum" as const },
    { label: "Students", sec: "users" as const },
    { label: "AI", sec: "ai-api" as const },
    { label: "Battles", sec: "battle" as const },
    { label: "Health", sec: "health" as const },
  ];

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Dashboard
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center h-9 px-3 rounded-xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {lastUpdatedLabel}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Refresh dashboard"
            title="Refresh"
            className="w-10 h-10 rounded-xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300 hover:text-[#7045D8] dark:hover:text-[#A78BFA] hover:border-[#7045D8]/30 transition-colors flex items-center justify-center cursor-pointer active:scale-95"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <AdminLiveUserPulseStrip
        onNavigateSection={(section) => {
          if (section === "students") {
            onNavigateSection?.("users");
            return;
          }
          onNavigateSection?.("health");
        }}
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.label}
              type="button"
              onClick={card.action}
              initial={motionGate.shouldAnimateRich() ? { opacity: 0, y: 12 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springs.gentle, delay: idx * 0.06 }}
              whileTap={{ scale: 0.98 }}
              className="group relative overflow-hidden text-left rounded-[20px] bg-white dark:bg-[#1B1536] border border-slate-200/90 dark:border-[#31275E] p-4 sm:p-5 hover:border-[#7045D8]/25 dark:hover:border-[#7045D8]/35 hover:shadow-[0_8px_24px_rgba(15,23,42,0.05)] dark:hover:shadow-[0_8px_24px_rgba(0,0,0,0.2)] transition-[border-color,background-color,box-shadow,transform] duration-200 cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className={`w-10 h-10 rounded-xl ${card.bg} ${card.tint} flex items-center justify-center shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-[#7045D8] dark:group-hover:text-[#A78BFA] transition-colors" />
              </div>
              <div className="mt-5">
                <p className="text-2xl sm:text-[28px] leading-none font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  <AdminAnimatedNumber value={card.num} />
                </p>
                <p className="mt-2 text-[13px] font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </p>
              </div>
            </motion.button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {quickLinks.map((item) => (
          <button
            key={item.sec}
            type="button"
            onClick={() => onNavigateSection?.(item.sec)}
            className="h-9 px-3 rounded-full bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] hover:border-slate-300 dark:hover:border-[#4A3E78] text-[12px] font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto hidden lg:inline text-[11px] text-slate-400 dark:text-slate-500 shrink-0 pl-2">
          {totalSubjectsDisplay.toLocaleString("en-IN")} subjects
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200/90 dark:border-[#31275E] overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-[#31275E] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent students</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection?.("users")}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-[12px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#7045D8] dark:hover:text-[#A78BFA] hover:bg-slate-50 dark:hover:bg-[#241D48] transition-colors cursor-pointer shrink-0"
              >
                View all
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-2 sm:p-3">
              {loading ? (
                <ContentLoader
                  message="Loading students"
                  minHeight="min-h-[140px]"
                  size="sm"
                />
              ) : recentUsers.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#241D48] text-slate-400 flex items-center justify-center mx-auto">
                    <Users className="w-5 h-5" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">No students yet</p>
                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">New registrations will appear here.</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {recentUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => onSelectUser?.(user)}
                      className="w-full text-left flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-[#241D48]/60 transition-colors cursor-pointer group"
                    >
                      <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-200 flex items-center justify-center font-semibold text-sm shrink-0 uppercase">
                        {user.name?.slice(0, 1) || "S"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {user.name || "Unknown student"}
                        </p>
                        <p className="text-[12px] text-slate-500 dark:text-slate-400 truncate">
                          {user.email || "No email"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`text-[11px] font-medium ${
                            user.role === "admin"
                              ? "text-[#7045D8] dark:text-[#A78BFA]"
                              : user.status === "blocked"
                                ? "text-rose-500"
                                : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {user.role === "admin" ? "Admin" : user.status === "blocked" ? "Blocked" : "Active"}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-slate-500 dark:group-hover:text-slate-300 transition-colors" />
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

        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200/90 dark:border-[#31275E] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 dark:bg-[#7045D8]/18 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">AI usage</h4>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2A234A] p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Queries</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white tabular-nums">{aiSummary.totalMessages.toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2A234A] p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Tokens</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white tabular-nums">{(aiSummary.totalTokens / 1000).toFixed(1)}k</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2A234A] p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Cost</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white tabular-nums">₹{aiSummary.totalCostInr}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateSection?.("ai-api")}
              className="mt-4 w-full h-10 rounded-xl bg-[#7045D8] hover:bg-[#5F38C7] text-white text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              Open AI Engine
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200/90 dark:border-[#31275E] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Swords className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Live battles</h4>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {battleSummary.liveNowPlayersCount} live
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2A234A] p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Rooms</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white tabular-nums">{battleSummary.liveNowRoomsCount}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2A234A] p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Today</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white tabular-nums">+{battleSummary.todayBattlesCount}</p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-100 dark:border-[#2A234A] p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Accuracy</p>
                <p className="mt-2 text-lg font-semibold text-slate-900 dark:text-white tabular-nums">{battleSummary.avgAccuracyPercent}%</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigateSection?.("battle")}
              className="mt-4 w-full h-10 rounded-xl border border-slate-200 dark:border-[#3A2F66] bg-slate-50 dark:bg-[#1E1840] hover:bg-slate-100 dark:hover:bg-[#241D48] text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              Open Battle Monitor
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <RecentActivityWidget refreshTrigger={refreshTrigger} />
        </div>
      </div>
    </div>
  );
};

export default AdminDashboardSection;
