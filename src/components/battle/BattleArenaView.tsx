import React, { useMemo, useState } from "react";
import {
  Timer,
  Flame,
  CheckCircle2,
  XCircle,
  Trophy,
  X,
  ArrowLeft,
} from "lucide-react";
import { motion } from "motion/react";
import { fadeUp, pressSpring } from "../../utils/motionPresets";
import type { BattlePlayer, BattleQuestion } from "./types";
import { triggerHaptic, playClickSound } from "../../utils/audioFeedback";
import { BattleAvatar } from "./BattleAvatar";
import { AppIcon } from "../ui/AppIcon";
import { getCombinedSubjects } from "../../utils/questionsStorage";
import { formatStructuredQuestion } from "../../utils/questionFormatter";
import { RichText } from "../RichText";
import { QuestionTable } from "../QuestionTable";
import { MatchFollowingBlock } from "../MCQQuestionBlocks";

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
  totalParticipants?: number;
  myServerRank?: number | null;
  myServerEntry?: BattlePlayer | null;
  isLateJoin?: boolean;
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
  totalParticipants,
  myServerRank,
  myServerEntry,
  isLateJoin = false,
  onSelectOption,
  onSendEmoji,
  onLeaveRoom,
}) => {
  const [showAllRanks, setShowAllRanks] = useState(false);
  const safePlayers = useMemo(() => (Array.isArray(players) ? players : []), [players]);
  const myPlayer = safePlayers.find((p) => p.id === myPlayerId) || myServerEntry || undefined;
  const safeMaxTime = Math.max(1, Number(maxTimeSec) || 10);
  const safeOptions = Array.isArray(question?.options) ? question.options : [];
  const safeQuestionText = String(question?.text || (question as any)?.question || "");

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showAllRanks) {
        if (e.key === "Escape") {
          e.stopPropagation();
          setShowAllRanks(false);
        }
        return;
      }
      if (hasLockedAnswer || isRevealing) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toUpperCase();
      const idxMap: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, A: 0, B: 1, C: 2, D: 3 };
      if (key in idxMap && idxMap[key] < safeOptions.length) {
        e.preventDefault();
        playClickSound();
        triggerHaptic("light");
        onSelectOption(idxMap[key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showAllRanks, hasLockedAnswer, isRevealing, safeOptions.length, onSelectOption]);

  // Sorted players by score for live ranking (memoized for mega battles)
  const sortedPlayers = useMemo(
    () => [...safePlayers].sort((a, b) => (a.rank && b.rank ? a.rank - b.rank : (b.score || 0) - (a.score || 0))),
    [safePlayers]
  );
  const localRank = Math.max(1, sortedPlayers.findIndex((p) => p.id === myPlayerId) + 1);
  const myRank = myServerRank && myServerRank > 0 ? myServerRank : localRank;
  const displayParticipantCount = Math.max(sortedPlayers.length, Number(totalParticipants || 0));
  const isMeInTopList = sortedPlayers.some((p) => p.id === myPlayerId);

  // Timer calculation — slim bar, colour shifts only near the end
  const timeFraction = Math.max(0, Math.min(1, (Number(timeRemainingSec) || 0) / safeMaxTime));
  const isUrgent = Number(timeRemainingSec) <= 3;
  const timerBarColor = isUrgent
    ? "#EF4444"
    : Number(timeRemainingSec) <= 6
      ? "#F59E0B"
      : "#6D28D9";

  return (
    <div className="flex flex-col h-full bg-[var(--disha-bg-canvas)] text-slate-900 dark:text-slate-50 select-none overflow-hidden relative">
      {/* 1. FLAT HEADER — back · question/meta · timer + rank */}
      <header className="shrink-0 border-b border-[var(--disha-border-subtle)] dark:border-ink-600">
        <div className="flex items-center gap-1 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-4">
          {onLeaveRoom && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onLeaveRoom();
              }}
              className="w-11 h-11 -ml-1.5 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
              title="Leave Battle"
              aria-label="Leave Battle"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          <div className="flex-1 min-w-0 px-1">
            <p className="text-sm font-bold tabular-nums leading-tight">
              Q {questionIndex + 1} <span className="text-slate-600 dark:text-slate-400 font-medium">/ {totalQuestions}</span>
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 font-hindi truncate leading-tight">
              {formatCategoryLabel(question.category)}
            </p>
          </div>

          <span
            className={`flex items-center gap-1 shrink-0 px-1 tabular-nums ${
              isUrgent ? "text-rose-500" : "text-slate-900 dark:text-slate-50"
            }`}
            aria-label={`${timeRemainingSec} seconds remaining`}
          >
            <Timer className={`w-4 h-4 ${isUrgent ? "text-rose-500" : "text-slate-600 dark:text-slate-400"}`} aria-hidden="true" />
            <span className="tabular-nums text-base font-bold">{timeRemainingSec}</span>
          </span>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={pressSpring}
            onClick={() => {
              triggerHaptic("light");
              playClickSound();
              setShowAllRanks(true);
            }}
            className="flex items-center gap-1.5 min-h-11 px-3.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light text-xs font-bold border border-disha-purple/20 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
            title="View Live Leaderboard"
            aria-label={`View live leaderboard, your rank ${myRank} of ${displayParticipantCount}`}
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Rank #{myRank}</span>
            <span className="opacity-75 tabular-nums text-xs">({displayParticipantCount.toLocaleString()})</span>
          </motion.button>
        </div>
        {isLateJoin && (
          <div className="px-4 pb-1.5 flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/20">
            <span>Late Join • Missed questions counted as 0 pts</span>
          </div>
        )}

        {/* Time-remaining bar */}
        <div className="h-[3px] bg-slate-100 dark:bg-ink-700" role="progressbar" aria-valuenow={Number(timeRemainingSec)} aria-valuemin={0} aria-valuemax={safeMaxTime} aria-label="Time remaining">
          <motion.div
            className="h-full"
            style={{ backgroundColor: timerBarColor }}
            initial={{ width: "100%" }}
            animate={{ width: `${timeFraction * 100}%` }}
            transition={{ duration: 0.3, ease: "linear" }}
          />
        </div>

        {/* Compact live strip — top players at a glance, tap Rank for all */}
        <div className="flex items-center gap-2 overflow-x-auto px-4 py-2 scrollbar-none no-scrollbar">
          <span className="flex items-center gap-1.5 shrink-0 text-xs font-bold text-slate-600 dark:text-slate-400 uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Live
          </span>
          {sortedPlayers.slice(0, 8).map((player, idx) => {
            const isMe = player.id === myPlayerId;
            return (
              <motion.span
                key={player.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className={`flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs whitespace-nowrap border shrink-0 ${
                  isMe
                    ? "bg-disha-purple text-white border-transparent font-bold"
                    : "bg-slate-50 dark:bg-ink-800 border-[var(--disha-border-subtle)] dark:border-ink-600 text-slate-600 dark:text-slate-300"
                }`}
              >
                <span className={`text-xs  tabular-nums ${isMe ? "text-white/80" : "text-slate-600 dark:text-slate-400"}`}>
                  {idx + 1}
                </span>
                <span className="relative inline-flex">
                  <BattleAvatar avatar={player.avatar} name={player.name} size="sm" />
                  {player.lastAnswer?.questionIndex === questionIndex && (
                    <span
                      className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-emerald-500 rounded-full border border-white dark:border-ink-900"
                      title="Answer locked"
                    />
                  )}
                </span>
                <span className="max-w-[64px] truncate">{player.name}</span>
                <span className={` font-bold tabular-nums ${isMe ? "text-white" : "text-slate-900 dark:text-slate-50"}`}>
                  {player.score}
                </span>
                {player.streak >= 2 && (
                  <span className={`flex items-center text-xs font-bold ${isMe ? "text-amber-300" : "text-orange-600 dark:text-orange-400"}`}>
                    <Flame className="w-3 h-3 fill-current inline" aria-hidden="true" />
                    {player.streak}
                  </span>
                )}
              </motion.span>
            );
          })}
          {sortedPlayers.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAllRanks(true)}
              className="min-h-[44px] text-xs font-semibold text-disha-purple dark:text-disha-purple-light px-3 py-2 whitespace-nowrap cursor-pointer shrink-0 transition-ui"
            >
              +{sortedPlayers.length - 8} more
            </button>
          )}
        </div>
      </header>

      {/* 2. QUESTION + OPTIONS — flat, question-first */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-5 pb-4 max-w-3xl mx-auto w-full">
        <motion.div key={questionIndex} variants={fadeUp} initial="hidden" animate="show">
          {(() => {
            const structured = formatStructuredQuestion(safeQuestionText);
            const qExtra = question as BattleQuestion & {
              table?: Parameters<typeof QuestionTable>[0]["table"];
              tableData?: Parameters<typeof QuestionTable>[0]["table"];
              matchTable?: { leftTitle?: string; rightTitle?: string; rows?: { left: string; right: string }[] };
            };
            const tableData = qExtra.table || qExtra.tableData;
            const matchTable = qExtra.matchTable;
            const hasDbMatchTable = Boolean(matchTable && Array.isArray(matchTable.rows) && matchTable.rows.length > 0);
            const displayMatchTable = hasDbMatchTable ? matchTable : structured.matchTable;
            return (
              <div className="space-y-2.5 font-hindi break-words [overflow-wrap:anywhere]">
                {!structured.isStructured ? (
                  <h3 className="text-lg font-semibold font-hindi text-slate-900 dark:text-slate-50 leading-relaxed break-words [overflow-wrap:anywhere]">
                    <RichText text={safeQuestionText} enablePronunciation={false} />
                  </h3>
                ) : (
                  <>
                    {structured.intro && (
                      <div className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-relaxed">
                        <RichText text={structured.intro} enablePronunciation={false} />
                      </div>
                    )}
                    {!(structured.matchTable && structured.matchTable.rows.length > 0) && (
                      <div className="space-y-2">
                        {structured.items.map((item, sIdx) => (
                          <div
                            key={sIdx}
                            className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-100/70 dark:bg-ink-900/70"
                          >
                            <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light bg-disha-purple/10 dark:bg-disha-purple/25 px-2 py-0.5 rounded-full shrink-0 mt-0.5">
                              {item.label}
                            </span>
                            <div className="text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line flex-1 min-w-0">
                              <RichText text={item.text} enablePronunciation={false} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {structured.outro && (
                      <div className="text-sm font-semibold text-disha-purple dark:text-disha-purple-light">
                        <RichText text={structured.outro} enablePronunciation={false} />
                      </div>
                    )}
                  </>
                )}
                {displayMatchTable && Array.isArray(displayMatchTable.rows) && displayMatchTable.rows.length > 0 && (
                  <MatchFollowingBlock
                    leftTitle={displayMatchTable.leftTitle}
                    rightTitle={displayMatchTable.rightTitle}
                    rows={displayMatchTable.rows}
                  />
                )}
                {tableData && <QuestionTable table={tableData} />}
              </div>
            );
          })()}
        </motion.div>

        <motion.div
          key={`options-${questionIndex}`}
          className="space-y-2.5 mt-5"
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

            let cardStyles = "bg-white dark:bg-ink-800 border-[var(--disha-border-subtle)] dark:border-ink-600 text-slate-900 dark:text-slate-100 shadow-none hover:border-disha-purple/40";
            let badgeStyles = "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300";

            if (isRevealing) {
              if (isCorrect) {
                cardStyles = "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold shadow-none";
                badgeStyles = "bg-emerald-600 text-white";
              } else if (isSelected && !isCorrect) {
                cardStyles = "bg-rose-50 dark:bg-rose-950/30 border-rose-400 text-rose-950 dark:text-rose-100 shadow-none opacity-90";
                badgeStyles = "bg-rose-600 text-white";
              } else {
                cardStyles = "bg-white dark:bg-ink-800 border-[var(--disha-border-subtle)] dark:border-ink-600 text-[var(--disha-text-muted)] dark:text-slate-500 shadow-none opacity-50";
                badgeStyles = "bg-slate-100 dark:bg-ink-700 text-[var(--disha-text-muted)] dark:text-slate-500";
              }
            } else if (isSelected) {
              cardStyles = "bg-disha-purple border-disha-purple text-white font-bold shadow-none";
              badgeStyles = "bg-white/20 text-white";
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
                initial={{ opacity: 0, y: 10 }}
                animate={
                  isRevealing && isSelected && !isCorrect
                    ? { opacity: 1, y: 0, x: [0, -7, 7, -4, 4, 0] }
                    : isRevealing && isCorrect
                      ? { opacity: 1, y: 0, x: 0, scale: [1, 1.015, 1] }
                      : { opacity: 1, y: 0, x: 0, scale: 1 }
                }
                transition={
                  isRevealing
                    ? { duration: 0.4, ease: "easeInOut" }
                    : {
                        type: "spring" as const,
                        stiffness: 380,
                        damping: 32,
                        delay: idx * 0.05,
                      }
                }
                whileTap={hasLockedAnswer || isRevealing ? undefined : { scale: 0.98 }}
                onClick={() => {
                  playClickSound();
                  triggerHaptic("light");
                  onSelectOption(idx);
                }}
                data-option-state={optionState}
                aria-label={`Option ${OPTION_LETTERS[idx]}: ${cleanOption}`}
                aria-pressed={isSelected}
                className={`w-full min-h-[60px] sm:min-h-[64px] flex items-center justify-between gap-3 p-3.5 rounded-[20px] border text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/60 disabled:cursor-default ${!hasLockedAnswer && !isRevealing ? "cursor-pointer" : ""} ${cardStyles}`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center tabular-nums font-bold text-sm ${badgeStyles}`}>
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="font-hindi text-base leading-snug break-words [overflow-wrap:anywhere] flex-1">
                    <RichText text={cleanOption} inline enablePronunciation={false} />
                  </span>
                </div>

                <div className="shrink-0">
                  {isRevealing ? (
                    isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : isSelected ? (
                      <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    ) : null
                  ) : isSelected ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold bg-white/20 text-white px-2.5 py-1 rounded-full whitespace-nowrap">
                      <AppIcon name="check-circle" size={14} /> Locked
                    </span>
                  ) : null}
                </div>
              </motion.button>
            );
          })}
        </motion.div>

        {/* Quick reactions — borderless ghost row */}
        <div className="flex items-center justify-center gap-1 pt-4" aria-label="Quick reactions">
          {QUICK_EMOJIS.map((emoji) => (
            <motion.button
              key={emoji}
              type="button"
              whileTap={{ scale: 1.2 }}
              transition={pressSpring}
              onClick={() => onSendEmoji(emoji)}
              className="w-11 h-11 flex items-center justify-center text-lg rounded-full hover:bg-slate-100 dark:hover:bg-ink-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
              title={`React ${emoji}`}
              aria-label={`Send reaction ${emoji}`}
            >
              {emoji}
            </motion.button>
          ))}
        </div>
      </div>

      {/* 3. REVEAL FOOTER — flat sheet */}
      {isRevealing && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 30 }}
          className="shrink-0 bg-white dark:bg-ink-800 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] max-w-3xl mx-auto w-full"
        >
          <div className="flex items-center justify-between gap-2">
            {selectedOption !== null && Number(selectedOption) === Number(question.correctIndex) ? (
              <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-full">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Great Job! Correct (+{myPlayer?.lastAnswer?.pointsEarned || 100} pts)</span>
              </span>
            ) : selectedOption === null ? (
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-ink-700 px-3 py-1.5 rounded-full">
                <Timer className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Time&apos;s Up (+0 pts)</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 rounded-full">
                <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>Incorrect (+0 pts)</span>
              </span>
            )}
            <span className="text-xs text-slate-600 dark:text-slate-400 shrink-0">
              Next question coming up…
            </span>
          </div>

          {question.explanation && (
            <div className="mt-2.5 bg-slate-100/70 dark:bg-ink-900/70 p-3 rounded-xl text-xs font-hindi text-slate-600 dark:text-slate-300 leading-relaxed">
              <RichText text={question.explanation} enablePronunciation={false} />
            </div>
          )}
        </motion.div>
      )}

      {/* 4. FLAT BOTTOM SHEET — all players' live ranking */}
      {showAllRanks && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex flex-col justify-end animate-in fade-in duration-200"
          onClick={() => setShowAllRanks(false)}
        >
          <motion.div
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--disha-bg-surface)] rounded-t-[20px] max-h-[82%] flex flex-col overflow-hidden border-t border-[var(--disha-border-subtle)] dark:border-ink-600 max-w-2xl mx-auto w-full"
            role="dialog"
            aria-modal="true"
            aria-label="Live leaderboard"
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-[var(--disha-border-subtle)] dark:border-ink-600 shrink-0">
              <div>
                <h3 className="text-sm font-bold">Live Leaderboard</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {displayParticipantCount.toLocaleString()} Aspirants Competing
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllRanks(false)}
                className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple/50"
                aria-label="Close leaderboard"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1">
              {sortedPlayers.map((p, idx) => {
                const isMe = p.id === myPlayerId;
                return (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx, 8) * 0.03, ease: [0.22, 1, 0.36, 1] }}
                    className={`relative flex items-center gap-3 px-5 py-3 border-b border-slate-100 dark:border-ink-600/50 last:border-0 ${isMe ? "bg-disha-purple/5 dark:bg-disha-purple/15" : ""}`}
                  >
                    {isMe && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-disha-purple" />}
                    <span className="w-8 text-center  tabular-nums text-xs text-slate-600 dark:text-slate-400 shrink-0">
                      #{p.rank || idx + 1}
                    </span>
                    <BattleAvatar avatar={p.avatar} name={p.name} size="md" />
                    <span className="flex-1 min-w-0 flex items-center gap-1.5">
                      <span className="text-sm font-semibold truncate">{p.name}</span>
                      {p.isGuest && (
                        <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 shrink-0">
                          Guest
                        </span>
                      )}
                      {isMe && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light shrink-0">
                          You
                        </span>
                      )}
                    </span>
                    {p.streak >= 2 && (
                      <span className="text-xs text-orange-600 dark:text-orange-400 font-bold flex items-center gap-0.5 shrink-0">
                        <Flame className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        {p.streak}
                      </span>
                    )}
                    <span className="text-sm font-bold  tabular-nums shrink-0">
                      {p.score} <span className="text-slate-600 dark:text-slate-400 font-sans font-medium text-xs">pts</span>
                    </span>
                  </motion.div>
                );
              })}
            </div>
            {!isMeInTopList && myServerEntry && (
              <div className="shrink-0 border-t border-disha-purple/25 bg-disha-purple/10 dark:bg-disha-purple/20 px-5 py-3 flex items-center gap-3">
                <span className="w-8 text-center tabular-nums text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                  #{myRank}
                </span>
                <BattleAvatar avatar={myServerEntry.avatar} name={myServerEntry.name} size="md" />
                <span className="flex-1 min-w-0 text-sm font-bold truncate">
                  {myServerEntry.name} (You)
                </span>
                <span className="text-sm font-bold tabular-nums">
                  {myServerEntry.score} <span className="text-xs font-medium opacity-75">pts</span>
                </span>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </div>
  );
};
