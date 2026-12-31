import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  RefreshCw,
  Swords,
  Radio,
  Clock,
  Users,
  Copy,
  Edit2,
  Trash2,
  Trophy,
  Bell,
  Download,
  Play,
  Square,
  Coins,
  Search,
  Check,
  X,
  Share2,
  CopyPlus,
} from "lucide-react";
import {
  fetchScheduledBattles,
  updateScheduledBattleStatus,
  deleteScheduledBattle,
  cloneScheduledBattle,
  computeScheduledBattlePosition,
  fetchScheduledBattleAdminReport,
  distributeScheduledBattleRewards,
  type ScheduledBattle,
  type AdminBattleReportResult,
} from "../../../utils/scheduledBattleService";
import { getBattleShareInfo } from "../../../utils/realtimeBattleService";
import { sendBroadcastNotification } from "../../../utils/broadcastNotificationService";
import { triggerAdminToast } from "../../../utils/adminToast";
import { ConfirmDialog } from "../ConfirmDialog";
import { ScheduledBattleEditorModal } from "./ScheduledBattleEditorModal";

interface AdminScheduledBattlesPanelProps {
  adminEmail?: string;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

type StatusFilter = "all" | "live" | "scheduled" | "completed" | "cancelled";

function formatIst(iso?: string): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) + " IST";
  } catch {
    return iso;
  }
}

