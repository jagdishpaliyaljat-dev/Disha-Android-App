import React, { useCallback, useEffect, useState } from "react";
import { AppIcon } from "./ui/AppIcon";
import { motion } from "motion/react";
import {
  Trophy,
  Medal,
  RefreshCw,
  Calendar,
  Lock,
} from "lucide-react";
import { UserProfile } from "../types";
import { ContentLoader } from "./ui/LoadingScreen";
import { UserAvatar } from "./ui/UserAvatar";
import { canAccess } from "../services/payment/featureAccessService";
import { triggerHaptic } from "../utils/audioFeedback";
import { LeaderboardManagerService } from "../utils/leaderboardManagerService";

// Single source of truth for the week key (local-time formatted — audit P1-7).
function getStartOfWeekId(): string {
  return LeaderboardManagerService.getStartOfWeekId();
}

export interface WeeklyLeaderboardEntry {
  userId: string;
  userName: string;
  userPhoto?: string;
  weekId: string;
  totalAttempted: number;
  totalCorrect: number;
  averageAccuracy: number;
  totalPoints: number;
  updatedAt: string;
}

interface WeeklyLeaderboardProps {
  userProfile?: UserProfile | null;
  className?: string;
}

export const WeeklyLeaderboard: React.FC<WeeklyLeaderboardProps> = ({
  userProfile,
  className = "",
}) => {
  const [entries, setEntries] = useState<WeeklyLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFallbackView, setIsFallbackView] = useState(false);
  const currentWeekId = getStartOfWeekId();
  const currentUserId = userProfile?.id;

  const sortLeaderboard = (list: WeeklyLeaderboardEntry[]) =>
    list.sort(
      (a, b) =>
        (b.totalPoints || 0) - (a.totalPoints || 0) ||
        (b.averageAccuracy || 0) - (a.averageAccuracy || 0) ||
        (b.totalAttempted || 0) - (a.totalAttempted || 0)
    );

  const fetchLeaderboard = useCallback(() => {
    setLoading(true);
    setIsFallbackView(false);
    // 1) Instant paint from the local cache + signed-in user's own committed weekly stats.
    const localByUser = new Map<string, WeeklyLeaderboardEntry>();
    try {
      const localKey = `disha2020_weekly_lb_${currentWeekId}`;
      const legacyKey = `quizpro_weekly_lb_${currentWeekId}`;
      const raw = localStorage.getItem(localKey) || localStorage.getItem(legacyKey);
      const parsed: WeeklyLeaderboardEntry[] = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        for (const e of parsed) {
          if (e?.userId && !e.userId.startsWith("seed-user-") && !(e as any).isBanned) {
            localByUser.set(e.userId, e);
          }
        }
      }
      if (typeof LeaderboardManagerService.getOwnLocalWeeklyStats === "function" && currentUserId) {
        const ownLocal = LeaderboardManagerService.getOwnLocalWeeklyStats(currentUserId, currentWeekId);
        if (ownLocal && !ownLocal.isBanned && !localByUser.has(ownLocal.userId)) {
          localByUser.set(ownLocal.userId, {
            userId: ownLocal.userId,
            userName: userProfile?.name || ownLocal.userName,
            userPhoto: userProfile?.photoURL || ownLocal.userPhoto,
            weekId: ownLocal.weekId,
            totalAttempted: ownLocal.totalAttempted,
            totalCorrect: ownLocal.totalCorrect,
            averageAccuracy: ownLocal.averageAccuracy,
            totalPoints: ownLocal.totalPoints,
            updatedAt: ownLocal.updatedAt,
          });
        }
      }
      setEntries(sortLeaderboard(Array.from(localByUser.values())));
    } catch (err) {
      console.error("Error reading local weekly leaderboard:", err);
    }

    // 2) Fetch the cross-user board from Supabase (prefers tamper-proof RPC
    //    `get_weekly_leaderboard`, falls back cleanly if unavailable).
    //    Cloud rows win per user; banned/seed users are excluded before ranking.
    return LeaderboardManagerService.fetchWeeklyLeaderboardAsync(currentWeekId)
      .then((cloudEntries) => {
        if (!cloudEntries || cloudEntries.length === 0) {
          return;
        }
        const byUser = new Map<string, WeeklyLeaderboardEntry>(localByUser);
        for (const ce of cloudEntries) {
          if (!ce?.userId || ce.userId.startsWith("seed-user-")) continue;
          if (ce.isBanned) {
            byUser.delete(ce.userId);
            continue;
          }
          byUser.set(ce.userId, {
            userId: ce.userId,
            userName: ce.userName,
            userPhoto: ce.userPhoto,
            weekId: ce.weekId,
            totalAttempted: ce.totalAttempted,
            totalCorrect: ce.totalCorrect,
            averageAccuracy: ce.averageAccuracy,
            totalPoints: ce.totalPoints,
            updatedAt: ce.updatedAt,
          });
        }
        setEntries(sortLeaderboard(Array.from(byUser.values())));
      })
      .catch((err) => {
        console.error("Error fetching cloud weekly leaderboard:", err);
        setIsFallbackView(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [currentWeekId, currentUserId, userProfile?.name, userProfile?.photoURL]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const userRankIndex = entries.findIndex((e) => e.userId === currentUserId);
  const userRank = userRankIndex !== -1 ? userRankIndex + 1 : null;

  const access = canAccess("leaderboard", userProfile);
  if (!access.allowed) {
    return (
      <div className={`bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-3xl p-6 text-center space-y-3 ${className}`}>
        <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock size={20} />
        </div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Weekly Rankings Locked</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
          {access.message || "Weekly rankings aur apna rank dekhne ke liye Disha VIP unlock karo."}
        </p>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("medium");
            window.dispatchEvent(new CustomEvent("open_premium_modal", { detail: { trigger: "leaderboard" } }));
          }}
          className="px-5 py-2.5 min-h-[44px] rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer transition-colors"
        >
          Unlock Disha VIP
        </button>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Minimal Meta Bar */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 text-xs font-semibold text-slate-600 dark:text-slate-300">
          <Calendar size={12} className="text-disha-purple dark:text-disha-purple-light" />
          <span>Week: {currentWeekId}</span>
          {isFallbackView && (
            <span className="ml-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Cached
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            fetchLeaderboard();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 text-xs font-semibold text-disha-purple dark:text-disha-purple-light hover:bg-slate-50 dark:hover:bg-ink-700 active:scale-95 transition-ui cursor-pointer"
        >
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      {/* User's Current Standing */}
      {userRank && (
        <div className="p-4 rounded-2xl bg-disha-purple text-white shadow-md shadow-disha-purple/15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex flex-col items-center justify-center shrink-0">
              <span className="text-xs font-semibold opacity-90 leading-snug">Rank</span>
              <span className="text-xs font-semibold tabular-nums leading-tight">#{userRank}</span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{userProfile?.name || "You"}</p>
              <p className="text-xs text-purple-100/90 mt-0.5">Your weekly standing</p>
            </div>
          </div>
          <div className="text-right tabular-nums shrink-0">
            <span className="text-sm font-semibold block leading-tight">{entries[userRankIndex].totalPoints} pts</span>
            <span className="text-xs font-semibold text-emerald-300 block">{entries[userRankIndex].averageAccuracy}% acc</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <ContentLoader
          message="Updating Rankings..."
          submessage="Fetching this week's top aspirants"
          minHeight="min-h-[220px]"
          size="sm"
        />
      ) : entries.length === 0 ? (
        <div className="py-12 px-6 text-center bg-white dark:bg-ink-800 rounded-3xl border border-[var(--disha-border-subtle)] dark:border-ink-600 flex flex-col items-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-ink-700 text-[var(--disha-text-muted)] dark:text-slate-500 flex items-center justify-center mx-auto mb-3">
            <Trophy size={22} />
          </div>
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">No rankings yet this week</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-relaxed">
            Roz PYQs ya mock tests solve karo — points judte hi aapka rank yahan dikhega.
          </p>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              fetchLeaderboard();
            }}
            className="mt-4 inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-disha-purple/10 hover:bg-disha-purple/15 dark:bg-disha-purple/20 text-disha-purple-deep dark:text-disha-purple-light text-xs font-bold transition-ui cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Refresh Rankings</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, idx) => {
            const rank = idx + 1;
            const isUser = entry.userId === currentUserId;

            return (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: Math.min(idx * 0.03, 0.25) }}
                key={entry.userId}
                className={`px-3.5 py-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                  isUser
                    ? "bg-disha-purple/8 dark:bg-disha-purple/20 border-disha-purple/60"
                    : "bg-white dark:bg-ink-800 border-[var(--disha-border-subtle)] dark:border-ink-600"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-7 text-center shrink-0">
                    {rank === 1 ? (
                      <Medal className="w-5 h-5 text-amber-500" aria-hidden="true" />
                    ) : rank === 2 ? (
                      <Medal className="w-5 h-5 text-[var(--disha-text-muted)]" aria-hidden="true" />
                    ) : rank === 3 ? (
                      <Medal className="w-5 h-5 text-amber-700" aria-hidden="true" />
                    ) : (
                      <span className="text-xs font-bold text-[var(--disha-text-muted)] tabular-nums">#{rank}</span>
                    )}
                  </div>

                  <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 ring-1 ring-slate-200 dark:ring-ink-600">
                    <UserAvatar
                      name={entry.userName}
                      photoURL={entry.userPhoto}
                      sizeClassName="w-full h-full"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-bold truncate ${
                          isUser ? "text-disha-purple dark:text-disha-purple-light" : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {entry.userName}
                      </span>
                      {rank <= 3 && <AppIcon name="star-badge" size={14} className="shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {entry.totalAttempted} Qs solved
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {entry.totalPoints} <span className="text-xs font-semibold text-[var(--disha-text-muted)]">pts</span>
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      entry.averageAccuracy >= 80
                        ? "text-emerald-600 dark:text-emerald-400"
                        : entry.averageAccuracy >= 60
                          ? "text-disha-purple dark:text-disha-purple-light"
                          : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {entry.averageAccuracy}%
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WeeklyLeaderboard;
