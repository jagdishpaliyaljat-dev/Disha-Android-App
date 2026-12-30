import React, { useEffect } from "react";
import confetti from "canvas-confetti";
import {
  Trophy,
  Crown,
  RotateCcw,
  Home,
  ArrowLeft,
  Flame,
  CheckCircle2,
} from "lucide-react";
import { AppIcon } from "../ui/AppIcon";
import { motion } from "motion/react";
import { fadeUp, popIn, pressSpring } from "../../utils/motionPresets";
import type { BattlePlayer } from "./types";
import { playVictoryFanfare, triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { BattleAvatar } from "./BattleAvatar";

interface BattlePodiumViewProps {
  players: BattlePlayer[];
  myPlayerId: string;
  totalQuestions: number;
  timePerQuestion?: number;
  isScheduledBattle?: boolean;
  totalParticipants?: number;
  myServerRank?: number | null;
  myServerEntry?: BattlePlayer | null;
  isGuestParticipant?: boolean;
  onRematch: () => void;
  onExit: () => void;
}

const RANK_CHIP = [
  "bg-amber-400 text-slate-900",
  "bg-slate-300 text-slate-800",
  "bg-amber-700 text-white",
];

export const BattlePodiumView: React.FC<BattlePodiumViewProps> = ({
  players,
  myPlayerId,
  totalQuestions,
  timePerQuestion,
  isScheduledBattle = false,
  totalParticipants,
  myServerRank,
  myServerEntry,
  isGuestParticipant = false,
  onRematch,
  onExit,
}) => {
  // Sort players by server rank (if available) or score descending
  const rankedPlayers = [...players].sort((a, b) =>
    a.rank && b.rank ? a.rank - b.rank : b.score - a.score
  );
  const winner = rankedPlayers[0];
  const isMeWinner = winner?.id === myPlayerId || myServerRank === 1;

  // Trigger celebration confetti and victory sound on mount
  useEffect(() => {
    playVictoryFanfare();
    triggerHaptic("success");

    // Confetti cannon blast — brand palette only
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#6D28D9", "#F59E0B", "#10B981", "#B497FF", "#4C1D95"],
      });

      const timer = setTimeout(() => {
        confetti({
          particleCount: 50,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: ["#F59E0B", "#6D28D9", "#B497FF"],
        });
        confetti({
          particleCount: 50,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: ["#F59E0B", "#6D28D9", "#B497FF"],
        });
      }, 500);

      return () => clearTimeout(timer);
    } catch {
      // Ignore confetti error
    }
  }, []);

  const first = rankedPlayers[0];
  const second = rankedPlayers[1];
  const third = rankedPlayers[2];
  const myPlayer = rankedPlayers.find((p) => p.id === myPlayerId) || myServerEntry || undefined;
  const localRank = Math.max(1, rankedPlayers.findIndex((p) => p.id === myPlayerId) + 1);
  const myRank = myServerRank && myServerRank > 0 ? myServerRank : localRank;
  const displayTotalParticipants = Math.max(rankedPlayers.length, Number(totalParticipants || 0));
  const myAccuracy = Math.round(((myPlayer?.correctCount || 0) / Math.max(1, totalQuestions)) * 100);

  const handleShareResult = () => {
    triggerHaptic("medium");
    playClickSound();

    const perQLabel = timePerQuestion && timePerQuestion > 0 ? `${timePerQuestion}s per question` : "timed rounds";
    const winnerLine = winner
      ? `Winner: ${winner.avatar || "🏆"} ${winner.name} (${winner.score} pts)\n`
      : "";
    const myLine = `My Rank: #${myRank} / ${displayTotalParticipants || 1} players ${myPlayer?.avatar || ""} (${myPlayer?.score ?? 0} pts)\n`;
    const text = `🏆 *Disha PYQ Live Battle Result*\n\n` +
      winnerLine +
      myLine +
      `Accuracy: ${myPlayer?.correctCount || 0}/${totalQuestions} correct (${perQLabel} ⚡)\n\n` +
      `Can you beat me? Play Live Battle now in Disha PYQ app! ⚔️`;

    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  const podiumBar = (
    player: BattlePlayer,
    rank: number,
    label: string,
    barClass: string,
    heightClass: string,
    delay: number
  ) => (
    <div className="flex flex-col items-center flex-1 min-w-0">
      <div className="relative">
        <BattleAvatar avatar={player.avatar} name={player.name} size={rank === 1 ? "xl" : "lg"} />
        <span
          className={`absolute -bottom-1 -right-1 text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center border-2 border-white dark:border-ink-900 ${RANK_CHIP[rank - 1]}`}
        >
          {rank}
        </span>
      </div>
      <span className="text-xs font-bold truncate w-full text-center mt-2">{player.name}</span>
      <span className="text-xs font-medium text-[var(--disha-text-muted)] tabular-nums">{player.score} pts</span>
      <motion.div
        initial={{ scaleY: 0 }}
        animate={{ scaleY: 1 }}
        transition={{ delay, type: "spring", stiffness: 180, damping: 24 }}
        style={{ transformOrigin: "bottom" }}
        className={`w-full ${heightClass} rounded-t-[20px] mt-2.5 flex items-start justify-center pt-3 ${barClass}`}
      >
        <span className="text-xs font-bold text-center px-1">{label}</span>
      </motion.div>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-white dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none overflow-y-auto">
      {/* Flat header with Back button */}
      <header className="relative px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-5 text-center border-b border-[var(--disha-border-subtle)] dark:border-ink-600">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            playClickSound();
            onExit();
          }}
          aria-label="Back"
          className="absolute top-[max(0.875rem,env(safe-area-inset-top))] left-3 w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <motion.div
          variants={popIn}
          initial="hidden"
          animate="show"
          className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 mb-2.5"
        >
          <Trophy className="w-6 h-6" />
        </motion.div>
        <h2 className="text-xl font-bold tracking-tight">Battle Concluded!</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {isMeWinner
            ? "Outstanding victory — you won this battle."
            : `Winner: ${winner?.name || "Player"} (${winner?.score || 0} pts)`}
        </p>
      </header>

      <div className="px-5 py-5 space-y-6 flex-1 max-w-lg mx-auto w-full">
        {/* Flat podium — solid bars, no gradients */}
        {(first || second || third) && (
          <motion.section variants={fadeUp} initial="hidden" animate="show" aria-label="Podium">
            {first && (
              <div className="flex justify-center mb-1">
                <Crown className="w-6 h-6 text-amber-500 fill-amber-400" aria-hidden="true" />
              </div>
            )}
            <div className="flex items-end justify-center gap-2">
              {second
                ? podiumBar(second, 2, "2nd Place", "bg-slate-200 dark:bg-ink-700 text-slate-500 dark:text-slate-400", "h-20", 0.3)
                : <div className="flex-1" aria-hidden="true" />}
              {first
                ? podiumBar(first, 1, "Champion 1st", "bg-amber-400 text-amber-950", "h-28", 0.15)
                : <div className="flex-1" aria-hidden="true" />}
              {third
                ? podiumBar(third, 3, "3rd Place", "bg-amber-600 text-amber-50", "h-16", 0.45)
                : <div className="flex-1" aria-hidden="true" />}
            </div>
          </motion.section>
        )}

        {/* Your performance — flat divided stats */}
        <motion.section
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="border-y border-[var(--disha-border-subtle)] dark:border-ink-600 py-4"
          aria-label="Your performance"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Your Performance
            </h3>
            <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light bg-disha-purple/10 dark:bg-disha-purple/25 px-2.5 py-1 rounded-full tabular-nums">
              Rank #{myRank} / {displayTotalParticipants.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-3 divide-x divide-[var(--disha-border-subtle)] dark:divide-ink-600 text-center">
            <div className="px-2">
              <p className="text-lg font-bold  tabular-nums">{myPlayer?.score || 0}</p>
              <p className="text-xs font-semibold text-[var(--disha-text-muted)] tracking-wide mt-0.5">Total Score</p>
            </div>
            <div className="px-2">
              <p className="text-lg font-bold  tabular-nums text-emerald-600 dark:text-emerald-400">
                {myPlayer?.correctCount || 0}/{totalQuestions}
              </p>
              <p className="text-xs font-semibold text-[var(--disha-text-muted)] tracking-wide mt-0.5">
                Correct ({myAccuracy}%)
              </p>
            </div>
            <div className="px-2">
              <p className="text-lg font-bold  tabular-nums text-orange-500 flex items-center justify-center gap-1">
                <Flame className="w-4 h-4 fill-current" aria-hidden="true" />
                {myPlayer?.bestStreak || myPlayer?.streak || 0}
              </p>
              <p className="text-xs font-semibold text-[var(--disha-text-muted)] tracking-wide mt-0.5">Best Streak</p>
            </div>
          </div>
        </motion.section>

        {/* Scorecard — flat divided rows */}
        <section aria-label="Complete scorecard">
          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
            Scorecard · {displayTotalParticipants.toLocaleString()} Players
          </h3>
          <ul className="divide-y divide-slate-100 dark:divide-ink-600/60">
            {rankedPlayers.map((player, idx) => {
              const isMe = player.id === myPlayerId;
              const accuracy = Math.round(((player.correctCount || 0) / totalQuestions) * 100);
              return (
                <motion.li
                  key={player.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(idx, 8) * 0.03, ease: [0.22, 1, 0.36, 1] }}
                  className={`relative flex items-center gap-3 py-3 ${isMe ? "bg-disha-purple/5 dark:bg-disha-purple/15 -mx-3 px-3 rounded-2xl" : ""}`}
                >
                  {isMe && <span aria-hidden="true" className="absolute inset-y-2.5 left-0 w-[3px] rounded-full bg-disha-purple" />}
                  <span
                    className={`w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold tabular-nums ${
                      idx < 3 ? RANK_CHIP[idx] : "bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <BattleAvatar avatar={player.avatar} name={player.name} size="md" />
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold truncate">{player.name}</span>
                      {isMe && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light shrink-0">
                          You
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-3 text-xs text-[var(--disha-text-muted)] mt-0.5">
                      <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {player.correctCount || 0}/{totalQuestions} ({accuracy}%)
                      </span>
                      {player.streak >= 2 && (
                        <span className="flex items-center gap-1 font-medium text-orange-500">
                          <Flame className="w-3.5 h-3.5 fill-current" />
                          {player.streak} streak
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="text-base font-bold  tabular-nums">{player.score}</span>
                    <span className="block text-xs font-semibold text-[var(--disha-text-muted)]">pts</span>
                  </span>
                </motion.li>
              );
            })}
          </ul>
        </section>

        {/* Guest hint for coins & cross-device history */}
        {isScheduledBattle && isGuestParticipant && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-900 dark:text-amber-200 font-medium text-center">
            आप Guest mode में खेले — अगली Mega Battle में Coins और Rank इतिहास सुरक्षित रखने के लिए Login करें।
          </div>
        )}

        {/* Actions — one solid primary, quiet secondaries */}
        <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {!isScheduledBattle && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={pressSpring}
              onClick={onRematch}
              className="w-full min-h-[54px] flex items-center justify-center gap-2 px-6 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/60 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Rematch</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            transition={pressSpring}
            onClick={handleShareResult}
            className="w-full min-h-[52px] flex items-center justify-center gap-2 px-6 rounded-2xl bg-white dark:bg-transparent border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 font-bold text-sm hover:bg-emerald-50 dark:hover:bg-emerald-950/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 cursor-pointer"
          >
            <AppIcon name="whatsapp" size={20} />
            <span>Share Result on WhatsApp</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            transition={pressSpring}
            onClick={onExit}
            className="w-full min-h-[52px] flex items-center justify-center gap-2 px-6 rounded-2xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 font-semibold text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Home</span>
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
};
