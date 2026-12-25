import * as React from "react";
import { CheckCircle2, XCircle, Sparkles, BookOpen, X, ArrowRight, Share2, ChevronRight } from "lucide-react";
import { Question } from "../types";
import { navigateInApp } from "../utils/routeNavigation";
import { getPublicShareOrigin } from "../config/siteConfig";
import { RichText } from "./RichText";
import { QuestionTable } from "./QuestionTable";
import { MatchFollowingBlock } from "./MCQQuestionBlocks";

interface QuestionLandingModalProps {
  question: Question;
  onClose: () => void;
  onPracticeTopic?: (topicId?: string, chapterId?: string, subjectId?: string) => void;
  onExplainWithAI?: (question: Question) => void;
}

export const QuestionLandingModal: React.FC<QuestionLandingModalProps> = ({
  question,
  onClose,
  onPracticeTopic,
  onExplainWithAI,
}) => {
  const [selectedIdx, setSelectedIdx] = React.useState<number | null>(null);
  const [copied, setCopied] = React.useState(false);

  const isAnswered = selectedIdx !== null;
  const isCorrect = selectedIdx === question.correctIndex;
  const examBadge = [question.exam, question.year].filter(Boolean).join(" • ");

  const handleShare = async () => {
    const shareUrl = `${getPublicShareOrigin()}/question/${encodeURIComponent(question.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: question.text.slice(0, 80),
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Ignore share cancellation
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-ink-800 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-ink-600 shadow-2xl p-5 sm:p-6 space-y-4">
        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-[12px] font-bold text-slate-500 dark:text-slate-400">
          <a href="/" onClick={(e) => navigateInApp("/", e)} className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors">
            Home
          </a>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
          <a href="/pyq-vault" onClick={(e) => navigateInApp("/pyq-vault", e)} className="hover:text-disha-purple dark:hover:text-disha-purple-light transition-colors">
            Official PYQ Vault
          </a>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
          <span aria-current="page" className="text-disha-purple dark:text-disha-purple-light truncate max-w-[45vw]">
            {examBadge || "Question"}
          </span>
        </nav>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-full text-[12px] font-semibold uppercase tracking-wider bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
              Disha PYQ
            </span>
            {examBadge && (
              <span className="px-2.5 py-1 rounded-full text-[12px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                {examBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleShare}
              title="Share Question Link"
              className="p-2 rounded-xl text-slate-500 hover:text-disha-purple hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-700 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {copied && (
          <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Question link copied!
          </p>
        )}

        <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-relaxed">
          <RichText text={question.text} enablePronunciation={false} />
        </h1>

        {(() => {
          const qWithTable = question as Question & { table?: Question["tableData"] };
          const tableData = qWithTable.table || question.tableData;
          const matchTable = question.matchTable;
          return (
            <>
              {matchTable && Array.isArray(matchTable.rows) && matchTable.rows.length > 0 && (
                <MatchFollowingBlock
                  leftTitle={matchTable.leftTitle}
                  rightTitle={matchTable.rightTitle}
                  rows={matchTable.rows}
                />
              )}
              {tableData && <QuestionTable table={tableData} />}
            </>
          );
        })()}

        <div className="space-y-2.5">
          {question.options.map((opt, idx) => {
            const letter = String.fromCharCode(65 + idx);
            const isSelected = selectedIdx === idx;
            const isRightOption = idx === question.correctIndex;

            let cardCls =
              "border-slate-200 dark:border-ink-600 bg-slate-50/60 dark:bg-ink-900 hover:border-disha-purple";
            if (isAnswered) {
              if (isRightOption) {
                cardCls =
                  "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200";
              } else if (isSelected) {
                cardCls =
                  "border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200";
              }
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`w-full text-left p-3.5 rounded-[20px] border-2 transition-[border-color,background-color,box-shadow] flex items-center justify-between gap-3 cursor-pointer ${cardCls}`}
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-xs font-semibold shrink-0">
                    {letter}
                  </span>
                  <span className="text-sm font-medium leading-snug pt-0.5 flex-1 min-w-0">
                    <RichText text={opt} inline enablePronunciation={false} />
                  </span>
                </div>
                {isAnswered && isRightOption && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                {isAnswered && isSelected && !isRightOption && (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {isAnswered && (
          <div className="rounded-[20px] p-4 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 space-y-2">
            <p
              className={`text-xs font-semibold uppercase tracking-wider ${
                isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {isCorrect ? (
                "सही जवाब! (Correct)"
              ) : (
                <>
                  {`सही उत्तर: ${String.fromCharCode(65 + question.correctIndex)}) `}
                  <RichText
                    text={question.options[question.correctIndex] || ""}
                    inline
                    enablePronunciation={false}
                  />
                </>
              )}
            </p>
            {question.explanation && (
              <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <RichText text={question.explanation} enablePronunciation={false} />
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          {onPracticeTopic && (
            <button
              type="button"
              onClick={() => onPracticeTopic(question.topicId, question.chapterId, question.subjectId)}
              className="flex-1 min-w-[160px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-disha-purple to-disha-purple-deep text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <BookOpen className="w-4 h-4" />
              <span>Practice Full Topic</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {onExplainWithAI && (
            <button
              type="button"
              onClick={() => onExplainWithAI(question)}
              className="flex-1 min-w-[160px] px-4 py-2.5 rounded-xl bg-white dark:bg-transparent border border-disha-purple/40 dark:border-disha-purple-light/40 text-disha-purple dark:text-disha-purple-light text-xs font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <Sparkles className="w-4 h-4" />
              <span>Explain with Disha AI</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
