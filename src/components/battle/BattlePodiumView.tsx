import React, { useEffect } from "react";
import confetti from "canvas-confetti";
import {
  Trophy,
  Crown,
  Medal,
  RotateCcw,
  Home,
  Share2,
  Flame,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { motion } from "motion/react";
import { fadeUp, popIn, pressSpring } from "../../utils/motionPresets";
import type { BattlePlayer } from "./types";
import { playVictoryFanfare, triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { BattleAvatar } from "./BattleAvatar";

interface BattlePodiumViewProps {
  players: BattlePlayer[];
  myPlayerId: string;
  totalQuestions: number;
  onRematch: () => void;
  onExit: () => void;
}

export const BattlePodiumView: React.FC<BattlePodiumViewProps> = ({
  players,
  myPlayerId,
  totalQuestions,
  onRematch,
  onExit,
}) => {
  // Sort players by score descending
  const rankedPlayers = [...players].sort((a, b) => b.score - a.score);
  const winner = rankedPlayers[0];
  const isMeWinner = winner?.id === myPlayerId;

  // Trigger celebration confetti and victory sound on mount
  useEffect(() => {
    playVictoryFanfare();
    triggerHaptic("success");

    // Confetti cannon blast
    try {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#7045D8", "#F59E0B", "#10B981", "#A78BFA", "#5B32BF"],
      });

      const timer = setTimeout(() => {
        confetti({
          particleCount: 50,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: ["#F59E0B", "#7045D8", "#A78BFA"],
        });
        confetti({
          particleCount: 50,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: ["#F59E0B", "#7045D8", "#A78BFA"],
        });
      }, 500);

      return () => clearTimeout(timer);
    } catch {
      // Ignore confetti error
    }
  }, []);

  const handleShareResult = () => {
    triggerHaptic("medium");
    playClickSound();

    const myRank = rankedPlayers.findIndex((p) => p.id === myPlayerId) + 1;
    const myPlayer = rankedPlayers.find((p) => p.id === myPlayerId);

    const text = `🏆 *Disha PYQ Live Battle Result*\n\n` +
      `Winner: ${winner.avatar} ${winner.name} (${winner.score} pts)\n` +
      `My Rank: #${myRank} / ${rankedPlayers.length} players ${myPlayer?.avatar} (${myPlayer?.score} pts)\n` +
      `Accuracy: ${myPlayer?.correctCount || 0}/${totalQuestions} correct (10s per question ⚡)\n\n` +
      `Can you beat me? Play Live Battle now in Disha PYQ app! ⚔️`;

    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  const first = rankedPlayers[0];
  const second = rankedPlayers[1];
  const third = rankedPlayers[2];

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none overflow-y-auto">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-disha-purple-deep via-disha-purple to-[#8B5CF6] dark:from-[#2D1B54] dark:via-[#3B2A72] dark:to-ink-800 text-white pt-7 pb-6 px-4 text-center shadow-lg shadow-disha-purple/25 relative overflow-hidden rounded-b-[28px]">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-56 h-56 bg-amber-400/20 rounded-full blur-3xl pointer-events-none" aria-hidden="true" />
        <div className="absolute -bottom-16 -right-8 w-44 h-44 bg-white/10 rounded-full blur-3xl pointer-events-none" aria-hidden="true" />

        <motion.div
          variants={popIn}
          initial="hidden"
          animate="show"
          className="relative inline-flex items-center justify-center p-3.5 rounded-2xl bg-gradient-to-br from-amber-400 via-amber-300 to-amber-500 text-slate-950 shadow-[0_4px_20px_rgba(245,158,11,0.5)] mb-2 ring-2 ring-amber-200/50"
        >
          <Trophy className="w-8 h-8" />
        </motion.div>
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-wide drop-shadow-xs">
          Battle Concluded!
        </h2>
        <p className="text-xs text-amber-200/95 mt-1 max-w-xs mx-auto font-medium">
          {isMeWinner
            ? "Outstanding Victory! You are the Champion of this battle!"
            : `Winner: ${winner?.name || "Player"} (${winner?.score || 0} pts)`}
        </p>
      </div>

      <div className="p-4 space-y-4 flex-1">
        {/* 3D Royal Podium Display */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="bg-white dark:bg-ink-800 rounded-3xl p-4 sm:p-5 shadow-sm border border-amber-900/10 dark:border-ink-600"
        >
          <div className="flex items-end justify-center gap-2 pt-8 pb-1">
            {/* 2nd Place */}
            {second && (
              <div className="flex flex-col items-center flex-1 max-w-[100px]">
                <div className="relative mb-1">
                  <BattleAvatar avatar={second.avatar} name={second.name} size="lg" />
                  <span className="absolute -top-1 -right-1 bg-slate-300 text-slate-800 text-[11px] font-extrabold rounded-full w-5 h-5 flex items-center justify-center border-2 border-white shadow">
                    2
                  </span>
                </div>
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate w-full text-center">
                  {second.name}
                </span>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {second.score} pts
                </span>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.25, type: "spring", stiffness: 180, damping: 22 }}
                  style={{ transformOrigin: "bottom" }}
                  className="w-full bg-gradient-to-t from-slate-400 to-slate-200 h-20 rounded-t-2xl mt-2 flex flex-col items-center justify-center border-t-2 border-white shadow-inner origin-bottom"
                >
                  <Medal className="w-6 h-6 text-slate-500" aria-hidden="true" />
                  <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">
                    2nd Place
                  </span>
                </motion.div>
              </div>
            )}

            {/* 1st Place (Center, Champion) */}
            {first && (
              <div className="flex flex-col items-center flex-1 max-w-[125px]">
                <div className="relative mb-1">
                  <motion.div
                    animate={{ y: [0, -6, 0], rotate: [0, -4, 4, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute -top-7 left-1/2 -translate-x-1/2 text-amber-500"
                  >
                    <Crown className="w-7 h-7 fill-amber-400 drop-shadow" />
                  </motion.div>
                  <div className="p-1 rounded-full bg-amber-100 border-2 border-amber-400 inline-block shadow-md ring-2 ring-amber-300/50">
                    <BattleAvatar avatar={first.avatar} name={first.name} size="xl" showBadge />
                  </div>
                  <span className="absolute -bottom-1 -right-1 bg-amber-400 text-slate-900 text-xs font-black rounded-full w-6 h-6 flex items-center justify-center border-2 border-white shadow">
                    1
                  </span>
                </div>
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate w-full text-center mt-1">
                  {first.name}
                </span>
                <span className="text-xs font-black text-disha-purple dark:text-amber-400">
                  {first.score} pts
                </span>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.45, type: "spring", stiffness: 180, damping: 22 }}
                  style={{ transformOrigin: "bottom" }}
                  className="w-full bg-gradient-to-t from-amber-500 via-amber-400 to-amber-300 h-28 rounded-t-2xl mt-2 flex flex-col items-center justify-center border-t-2 border-amber-200 shadow-md origin-bottom"
                >
                  <Crown className="w-7 h-7 text-amber-600 drop-shadow" aria-hidden="true" />
                  <span className="text-[11px] font-black text-amber-950 uppercase tracking-wider">
                    Champion 1st
                  </span>
                </motion.div>
              </div>
            )}

            {/* 3rd Place */}
            {third && (
              <div className="flex flex-col items-center flex-1 max-w-[100px]">
                <div className="relative mb-1">
                  <BattleAvatar avatar={third.avatar} name={third.name} size="lg" />
                  <span className="absolute -top-1 -right-1 bg-amber-700 text-white text-[11px] font-extrabold rounded-full w-5 h-5 flex items-center justify-center border-2 border-white shadow">
                    3
                  </span>
                </div>
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate w-full text-center">
                  {third.name}
                </span>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {third.score} pts
                </span>
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ delay: 0.15, type: "spring", stiffness: 180, damping: 22 }}
                  style={{ transformOrigin: "bottom" }}
                  className="w-full bg-gradient-to-t from-amber-800 to-amber-600 h-16 rounded-t-2xl mt-2 flex flex-col items-center justify-center border-t-2 border-amber-400 shadow-inner origin-bottom"
                >
                  <Medal className="w-6 h-6 text-amber-700" aria-hidden="true" />
                  <span className="text-[11px] font-extrabold text-amber-100 uppercase tracking-wider">
                    3rd Place
                  </span>
                </motion.div>
              </div>
            )}
          </div>
        </motion.div>

        {/* User's Match Performance Highlights */}
        {(() => {
          const myPlayer = rankedPlayers.find((p) => p.id === myPlayerId);
          const myRank = rankedPlayers.findIndex((p) => p.id === myPlayerId) + 1;
          const accuracy = Math.round(
            ((myPlayer?.correctCount || 0) / totalQuestions) * 100
          );

          return (
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="bg-gradient-to-r from-amber-50 via-white to-amber-50 dark:from-ink-800 dark:via-ink-700 dark:to-ink-800 rounded-3xl p-4 border-2 border-amber-300/80 dark:border-amber-500/40 shadow-xs"
            >
              <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                <span>Your Performance Card</span>
                <span className="text-xs font-extrabold text-disha-purple dark:text-amber-300 bg-amber-200/80 dark:bg-amber-950/60 px-2 py-0.5 rounded-full">
                  Rank #{myRank} / {rankedPlayers.length}
                </span>
              </h3>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white dark:bg-ink-800 p-2.5 rounded-2xl border border-slate-200 dark:border-ink-600 shadow-xs">
                  <span className="block text-base sm:text-lg font-black text-disha-purple dark:text-amber-400">
                    {myPlayer?.score || 0}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                    Total Score
                  </span>
                </div>

                <div className="bg-white dark:bg-ink-800 p-2.5 rounded-2xl border border-slate-200 dark:border-ink-600 shadow-xs">
                  <span className="block text-base sm:text-lg font-black text-emerald-700 dark:text-emerald-400">
                    {myPlayer?.correctCount || 0}/{totalQuestions}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                    Correct ({accuracy}%)
                  </span>
                </div>

                <div className="bg-white dark:bg-ink-800 p-2.5 rounded-2xl border border-slate-200 dark:border-ink-600 shadow-xs">
                  <span className="block text-base sm:text-lg font-black text-orange-600 dark:text-orange-400">
                    🔥 {myPlayer?.streak || 0}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                    Max Streak
                  </span>
                </div>
              </div>
            </motion.div>
          );
        })()}

        {/* Detailed Leaderboard Table */}
        <div className="bg-white dark:bg-ink-800 rounded-3xl p-4 shadow-sm border border-slate-200 dark:border-ink-600">
          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
            Complete Scorecard ({rankedPlayers.length} Players)
          </h3>

          <div className="space-y-2">
            {rankedPlayers.map((player, idx) => {
              const isMe = player.id === myPlayerId;
              const accuracy = Math.round(
                ((player.correctCount || 0) / totalQuestions) * 100
              );

              return (
                <motion.div
                  key={player.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: Math.min(idx, 8) * 0.05, ease: [0.22, 1, 0.36, 1] }}
                  className={`flex items-center justify-between p-3 rounded-2xl border ${
                    isMe
                      ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple/60 dark:border-disha-purple-light/60 ring-1 ring-disha-purple/40 shadow-xs"
                      : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 flex items-center justify-center font-black text-slate-500 dark:text-slate-400 text-sm">
                      {idx === 0 ? <Medal className="w-5 h-5 text-amber-500" aria-hidden="true" /> : idx === 1 ? <Medal className="w-5 h-5 text-slate-400" aria-hidden="true" /> : idx === 2 ? <Medal className="w-5 h-5 text-amber-700" aria-hidden="true" /> : `#${idx + 1}`}
                    </span>
                    <BattleAvatar avatar={player.avatar} name={player.name} size="md" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-sm text-slate-800 dark:text-slate-50">
                          {player.name}
                        </span>
                        {isMe && (
                          <span className="text-[11px] font-bold px-1.5 py-0.2 rounded-full bg-disha-purple text-white">
                            You
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          {player.correctCount || 0}/{totalQuestions} ({accuracy}%)
                        </span>
                        {player.streak >= 2 && (
                          <span className="flex items-center gap-0.5 text-orange-600 dark:text-orange-400 font-semibold">
                            <Flame className="w-3 h-3 fill-current" />
                            {player.streak} streak
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-base font-black text-disha-purple dark:text-amber-400">
                      {player.score}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-bold uppercase">
                      pts
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="show"
          className="space-y-2.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={pressSpring}
            onClick={onRematch}
            className="w-full min-h-[54px] flex items-center justify-center gap-2 px-6 rounded-2xl bg-gradient-to-r from-disha-purple to-disha-purple-deep text-white font-extrabold text-sm shadow-lg shadow-disha-purple/30 border border-disha-purple-light/50 hover:brightness-110 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Rematch</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={pressSpring}
            onClick={handleShareResult}
            className="w-full min-h-[52px] flex items-center justify-center gap-2 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-700 text-white font-extrabold text-sm shadow-md shadow-emerald-600/25 border border-emerald-400/40 hover:brightness-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/40 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share Result on WhatsApp</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={pressSpring}
            onClick={onExit}
            className="w-full min-h-[52px] flex items-center justify-center gap-2 px-6 rounded-2xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-700 dark:text-slate-50 font-bold text-sm border border-slate-300 dark:border-ink-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Return to Home</span>
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
};
