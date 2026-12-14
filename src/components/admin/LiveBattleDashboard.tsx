import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Swords,
  Users,
  Trophy,
  Flame,
  Clock,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Download,
  Calendar,
  Layers,
  Sparkles,
  Award,
  Zap,
  TrendingUp,
  UserCheck,
  Activity,
  Trash2,
  ArrowUpRight,
  ChevronRight,
  ShieldAlert,
  Crown,
} from "lucide-react";
import {
  LiveBattleRoomRecord,
  BattleAnalyticsSummary,
  getBattleAnalyticsSummary,
  fetchLiveBattleAnalyticsSummary,
  initGlobalBattleMonitor,
  clearBattleHistory,
  trackBattleRoomCreated,
  trackBattleRoomStarted,
  trackBattleRoomEnded,
} from "../../utils/battleTracker";
import { BattleAvatar } from "../battle/BattleAvatar";
import {
  ScheduledBattle,
  fetchScheduledBattles,
  createScheduledBattle,
  updateScheduledBattleStatus,
  deleteScheduledBattle,
  computeScheduledBattlePosition,
  subscribeToScheduledBattles,
} from "../../utils/scheduledBattleService";
import type { BattleCategory } from "../battle/types";
import { triggerAdminToast } from "../../utils/adminToast";

interface LiveBattleDashboardProps {
  onNavigateToBattle?: () => void;
}

