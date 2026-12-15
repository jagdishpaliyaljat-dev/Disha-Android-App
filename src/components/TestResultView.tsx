import React, { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  FileText,
  Flag,
  Home,
  Lightbulb,
  Share2,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { ParsedQuestion } from "./ParsedQuestion";
import { RichText } from "./RichText";
import { SmartBookmarkButton } from "./SmartBookmarkButton";
import { playClickSound } from "../utils/audioFeedback";
import type { BookmarkReasonTag } from "../types";

/**
 * Shared, display-only result screen for Practice / Live-PYQ / Full Exam.
 * All score calculations stay at the callsite — this component only renders
 * the numbers/questions it is given, so marking logic cannot drift.
 */

export type ResultQuestionStatus = "correct" | "wrong" | "skipped";

export interface ResultQuestionItem {
  id: string;
  number: number;
  text: string;
  options: string[];
  correctIndex: number;
  explanation?: string | null;
  importantFact?: string | null;
  questionType?: string | null;
  status: ResultQuestionStatus;
  selectedIndex?: number | null;
  /** Shuffled display order (original option indices). Omit for natural order. */
  displayOrder?: number[];
  timeSeconds?: number;
  isBookmarked?: boolean;
  bookmarkTag?: BookmarkReasonTag;
}

export interface TestResultViewProps {
  /** Root element id (existing tests/e2e hooks). */
  id?: string;
  headerTitle: string;
  headerSubtitle?: string;
  statusLabel: string;
  title: string;
  subtitle?: string | null;
  scoreValue: string | number;
  scoreMax: string | number;
  scoreLabel?: string;
  scorePercentLabel?: string | null;
  accuracyPercent: number;
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  elapsedLabel: string;
  avgPerQuestionLabel?: string | null;
  gainedLabel?: string | null;
  lostLabel?: string | null;
  blankPenaltyLabel?: string | null;
  insight?: string | null;
  alerts?: React.ReactNode;
  guestSignIn?: { onSignIn: () => void } | null;
  subjectRows?: { name: string; detail: string; marks: string }[];
  questions: ResultQuestionItem[];
  onClose: () => void;
  onShare?: () => void;
  primaryAction?: { label: string; onClick: () => void } | null;
  onToggleBookmark?: (questionId: string, tag?: BookmarkReasonTag | null) => void;
  onReportQuestion?: (item: ResultQuestionItem) => void;
}

type FilterId = "all" | "correct" | "wrong" | "skipped";

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];

const statusMeta: Record<ResultQuestionStatus, { label: string; chip: string }> = {
  correct: { label: "Correct", chip: "bg-emerald-600 text-white" },
  wrong: { label: "Wrong", chip: "bg-rose-600 text-white" },
  skipped: { label: "Skipped", chip: "bg-slate-500 text-white" },
};

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

