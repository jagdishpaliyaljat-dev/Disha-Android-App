import React, { useState } from "react";
import {
  Timer,
  Flame,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
  Trophy,
  Users,
  X,
  ArrowLeft,
} from "lucide-react";
import { motion } from "motion/react";
import { fadeUp, pressSpring } from "../../utils/motionPresets";
import type { BattlePlayer, BattleQuestion } from "./types";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { BattleAvatar } from "./BattleAvatar";
import { getCombinedSubjects } from "../../utils/questionsStorage";
import { formatStructuredQuestion } from "../../utils/questionFormatter";

interface BattleArenaViewProps {
  question: BattleQuestion;
  questionIndex: number;
  totalQuestions: number;
  timeRemainingSec: number;
  maxTimeSec: number;
  players: BattlePlayer[];
  myPlayerId: string;
  selectedOption: number | null;
  hasLockedAnswer: boolean;
  isRevealing: boolean;
  onSelectOption: (optionIndex: number) => void;
  onSendEmoji: (emoji: string) => void;
  onLeaveRoom?: () => void;
}

const OPTION_LETTERS = ["A", "B", "C", "D"];
const QUICK_EMOJIS = ["🔥", "🎯", "⚡", "👏", "🤯"];

/**
 * Formats a clean human-readable category/subject label,
 * eliminating raw database IDs like "Subj-1793126120889-Ojzu2".
 */
export function formatCategoryLabel(category?: string): string {
  if (!category || category === "all" || category === "General" || category.toLowerCase() === "all") {
    return "राजस्थान ज्ञान";
  }
  // Check if it's a raw database ID like Subj-... or ch-... or top-...
  if (/^(Subj|ch|top|q|test)-/i.test(category) || category.includes("Subj-") || category.includes("ch-") || category.includes("top-")) {
    try {
      const subjects = getCombinedSubjects();
      const match = subjects.find((s) => s.id === category || category.includes(s.id));
      if (match) return match.hindiName || match.name || "राजस्थान ज्ञान";
    } catch {
      // safe fallback
    }
    return "राजस्थान ज्ञान";
  }
  return category;
}

