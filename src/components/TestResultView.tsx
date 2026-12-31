import React, { useCallback, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  Clock,
  FileText,
  Flag,
  Home,
  Lightbulb,
  Share2,
  TrendingUp,
  X,
} from "lucide-react";
import { ParsedQuestion } from "./ParsedQuestion";
import { RichText } from "./RichText";
import { SmartBookmarkButton } from "./SmartBookmarkButton";
import { DishaAIIcon } from "./DishaAIIcon";
import { AnimatedNumber } from "./ui/AnimatedNumber";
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
  onAskAIAboutTest?: () => void;
  onExplainQuestionWithAI?: (item: ResultQuestionItem) => void;
}

type FilterId = "all" | "correct" | "wrong" | "skipped";

const OPTION_LABELS = ["A", "B", "C", "D", "E", "F"];

const statusStyle: Record<
  ResultQuestionStatus,
  { label: string; dot: string; text: string; bar: string }
> = {
  correct: {
    label: "Correct",
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-400",
    bar: "bg-emerald-500",
  },
  wrong: {
    label: "Wrong",
    dot: "bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
    bar: "bg-rose-500",
  },
  skipped: {
    label: "Skipped",
    dot: "bg-slate-400 dark:bg-slate-500",
    text: "text-[var(--disha-text-muted)]",
    bar: "bg-slate-300 dark:bg-slate-600",
  },
};

function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

