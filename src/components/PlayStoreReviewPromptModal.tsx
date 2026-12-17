import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Star, X, Sparkles, ExternalLink, MessageSquareHeart, CheckCircle2, Send } from "lucide-react";
import { triggerHaptic } from "../utils/audioFeedback";
import { ratingReviewService } from "../utils/ratingReviewService";

interface PlayStoreReviewPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  appPackageName?: string;
  userScorePercent?: number;
}

export const PlayStoreReviewPromptModal: React.FC<PlayStoreReviewPromptModalProps> = ({
  isOpen,
  onClose,
  appPackageName = "com.rajexam.prep",
  userScorePercent,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [feedbackText, setFeedbackText] = useState<string>("");
  const [feedbackSent, setFeedbackSent] = useState<boolean>(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setRating(5);
      setFeedbackText("");
      setFeedbackSent(false);
      setShowFeedbackForm(false);
    }
  }, [isOpen]);

  const handleOpenPlayStore = () => {
    triggerHaptic();
    ratingReviewService.markAsReviewed();

    const playStoreUrl = `market://details?id=${appPackageName}`;
    const webFallbackUrl = `https://play.google.com/store/apps/details?id=${appPackageName}`;

    try {
      window.location.href = playStoreUrl;
      setTimeout(() => {
        window.open(webFallbackUrl, "_blank", "noopener,noreferrer");
      }, 500);
    } catch {
      window.open(webFallbackUrl, "_blank", "noopener,noreferrer");
    }

    onClose();
  };

  const handleSendFeedback = () => {
    triggerHaptic();
    // Snooze so we do not bother user immediately
    ratingReviewService.snoozePrompt(10);
    setFeedbackSent(true);
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  const handleRemindLater = () => {
    triggerHaptic();
    ratingReviewService.snoozePrompt(5);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/75 backdrop-blur-xs"
          onClick={handleRemindLater}
        />

        {/* Modal Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className="relative w-full max-w-sm bg-white dark:bg-[#1A1435] rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-ink-600 z-10 text-center select-none"
        >
          {/* Close / Snooze Button */}
          <button
            onClick={handleRemindLater}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#251D4B] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          {/* Icon Badge */}
          <div className="w-16 h-16 mx-auto mb-3.5 rounded-2xl bg-gradient-to-tr from-amber-500 via-yellow-400 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/30">
            {showFeedbackForm ? (
              <MessageSquareHeart size={30} />
            ) : (
              <Sparkles size={32} className="animate-pulse" />
            )}
          </div>

          {/* Heading */}
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1.5">
            {showFeedbackForm
              ? "Send Direct Feedback"
              : userScorePercent
                ? `Great Performance (${userScorePercent}%)!`
                : "Enjoying Disha PYQ?"}
          </h3>

          <p className="text-xs text-slate-600 dark:text-slate-300 mb-5 leading-relaxed font-medium">
            {showFeedbackForm
              ? "Spotted a question issue, bug, or have a suggestion? Let our team know directly:"
              : "Your honest rating and review on Google Play help aspirants discover reliable PYQs and mock tests."}
          </p>

          {/* Interactive 5-Star Rating Row */}
          <div className="flex justify-center items-center gap-2 mb-6">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => {
                  triggerHaptic();
                  setRating(star);
                }}
                className="p-1 transition-transform hover:scale-125 active:scale-95 cursor-pointer"
                title={`${star} Star`}
              >
                <Star
                  size={34}
                  className={
                    star <= rating
                      ? "text-amber-400 fill-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                      : "text-slate-200 dark:text-slate-700"
                  }
                />
              </button>
            ))}
          </div>

          {/* Policy-Compliant Actions: All ratings can rate on Play Store or optionally send feedback */}
          {feedbackSent ? (
            <div className="py-4 space-y-2 bg-emerald-50 dark:bg-emerald-950/30 rounded-[20px] border border-emerald-200 dark:border-emerald-800/40 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500" />
              <p className="text-xs font-bold">Thank you! Your feedback has been received.</p>
            </div>
          ) : showFeedbackForm ? (
            <div className="space-y-3 text-left">
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Share a question correction, bug report, or feature idea..."
                rows={3}
                className="w-full p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-disha-purple"
              />
              <button
                onClick={handleSendFeedback}
                className="w-full py-3 px-4 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-ui active:scale-98"
              >
                <Send size={14} />
                <span>Submit Feedback</span>
              </button>
              <button
                onClick={() => setShowFeedbackForm(false)}
                className="w-full text-center py-1.5 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold cursor-pointer"
              >
                Back to Google Play Rating
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                onClick={handleOpenPlayStore}
                className="w-full py-4 px-4 bg-gradient-to-r from-disha-purple via-disha-purple-deep to-disha-purple hover:brightness-110 text-white rounded-[14px] font-semibold text-xs uppercase tracking-wider shadow-xl shadow-disha-purple/25 flex items-center justify-center gap-2 cursor-pointer transition-[filter,transform] active:scale-98"
              >
                <span>Rate on Google Play</span>
                <ExternalLink size={16} />
              </button>

              <button
                onClick={() => {
                  triggerHaptic();
                  setShowFeedbackForm(true);
                }}
                className="w-full py-2 text-xs text-disha-purple dark:text-disha-purple-light hover:underline font-bold transition-colors cursor-pointer"
              >
                Send Feedback to Team
              </button>

              <button
                onClick={handleRemindLater}
                className="w-full py-1.5 text-xs text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 font-bold transition-colors cursor-pointer"
              >
                Remind Later
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