export const BattleArenaView: React.FC<BattleArenaViewProps> = ({
  question,
  questionIndex,
  totalQuestions,
  timeRemainingSec,
  maxTimeSec,
  players,
  myPlayerId,
  selectedOption,
  hasLockedAnswer,
  isRevealing,
  onSelectOption,
  onSendEmoji,
  onLeaveRoom,
}) => {
  const [showAllRanks, setShowAllRanks] = useState(false);
  const safePlayers = Array.isArray(players) ? players : [];
  const myPlayer = safePlayers.find((p) => p.id === myPlayerId);
  const safeMaxTime = Math.max(1, Number(maxTimeSec) || 10);
  const safeOptions = Array.isArray(question?.options) ? question.options : [];
  const safeQuestionText = String(question?.text || (question as any)?.question || "");

  // Sorted players by score for live ranking
  const sortedPlayers = [...safePlayers].sort((a, b) => (b.score || 0) - (a.score || 0));
  const myRank = Math.max(1, sortedPlayers.findIndex((p) => p.id === myPlayerId) + 1);

  // Timer calculation
  const timeFraction = Math.max(0, Math.min(1, (Number(timeRemainingSec) || 0) / safeMaxTime));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - timeFraction * circumference;

  let timerColor = "#10B981"; // Emerald
  if (timeRemainingSec <= 3) {
    timerColor = "#EF4444"; // Red
  } else if (timeRemainingSec <= 6) {
    timerColor = "#F59E0B"; // Amber
  }

  return (
    <div className="flex flex-col h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none overflow-hidden relative">
      {/* 1. TOP BRAND HUD: Minimal Royal Glass Header */}
      <div className="relative bg-gradient-to-r from-disha-purple-deep via-disha-purple to-[#8B5CF6] dark:from-[#2D1B54] dark:via-[#3B2A72] dark:to-ink-800 text-white px-3.5 sm:px-5 pt-3 pb-3 shadow-lg shadow-disha-purple/25 border-b border-white/15 rounded-b-[26px] shrink-0 select-none overflow-hidden">
        {/* Soft brand glow accents */}
        <div className="absolute -top-10 -right-6 w-36 h-36 rounded-full bg-white/10 blur-2xl pointer-events-none" aria-hidden="true" />
        <div className="absolute -bottom-12 -left-8 w-32 h-32 rounded-full bg-amber-300/15 blur-2xl pointer-events-none" aria-hidden="true" />
        {/* Top Info Bar */}
        <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {/* On-screen Back / Leave Room Button */}
            {onLeaveRoom && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onLeaveRoom();
                }}
                className="p-1 sm:p-1.5 rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition text-white border border-white/20 shadow-xs shrink-0 cursor-pointer"
                title="Leave Battle"
                aria-label="Leave Battle"
              >
                <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
              </button>
            )}

            {/* Question Counter Pill */}
            <span className="text-[11px] sm:text-xs font-black font-mono px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-white border border-white/20 shadow-xs tabular-nums uppercase tracking-wider shrink-0">
              Q {questionIndex + 1} / {totalQuestions}
            </span>

            {/* Clean Category Badge (No raw Subj- IDs!) */}
            <span className="text-[11px] font-bold text-amber-200/95 font-hindi bg-amber-400/15 backdrop-blur-md px-2.5 py-1 rounded-full border border-amber-300/30 truncate max-w-[140px] sm:max-w-xs shadow-xs">
              {formatCategoryLabel(question.category)}
            </span>
          </div>

          {/* My Live Rank Button */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={pressSpring}
            onClick={() => {
              triggerHaptic("light");
              playClickSound();
              setShowAllRanks(true);
            }}
            className="flex items-center gap-1.5 min-h-11 px-3.5 py-1.5 rounded-full bg-amber-400 text-slate-950 text-[11px] sm:text-xs font-black border border-amber-300/60 shadow-md shadow-amber-500/25 cursor-pointer shrink-0"
            title="View Live Leaderboard"
            aria-label={`View live leaderboard, your rank ${myRank} of ${players.length}`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span>Rank #{myRank}</span>
            <span className="text-slate-700 font-mono text-[11px]">({players.length})</span>
          </motion.button>
        </div>

        {/* Live Mini Leaderboard Strip */}
        <div className="relative z-10 flex items-center gap-2 overflow-x-auto py-1 scrollbar-none no-scrollbar">
          {sortedPlayers.slice(0, 8).map((player, idx) => {
            const isMe = player.id === myPlayerId;
            const isFirst = idx === 0;
            return (
              <motion.div
                key={player.id}
                layout
                initial={{ opacity: 0, scale: 0.85, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs whitespace-nowrap border shrink-0 ${
                  isMe
                    ? "bg-amber-400 text-slate-950 border-amber-300 font-black shadow-md shadow-amber-500/20 ring-2 ring-amber-400/30"
                    : "bg-white/10 backdrop-blur-md border-white/15 text-white/95 font-semibold"
                }`}
              >
                <span className={`text-[11px] font-black font-mono ${isMe ? "text-slate-900" : isFirst ? "text-amber-300" : "text-white/60"}`}>
                  #{idx + 1}
                </span>

                <div className="relative inline-flex items-center">
                  <BattleAvatar avatar={player.avatar} name={player.name} size="sm" />
                  {player.lastAnswer?.questionIndex === questionIndex && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border border-slate-900 ring-1 ring-emerald-300 shadow-xs animate-pulse"
                      title="Answer locked"
                    />
                  )}
                </div>

                <span className="max-w-[70px] sm:max-w-[85px] truncate text-xs">
                  {player.name}
                </span>

                <span className={`font-mono font-black text-xs ${isMe ? "text-slate-950" : "text-amber-300"}`}>
                  {player.score}
                </span>

                {player.streak >= 2 && (
                  <span className={`flex items-center text-[11px] font-black ${isMe ? "text-orange-950" : "text-orange-400"}`}>
                    <Flame className="w-3 h-3 fill-current inline" />
                    {player.streak}
                  </span>
                )}
              </motion.div>
            );
          })}

          {sortedPlayers.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAllRanks(true)}
              className="text-[11px] font-bold text-amber-300 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 whitespace-nowrap border border-white/15 cursor-pointer shrink-0"
            >
              +{sortedPlayers.length - 8} more
            </button>
          )}
        </div>

        {/* Sleek Gradient Progress Bar */}
        <div className="relative z-10 w-full bg-black/25 dark:bg-black/40 h-1.5 rounded-full mt-2.5 overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-amber-400 via-disha-purple-light to-white rounded-full shadow-[0_0_10px_rgba(245,158,11,0.5)]"
            initial={{ width: "0%" }}
            animate={{ width: `${((questionIndex + 1) / totalQuestions) * 100}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 24 }}
          />
        </div>
      </div>

      {/* 2. MAIN BATTLE ARENA CANVAS */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-3 sm:py-4 flex flex-col justify-between max-w-3xl mx-auto w-full pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <motion.div key={questionIndex} variants={fadeUp} initial="hidden" animate="show">
          {/* Circular Countdown Timer (Refined Minimal Design) */}
          <div className="flex flex-col items-center justify-center my-1.5 sm:my-2">
            <div className="relative w-16 h-16 sm:w-18 sm:h-18 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90 drop-shadow-sm" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  className="stroke-slate-200 dark:stroke-ink-700"
                  strokeWidth="4"
                  fill="transparent"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={radius}
                  stroke={timerColor}
                  strokeWidth="4"
                  fill="transparent"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  className="transition-ui duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
                <motion.span
                  key={timeRemainingSec}
                  initial={{ scale: 1.3, opacity: 0.5 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 500, damping: 28 }}
                  className={`text-2xl sm:text-3xl font-black font-mono tabular-nums ${
                    timeRemainingSec <= 3
                      ? "text-rose-500 dark:text-rose-400"
                      : "text-slate-900 dark:text-white"
                  }`}
                  aria-live="off"
                >
                  {timeRemainingSec}
                </motion.span>
              </div>
            </div>

            {/* Speed Bonus Pill */}
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20">
              <Sparkles className="w-3 h-3 text-amber-500 fill-current" />
              <span>Faster Answer = More Points</span>
            </span>
          </div>

          {/* Premium Question Text Card */}
          <div className="bg-white dark:bg-ink-800 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200/90 dark:border-ink-600 mt-2 relative overflow-hidden">
            {/* Subtle Brand Accent line */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-disha-purple via-disha-purple-light to-disha-purple opacity-75" />
            {(() => {
              const structured = formatStructuredQuestion(safeQuestionText);
              if (!structured.isStructured) {
                return (
                  <h3 className="text-base sm:text-lg font-bold font-hindi text-slate-900 dark:text-slate-50 leading-relaxed text-center break-words [overflow-wrap:anywhere]">
                    {safeQuestionText}
                  </h3>
                );
              }
              return (
                <div className="space-y-2.5 text-left font-hindi break-words [overflow-wrap:anywhere]">
                  {structured.intro && (
                    <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug">
                      {structured.intro}
                    </p>
                  )}
                  <div className="space-y-1.5">
                    {structured.items.map((item, sIdx) => (
                      <div
                        key={sIdx}
                        className="flex items-start gap-2 p-2 sm:p-2.5 rounded-xl bg-slate-50 dark:bg-ink-700/80 border border-slate-200/80 dark:border-ink-600"
                      >
                        <span className="text-xs font-black text-disha-purple dark:text-disha-purple-light bg-disha-purple/10 dark:bg-disha-purple/25 px-1.5 py-0.5 rounded-md shrink-0 mt-0.5">
                          {item.label}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                          {item.text}
                        </span>
                      </div>
                    ))}
                  </div>
                  {structured.outro && (
                    <p className="text-xs sm:text-sm font-extrabold text-disha-purple dark:text-disha-purple-light pt-0.5">
                      {structured.outro}
                    </p>
                  )}
                </div>
              );
            })()}
          </div>
        </motion.div>

        {/* 3. MCQ OPTIONS TILES (Brand Colors, Tactile Minimal Polish) */}
        <motion.div
          key={`options-${questionIndex}`}
          className="space-y-2.5 sm:space-y-3 my-3"
          role="group"
          aria-label="Answer options"
        >
          {safeOptions.map((option, idx) => {
            const isSelected = selectedOption !== null && Number(selectedOption) === Number(idx);
            const isCorrect = Number(idx) === Number(question.correctIndex);

            // Clean leading redundant option prefixes like "A. " or "(1) "
            const cleanOption = String(option || "")
              .replace(/^(?:[A-Da-d1-4][\.\)\:\-]\s*|\([A-Da-d1-4]\)\s*|[क-घ][\.\)\:\-]\s*)/, "")
              .trim() || String(option || "");

            let cardStyles = "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 text-slate-900 dark:text-slate-100 hover:border-disha-purple/50 hover:bg-disha-purple/5 shadow-xs";
            let badgeStyles = "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-ink-600";

            if (isRevealing) {
              if (isCorrect) {
                cardStyles = "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 ring-2 ring-emerald-500/30 text-emerald-950 dark:text-emerald-100 font-black shadow-md shadow-emerald-500/10";
                badgeStyles = "bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/30";
              } else if (isSelected && !isCorrect) {
                cardStyles = "bg-rose-50 dark:bg-rose-950/30 border-rose-500 ring-2 ring-rose-500/20 text-rose-950 dark:text-rose-100 font-bold line-through opacity-85";
                badgeStyles = "bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-600/30";
              } else {
                cardStyles = "bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-50";
                badgeStyles = "bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-800";
              }
            } else if (isSelected) {
              cardStyles = "bg-gradient-to-r from-disha-purple to-disha-purple-deep border-disha-purple-deep ring-4 ring-disha-purple/25 text-white font-black shadow-lg shadow-disha-purple/35";
              badgeStyles = "bg-white/25 text-white border-white/50 backdrop-blur-sm shadow-sm";
            }

            const optionState = isRevealing
              ? isCorrect
                ? "correct"
                : isSelected
                  ? "wrong"
                  : "dim"
              : isSelected
                ? "selected"
                : "default";

            return (
              <motion.button
                key={idx}
                type="button"
                disabled={hasLockedAnswer || isRevealing}
                initial={{ opacity: 0, y: 16 }}
                animate={
                  isRevealing && isSelected && !isCorrect
                    ? { opacity: 1, y: 0, x: [0, -9, 9, -6, 6, 0] }
                    : isRevealing && isCorrect
                      ? { opacity: 1, y: 0, x: 0, scale: [1, 1.025, 1] }
                      : { opacity: 1, y: 0, x: 0, scale: 1 }
                }
                transition={
                  isRevealing
                    ? { duration: 0.45, ease: "easeInOut" }
                    : {
                        type: "spring" as const,
                        stiffness: 380,
                        damping: 30,
                        delay: idx * 0.055,
                      }
                }
                whileTap={hasLockedAnswer || isRevealing ? undefined : { scale: 0.97 }}
                onClick={() => {
                  playClickSound();
                  triggerHaptic("light");
                  onSelectOption(idx);
                }}
                data-option-state={optionState}
                aria-label={`Option ${OPTION_LETTERS[idx]}: ${cleanOption}`}
                aria-pressed={isSelected}
                className={`w-full min-h-[60px] sm:min-h-[64px] flex items-center justify-between p-3 sm:p-3.5 rounded-[20px] border-2 text-left relative overflow-hidden focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-disha-purple/40 disabled:cursor-default ${!hasLockedAnswer && !isRevealing ? "cursor-pointer" : ""} ${cardStyles}`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0 mr-2">
                  <span className={`w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-2xl flex items-center justify-center font-mono font-black text-sm sm:text-base ${badgeStyles}`}>
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="font-hindi text-sm sm:text-base font-bold leading-snug break-words [overflow-wrap:anywhere] flex-1">
                    {cleanOption}
                  </span>
                </div>

                {/* Status Indicator Icon */}
                <div className="shrink-0">
                  {isRevealing ? (
                    isCorrect ? (
                      <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/40 animate-bounce">
                        <CheckCircle2 className="w-4.5 h-4.5" />
                      </div>
                    ) : isSelected ? (
                      <div className="w-7 h-7 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-500/30">
                        <XCircle className="w-4.5 h-4.5" />
                      </div>
                    ) : null
                  ) : isSelected ? (
                    <span className="text-[11px] font-black text-disha-purple bg-white px-2.5 py-1 rounded-full shadow-sm whitespace-nowrap">
                      Locked ✓
                    </span>
                  ) : null}
                </div>
              </motion.button>
            );
          })}
        </motion.div>

        {/* 4. FLOATING QUICK REACTION EMOJIS */}
        <div className="flex items-center justify-center gap-2 py-1.5 px-3 rounded-full bg-white/80 dark:bg-ink-800/80 backdrop-blur-md border border-slate-200 dark:border-ink-600 shadow-sm mx-auto w-fit select-none">
          {QUICK_EMOJIS.map((emoji) => (
            <motion.button
              key={emoji}
              type="button"
              whileTap={{ scale: 1.25 }}
              transition={pressSpring}
              onClick={() => onSendEmoji(emoji)}
              className="w-11 h-11 flex items-center justify-center text-lg rounded-2xl hover:bg-slate-100 dark:hover:bg-ink-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
              title={`React ${emoji}`}
              aria-label={`Send reaction ${emoji}`}
            >
              {emoji}
            </motion.button>
          ))}
        </div>
      </div>

      {/* 5. REVEAL OVERLAY FOOTER */}
      {isRevealing && (
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 30 }}
          className="bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl max-w-3xl mx-auto w-full rounded-t-[28px]"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              {selectedOption !== null && Number(selectedOption) === Number(question.correctIndex) ? (
                <span className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70 px-3.5 py-1.5 rounded-full border border-emerald-300 dark:border-emerald-700 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Great Job! Correct (+{myPlayer?.lastAnswer?.pointsEarned || 100} pts)</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-rose-800 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/70 px-3.5 py-1.5 rounded-full border border-rose-300 dark:border-rose-700 shadow-xs">
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Incorrect (+0 pts)</span>
                </span>
              )}
            </div>

            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 font-hindi">
              अगला प्रश्न आ रहा है...
            </span>
          </div>

          {question.explanation && (
            <div className="bg-disha-purple/5 dark:bg-disha-purple/10 p-3 rounded-2xl border border-disha-purple/20 text-xs font-hindi font-medium text-slate-800 dark:text-slate-200 flex items-start gap-2.5 mt-2">
              <HelpCircle className="w-4 h-4 text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5" />
              <span className="leading-relaxed">{question.explanation}</span>
            </div>
          )}
        </motion.div>
      )}

      {/* 6. SLIDE-OVER MODAL FOR ALL PLAYERS' LIVE RANKING */}
      {showAllRanks && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex flex-col justify-end animate-in fade-in duration-200">
          <motion.div
            initial={{ y: 56, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="bg-white dark:bg-ink-800 rounded-t-[32px] max-h-[82%] flex flex-col overflow-hidden shadow-2xl border-t border-slate-200 dark:border-ink-600 max-w-2xl mx-auto w-full"
          >
            <div className="p-4 sm:p-5 bg-gradient-to-r from-disha-purple-deep via-disha-purple to-[#8B5CF6] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-900 flex items-center justify-center font-bold shadow-sm">
                  <Trophy className="w-5 h-5 text-slate-950" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider">
                    Live Leaderboard
                  </h3>
                  <p className="text-[11px] text-amber-200/80 font-bold">
                    {sortedPlayers.length} Aspirants Competing
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAllRanks(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close leaderboard"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 sm:p-4 overflow-y-auto space-y-2 flex-1">
              {sortedPlayers.map((p, idx) => {
                const isMe = p.id === myPlayerId;
                const podiumEmoji = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : null;

                return (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(idx, 8) * 0.04, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex items-center justify-between p-3 rounded-2xl border ${
                      isMe
                        ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple/60 dark:border-disha-purple-light/60 font-bold ring-2 ring-disha-purple/25 shadow-xs"
                        : "bg-slate-50 dark:bg-ink-700 border-slate-200 dark:border-ink-600"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-center font-mono font-black text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {podiumEmoji || `#${idx + 1}`}
                      </span>
                      <BattleAvatar avatar={p.avatar} name={p.name} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                            {p.name}
                          </span>
                          {isMe && (
                            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-disha-purple text-white shrink-0">
                              You
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right flex items-center gap-2.5 shrink-0 ml-2">
                      {p.streak >= 2 && (
                        <span className="text-[11px] text-orange-500 dark:text-orange-400 font-black flex items-center gap-0.5">
                          <Flame className="w-3.5 h-3.5 fill-current" />
                          {p.streak}
                        </span>
                      )}
                      <span className="text-sm sm:text-base font-black font-mono text-disha-purple dark:text-disha-purple-light">
                        {p.score} pts
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