export const AdminScheduledBattlesPanel: React.FC<AdminScheduledBattlesPanelProps> = ({
  adminEmail,
  canCreate = true,
  canEdit = true,
  canDelete = true,
}) => {
  const [battles, setBattles] = useState<ScheduledBattle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [nowTick, setNowTick] = useState(() => Date.now());

  const [editorBattle, setEditorBattle] = useState<ScheduledBattle | null | undefined>(undefined);
  const [pendingDelete, setPendingDelete] = useState<ScheduledBattle | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [notifyingId, setNotifyingId] = useState<string | null>(null);
  const [rewardingId, setRewardingId] = useState<string | null>(null);

  const [reportBattle, setReportBattle] = useState<ScheduledBattle | null>(null);
  const [reportData, setReportData] = useState<AdminBattleReportResult | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchScheduledBattles();
      setBattles(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const hasActiveBattles = useMemo(
    () => battles.some((b) => b.status === "live" || b.status === "scheduled"),
    [battles]
  );

  useEffect(() => {
    if (!hasActiveBattles) return;
    let t: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (t !== null) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      t = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        setNowTick(Date.now());
      }, 1000);
    };
    const stop = () => {
      if (t !== null) {
        clearInterval(t);
        t = null;
      }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") stop();
      else {
        setNowTick(Date.now());
        start();
      }
    };
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [hasActiveBattles]);

  const stats = useMemo(() => {
    let live = 0;
    let scheduled = 0;
    let completed = 0;
    let participants = 0;
    for (const b of battles) {
      participants += Number(b.participantCount || 0);
      if (b.status === "live") live++;
      else if (b.status === "scheduled") scheduled++;
      else if (b.status === "completed") completed++;
    }
    return { live, scheduled, completed, participants };
  }, [battles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return battles.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.roomCode.toLowerCase().includes(q) ||
        (b.examTag || "").toLowerCase().includes(q)
      );
    });
  }, [battles, search, statusFilter]);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1500);
      triggerAdminToast("success", "Room code copied", `#${code}`);
    } catch {}
  };

  const shareWhatsApp = (b: ScheduledBattle) => {
    const info = getBattleShareInfo(b.roomCode, b.timePerQuestionSec);
    window.open(info.whatsappUrl, "_blank", "noopener,noreferrer");
  };

  const handleStatusChange = async (b: ScheduledBattle, status: ScheduledBattle["status"]) => {
    const res = await updateScheduledBattleStatus(b.id, status);
    if (!res.success) {
      triggerAdminToast("error", "Status update failed", res.error || "Unknown error");
      return;
    }
    triggerAdminToast(
      "success",
      status === "live" ? "Battle is now LIVE!" : status === "completed" ? "Battle ended" : "Status updated",
      b.title
    );
    load();
  };

  const handleClone = async (b: ScheduledBattle) => {
    const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const res = await cloneScheduledBattle(b, nextDay);
    if (!res.success) {
      triggerAdminToast("error", "Clone failed", res.error || "Unknown error");
      return;
    }
    triggerAdminToast("success", "Battle cloned", `New room #${res.battle?.roomCode || ""}`);
    load();
  };

  const handleNotifyAll = async (b: ScheduledBattle) => {
    setNotifyingId(b.id);
    try {
      const isLive = b.status === "live";
      const timeLabel = formatIst(b.scheduledAt);
      const titleText = isLive
        ? `LIVE NOW: ${b.title}`
        : `Mega Battle: ${b.title}`;
      const msgText = isLive
        ? `लाइव बैटल चल रहा है! अभी जुड़ें • Room #${b.roomCode}`
        : `${timeLabel} पर शुरू होगा! Unlimited Join • Room #${b.roomCode}`;

      const res = await sendBroadcastNotification({
        title: titleText,
        hindiTitle: titleText,
        message: msgText,
        hindiMessage: msgText,
        category: "test",
        priority: isLive ? "urgent" : "high",
        targetExam: b.examTag || "all",
        actionType: "open_tab",
        actionPayload: {
          tapAction: `live_battle:${b.roomCode}`,
          roomCode: b.roomCode,
          battleId: b.id,
        },
        sentBy: adminEmail || "Admin",
      });
      if (res.success) {
        triggerAdminToast("success", "Notification sent!", `All students notified for #${b.roomCode}`);
      } else {
        triggerAdminToast("error", "Notification failed", res.error || "Try again");
      }
    } finally {
      setNotifyingId(null);
    }
  };

  const handleDistributeRewards = async (b: ScheduledBattle) => {
    setRewardingId(b.id);
    try {
      const res = await distributeScheduledBattleRewards(b.id);
      if (!res.success) {
        triggerAdminToast("error", "Reward distribution failed", res.error || "Try again");
        return;
      }
      if (res.alreadyDistributed) {
        triggerAdminToast("info", "Already distributed", "Coins were already credited for this battle.");
      } else {
        triggerAdminToast(
          "success",
          "Coins Distributed!",
          `${res.creditedCount} students received ${res.totalCoins} coins total.`
        );
      }
      load();
    } finally {
      setRewardingId(null);
    }
  };

  const openReport = async (b: ScheduledBattle) => {
    setReportBattle(b);
    setReportData(null);
    setLoadingReport(true);
    try {
      const res = await fetchScheduledBattleAdminReport(b.id, 1000);
      setReportData(res);
    } finally {
      setLoadingReport(false);
    }
  };

  const exportCsv = () => {
    if (!reportBattle || !reportData?.participants?.length) return;
    const header = "Rank,Name,Type,Score,Correct,Wrong,Best Streak,Answered,Total Time (s),Late Join,Joined At Q#,Joined At\n";
    const rows = reportData.participants
      .map((p) =>
        [
          p.rank,
          `"${String(p.display_name || "Player").replace(/"/g, '""')}"`,
          p.is_guest ? "Guest" : "Logged-in",
          p.score,
          p.correct_count,
          p.wrong_count,
          p.best_streak,
          p.answered_count,
          (Number(p.total_time_ms || 0) / 1000).toFixed(1),
          p.is_late_join ? "Yes" : "No",
          p.joined_at_question_idx + 1,
          p.joined_at,
        ].join(",")
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `battle-${reportBattle.roomCode}-results.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await deleteScheduledBattle(pendingDelete.id);
      if (!res.success) {
        triggerAdminToast("error", "Delete failed", res.error || "Unknown error");
      } else {
        triggerAdminToast("delete", "Battle deleted", pendingDelete.title);
        load();
      }
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Live Now", value: stats.live, icon: Radio, accent: "text-[#B8422B] bg-[#FCEEEB]" },
          { label: "Scheduled", value: stats.scheduled, icon: Clock, accent: "text-[#9E6312] bg-[#FBF2E1]" },
          { label: "Completed", value: stats.completed, icon: Trophy, accent: "text-[#4A4A46] bg-[#F1EFEA]" },
          { label: "Total Joined", value: stats.participants.toLocaleString(), icon: Users, accent: "text-[#111110] bg-[#E8E5DF]" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-3.5 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.accent}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#7D7C76]">{card.label}</p>
                <p className="text-lg font-bold tabular-nums text-[#111110]">{card.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7D7C76] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title or code..."
              className="h-9 pl-9 pr-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-xs w-56"
            />
          </div>
          <div className="flex items-center gap-1 bg-white border-[0.75px] border-[#E8E5DF] rounded-xl p-1">
            {(["all", "live", "scheduled", "completed", "cancelled"] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer ${
                  statusFilter === st ? "bg-[#111110] text-white" : "text-[#7D7C76] hover:text-[#111110]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            aria-label="Refresh scheduled battles"
            className="h-9 w-9 rounded-xl bg-white border-[0.75px] border-[#E8E5DF] flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 text-[#4A4A46] ${loading ? "animate-spin" : ""}`} />
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setEditorBattle(null)}
              className="h-9 px-3.5 rounded-xl bg-[#111110] hover:bg-[#2A2A27] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Schedule Battle
            </button>
          )}
        </div>
      </div>

      {/* List */}
      {loading && battles.length === 0 ? (
        <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-10 text-center text-xs text-[#7D7C76]">
          Loading scheduled battles...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-10 text-center space-y-2">
          <Swords className="w-8 h-8 text-[#7D7C76] mx-auto" />
          <p className="text-sm font-bold text-[#111110]">No scheduled battles found</p>
          <p className="text-xs text-[#7D7C76]">
            Fixed IST समय पर Unlimited Live Battle schedule करने के लिए &quot;Schedule Battle&quot; दबाएं।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const pos = computeScheduledBattlePosition(b, nowTick);
            const hasRewards =
              (b.rewardCoinsTop1 || 0) > 0 ||
              (b.rewardCoinsTop3 || 0) > 0 ||
              (b.rewardCoinsParticipation || 0) > 0;
            return (
              <div
                key={b.id}
                className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          b.status === "live"
                            ? "bg-[#FCEEEB] text-[#B8422B]"
                            : b.status === "scheduled"
                              ? "bg-[#FBF2E1] text-[#9E6312]"
                              : "bg-[#F1EFEA] text-[#4A4A46]"
                        }`}
                      >
                        {b.status === "live" ? `LIVE • Q${pos.currentQuestionIndex + 1}/${b.questionCount}` : b.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyCode(b.roomCode)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1EFEA] text-[11px] font-mono font-bold text-[#111110] cursor-pointer"
                      >
                        #{b.roomCode}
                        {copiedCode === b.roomCode ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3 text-[#7D7C76]" />}
                      </button>
                      {b.examTag && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF9F7] border border-[#E8E5DF] text-[10px] font-semibold text-[#4A4A46]">
                          {b.examTag}
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-[#7D7C76]">
                        {b.maxParticipants ? `Max ${b.maxParticipants}` : "Unlimited ∞"}
                      </span>
                      <span className="text-[11px] font-semibold text-[#7D7C76] capitalize">
                        • {b.accessMode === "all" ? "Guest+Login" : b.accessMode === "vip" ? "VIP" : "Logged-in"}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-[#111110] truncate">{b.title}</h4>
                    <p className="text-xs text-[#7D7C76]">
                      {formatIst(b.scheduledAt)} • {b.questionCount} Qs • {b.timePerQuestionSec}s/Q (+{b.revealWindowSec || 4}s) •{" "}
                      <strong className="text-[#111110]">{b.participantCount || 0} joined</strong>
                      {b.allowLateJoin ? " • Late Join ON" : " • Late Join OFF"}
                    </p>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => shareWhatsApp(b)}
                      title="Share on WhatsApp"
                      className="h-8 px-2.5 rounded-lg border border-[#E8E5DF] text-[11px] font-semibold text-[#4A4A46] hover:bg-[#FAF9F7] flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Share
                    </button>
                    <button
                      type="button"
                      disabled={notifyingId === b.id}
                      onClick={() => handleNotifyAll(b)}
                      className="h-8 px-2.5 rounded-lg border border-[#E8E5DF] text-[11px] font-semibold text-[#111110] hover:bg-[#FAF9F7] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Bell className="w-3.5 h-3.5" /> {notifyingId === b.id ? "Sending..." : "Notify"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openReport(b)}
                      className="h-8 px-2.5 rounded-lg border border-[#E8E5DF] text-[11px] font-semibold text-[#111110] hover:bg-[#FAF9F7] flex items-center gap-1 cursor-pointer"
                    >
                      <Trophy className="w-3.5 h-3.5" /> Results
                    </button>

                    {canEdit && b.status === "scheduled" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(b, "live")}
                        className="h-8 px-2.5 rounded-lg bg-[#111110] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Start Now
                      </button>
                    )}
                    {canEdit && b.status === "live" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(b, "completed")}
                        className="h-8 px-2.5 rounded-lg bg-[#B8422B] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Square className="w-3 h-3" /> End
                      </button>
                    )}
                    {canEdit && b.status === "completed" && hasRewards && !b.rewardsDistributedAt && (
                      <button
                        type="button"
                        disabled={rewardingId === b.id}
                        onClick={() => handleDistributeRewards(b)}
                        className="h-8 px-2.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Coins className="w-3 h-3" /> {rewardingId === b.id ? "Crediting..." : "Send Coins"}
                      </button>
                    )}
                    {canEdit && b.status === "scheduled" && (
                      <button
                        type="button"
                        onClick={() => setEditorBattle(b)}
                        title="Edit"
                        className="h-8 w-8 rounded-lg border border-[#E8E5DF] flex items-center justify-center cursor-pointer hover:bg-[#FAF9F7]"
                      >
                        <Edit2 className="w-3.5 h-3.5 text-[#4A4A46]" />
                      </button>
                    )}
                    {canCreate && (
                      <button
                        type="button"
                        onClick={() => handleClone(b)}
                        title="Clone for tomorrow"
                        className="h-8 w-8 rounded-lg border border-[#E8E5DF] flex items-center justify-center cursor-pointer hover:bg-[#FAF9F7]"
                      >
                        <CopyPlus className="w-3.5 h-3.5 text-[#4A4A46]" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setPendingDelete(b)}
                        title="Delete"
                        className="h-8 w-8 rounded-lg border border-[#E8E5DF] flex items-center justify-center cursor-pointer hover:bg-[#FCEEEB]"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#B8422B]" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Editor Modal */}
      {editorBattle !== undefined && (
        <ScheduledBattleEditorModal
          key={editorBattle?.id || "new"}
          isOpen
          initial={editorBattle}
          adminEmail={adminEmail}
          onClose={() => setEditorBattle(undefined)}
          onSaved={() => load()}
        />
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete Scheduled Battle?"
        message={`"${pendingDelete?.title || ""}" और इसके सभी participant leaderboard records delete हो जाएंगे।`}
        confirmText="Delete"
        isDeleting={deleting}
        tone="danger"
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />

      {/* Leaderboard Report Modal */}
      {reportBattle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
          onClick={() => setReportBattle(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] bg-white border border-[#E8E5DF] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#111110]"
          >
            <div className="px-5 py-4 border-b border-[#E8E5DF] flex items-center justify-between">
              <div className="min-w-0">
                <h3 className="text-base font-bold truncate">{reportBattle.title} — Results</h3>
                <p className="text-xs text-[#7D7C76]">
                  Room #{reportBattle.roomCode} • {reportData?.summary?.total_participants ?? 0} total ({reportData?.summary?.late_join_count ?? 0} late join, {reportData?.summary?.guest_count ?? 0} guests)
                </p>
              </div>
              <div className="flex items-center gap-2">
                {Boolean(reportData?.participants?.length) && (
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="h-9 px-3 rounded-xl bg-[#111110] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReportBattle(null)}
                  className="w-9 h-9 rounded-xl hover:bg-[#F1EFEA] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {loadingReport ? (
                <p className="text-center py-10 text-xs text-[#7D7C76]">Loading leaderboard report...</p>
              ) : !reportData?.success ? (
                <p className="text-center py-10 text-xs text-[#B8422B]">{reportData?.error || "Could not load report."}</p>
              ) : !reportData.participants?.length ? (
                <p className="text-center py-10 text-xs text-[#7D7C76]">No participants joined yet.</p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E8E5DF] text-[#7D7C76]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Student</th>
                      <th className="py-2 pr-2">Type</th>
                      <th className="py-2 pr-2 text-right">Score</th>
                      <th className="py-2 pr-2 text-right">C / W</th>
                      <th className="py-2 pr-2 text-right">Time</th>
                      <th className="py-2 text-right">Join</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.participants.map((p) => (
                      <tr key={p.participant_id} className="border-b border-[#F1EFEA]">
                        <td className="py-2 pr-2 font-bold tabular-nums">{p.rank}</td>
                        <td className="py-2 pr-2 font-semibold truncate max-w-[180px]">{p.display_name}</td>
                        <td className="py-2 pr-2">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${p.is_guest ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                            {p.is_guest ? "Guest" : "Account"}
                          </span>
                        </td>
                        <td className="py-2 pr-2 text-right font-bold tabular-nums">{p.score}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{p.correct_count}/{p.wrong_count}</td>
                        <td className="py-2 pr-2 text-right tabular-nums">{(Number(p.total_time_ms || 0) / 1000).toFixed(1)}s</td>
                        <td className="py-2 text-right">
                          {p.is_late_join ? `Late (Q${p.joined_at_question_idx + 1})` : "On time"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
