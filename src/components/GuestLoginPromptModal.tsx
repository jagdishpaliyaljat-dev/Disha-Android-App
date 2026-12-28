import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, BookmarkCheck, TrendingUp, ShieldCheck, ArrowRight } from "lucide-react";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";

export interface GuestLoginPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: () => void;
  testTitle?: string;
  scoreSummary?: {
    correct: number;
    total: number;
    accuracy?: number;
  };
}

const benefits = [
  {
    icon: TrendingUp,
    title: "All-Rajasthan Rank",
    desc: "Saare aspirants mein apni real position",
  },
  {
    icon: BookmarkCheck,
    title: "Mistake Bank",
    desc: "Galat questions auto-save, anytime revision",
  },
  {
    icon: ShieldCheck,
    title: "Cloud Sync",
    desc: "Kisi bhi phone par progress continue rakho",
  },
];

export const GuestLoginPromptModal: React.FC<GuestLoginPromptModalProps> = ({
  isOpen,
  onClose,
  onLogin,
  testTitle,
  scoreSummary,
}) => {
  const handleLoginClick = () => {
    triggerHaptic("medium");
    playClickSound();
    onClose();
    onLogin();
  };

  const handleDismissClick = () => {
    triggerHaptic("light");
    onClose();
  };

  const hasScore = Boolean(scoreSummary && scoreSummary.total > 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleDismissClick}
            className="fixed inset-0 bg-ink-950/45 dark:bg-black/60 md:backdrop-blur-xs"
          />

          {/* Modal Dialog */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-[380px] bg-white dark:bg-ink-800 rounded-[28px] p-6 border border-slate-200 dark:border-ink-600 shadow-[0_24px_60px_rgba(19,14,38,0.20)] dark:shadow-none text-slate-900 dark:text-slate-50 z-10"
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-login-title"
          >
            {/* Close button */}
            <button
              type="button"
              onClick={handleDismissClick}
              className="absolute top-3.5 right-3.5 inline-flex items-center justify-center w-11 h-11 rounded-full bg-slate-100 dark:bg-ink-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Skip for now"
            >
              <X className="w-4.5 h-4.5" aria-hidden="true" />
            </button>

            <div className="flex flex-col items-center text-center">
              {/* Score — typography-led, no illustration */}
              {hasScore && scoreSummary && (
                <div className="flex flex-col items-center">
                  <span className="text-[12px] font-bold text-[var(--disha-text-muted)] dark:text-slate-500">
                    Your Score
                  </span>
                  <div className="flex items-center gap-2.5 mt-1.5">
                    <span className="text-3xl leading-none font-semibold tabular-nums tracking-tight text-slate-900 dark:text-white">
                      {scoreSummary.correct}
                      <span className="text-lg font-bold text-[var(--disha-text-muted)] dark:text-slate-500">
                        /{scoreSummary.total}
                      </span>
                    </span>
                    {scoreSummary.accuracy !== undefined && (
                      <span className="px-2.5 py-1 rounded-full bg-disha-purple/10 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light text-xs font-bold tabular-nums">
                        {Math.round(scoreSummary.accuracy)}% Accuracy
                      </span>
                    )}
                  </div>
                  {testTitle && (
                    <p className="text-xs font-medium text-[var(--disha-text-muted)] dark:text-slate-500 mt-2 truncate max-w-full">
                      {testTitle}
                    </p>
                  )}
                </div>
              )}

              <h3
                id="guest-login-title"
                className="text-xl font-semibold leading-snug tracking-tight mt-4"
              >
                Save Your Score
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed mt-1.5 max-w-[300px]">
                Guest mode active hai — sign in karne se progress permanently save hogi.
              </p>

              {/* Benefits — single-tint icon rows, hairline dividers */}
              <div className="w-full mt-5 text-left border-t border-slate-100 dark:border-ink-600">
                {benefits.map((benefit) => (
                  <div
                    key={benefit.title}
                    className="flex items-center gap-3 py-3 border-b border-slate-100 dark:border-ink-600 last:border-b-0"
                  >
                    <div className="w-9 h-9 rounded-[10px] bg-disha-purple/10 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <benefit.icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                        {benefit.title}
                      </h4>
                      <p className="text-xs text-[var(--disha-text-muted)] dark:text-slate-500 leading-tight mt-0.5">
                        {benefit.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Actions */}
              <button
                type="button"
                onClick={handleLoginClick}
                className="w-full h-12 mt-5 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] text-white text-base font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-800"
              >
                <span>Sign In Free</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleDismissClick}
                className="w-full min-h-[44px] mt-1 rounded-xl text-[var(--disha-text-muted)] dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                View Results
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
