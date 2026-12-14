import React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Trophy,
  LogIn,
  X,
  Sparkles,
  BookmarkCheck,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  ArrowRight
} from "lucide-react";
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

export const GuestLoginPromptModal: React.FC<GuestLoginPromptModalProps> = ({
  isOpen,
  onClose,
  onLogin,
  testTitle,
  scoreSummary,
}) => {
  if (!isOpen) return null;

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

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-5 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleDismissClick}
          className="fixed inset-0 bg-slate-900/45 dark:bg-black/60"
        />

        {/* Modal Dialog */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="relative w-full max-w-[420px] bg-white dark:bg-ink-800 rounded-2xl p-6 sm:p-7 border border-slate-200/80 dark:border-ink-600 shadow-card text-slate-900 dark:text-slate-50 z-10"
          role="dialog"
          aria-modal="true"
        >
          {/* Close / Skip button */}
          <button
            type="button"
            onClick={handleDismissClick}
            className="absolute top-3 right-3 inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 hover:text-slate-900 dark:hover:text-white transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            aria-label="Skip for now"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Achievement icon */}
            <div className="relative mb-5">
              <div className="w-14 h-14 rounded-2xl text-white flex items-center justify-center bg-disha-purple border border-disha-purple">
                <Trophy className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light border border-slate-200 dark:border-ink-600 flex items-center justify-center shadow-card">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
              </div>
            </div>

            {/* Title & Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light border border-disha-purple/15 mb-3">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>अभ्यास संपन्न • Test Complete</span>
            </div>

            <h3 className="text-[22px] sm:text-2xl font-extrabold text-slate-900 dark:text-slate-50 leading-tight tracking-tight">
              शानदार प्रयास! अपना स्कोर सुरक्षित करें
            </h3>

            {/* Test Title / Score Summary */}
            {scoreSummary ? (
              <div className="mt-4 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center gap-2 text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                <span>स्कोर: {scoreSummary.correct} / {scoreSummary.total} सही</span>
                {scoreSummary.accuracy !== undefined && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="text-disha-purple dark:text-disha-purple-light">{scoreSummary.accuracy}% सटीकता</span>
                  </>
                )}
              </div>
            ) : testTitle ? (
              <p className="text-[13px] font-medium text-slate-600 dark:text-slate-400 mt-3 truncate max-w-full">
                {testTitle}
              </p>
            ) : null}

            <p className="text-[13px] text-slate-600 dark:text-slate-300 mt-3 leading-relaxed max-w-sm">
              आप वर्तमान में <span className="font-semibold text-slate-900 dark:text-white">अतिथि (Guest)</span> के रूप में अभ्यास कर रहे हैं। अपना टेस्ट इतिहास, राज्य स्तरीय रैंक और गलत उत्तर हमेशा के लिए सुरक्षित करने हेतु लॉगिन करें।
            </p>

            {/* 3 Key Benefits */}
            <div className="w-full mt-5 space-y-3 text-left bg-slate-50 dark:bg-ink-900 rounded-2xl p-4 border border-slate-200 dark:border-ink-600">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                    ऑल-राजस्थान मेरिट व लाइव रैंक
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                    सैकड़ों अभ्यर्थियों के बीच अपनी राज्यस्तरीय स्थिति जानें।
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 mt-0.5">
                  <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                    मिस्टेक बैंक (गलत प्रश्नों का ऑटो-रिवीज़न)
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                    गलत प्रश्नों को बाद में दोबारा हल करने हेतु सेव रखें।
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                    सुरक्षित क्लाउड सिंक
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-0.5">
                    फ़ोन बदलने या ऐप अपडेट पर आपकी तैयारी कभी नष्ट नहीं होगी।
                  </p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="w-full mt-6 space-y-2">
              <button
                type="button"
                onClick={handleLoginClick}
                className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] text-white text-[14px] font-bold flex items-center justify-center gap-2 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-800"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>लॉगिन करें / मुफ़्त खाता बनाएं</span>
                <ArrowRight className="w-4 h-4 ml-0.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleDismissClick}
                className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-transparent hover:bg-slate-100 dark:hover:bg-ink-700 text-slate-500 dark:text-slate-400 text-[13px] font-semibold transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                परिणाम देखें (बाद में लॉगिन करेंगे)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
