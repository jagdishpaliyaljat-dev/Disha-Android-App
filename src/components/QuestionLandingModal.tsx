import * as React from "react";
import { CheckCircle2, XCircle, Sparkles, BookOpen, X, ArrowRight, Share2, ChevronRight } from "lucide-react";
import { Question } from "../types";
import { navigateInApp } from "../utils/routeNavigation";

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
    const shareUrl = `${window.location.origin}/question/${encodeURIComponent(question.id)}`;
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
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#1B1536] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-5 sm:p-6 space-y-4">
        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          <a href="/" onClick={(e) => navigateInApp("/", e)} className="hover:text-[#7045D8] dark:hover:text-[#A78BFA] transition-colors">
            Home
          </a>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
          <a href="/pyq-vault" onClick={(e) => navigateInApp("/pyq-vault", e)} className="hover:text-[#7045D8] dark:hover:text-[#A78BFA] transition-colors">
            Official PYQ Vault
          </a>
          <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
          <span aria-current="page" className="text-[#7045D8] dark:text-[#A78BFA] truncate max-w-[45vw]">
            {examBadge || "Question"}
          </span>
        </nav>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA]">
              Disha PYQ
            </span>
            {examBadge && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                {examBadge}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleShare}
              title="Share Question Link"
              className="p-2 rounded-xl text-slate-500 hover:text-[#7045D8] hover:bg-slate-100 dark:hover:bg-[#241D48] transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#241D48] transition-colors cursor-pointer"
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
          {question.text}
        </h1>

        <div className="space-y-2.5">
          {question.options.map((opt, idx) => {
            const letter = String.fromCharCode(65 + idx);
            const isSelected = selectedIdx === idx;
            const isRightOption = idx === question.correctIndex;

            let cardCls =
              "border-slate-200 dark:border-[#31275E] bg-slate-50/60 dark:bg-[#130E26] hover:border-[#7045D8]";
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
                <div className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-lg bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] flex items-center justify-center text-xs font-black shrink-0">
                    {letter}
                  </span>
                  <span className="text-sm font-medium leading-snug pt-0.5">{opt}</span>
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
          <div className="rounded-[20px] p-4 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] space-y-2">
            <p
              className={`text-xs font-black uppercase tracking-wider ${
                isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {isCorrect
                ? "सही जवाब! (Correct)"
                : `सही उत्तर: ${String.fromCharCode(65 + question.correctIndex)}) ${
                    question.options[question.correctIndex] || ""
                  }`}
            </p>
            {question.explanation && (
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {question.explanation}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          {onPracticeTopic && (
            <button
              type="button"
              onClick={() => onPracticeTopic(question.topicId, question.chapterId, question.subjectId)}
              className="flex-1 min-w-[160px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7045D8] to-[#5B32BF] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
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
              className="flex-1 min-w-[160px] px-4 py-2.5 rounded-xl bg-white dark:bg-transparent border border-[#7045D8]/40 dark:border-[#A78BFA]/40 text-[#7045D8] dark:text-[#A78BFA] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7045D8]"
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
