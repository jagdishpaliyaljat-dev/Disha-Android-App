import * as React from "react";
import {
  X,
  User,
  MapPin,
  Smartphone,
  Globe,
  BookOpen,
  Clock,
  CheckCircle2,
  Activity,
  Award,
  Bell,
  Send,
  RefreshCw,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { ListRowSkeleton } from "./AdminSkeletonLoaders";
import { addNotification } from "../../utils/notificationsStorage";
import { loadUserProfile } from "../../utils/userProfileStorage";
import { DirectPushStatusChip } from "./DirectPushStatusChip";

export interface SelectedActivityUser {
  user_id: string;
  user_email: string;
  user_name: string;
  district: string | null;
  platform: string;
  total_attempts: number;
  avg_score: number | null;
  last_active: string | null;
  total_sessions: number;
}

interface QuizAttemptItem {
  id: string;
  topic_name: string | null;
  subject: string | null;
  total_q: number;
  correct_q: number;
  wrong_q: number;
  score_pct: number;
  duration_sec: number;
  platform: string;
  created_at: string;
}

interface ActivityEventItem {
  id: string;
  event_name: string;
  properties: Record<string, any>;
  platform: string;
  created_at: string;
}

interface SubjectStatItem {
  subject: string;
  attempts: number;
  avg_score: number;
}

interface DirectNotificationItem {
  id: string;
  title: string;
  message: string;
  type: "info" | "reminder" | "reward" | "warning";
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  push_status?: string | null;
  push_attempted_at?: string | null;
}

interface AdminUserDetailDrawerProps {
  user: SelectedActivityUser | null;
  onClose: () => void;
  initialHistory?: any[];
}

export const AdminUserDetailDrawer: React.FC<AdminUserDetailDrawerProps> = ({
  user,
  onClose,
  initialHistory = [],
}) => {
  const [loading, setLoading] = React.useState(false);
  const [attempts, setAttempts] = React.useState<QuizAttemptItem[]>([]);
  const [events, setEvents] = React.useState<ActivityEventItem[]>([]);
  const [subjects, setSubjects] = React.useState<SubjectStatItem[]>([]);
  const [notifications, setNotifications] = React.useState<DirectNotificationItem[]>([]);
  const [activeTab, setActiveTab] = React.useState<"attempts" | "timeline" | "notifications">("attempts");
  const [notifTitle, setNotifTitle] = React.useState("");
  const [notifMessage, setNotifMessage] = React.useState("");
  const [notifType, setNotifType] = React.useState<"info" | "reminder" | "reward" | "warning">("info");
  const [sendingNotif, setSendingNotif] = React.useState(false);
  const [notifFeedback, setNotifFeedback] = React.useState<string | null>(null);

  // Pre-map initial history if provided
  React.useEffect(() => {
    if (Array.isArray(initialHistory) && initialHistory.length > 0) {
      const preMapped: QuizAttemptItem[] = initialHistory.map((h, idx) => ({
        id: h.id || `initial-attempt-${idx}`,
        topic_name: h.title || "Practice Session",
        subject: h.subject || "General",
        total_q: h.totalQuestions || 1,
        correct_q: h.correct || 0,
        wrong_q: h.wrong ?? Math.max(0, (h.totalQuestions || 1) - (h.correct || 0)),
        score_pct: h.accuracy ?? (h.totalQuestions > 0 ? Math.round(((h.correct || 0) / h.totalQuestions) * 100) : 0),
        duration_sec: h.timeSpentSeconds || 0,
        platform: "web",
        created_at: h.date || new Date().toISOString(),
      }));
      setAttempts(preMapped);
    }
  }, [initialHistory]);

  React.useEffect(() => {
    if (!user || !isSupabaseConfigured()) return;

    let cancelled = false;
    setLoading(true);
    setActiveTab("attempts");
    setNotifFeedback(null);

    const loadActivity = async () => {
      try {
        const { data, error } = await supabase.rpc("get_user_detail_activity", {
          p_user_id: user.user_id,
        });

        if (cancelled) return;

        if (!error && data && ((data as any).attempts?.length > 0 || (data as any).events?.length > 0)) {
          setAttempts((data as any).attempts || []);
          setEvents((data as any).events || []);
          setSubjects((data as any).subjects || []);
          setLoading(false);
          return;
        }

        // Direct fallback to attempts table if RPC returned empty or failed
        const { data: directAttempts } = await supabase
          .from("attempts")
          .select("id, topic_id, subject_id, score, total_questions, time_spent_seconds, created_at")
          .eq("user_id", user.user_id)
          .order("created_at", { ascending: false })
          .limit(50);

        if (cancelled) return;

        if (Array.isArray(directAttempts) && directAttempts.length > 0) {
          const mapped: QuizAttemptItem[] = directAttempts.map((row: any) => {
            const tq = Math.max(1, row.total_questions || 1);
            const sc = Math.max(0, row.score || 0);
            const pct = Math.min(100, Math.round((sc / tq) * 100));
            return {
              id: row.id,
              topic_name: row.topic_id || "Practice Quiz",
              subject: row.subject_id || "General",
              total_q: tq,
              correct_q: sc,
              wrong_q: Math.max(0, tq - sc),
              score_pct: pct,
              duration_sec: row.time_spent_seconds || 0,
              platform: "web",
              created_at: row.created_at || new Date().toISOString(),
            };
          });
          setAttempts(mapped);

          // Synthesize events from attempts if user_activity_log is empty
          const synEvents: ActivityEventItem[] = directAttempts.slice(0, 20).map((row: any) => ({
            id: row.id,
            event_name: "quiz_complete",
            properties: {
              topic: row.topic_id || "Quiz",
              score: row.score || 0,
              total: row.total_questions || 1,
            },
            platform: "web",
            created_at: row.created_at || new Date().toISOString(),
          }));
          setEvents(synEvents);

          // Synthesize subjects
          const subjMap: Record<string, { count: number; scoreSum: number }> = {};
          mapped.forEach((m) => {
            const s = m.subject || "General";
            if (!subjMap[s]) subjMap[s] = { count: 0, scoreSum: 0 };
            subjMap[s].count++;
            subjMap[s].scoreSum += m.score_pct;
          });
          const mappedSubjs: SubjectStatItem[] = Object.entries(subjMap).map(([subject, stats]) => ({
            subject,
            attempts: stats.count,
            avg_score: Math.round(stats.scoreSum / stats.count),
          }));
          setSubjects(mappedSubjs);
        }
      } catch (err) {
        console.warn("Failed to load user detail activity:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadActivity();

    supabase
      .from("user_direct_notifications")
      .select("id, title, message, type, is_read, read_at, created_at, push_status, push_attempted_at")
      .eq("user_id", user.user_id)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (!cancelled && data) {
          setNotifications(data as DirectNotificationItem[]);
        }
      });

    // Live read receipts: when the student taps the card, is_read flips in
    // Supabase — reflect "✓✓ Seen" here instantly, no manual refresh needed.
    // INSERT covers notifications sent from other admin surfaces (CRM 360).
    const directChannel = supabase
      .channel(`admin-user-direct-${user.user_id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "user_direct_notifications", filter: `user_id=eq.${user.user_id}` },
        (payload: any) => {
          const row = payload.new;
          if (!row?.id) return;
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === row.id
                ? {
                    ...n,
                    is_read: Boolean(row.is_read),
                    read_at: row.read_at ?? n.read_at,
                    push_status: row.push_status ?? n.push_status,
                    push_attempted_at: row.push_attempted_at ?? n.push_attempted_at,
                  }
                : n
            )
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "user_direct_notifications", filter: `user_id=eq.${user.user_id}` },
        (payload: any) => {
          const row = payload.new;
          if (!row?.id) return;
          setNotifications((prev) =>
            prev.some((n) => n.id === row.id)
              ? prev
              : [
                  {
                    id: row.id,
                    title: row.title,
                    message: row.message,
                    type: row.type,
                    is_read: Boolean(row.is_read),
                    read_at: row.read_at ?? null,
                    created_at: row.created_at,
                    push_status: row.push_status ?? null,
                    push_attempted_at: row.push_attempted_at ?? null,
                  } as DirectNotificationItem,
                  ...prev,
                ]
          );
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      try {
        void supabase.removeChannel(directChannel);
      } catch {}
    };
  }, [user]);

  if (!user) return null;

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim() || !isSupabaseConfigured()) return;
    setSendingNotif(true);
    setNotifFeedback(null);

    try {
      const { data: authData } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("user_direct_notifications")
        .insert({
          user_id: user.user_id,
          sent_by: authData?.user?.id || null,
          title: notifTitle.trim(),
          message: notifMessage.trim(),
          type: notifType,
        })
        .select("id, title, message, type, is_read, read_at, created_at, push_status, push_attempted_at")
        .single();

      if (error) throw error;
      if (data) {
        setNotifications((prev) => [data as DirectNotificationItem, ...prev]);

        // If target student is currently active on this device, immediately reflect in local notifications
        try {
          const currentProfile = loadUserProfile();
          if (
            currentProfile &&
            (currentProfile.id === user.user_id ||
              (currentProfile.email && currentProfile.email.toLowerCase() === user.user_email?.toLowerCase()))
          ) {
            addNotification({
              id: `direct_${data.id}`,
              title: data.title,
              hindiTitle: data.title,
              message: data.message,
              hindiMessage: data.message,
              category: (data.type === "reward" ? "study" : data.type === "warning" ? "exam" : "study") as any,
              priority: (data.type === "warning" ? "urgent" : data.type === "reward" ? "high" : "normal") as any,
              timestamp: data.created_at,
              read: false,
            });
          }
        } catch {}
        // Best-effort background FCM/Web push for the target student
        let pushNote = "";
        try {
          const pushRes = await supabase.functions?.invoke?.("send-fcm-push", {
            body: {
              mode: "direct",
              targetUserId: user.user_id,
              title: data.title,
              message: data.message,
              notificationId: data.id,
            },
          });
          if (pushRes?.error) {
            pushNote = ` (In-app saved; push error: ${pushRes.error.message || "failed"})`;
          } else if (pushRes?.data?.pushStatus && pushRes.data.pushStatus !== "sent") {
            pushNote =
              pushRes.data.pushStatus === "no_token"
                ? " (In-app saved; no active push token)"
                : pushRes.data.pushStatus === "not_configured"
                  ? " (In-app saved; push secrets not configured)"
                  : ` (In-app saved; push ${pushRes.data.pushStatus})`;
          }
        } catch {
          pushNote = " (In-app saved; push unreachable)";
        }
        setNotifTitle("");
        setNotifMessage("");
        setNotifFeedback(pushNote ? `Notification recorded${pushNote}` : "Notification sent & pushed!");
        return;
      }
      setNotifTitle("");
      setNotifMessage("");
      setNotifFeedback("Notification sent & recorded!");
    } catch (err: any) {
      setNotifFeedback(err?.message || "Failed to send notification.");
    } finally {
      setSendingNotif(false);
    }
  };

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex justify-end bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white dark:bg-ink-800 h-full shadow-2xl border-l border-slate-200 dark:border-ink-600 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between bg-[#F5F0FF] dark:bg-ink-900">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {user.user_name}
              </h4>
              <p className="text-[11px] text-slate-500 truncate">{user.user_email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-ink-700 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Quick Meta Badges */}
          <div className="flex flex-wrap gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200">
              <MapPin className="w-3 h-3 text-disha-purple" />
              {user.district || "District N/A"}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
              {user.platform === "android" ? (
                <Smartphone className="w-3 h-3" />
              ) : (
                <Globe className="w-3 h-3" />
              )}
              {user.platform}
            </span>
            {(() => {
              const displayTotal = Math.max(user.total_attempts || 0, attempts.length);
              const computedAvg = attempts.length > 0
                ? Math.round(attempts.reduce((acc, a) => acc + (a.score_pct || 0), 0) / attempts.length)
                : null;
              const displayAvg = user.avg_score !== null && user.avg_score > 0
                ? user.avg_score
                : (computedAvg !== null ? computedAvg : user.avg_score);

              return (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Award className="w-3 h-3" />
                    Avg Score: {displayAvg !== null ? `${displayAvg}%` : "—"}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <BookOpen className="w-3 h-3" />
                    {displayTotal} Quizzes
                  </span>
                </>
              );
            })()}
          </div>

          {loading ? (
            <ListRowSkeleton count={5} />
          ) : (
            <>
              {/* Subject Breakdown */}
              {subjects.length > 0 && (
                <div className="space-y-2">
                  <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Subject-Wise Accuracy
                  </h5>
                  <div className="grid grid-cols-2 gap-2">
                    {subjects.map((s) => (
                      <div
                        key={s.subject}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600"
                      >
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {s.subject}
                        </div>
                        <div className="flex items-center justify-between mt-1 text-[11px]">
                          <span className="text-slate-500">{s.attempts} tests</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {s.avg_score}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tabs: Quiz Attempts vs Activity Timeline */}
              <div className="flex gap-2 border-b border-slate-200 dark:border-ink-600 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("attempts")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    activeTab === "attempts"
                      ? "bg-disha-purple text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                  }`}
                >
                  Quiz Attempts ({attempts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("timeline")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    activeTab === "timeline"
                      ? "bg-disha-purple text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                  }`}
                >
                  Activity Timeline ({events.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("notifications")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1 ${
                    activeTab === "notifications"
                      ? "bg-disha-purple text-white"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Notify ({notifications.length})</span>
                </button>
              </div>

              {activeTab === "attempts" ? (
                attempts.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Koi quiz attempt record nahi mila.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {attempts.map((a) => (
                      <div
                        key={a.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {a.topic_name || "Practice Session"}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>
                              {a.correct_q}/{a.total_q} correct
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatTime(a.created_at)}
                            </span>
                          </div>
                        </div>
                        <div className="text-sm font-black text-disha-purple dark:text-disha-purple-light shrink-0">
                          {a.score_pct}%
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : activeTab === "timeline" ? (
                events.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  Koi activity event record nahi mila.
                </p>
              ) : (
                <div className="space-y-2">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-start gap-2.5"
                    >
                      <Activity className="w-3.5 h-3.5 text-disha-purple mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {ev.event_name}
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {formatTime(ev.created_at)}
                          </span>
                        </div>
                        {ev.properties && Object.keys(ev.properties).length > 0 && (
                          <div className="text-[10px] text-slate-500 mt-0.5 truncate">
                            {JSON.stringify(ev.properties)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )
              ) : (
                <div className="space-y-4">
                  {/* Send Direct Notification Form */}
                  <form
                    onSubmit={handleSendNotification}
                    className="p-3.5 rounded-[20px] bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                        Send Direct Notification
                      </span>
                      <select
                        value={notifType}
                        onChange={(e) => setNotifType(e.target.value as any)}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                      >
                        <option value="info">Info</option>
                        <option value="reminder">Reminder</option>
                        <option value="reward">Reward</option>
                        <option value="warning">Warning</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={notifTitle}
                      onChange={(e) => setNotifTitle(e.target.value)}
                      placeholder="Notification Title..."
                      required
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                    <textarea
                      value={notifMessage}
                      onChange={(e) => setNotifMessage(e.target.value)}
                      placeholder="Write message for this student..."
                      rows={2}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                    />
                    {notifFeedback && (
                      <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        {notifFeedback}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={sendingNotif}
                      className="w-full py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingNotif ? "Sending..." : "Send & Save Record"}</span>
                    </button>
                  </form>

                  {/* Sent History */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h6 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Sent Notification History ({notifications.length})
                      </h6>
                      <button
                        type="button"
                        onClick={() => {
                          if (user && isSupabaseConfigured()) {
                            supabase
                              .from("user_direct_notifications")
                              .select("id, title, message, type, is_read, read_at, created_at, push_status, push_attempted_at")
                              .eq("user_id", user.user_id)
                              .order("created_at", { ascending: false })
                              .limit(20)
                              .then(({ data }) => {
                                if (data) setNotifications(data as DirectNotificationItem[]);
                              });
                          }
                        }}
                        className="text-[10px] font-bold text-disha-purple hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh Status</span>
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-4">
                        Is user ko abhi tak koi direct notification nahi bheja gaya.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {n.title}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                                n.is_read
                                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                              }`}
                            >
                              {n.is_read ? "✓✓ Seen (देखा गया)" : "⏳ Sent (छात्र द्वारा देखा जाना शेष)"}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">{n.message}</p>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-400 pt-0.5">
                            <span>भेजा: {formatTime(n.created_at)}</span>
                            <DirectPushStatusChip status={n.push_status} />
                            {n.is_read && n.read_at && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                देखा: {formatTime(n.read_at)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
