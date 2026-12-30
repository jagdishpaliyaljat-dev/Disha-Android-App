import React, { useEffect, useState } from "react";
import { Swords, Clock, Users, Coins, ArrowRight } from "lucide-react";
import {
  fetchScheduledBattles,
  subscribeToScheduledBattles,
  pickFeaturedScheduledBattle,
  computeScheduledBattlePosition,
  getSyncedNowMs,
  type ScheduledBattle,
} from "../../utils/scheduledBattleService";

interface ScheduledBattleBannerProps {
  onJoinBattle: (roomCode: string) => void;
  className?: string;
}

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

/**
 * Compact Home / Live Tests banner displaying the most urgent LIVE or upcoming
 * (within 24h) Admin-scheduled Mega Live Battle with 1-tap Join / Countdown.
 */
export const ScheduledBattleBanner: React.FC<ScheduledBattleBannerProps> = ({
  onJoinBattle,
  className = "",
}) => {
  const [featured, setFeatured] = useState<ScheduledBattle | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => getSyncedNowMs());

  useEffect(() => {
    let mounted = true;
    const load = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      fetchScheduledBattles()
        .then((list) => {
          if (mounted) {
            const next = pickFeaturedScheduledBattle(list, getSyncedNowMs());
            setFeatured((prev) => {
              if (prev === next) return prev;
              if (
                prev &&
                next &&
                prev.id === next.id &&
                prev.roomCode === next.roomCode &&
                prev.status === next.status &&
                prev.participantCount === next.participantCount &&
                prev.scheduledAt === next.scheduledAt &&
                prev.startedAt === next.startedAt &&
                prev.endedAt === next.endedAt &&
                prev.title === next.title &&
                prev.questionCount === next.questionCount &&
                prev.timePerQuestionSec === next.timePerQuestionSec &&
                prev.revealWindowSec === next.revealWindowSec &&
                prev.rewardCoinsTop1 === next.rewardCoinsTop1 &&
                prev.rewardCoinsParticipation === next.rewardCoinsParticipation
              ) {
                return prev;
              }
              return next;
            });
          }
        })
        .catch(() => {});
    };
    load();
    const unsub = subscribeToScheduledBattles(load);
    const poll = setInterval(load, 30_000);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        setNowTick(getSyncedNowMs());
        load();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      mounted = false;
      unsub();
      clearInterval(poll);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const isFeaturedActive =
    featured !== null && computeScheduledBattlePosition(featured, nowTick).phase !== "ended";

  useEffect(() => {
    if (!isFeaturedActive) return;
    let tick: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (tick !== null) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setNowTick(getSyncedNowMs());
      tick = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        setNowTick(getSyncedNowMs());
      }, 1000);
    };
    const stop = () => {
      if (tick !== null) {
        clearInterval(tick);
        tick = null;
      }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") stop();
      else start();
    };
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [isFeaturedActive]);

  if (!featured) return null;

  const pos = computeScheduledBattlePosition(featured, nowTick);
  if (pos.phase === "ended") return null;

  const isLive = pos.phase === "live";
  const hasCoins =
    (featured.rewardCoinsTop1 || 0) > 0 || (featured.rewardCoinsParticipation || 0) > 0;

  return (
    <button
      type="button"
      onClick={() => onJoinBattle(featured.roomCode)}
      className={`w-full text-left rounded-[20px] p-3.5 sm:p-4 border transition-[transform,border-color,box-shadow] active:scale-[0.99] cursor-pointer flex items-center justify-between gap-3 ${
        isLive
          ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-300 dark:border-emerald-700/70 shadow-card"
          : "bg-indigo-50/80 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-700/60 shadow-card"
      } ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isLive ? "bg-emerald-600 text-white" : "bg-disha-purple text-white"
          }`}
        >
          <Swords className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            {isLive ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-bold uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
                LIVE • Q{pos.currentQuestionIndex + 1}/{featured.questionCount}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-900 dark:text-amber-200 text-xs font-bold tabular-nums">
                <Clock className="w-3 h-3" aria-hidden="true" />
                Starts in {formatCountdown(pos.startsInSec)}
              </span>
            )}
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
              <Users className="w-3 h-3" aria-hidden="true" />
              {(featured.participantCount || 0) > 0
                ? `${(featured.participantCount || 0).toLocaleString()} joined`
                : "Unlimited ∞"}
            </span>
            {hasCoins && (
              <span className="text-xs font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-0.5">
                <Coins className="w-3 h-3" aria-hidden="true" />
                Win {featured.rewardCoinsTop1 || featured.rewardCoinsParticipation}+ Coins
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
            {featured.title}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
            {isLive
              ? "Mid-battle Join ON • अभी जुड़ें और Live Rank बनाएं"
              : `${featured.questionCount} Qs • ${featured.timePerQuestionSec}s/Q • Room #${featured.roomCode}`}
          </p>
        </div>
      </div>

      <span
        className={`shrink-0 inline-flex items-center gap-1 min-h-10 px-3.5 rounded-xl text-xs font-bold text-white ${
          isLive ? "bg-emerald-600" : "bg-disha-purple"
        }`}
      >
        <span>{isLive ? "Join Now" : "Auto-Join"}</span>
        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </button>
  );
};