const ResultQuestionRow: React.FC<{
  item: ResultQuestionItem;
  expanded: boolean;
  onToggle: (id: string) => void;
  onToggleBookmark?: TestResultViewProps["onToggleBookmark"];
  onReportQuestion?: TestResultViewProps["onReportQuestion"];
  onExplainQuestionWithAI?: TestResultViewProps["onExplainQuestionWithAI"];
  useContentVisibility?: boolean;
}> = React.memo(({ item, expanded, onToggle, onToggleBookmark, onReportQuestion, onExplainQuestionWithAI, useContentVisibility }) => {
  const meta = statusStyle[item.status];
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
    <article
      id={`result-q-${item.id}`}
      style={
        useContentVisibility
          ? { contentVisibility: "auto", containIntrinsicSize: "0 120px" }
          : undefined
      }
      className="relative bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-2xl overflow-hidden transition-ui"
    >
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${meta.bar}`} aria-hidden="true" />

      <div className="flex items-start gap-1.5 pl-3.5 pr-2 py-2">
        <button
          type="button"
          onClick={() => onToggle(item.id)}
          aria-expanded={expanded}
          className="flex-1 min-w-0 min-h-[44px] py-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-xl flex items-start gap-2.5"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs  font-bold tabular-nums text-[var(--disha-text-primary)]">
                Q{item.number}
              </span>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                {meta.label}
              </span>
              {item.timeSeconds !== undefined && item.status !== "skipped" && (
                <span className="text-xs  tabular-nums text-[var(--disha-text-muted)] inline-flex items-center gap-1">
                  <Clock size={11} aria-hidden="true" />
                  {item.timeSeconds}s
                </span>
              )}
            </div>

            {!expanded && (
              <p className="font-hindi text-sm font-medium text-[var(--disha-text-primary)] leading-snug mt-1 line-clamp-2">
                {stripHtml(item.text)}
              </p>
            )}
          </div>

          <ChevronDown
            size={16}
            className={`shrink-0 mt-1 text-[var(--disha-text-muted)] transition-transform duration-150 ${
              expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {onToggleBookmark && (
          <div className="shrink-0 pt-0.5">
            <SmartBookmarkButton
              questionId={item.id}
              isBookmarked={Boolean(item.isBookmarked)}
              currentTag={item.bookmarkTag}
              onToggleBookmark={onToggleBookmark}
              size="sm"
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-ui cursor-pointer ${
                item.isBookmarked
                  ? "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                  : "text-[var(--disha-text-muted)] hover:bg-[var(--disha-bg-subtle)]"
              }`}
            />
          </div>
        )}
      </div>

      {expanded && (
        <div className="pl-4 pr-3.5 pb-4 pt-2 space-y-3 border-t border-[var(--disha-border-subtle)]">
          <div className="font-hindi text-[var(--disha-text-primary)] text-sm sm:text-base font-semibold leading-relaxed">
            <ParsedQuestion text={item.text} question={item} fontSizeClass="text-base sm:text-lg leading-relaxed font-semibold" />
          </div>

          <div className="space-y-1.5">
            {visibleOptions.map(({ originalIdx, displayIdx }) => {
              const isThisCorrect = originalIdx === item.correctIndex;
              const isUserSelection = item.selectedIndex === originalIdx;

              let rowClass =
                "bg-transparent border-[var(--disha-border-subtle)] text-[var(--disha-text-secondary)]";
              let badgeClass =
                "bg-[var(--disha-bg-subtle)] text-[var(--disha-text-muted)]";

              if (isThisCorrect) {
                rowClass =
                  "bg-emerald-500/10 border-emerald-500/40 text-emerald-950 dark:text-emerald-100";
                badgeClass = "bg-emerald-600 text-white";
              } else if (isUserSelection) {
                rowClass =
                  "bg-rose-500/10 border-rose-500/40 text-rose-950 dark:text-rose-100";
                badgeClass = "bg-rose-600 text-white";
              }

              return (
                <div
                  key={originalIdx}
                  className={`px-3 py-2.5 rounded-xl border flex items-start gap-2.5 ${rowClass}`}
                >
                  <span
                    className={`w-6 h-6 rounded-md flex items-center justify-center tabular-nums text-xs font-bold shrink-0 mt-px ${badgeClass}`}
                  >
                    {OPTION_LABELS[displayIdx] || displayIdx + 1}
                  </span>
                  <div className="font-hindi flex-1 min-w-0 leading-snug text-sm font-medium pt-0.5">
                    <RichText text={item.options[originalIdx] || ""} enablePronunciation={true} />
                  </div>
                  {isThisCorrect && (
                    <Check
                      size={15}
                      className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-1"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                  {isUserSelection && !isThisCorrect && (
                    <X
                      size={15}
                      className="text-rose-600 dark:text-rose-400 shrink-0 mt-1"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {item.explanation && (
            <div className="rounded-xl bg-[var(--disha-bg-subtle)] p-3">
              <div className="flex items-center gap-1.5 mb-1">
                <FileText size={13} className="text-disha-purple dark:text-disha-purple-light" aria-hidden="true" />
                <h4 className="text-sm font-semibold text-[var(--disha-text-primary)]">Explanation</h4>
              </div>
              <div className="text-sm text-[var(--disha-text-secondary)] font-hindi leading-relaxed">
                <RichText text={item.explanation} enablePronunciation={true} />
              </div>
            </div>
          )}

          {item.importantFact && (
            <div className="flex gap-2.5 rounded-xl border border-[var(--disha-border-subtle)] bg-[var(--disha-bg-canvas)] p-3">
              <Lightbulb
                size={15}
                className="text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <span className="text-sm font-semibold text-[var(--disha-text-primary)] block mb-0.5">
                  Key Takeaway
                </span>
                <p className="font-hindi text-sm text-[var(--disha-text-secondary)] leading-relaxed">
                  {item.importantFact}
                </p>
              </div>
            </div>
          )}

          {(onExplainQuestionWithAI || onReportQuestion) && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <div>
                {onExplainQuestionWithAI && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      onExplainQuestionWithAI(item);
                    }}
                    className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl bg-disha-purple/10 hover:bg-disha-purple/18 text-disha-purple-deep dark:text-disha-purple-light cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <DishaAIIcon size={15} />
                    <span>Explain with AI</span>
                  </button>
                )}
              </div>
              {onReportQuestion && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onReportQuestion(item);
                  }}
                  className="min-h-[44px] px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--disha-text-muted)] hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg"
                >
                  <Flag size={12} aria-hidden="true" />
                  <span>Report issue</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
});

ResultQuestionRow.displayName = "ResultQuestionRow";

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
  onAskAIAboutTest,
  onExplainQuestionWithAI,
}) => {
  const [filter, setFilter] = useState<FilterId>("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    questions.forEach((q) => {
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

  const anyExpandedInFilter = useMemo(
    () => filteredQuestions.some((q) => Boolean(expandedIds[q.id])),
    [filteredQuestions, expandedIds]
  );

  const handleToggleRow = useCallback((id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleToggleAllFiltered = () => {
    const nextState = !anyExpandedInFilter;
    setExpandedIds((prev) => {
      const updated = { ...prev };
      filteredQuestions.forEach((q) => {
        updated[q.id] = nextState;
      });
      return updated;
    });
  };

  const isPerfect = total > 0 && correct === total && wrong === 0 && skipped === 0;
  const clampedAccuracy = Math.min(100, Math.max(0, Math.round(accuracyPercent)));
  const attemptedCount = correct + wrong;

  const accuracyTone =
    clampedAccuracy >= 75
      ? "text-emerald-600 dark:text-emerald-400"
      : clampedAccuracy >= 50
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
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-20 bg-[var(--disha-bg-surface)]/95 md:backdrop-blur-xs border-b border-[var(--disha-border-subtle)] shrink-0 pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-2xl mx-auto px-3 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit results"
            className="w-11 h-11 rounded-xl text-[var(--disha-text-primary)] hover:bg-[var(--disha-bg-subtle)] flex items-center justify-center transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex-1 min-w-0 text-center">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--disha-text-primary)] tracking-tight truncate">
              {headerTitle}
            </h2>
            {headerSubtitle && (
              <p className="text-xs font-medium text-[var(--disha-text-muted)] truncate mt-0.5">
                {headerSubtitle}
              </p>
            )}
          </div>

          {onShare ? (
            <button
              type="button"
              onClick={onShare}
              aria-label="Share result"
              className="w-11 h-11 rounded-xl text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple/10 flex items-center justify-center transition-ui active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple shrink-0"
            >
              <Share2 className="w-5 h-5" />
            </button>
          ) : (
            <div className="w-11 shrink-0" />
          )}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain [touch-action:pan-y]">
        <div className="max-w-2xl mx-auto w-full px-4 py-4 space-y-4">
          {alerts}

          {/* Primary Scorecard */}
          <section className="bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-2xl p-4 sm:p-5 space-y-4">
            {/* Context + Verdict */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light">
                  {statusLabel}
                </p>
                <h1 className="text-lg sm:text-xl font-semibold font-hindi text-[var(--disha-text-primary)] leading-snug tracking-tight mt-0.5">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-[var(--disha-text-muted)] truncate mt-0.5">{subtitle}</p>
                )}
              </div>
              {isPerfect && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0">
                  <Award size={12} aria-hidden="true" />
                  100%
                </span>
              )}
            </div>

            {/* Score & Accuracy Hero Row */}
            <div className="flex items-end justify-between gap-4 pt-1 pb-2 border-b border-[var(--disha-border-subtle)]">
              <div>
                <span className="text-xs font-medium text-[var(--disha-text-muted)] block mb-0.5">
                  {scoreLabel}
                </span>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl font-bold  tabular-nums text-[var(--disha-text-primary)] leading-none">
                    {typeof scoreValue === "number" || /^-?\d+(\.\d+)?$/.test(String(scoreValue).trim()) ? (
                      <AnimatedNumber
                        value={Number(scoreValue)}
                        format={(n) => {
                          const raw = String(scoreValue).trim();
                          const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
                          return decimals > 0 ? n.toFixed(decimals) : Math.round(n).toLocaleString("en-IN");
                        }}
                      />
                    ) : (
                      scoreValue
                    )}
                  </span>
                  <span className="text-sm tabular-nums font-semibold text-[var(--disha-text-muted)]">
                    / {scoreMax}
                  </span>
                  {scorePercentLabel && (
                    <span className="ml-1 text-xs tabular-nums font-bold text-disha-purple dark:text-disha-purple-light">
                      ({scorePercentLabel})
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0" aria-label={`Accuracy ${clampedAccuracy}%`}>
                <span className="text-xs font-medium text-[var(--disha-text-muted)] block mb-0.5">
                  Accuracy
                </span>
                <span className={`text-2xl sm:text-3xl font-bold  tabular-nums leading-none ${accuracyTone}`}>
                  <AnimatedNumber value={clampedAccuracy} suffix="%" />
                </span>
              </div>
            </div>

            {/* 3-Tile Breakdown */}
            {total > 0 && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-[var(--disha-bg-subtle)] px-3 py-2 text-center">
                    <span className="block text-base sm:text-lg font-bold  tabular-nums text-emerald-700 dark:text-emerald-400 leading-tight">
                      <AnimatedNumber value={correct} />
                    </span>
                    <span className="block text-xs font-semibold text-[var(--disha-text-muted)]">
                      Correct
                    </span>
                  </div>
                  <div className="rounded-xl bg-[var(--disha-bg-subtle)] px-3 py-2 text-center">
                    <span className="block text-base sm:text-lg font-bold  tabular-nums text-rose-600 dark:text-rose-400 leading-tight">
                      {wrong}
                    </span>
                    <span className="block text-xs font-semibold text-[var(--disha-text-muted)]">
                      Wrong
                    </span>
                  </div>
                  <div className="rounded-xl bg-[var(--disha-bg-subtle)] px-3 py-2 text-center">
                    <span className="block text-base sm:text-lg font-bold  tabular-nums text-[var(--disha-text-primary)] leading-tight">
                      {skipped}
                    </span>
                    <span className="block text-xs font-semibold text-[var(--disha-text-muted)]">
                      Skipped
                    </span>
                  </div>
                </div>

                {/* Minimal 3px Proportion Bar */}
                <div className="h-1.5 w-full bg-[var(--disha-bg-subtle)] rounded-full overflow-hidden flex">
                  {correct > 0 && (
                    <div style={{ width: `${(correct / total) * 100}%` }} className="h-full bg-emerald-500" />
                  )}
                  {wrong > 0 && (
                    <div style={{ width: `${(wrong / total) * 100}%` }} className="h-full bg-rose-500" />
                  )}
                  {skipped > 0 && (
                    <div
                      style={{ width: `${(skipped / total) * 100}%` }}
                      className="h-full bg-slate-300 dark:bg-slate-600"
                    />
                  )}
                </div>
              </div>
            )}

            {/* Compact Time & Marks Meta */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--disha-text-muted)] pt-0.5">
              <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-[var(--disha-text-secondary)]">
                <Clock size={12} aria-hidden="true" />
                {elapsedLabel}
              </span>
              {avgPerQuestionLabel && (
                <span className="tabular-nums">{avgPerQuestionLabel}/Q avg</span>
              )}
              {total > 0 && (
                <span className="tabular-nums">
                  {attemptedCount}/{total} attempted
                </span>
              )}
              {gainedLabel && (
                <span className="tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  +{gainedLabel}
                </span>
              )}
              {lostLabel && (
                <span className="tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                  −{lostLabel}
                </span>
              )}
              {blankPenaltyLabel && (
                <span className="tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                  −{blankPenaltyLabel} blank
                </span>
              )}
            </div>

            {/* Actionable Insight */}
            {insight && (
              <div className="flex items-start gap-2.5 pl-3 border-l-2 border-disha-purple py-0.5">
                <TrendingUp
                  size={15}
                  className="text-disha-purple dark:text-disha-purple-light shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <p className="text-xs sm:text-sm font-medium text-[var(--disha-text-secondary)] leading-relaxed">
                  {insight}
                </p>
              </div>
            )}

            {/* Subject-wise Breakdown */}
            {subjectRows && subjectRows.length > 0 && (
              <div className="pt-3 border-t border-[var(--disha-border-subtle)]">
                <h3 className="text-sm font-semibold text-[var(--disha-text-muted)] mb-1.5">
                  Subject-wise
                </h3>
                <div className="divide-y divide-[var(--disha-border-subtle)]">
                  {subjectRows.map((row) => (
                    <div key={row.name} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <span className="block text-xs sm:text-sm font-semibold text-[var(--disha-text-primary)] truncate">
                          {row.name}
                        </span>
                        <span className="block text-xs text-[var(--disha-text-muted)]">
                          {row.detail}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs sm:text-sm  font-bold tabular-nums text-disha-purple dark:text-disha-purple-light">
                        {row.marks}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 1-Click Disha AI Post-Test Analysis CTA */}
            {onAskAIAboutTest && (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onAskAIAboutTest();
                }}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-disha-purple/10 hover:bg-disha-purple/18 border border-disha-purple/25 text-disha-purple-deep dark:text-disha-purple-light text-sm font-semibold flex items-center justify-center gap-2 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <DishaAIIcon size={18} />
                <span>Analyze this Test with Disha AI</span>
              </button>
            )}
          </section>

          {/* Guest Mode Callout */}
          {guestSignIn && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--disha-border-subtle)] bg-[var(--disha-bg-surface)] px-4 py-2.5">
              <p className="min-w-0 text-xs leading-snug text-[var(--disha-text-secondary)]">
                <span className="font-bold text-[var(--disha-text-primary)]">Guest Mode:</span>{" "}
                Sign in to save your score and sync mistakes.
              </p>
              <button
                type="button"
                onClick={guestSignIn.onSignIn}
                className="min-h-[44px] px-3.5 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-sm font-semibold shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Sign In
              </button>
            </div>
          )}

          {/* Solutions Section */}
          <section id="solutions-audit-section" className="space-y-3 pb-2">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-baseline gap-2">
                <h3 className="text-base font-semibold text-[var(--disha-text-primary)]">Solutions</h3>
                <span className="text-xs  tabular-nums text-[var(--disha-text-muted)]">
                  {filteredQuestions.length}/{questions.length}
                </span>
              </div>

              {filteredQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllFiltered}
                  className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple/10 cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  {anyExpandedInFilter ? "Collapse all" : "Expand all"}
                </button>
              )}
            </div>

            {/* 4-Column Segmented Filter (no horizontal scroll needed on mobile) */}
            <div
              className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--disha-bg-subtle)]"
              role="tablist"
              aria-label="Filter solutions"
            >
              {filterTabs.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[40px] px-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple flex items-center justify-center gap-1 ${
                      active
                        ? "bg-[var(--disha-bg-surface)] text-[var(--disha-text-primary)] shadow-sm"
                        : "text-[var(--disha-text-muted)] hover:text-[var(--disha-text-primary)]"
                    }`}
                  >
                    <span className="truncate">{tab.label}</span>
                    <span className="tabular-nums text-xs opacity-75">{counts[tab.id]}</span>
                  </button>
                );
              })}
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] rounded-2xl p-6 text-center space-y-3">
                <p className="text-xs font-medium text-[var(--disha-text-muted)]">
                  No questions in this filter.
                </p>
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold transition-ui cursor-pointer"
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
                    onToggle={handleToggleRow}
                    onToggleBookmark={onToggleBookmark}
                    onReportQuestion={onReportQuestion}
                    onExplainQuestionWithAI={onExplainQuestionWithAI}
                    useContentVisibility={filteredQuestions.length > 30}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Minimal Sticky Bottom Actions */}
      <footer className="shrink-0 bg-[var(--disha-bg-surface)]/95 md:backdrop-blur-xs border-t border-[var(--disha-border-subtle)] px-4 pt-2.5 pb-[calc(env(safe-area-inset-bottom,0px)+10px)]">
        <div className="max-w-2xl mx-auto flex items-center gap-2.5">
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="flex-1 h-12 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              {primaryAction.label}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`h-12 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
              primaryAction
                ? "w-[38%] bg-[var(--disha-bg-subtle)] text-[var(--disha-text-primary)]"
                : "flex-1 bg-disha-purple hover:bg-disha-purple-deep text-white"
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