export const LiveBattleDashboard: React.FC<LiveBattleDashboardProps> = () => {
  const [summary, setSummary] = useState<BattleAnalyticsSummary>(() =>
    getBattleAnalyticsSummary()
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefreshIntervalSec, setAutoRefreshIntervalSec] = useState<number>(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "completed" | "in_progress" | "lobby">("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"live" | "schedule" | "history" | "analytics">("live");
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());

  // Scheduled Battles Admin State
  const [scheduledBattles, setScheduledBattles] = useState<ScheduledBattle[]>([]);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [schedTitle, setSchedTitle] = useState("");
  const [schedCategory, setSchedCategory] = useState<BattleCategory>("all");
  const [schedQCount, setSchedQCount] = useState(30);
  const [schedTimePerQ, setSchedTimePerQ] = useState(10);
  const [schedDateTime, setSchedDateTime] = useState(() => {
    const d = new Date(Date.now() + 10 * 60_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [schedAllowLateJoin, setSchedAllowLateJoin] = useState(true);
  const [schedBusy, setSchedBusy] = useState(false);

  const loadScheduled = useCallback(async () => {
    const list = await fetchScheduledBattles();
    setScheduledBattles(list);
  }, []);

  useEffect(() => {
    loadScheduled();
    const unsub = subscribeToScheduledBattles(loadScheduled);
    const tick = setInterval(() => setNowTick(Date.now()), 1000);
    return () => {
      unsub();
      clearInterval(tick);
    };
  }, [loadScheduled]);

  const handleScheduleBattle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim()) {
      triggerAdminToast("Please enter a battle title.", "error");
      return;
    }
    setSchedBusy(true);
    const res = await createScheduledBattle({
      title: schedTitle,
      category: schedCategory,
      questionCount: schedQCount,
      timePerQuestionSec: schedTimePerQ,
      scheduledAt: new Date(schedDateTime).toISOString(),
      allowLateJoin: schedAllowLateJoin,
    });
    setSchedBusy(false);
    if (res.success) {
      setSchedTitle("");
      await loadScheduled();
      triggerAdminToast(`Scheduled battle #${res.battle?.roomCode} created!`, "success");
    } else {
      triggerAdminToast(res.error || "Failed to schedule battle", "error");
    }
  };

  // Function to refresh metrics from Supabase Cloud
  const refreshData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const data = await fetchLiveBattleAnalyticsSummary();
      setSummary(data);
      setLastRefreshedAt(new Date());
    } catch {
      setSummary(getBattleAnalyticsSummary());
    } finally {
      setTimeout(() => setIsRefreshing(false), 300);
    }
  }, []);

  // Fetch initial cloud data on mount
  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Connect to global Realtime battle monitor
  useEffect(() => {
    const unsubscribe = initGlobalBattleMonitor(() => {
      refreshData();
    });
    return () => {
      unsubscribe();
    };
  }, [refreshData]);

  // Periodic Auto-refresh
  useEffect(() => {
    if (autoRefreshIntervalSec <= 0) return;
    const interval = setInterval(() => {
      refreshData();
    }, autoRefreshIntervalSec * 1000);
    return () => clearInterval(interval);
  }, [autoRefreshIntervalSec, refreshData]);

  const handleCopyCode = (code: string) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  // Filtered recent battles for history view
  const filteredBattles = useMemo(() => {
    let list = summary.recentBattles;
    if (statusFilter !== "all") {
      list = list.filter((b) => b.status === statusFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (b) =>
          b.roomCode.toLowerCase().includes(q) ||
          b.hostName.toLowerCase().includes(q) ||
          (b.winnerName && b.winnerName.toLowerCase().includes(q)) ||
          b.category.toLowerCase().includes(q)
      );
    }
    return list;
  }, [summary.recentBattles, statusFilter, searchQuery]);

  // Export Battle Data as CSV
  const handleExportCSV = () => {
    try {
      const headers = [
        "Room Code",
        "Host Name",
        "Status",
        "Category",
        "Questions",
        "Time Per Question (s)",
        "Total Players",
        "Winner Name",
        "Winner Score",
        "Winner Accuracy (%)",
        "Created At",
        "Ended At",
      ];

      const rows = summary.recentBattles.map((b) => [
        `"${b.roomCode}"`,
        `"${b.hostName || ""}"`,
        `"${b.status}"`,
        `"${b.category}"`,
        b.questionCount,
        b.timePerQuestionSec,
        b.totalPlayerCount,
        `"${b.winnerName || "N/A"}"`,
        b.winnerScore || 0,
        b.winnerAccuracy || 0,
        `"${b.createdAt}"`,
        `"${b.endedAt || ""}"`,
      ]);

      const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `disha2020_live_battles_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert("Failed to export battle report.");
    }
  };

  return (
    <div className="space-y-6 select-none">
      {/* 1. Header Banner & Live Monitoring Status */}
      <div className="bg-gradient-to-r from-amber-950 via-disha-purple to-rose-950 rounded-3xl p-5 sm:p-7 text-white shadow-xl relative overflow-hidden border border-amber-500/20">
        <div className="absolute right-0 top-0 w-80 h-80 bg-amber-400/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-black uppercase tracking-wider shadow-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping inline-block" />
              <span>Realtime Live Monitor Active</span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight flex items-center gap-2.5">
              <Swords className="w-7 h-7 text-amber-400" />
              <span>Live Quiz Battle Telemetry</span>
            </h1>

            <p className="text-xs sm:text-sm text-amber-100/90 max-w-2xl font-medium leading-relaxed">
              Comprehensive analytics for live active players, battle rooms, total matches played, and student real-time scorecards.
            </p>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Auto refresh dropdown */}
            <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-[20px] border border-white/15 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline text-white/80">Auto:</span>
              <select
                value={autoRefreshIntervalSec}
                onChange={(e) => setAutoRefreshIntervalSec(Number(e.target.value))}
                className="bg-transparent text-white font-extrabold focus:outline-none cursor-pointer"
              >
                <option value={5} className="text-slate-900">5s Fast</option>
                <option value={10} className="text-slate-900">10s Normal</option>
                <option value={30} className="text-slate-900">30s Slow</option>
                <option value={0} className="text-slate-900">Off</option>
              </select>
            </div>

            {/* Manual Refresh Button */}
            <button
              onClick={refreshData}
              disabled={isRefreshing}
              className="px-3.5 py-2 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 transition-ui text-xs font-bold flex items-center gap-1.5 border border-white/20 shadow-xs cursor-pointer"
              title="Refresh telemetry"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-amber-300" : ""}`} />
              <span>Refresh</span>
            </button>

            {/* Export CSV */}
            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition-ui shadow-md active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV Export</span>
            </button>
          </div>
        </div>

        {/* Footer timestamp */}
        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] text-amber-200/80">
          <span>Last Synced: {lastRefreshedAt.toLocaleTimeString()}</span>
          <span>Room Timeout: 60s Heartbeat Check</span>
        </div>
      </div>

      {/* 2. Top Metric Cards (Core KPIs) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* KPI 1: Live Now Players */}
        <div className="bg-white dark:bg-ink-800 rounded-3xl p-4 sm:p-5 border-2 border-emerald-500/40 dark:border-emerald-500/30 shadow-sm relative overflow-hidden">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Active Players Now
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-emerald-600 dark:text-emerald-400">
                  {summary.liveNowPlayersCount}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Now
                </span>
              </div>
            </div>
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-medium">
            Currently participating in active battle rooms
          </p>
        </div>

        {/* KPI 2: Live Active Rooms */}
        <div className="bg-white dark:bg-ink-800 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-ink-600 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Active Live Rooms
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-rose-600 dark:text-rose-400">
                  {summary.liveNowRoomsCount}
                </span>
                <span className="text-xs font-bold text-slate-400">
                  Rooms
                </span>
              </div>
            </div>
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-medium">
            Contests currently in lobby or in-progress
          </p>
        </div>

        {/* KPI 3: Total Battles Played */}
        <div className="bg-white dark:bg-ink-800 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-ink-600 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Total Battles Played
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-amber-600 dark:text-amber-400">
                  {summary.totalBattlesPlayed}
                </span>
                <span className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md">
                  +{summary.todayBattlesCount} today
                </span>
              </div>
            </div>
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-medium">
            Total successfully completed battles
          </p>
        </div>

        {/* KPI 4: Total Battle Participants */}
        <div className="bg-white dark:bg-ink-800 rounded-3xl p-4 sm:p-5 border border-slate-200 dark:border-ink-600 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Total Student Participants
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-disha-purple dark:text-disha-purple-light">
                  {summary.totalParticipantsCount}
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  ({summary.avgPlayersPerBattle} / match)
                </span>
              </div>
            </div>
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 font-medium">
            Average Winner Accuracy: {summary.avgAccuracyPercent}%
          </p>
        </div>
      </div>

      {/* 3. Sub-Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-ink-600 pb-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveSubTab("live")}
            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-ui cursor-pointer ${
              activeSubTab === "live"
                ? "bg-disha-purple text-white shadow-md shadow-amber-950/20"
                : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Live Active Battles ({summary.activeLiveRooms.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab("schedule")}
            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-ui cursor-pointer ${
              activeSubTab === "schedule"
                ? "bg-disha-purple text-white shadow-md shadow-amber-950/20"
                : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Schedule Battle ({scheduledBattles.filter((b) => b.status === "scheduled" || b.status === "live").length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab("history")}
            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-ui cursor-pointer ${
              activeSubTab === "history"
                ? "bg-disha-purple text-white shadow-md shadow-amber-950/20"
                : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Match History ({summary.recentBattles.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab("analytics")}
            className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold transition-ui cursor-pointer ${
              activeSubTab === "analytics"
                ? "bg-disha-purple text-white shadow-md shadow-amber-950/20"
                : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Patterns & Analytics</span>
          </button>
        </div>
      </div>

      {/* 4b. SCHEDULE BATTLE TAB */}
      {activeSubTab === "schedule" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleScheduleBattle}
            className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-sm space-y-3.5"
          >
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-disha-purple dark:text-amber-400" />
              <span>Schedule Auto-Start Live Battle</span>
            </h3>

            <input
              type="text"
              value={schedTitle}
              onChange={(e) => setSchedTitle(e.target.value)}
              placeholder="Battle Title (e.g. RPSC RAS Mega Live Battle)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-800 text-xs font-bold text-slate-900 dark:text-white"
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <select
                value={schedCategory}
                onChange={(e) => setSchedCategory(e.target.value as BattleCategory)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-800 text-xs font-bold"
              >
                <option value="all">All Subjects</option>
                <option value="history">History</option>
                <option value="geography">Geography</option>
                <option value="culture">Art &amp; Culture</option>
                <option value="polity">Polity</option>
                <option value="economy">Economy</option>
              </select>

              <select
                value={schedQCount}
                onChange={(e) => setSchedQCount(Number(e.target.value))}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-800 text-xs font-bold"
              >
                <option value={10}>10 Questions</option>
                <option value={20}>20 Questions</option>
                <option value={30}>30 Questions</option>
                <option value={50}>50 Questions</option>
              </select>

              <select
                value={schedTimePerQ}
                onChange={(e) => setSchedTimePerQ(Number(e.target.value))}
                className="col-span-2 sm:col-span-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-800 text-xs font-bold"
              >
                <option value={10}>10s / Q</option>
                <option value={15}>15s / Q</option>
                <option value={20}>20s / Q</option>
                <option value={30}>30s / Q</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
              <input
                type="datetime-local"
                value={schedDateTime}
                onChange={(e) => setSchedDateTime(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-800 text-xs font-bold"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedAllowLateJoin}
                  onChange={(e) => setSchedAllowLateJoin(e.target.checked)}
                  className="rounded"
                />
                <span>Allow Late Join (Mid-Battle)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={schedBusy}
              className="w-full py-2.5 rounded-xl bg-disha-purple hover:bg-[#B91C1C] text-white text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {schedBusy ? "Scheduling..." : "Schedule Battle (Auto-Starts at Time)"}
            </button>
          </form>

          <div className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Scheduled &amp; Live Battles ({scheduledBattles.length})
              </h3>
              <button
                type="button"
                onClick={loadScheduled}
                className="text-xs font-bold text-disha-purple dark:text-amber-400 cursor-pointer"
              >
                Refresh
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {scheduledBattles.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No scheduled battles yet.</p>
              ) : (
                scheduledBattles.map((sb) => {
                  const pos = computeScheduledBattlePosition(sb, nowTick);
                  return (
                    <div
                      key={sb.id}
                      className="p-3 rounded-[20px] bg-slate-50 dark:bg-ink-800/70 border border-slate-200 dark:border-ink-600 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate">{sb.title}</p>
                          <p className="text-[10px] text-slate-500">
                            #{sb.roomCode} • {sb.questionCount} Qs • {sb.timePerQuestionSec}s/Q •{" "}
                            {new Date(sb.scheduledAt).toLocaleString()}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                            pos.phase === "live"
                              ? "bg-emerald-500/15 text-emerald-600"
                              : pos.phase === "upcoming"
                                ? "bg-amber-500/15 text-amber-600"
                                : "bg-slate-200 dark:bg-ink-700 text-slate-500"
                          }`}
                        >
                          {pos.phase === "live"
                            ? `LIVE Q${pos.currentQuestionIndex + 1}`
                            : pos.phase === "upcoming"
                              ? `In ${Math.floor(pos.startsInSec / 60)}m ${pos.startsInSec % 60}s`
                              : "Ended"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(sb.roomCode)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 text-[10px] font-bold cursor-pointer"
                        >
                          {copiedCode === sb.roomCode ? "Copied!" : "Copy Code"}
                        </button>
                        {pos.phase === "upcoming" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await updateScheduledBattleStatus(sb.id, "live");
                              if (!res.success) {
                                triggerAdminToast(res.error || "Failed to start battle", "error");
                              } else {
                                triggerAdminToast(`Battle #${sb.roomCode} started live!`, "success");
                              }
                              loadScheduled();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Start Now
                          </button>
                        )}
                        {pos.phase === "live" && (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await updateScheduledBattleStatus(sb.id, "completed");
                              if (!res.success) {
                                triggerAdminToast(res.error || "Failed to end battle", "error");
                              } else {
                                triggerAdminToast(`Battle #${sb.roomCode} marked ended.`, "info");
                              }
                              loadScheduled();
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            End
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await deleteScheduledBattle(sb.id);
                            if (!res.success) {
                              triggerAdminToast(res.error || "Failed to delete battle", "error");
                            } else {
                              triggerAdminToast(`Scheduled battle #${sb.roomCode} deleted.`, "info");
                            }
                            loadScheduled();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-600 text-[10px] font-bold cursor-pointer ml-auto"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. Sub-Tab 1: Currently Active Live Battles */}
      {activeSubTab === "live" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>Currently Active Rooms</span>
              <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                {summary.activeLiveRooms.length} Active
              </span>
            </h2>

            <span className="text-xs text-slate-500 font-medium">
              {autoRefreshIntervalSec > 0 ? `Auto-refreshes every ${autoRefreshIntervalSec}s` : "Auto-refresh paused"}
            </span>
          </div>

          {summary.activeLiveRooms.length === 0 ? (
            <div className="bg-white dark:bg-ink-800 rounded-3xl p-8 sm:p-12 text-center border border-dashed border-slate-300 dark:border-ink-600 space-y-3">
              <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-950/40 text-disha-purple dark:text-amber-300 mx-auto flex items-center justify-center">
                <Swords className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
                No live battles currently active
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                As soon as students start a 1v1 or multiplayer live battle, the room and player status will appear here immediately.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {summary.activeLiveRooms.map((room) => {
                const isLobby = room.status === "lobby";
                const isCopied = copiedCode === room.roomCode;

                return (
                  <div
                    key={room.id}
                    className="bg-white dark:bg-ink-800 rounded-3xl p-5 border-2 border-emerald-400/50 dark:border-emerald-500/40 shadow-sm relative overflow-hidden flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      {/* Room Header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleCopyCode(room.roomCode)}
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-disha-purple dark:text-amber-300 text-xs font-black border border-amber-300/50 hover:bg-amber-200 transition-colors"
                            title="Click to copy room code"
                          >
                            <span>{room.roomCode}</span>
                            {isCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-slate-500" />}
                          </button>
                          <span className="text-[10px] font-bold text-slate-500 capitalize">
                            {room.category}
                          </span>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isLobby
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          {isLobby ? "Lobby" : "In Battle"}
                        </span>
                      </div>

                      {/* Host & Config */}
                      <div className="flex items-center gap-3 p-2.5 rounded-[20px] bg-slate-50 dark:bg-ink-700/50 border border-slate-200 dark:border-ink-600">
                        <BattleAvatar avatar={room.hostAvatar} name={room.hostName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {room.hostName} (Host)
                          </p>
                          <p className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5 font-medium">
                            <span>{room.questionCount} Questions</span>
                            <span>•</span>
                            <span>{room.timePerQuestionSec}s per question</span>
                          </p>
                        </div>
                      </div>

                      {/* Players Strip */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                          <span>Active Players ({room.players?.length || room.activePlayerCount})</span>
                          <span className="text-emerald-600 font-extrabold">Online</span>
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                          {room.players?.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-xl bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 text-xs shrink-0"
                            >
                              <BattleAvatar avatar={p.avatar} name={p.name} size="sm" />
                              <span className="max-w-[60px] truncate text-[11px] font-semibold">
                                {p.name}
                              </span>
                              {p.isBot && (
                                <span className="text-[9px] font-extrabold text-disha-purple bg-[#EDE9FE] px-1 rounded">
                                  AI
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-ink-600 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Started: {new Date(room.createdAt).toLocaleTimeString()}</span>
                      <span className="text-emerald-600 font-bold inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />Live Telemetry</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. Sub-Tab 2: Battles History */}
      {activeSubTab === "history" && (
        <div className="space-y-4">
          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-ink-800 p-3.5 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search room code, host, or winner..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-ink-700 border-none focus:outline-none focus:ring-2 focus:ring-disha-purple dark:focus:ring-amber-400 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
              <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Filter:</span>
              <button
                onClick={() => setStatusFilter("all")}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                  statusFilter === "all" ? "bg-disha-purple text-white" : "bg-slate-100 dark:bg-ink-700 text-slate-600"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setStatusFilter("completed")}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                  statusFilter === "completed" ? "bg-disha-purple text-white" : "bg-slate-100 dark:bg-ink-700 text-slate-600"
                }`}
              >
                Completed
              </button>
              <button
                onClick={() => setStatusFilter("in_progress")}
                className={`px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                  statusFilter === "in_progress" ? "bg-disha-purple text-white" : "bg-slate-100 dark:bg-ink-700 text-slate-600"
                }`}
              >
                In Progress
              </button>
            </div>
          </div>

          {/* History Records Table / Cards */}
          <div className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-ink-800/60 border-b border-slate-200 dark:border-ink-600 text-slate-500 font-extrabold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Room Code</th>
                    <th className="py-3 px-4">Host</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Config</th>
                    <th className="py-3 px-4">Players</th>
                    <th className="py-3 px-4">Winner</th>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-ink-600/80">
                  {filteredBattles.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-xs font-bold text-slate-400">
                        No battle records found.
                      </td>
                    </tr>
                  ) : (
                    filteredBattles.map((battle) => {
                      const isCompleted = battle.status === "completed";
                      return (
                        <tr key={battle.id} className="hover:bg-slate-50/80 dark:hover:bg-ink-700/40 transition">
                          <td className="py-3 px-4 font-mono font-bold text-disha-purple dark:text-amber-400">
                            {battle.roomCode}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <BattleAvatar avatar={battle.hostAvatar} name={battle.hostName} size="sm" />
                              <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[100px]">
                                {battle.hostName}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 capitalize font-medium text-slate-600 dark:text-slate-300">
                            {battle.category}
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-500">
                            {battle.questionCount}Q • {battle.timePerQuestionSec}s
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-700 dark:text-slate-200">
                            {battle.totalPlayerCount} Players
                          </td>
                          <td className="py-3 px-4">
                            {battle.winnerName ? (
                              <div className="flex items-center gap-1.5">
                                <Crown size={14} className="text-amber-500 shrink-0" aria-hidden="true" />
                                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                  {battle.winnerName}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  ({battle.winnerScore} pts)
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {new Date(battle.createdAt).toLocaleDateString("en-US", {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                isCompleted
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : battle.status === "in_progress"
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {battle.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. Sub-Tab 3: Analytics & Patterns */}
      {activeSubTab === "analytics" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Question Count Preference */}
          <div className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-xs">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Question Count Preference</span>
              <Layers className="w-4 h-4 text-amber-500" />
            </h3>
            <div className="space-y-2.5">
              {Object.entries(summary.questionCountBreakdown).map(([key, count]) => {
                const pct = Math.round((count / Math.max(1, summary.recentBattles.length)) * 100);
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700 dark:text-slate-200">{key}</span>
                      <span className="text-slate-500">{count} matches ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-ink-700 h-2 rounded-full overflow-hidden">
                      <div className="bg-amber-500 h-full rounded-full transition-ui" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Time Per Question Preference */}
          <div className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-xs">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Speed Timer Preference</span>
              <Zap className="w-4 h-4 text-rose-500" />
            </h3>
            <div className="space-y-2.5">
              {Object.entries(summary.timeLimitBreakdown).map(([key, count]) => {
                const pct = Math.round((count / Math.max(1, summary.recentBattles.length)) * 100);
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700 dark:text-slate-200">{key} per question</span>
                      <span className="text-slate-500">{count} matches ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-ink-700 h-2 rounded-full overflow-hidden">
                      <div className="bg-rose-500 h-full rounded-full transition-ui" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Category Popularity */}
          <div className="bg-white dark:bg-ink-800 rounded-3xl p-5 border border-slate-200 dark:border-ink-600 shadow-xs">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center justify-between">
              <span>Popular GK Categories</span>
              <Trophy className="w-4 h-4 text-emerald-500" />
            </h3>
            <div className="space-y-2.5">
              {Object.entries(summary.popularCategories).map(([key, count]) => {
                const pct = Math.round((count / Math.max(1, summary.recentBattles.length)) * 100);
                return (
                  <div key={key} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold capitalize">
                      <span className="text-slate-700 dark:text-slate-200">{key}</span>
                      <span className="text-slate-500">{count} ({pct}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-ink-700 h-2 rounded-full overflow-hidden">
                      <div className="bg-emerald-500 h-full rounded-full transition-ui" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LiveBattleDashboard;