const ResultQuestionRow: React.FC<{
  item: ResultQuestionItem;
  expanded: boolean;
  onToggle: () => void;
  onToggleBookmark?: TestResultViewProps["onToggleBookmark"];
  onReportQuestion?: TestResultViewProps["onReportQuestion"];
}> = ({ item, expanded, onToggle, onToggleBookmark, onReportQuestion }) => {
  const meta = statusMeta[item.status];
  const order =
    item.displayOrder && item.displayOrder.length === item.options.length
      ? item.displayOrder
      : item.options.map((_, i) => i);

  const visibleOptions = order
    .map((originalIdx, displayIdx) => ({ originalIdx, displayIdx }))
    .filter(({ originalIdx }) => {
      const optText = item.options[originalIdx] || "";
      const qType = (item.questionType || "").toLowerCase();
      const isMatch =
        qType === "match_following" || qType === "match" || qType === "pair_based" || qType === "pairs";
      if (isMatch && item.options.length > 4) {
        const looksLikePairing = /[-–—]/.test(optText) || /\([a-z]\)/i.test(optText) || /,\s*\d+/.test(optText);
        if (!looksLikePairing) return false;
      }
      return true;
    });

  return (
    <div
      id={`result-q-${item.id}`}
      className="bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-[20px] overflow-hidden"
    >
      <div className="flex items-stretch gap-1 px-2 sm:px-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 py-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg"
        >
          <span className="w-8 h-8 rounded-lg bg-disha-purple text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">
            #{item.number}
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${meta.chip}`}>
                {meta.label}
              </span>
              {item.timeSeconds !== undefined && item.status !== "skipped" && (
                <span className="text-xs font-mono font-bold text-[var(--disha-text-muted)] inline-flex items-center gap-0.5">
                  <Clock size={11} aria-hidden="true" /> {item.timeSeconds}s
                </span>
              )}
            </span>
            <span
              className={`block text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug mt-1 ${
                expanded ? "font-hindi" : "line-clamp-2"
              }`}
            >
              {expanded ? item.text : stripHtml(item.text)}
            </span>
          </span>
          <ChevronDown
            size={16}
            className={`shrink-0 text-[var(--disha-text-muted)] transition-ui ${expanded ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {onToggleBookmark && (
          <div className="flex items-center shrink-0">
            <SmartBookmarkButton
              questionId={item.id}
              isBookmarked={Boolean(item.isBookmarked)}
              currentTag={item.bookmarkTag}
              onToggleBookmark={onToggleBookmark}
              size="sm"
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-ui cursor-pointer ${
                item.isBookmarked
                  ? "bg-disha-purple border-disha-purple text-white"
                  : "bg-[var(--disha-bg-surface)] border-[var(--disha-border-subtle)] text-[var(--disha-text-secondary)]"
              }`}
            />
          </div>
        )}
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-1 space-y-3.5 border-t border-slate-100 dark:border-ink-600">
          <div className="font-hindi text-slate-900 dark:text-slate-50 text-sm sm:text-base font-bold leading-relaxed pt-2">
            <ParsedQuestion text={item.text} fontSizeClass="text-sm sm:text-base" />
          </div>

          <div className="space-y-1.5">
            {visibleOptions.map(({ originalIdx, displayIdx }) => {
              const isThisCorrect = originalIdx === item.correctIndex;
              const isUserSelection = item.selectedIndex === originalIdx;
              let cardClass =
                "bg-transparent border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-300";
              let badgeClass =
                "bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-400";
              if (isThisCorrect) {
                cardClass =
                  "bg-emerald-50 dark:bg-emerald-950/25 border-emerald-500/70 text-emerald-950 dark:text-emerald-50";
                badgeClass = "bg-emerald-600 text-white";
              } else if (isUserSelection) {
                cardClass =
                  "bg-rose-50 dark:bg-rose-950/25 border-rose-500/70 text-rose-950 dark:text-rose-50";
                badgeClass = "bg-rose-600 text-white";
              }
              return (
                <div
                  key={originalIdx}
                  className={`px-2.5 py-2 rounded-xl border flex items-start gap-2.5 ${cardClass}`}
                >
                  <span
                    className={`w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold shrink-0 mt-px ${badgeClass}`}
                  >
                    {OPTION_LABELS[displayIdx] || displayIdx + 1}
                  </span>
                  <div className="font-hindi flex-1 min-w-0 leading-snug text-xs sm:text-sm font-semibold pt-0.5">
                    <RichText text={item.options[originalIdx] || ""} enablePronunciation={true} />
                  </div>
                  {isThisCorrect && (
                    <Check size={15} className="text-emerald-700 dark:text-emerald-400 shrink-0 mt-1" strokeWidth={3} />
                  )}
                  {isUserSelection && !isThisCorrect && (
                    <X size={15} className="text-rose-600 shrink-0 mt-1" strokeWidth={3} />
                  )}
                </div>
              );
            })}
          </div>

          {item.explanation && (
            <div className="bg-[var(--disha-bg-subtle)] rounded-xl p-3.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <FileText size={13} className="text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                <h4 className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                  Explanation
                </h4>
              </div>
              <div className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 font-hindi leading-relaxed font-medium">
                <RichText text={item.explanation} enablePronunciation={true} />
              </div>
            </div>
          )}

          {item.importantFact && (
            <div className="flex gap-2.5 rounded-xl bg-disha-purple/5 dark:bg-ink-700/50 p-3">
              <div className="w-7 h-7 rounded-lg bg-disha-purple text-white flex items-center justify-center shrink-0">
                <Lightbulb size={14} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light block">
                  Expert Tip
                </span>
                <p className="font-hindi text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-semibold">
                  {item.importantFact}
                </p>
              </div>
            </div>
          )}

          {onReportQuestion && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onReportQuestion(item);
                }}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg"
              >
                <Flag size={12} aria-hidden="true" />
                <span>Report question</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const TestResultView: React.FC<TestResultViewProps> = ({
  id = "test-result-screen",
  headerTitle,
  headerSubtitle,
  statusLabel,
  title,
  subtitle,
  scoreValue,
  scoreMax,
  scoreLabel = "Score",
  scorePercentLabel,
  accuracyPercent,
  correct,
  wrong,
  skipped,
  total,
  elapsedLabel,
  avgPerQuestionLabel,
  gainedLabel,
  lostLabel,
  blankPenaltyLabel,
  insight,
  alerts,
  guestSignIn,
  subjectRows,
  questions,
  onClose,
  onShare,
  primaryAction,
  onToggleBookmark,
  onReportQuestion,
}) => {
  const [filter, setFilter] = useState<FilterId>("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    questions.forEach((q) => {
      // Wrong rows open by default; Correct and Skipped start collapsed
      // (expanding every skipped row made partial attempts extremely long).
      init[q.id] = q.status === "wrong";
    });
    return init;
  });

  const counts = useMemo(
    () => ({
      all: questions.length,
      correct: questions.filter((q) => q.status === "correct").length,
      wrong: questions.filter((q) => q.status === "wrong").length,
      skipped: questions.filter((q) => q.status === "skipped").length,
    }),
    [questions]
  );

  const filteredQuestions = useMemo(
    () => (filter === "all" ? questions : questions.filter((q) => q.status === filter)),
    [questions, filter]
  );

  const isPerfect = total > 0 && correct === total && wrong === 0 && skipped === 0;
  const ringPercent = Math.min(100, Math.max(0, accuracyPercent));
  const ringColor =
    accuracyPercent >= 75
      ? "text-emerald-700 dark:text-emerald-400"
      : accuracyPercent >= 50
        ? "text-disha-purple dark:text-disha-purple-light"
        : "text-rose-600 dark:text-rose-400";

  const filterTabs: { id: FilterId; label: string }[] = [
    { id: "all", label: "All" },
    { id: "wrong", label: "Wrong" },
    { id: "correct", label: "Correct" },
    { id: "skipped", label: "Skipped" },
  ];

  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      id={id}
      className="fixed inset-0 z-[100] bg-[var(--disha-bg-canvas)] flex flex-col w-full"
    >
      <header className="sticky top-0 z-20 bg-[var(--disha-bg-surface)] border-b border-[var(--disha-border-subtle)] shrink-0 pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-2xl mx-auto px-4 py-2 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit results"
            className="w-11 h-11 rounded-xl bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-primary)] flex items-center justify-center transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 text-center min-w-0">
            <h2 className="text-sm font-bold text-[var(--disha-text-primary)] tracking-tight truncate">
              {headerTitle}
            </h2>
            {headerSubtitle && (
              <p className="text-xs font-bold text-disha-purple dark:text-disha-purple-light leading-none mt-0.5 truncate">
                {headerSubtitle}
              </p>
            )}
          </div>
          {onShare ? (
            <button
              type="button"
              onClick={onShare}
              aria-label="Share result"
              className="w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-ink-700 border border-disha-purple/20 dark:border-ink-600 text-disha-purple dark:text-disha-purple-light flex items-center justify-center transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple shrink-0"
            >
              <Share2 className="w-5 h-5" />
            </button>
          ) : (
            <div className="w-11 shrink-0" />
          )}
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain [touch-action:pan-y]">
        <div className="max-w-2xl mx-auto w-full px-3.5 py-4 space-y-3">
          {alerts}

          {/* Hero score card */}
          <section className="bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-[20px] p-4 shadow-none relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-1 bg-disha-purple" />
            <div className="flex items-start justify-between gap-3 pt-1">
              <div className="flex-1 min-w-0">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-disha-purple/10 dark:bg-ink-700 text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                  {statusLabel}
                </span>
                <h1 className="text-lg sm:text-xl font-bold text-[var(--disha-text-primary)] leading-tight tracking-tight mt-2">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs font-medium text-[var(--disha-text-muted)] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
                {isPerfect && (
                  <span className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <Sparkles size={11} aria-hidden="true" /> Perfect score
                  </span>
                )}
              </div>

              <div className="relative w-20 h-20 shrink-0 flex items-center justify-center" aria-label={`Accuracy ${Math.round(accuracyPercent)}%`}>
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" className="text-slate-100 dark:text-ink-700" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="currentColor"
                    className={ringColor}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 42}
                    strokeDashoffset={2 * Math.PI * 42 * (1 - ringPercent / 100)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-bold font-mono text-[var(--disha-text-primary)] leading-none">
                    {Math.round(accuracyPercent)}%
                  </span>
                  <span className="text-xs font-bold text-[var(--disha-text-muted)] mt-0.5">
                    Accuracy
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-end flex-wrap gap-x-2 gap-y-1 mt-3">
              <span className="text-2xl font-bold font-mono text-[var(--disha-text-primary)] leading-none">
                {scoreValue}
                <span className="text-sm font-bold text-[var(--disha-text-muted)]"> / {scoreMax}</span>
              </span>
              <span className="text-xs font-bold text-[var(--disha-text-muted)] pb-0.5">{scoreLabel}</span>
              {scorePercentLabel && (
                <span className="ml-auto px-2 py-0.5 rounded-md bg-[var(--disha-bg-subtle)] text-disha-purple dark:text-disha-purple-light text-xs font-bold font-mono">
                  {scorePercentLabel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs font-bold text-[var(--disha-text-muted)]">
              <span className="inline-flex items-center gap-1">
                <Clock size={12} className="text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                <span className="font-mono">{elapsedLabel}</span>
              </span>
              {avgPerQuestionLabel && <span>Avg {avgPerQuestionLabel}/Q</span>}
              {total > 0 && (
                <span>
                  {correct + wrong}/{total} attempted
                </span>
              )}
            </div>

            {total > 0 && (
              <>
                <div className="h-2 w-full bg-[var(--disha-bg-subtle)] rounded-full overflow-hidden flex mt-3">
                  {correct > 0 && (
                    <div style={{ width: `${(correct / total) * 100}%` }} className="h-full bg-emerald-600" />
                  )}
                  {wrong > 0 && (
                    <div style={{ width: `${(wrong / total) * 100}%` }} className="h-full bg-rose-500" />
                  )}
                  {skipped > 0 && (
                    <div style={{ width: `${(skipped / total) * 100}%` }} className="h-full bg-slate-300 dark:bg-slate-500" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-bold mt-1.5">
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-600" aria-hidden="true" /> Correct {correct}
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                    <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" /> Wrong {wrong}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--disha-text-muted)]">
                    <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-500" aria-hidden="true" /> Skipped {skipped}
                  </span>
                </div>
              </>
            )}

            {(gainedLabel || lostLabel || blankPenaltyLabel) && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-xs font-bold font-mono">
                {gainedLabel && <span className="text-emerald-700 dark:text-emerald-400">+{gainedLabel} gained</span>}
                {lostLabel && <span className="text-rose-600 dark:text-rose-400">−{lostLabel} wrong</span>}
                {blankPenaltyLabel && <span className="text-amber-700 dark:text-amber-300">−{blankPenaltyLabel} blank</span>}
              </div>
            )}

            {insight && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-[var(--disha-bg-subtle)] p-3">
                <TrendingUp size={15} className="text-disha-purple dark:text-disha-purple-light shrink-0 mt-px" aria-hidden="true" />
                <p className="text-xs font-semibold text-[var(--disha-text-secondary)] leading-snug">{insight}</p>
              </div>
            )}

            {subjectRows && subjectRows.length > 0 && (
              <div className="mt-3 pt-2 border-t border-[var(--disha-border-subtle)]">
                <h3 className="text-xs font-bold text-[var(--disha-text-muted)] mb-1">
                  Subject-wise
                </h3>
                <div className="divide-y divide-[var(--disha-border-subtle)]">
                  {subjectRows.map((row) => (
                    <div key={row.name} className="py-1.5 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="block text-xs font-bold text-[var(--disha-text-primary)] truncate">
                          {row.name}
                        </span>
                        <span className="block text-xs text-[var(--disha-text-muted)]">{row.detail}</span>
                      </div>
                      <span className="shrink-0 text-xs font-mono font-bold text-disha-purple dark:text-disha-purple-light">
                        {row.marks}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {guestSignIn && (
            <div className="flex items-center gap-2.5 rounded-xl border border-disha-purple/25 bg-disha-purple/5 dark:bg-[var(--disha-bg-surface)] px-3 py-1.5">
              <Sparkles size={16} className="text-disha-purple dark:text-disha-purple-light shrink-0" aria-hidden="true" />
              <p className="flex-1 min-w-0 text-xs leading-snug text-[var(--disha-text-primary)]">
                <span className="font-bold">Guest Mode: Save your score &amp; rank</span>{" "}
                <span className="text-[var(--disha-text-muted)]">
                  — sign in to sync mistakes to your revision.
                </span>
              </p>
              <button
                type="button"
                onClick={guestSignIn.onSignIn}
                className="min-h-[44px] px-2.5 text-xs font-bold text-disha-purple dark:text-disha-purple-light shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg"
              >
                Sign In
              </button>
            </div>
          )}

          {/* Solutions */}
          <section id="solutions-audit-section" className="space-y-2.5 pb-2">
            <div className="flex items-center gap-2 px-1 pt-1">
              <h3 className="text-xs sm:text-sm font-bold text-[var(--disha-text-primary)] flex items-center gap-1.5">
                <FileText size={15} className="text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                Solutions
              </h3>
              <span className="text-xs font-medium text-[var(--disha-text-muted)] font-mono tabular-nums">
                {filteredQuestions.length} of {questions.length} Qs
              </span>
              <div className="h-px flex-1 bg-[var(--disha-border-subtle)]" />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5" role="tablist" aria-label="Filter solutions">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[44px] px-3.5 rounded-full text-xs font-bold shrink-0 cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    filter === tab.id
                      ? "bg-disha-purple text-white"
                      : "bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-secondary)]"
                  }`}
                >
                  {tab.label} {counts[tab.id]}
                </button>
              ))}
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-[20px] p-6 text-center space-y-3">
                <p className="text-xs font-medium text-[var(--disha-text-muted)]">
                  No questions in this filter.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold transition-ui cursor-pointer"
                >
                  Show All Questions
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredQuestions.map((item) => (
                  <ResultQuestionRow
                    key={item.id}
                    item={item}
                    expanded={Boolean(expandedIds[item.id])}
                    onToggle={() =>
                      setExpandedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    onToggleBookmark={onToggleBookmark}
                    onReportQuestion={onReportQuestion}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <footer className="shrink-0 bg-[var(--disha-bg-surface)] border-t border-[var(--disha-border-subtle)] px-3.5 pt-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)]">
        <div className="max-w-2xl mx-auto flex items-center gap-2">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="flex-1 h-12 px-3 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-bold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              {primaryAction.label}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`h-12 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
              primaryAction
                ? "w-[38%] bg-[var(--disha-bg-subtle)] border border-[var(--disha-border-subtle)] text-[var(--disha-text-primary)]"
                : "flex-1 bg-disha-purple hover:bg-disha-purple-deep text-white shadow-sm"
            }`}
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Home</span>
          </button>
        </div>
      </footer>
    </motion.div>
  );
};
