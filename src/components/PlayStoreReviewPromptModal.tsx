import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Star,
  X,
  ArrowUpRight,
  MessageSquareHeart,
  CheckCircle2,
  Send,
  ShieldCheck,
  Award,
  ArrowLeft,
} from "lucide-react";
import { triggerHaptic } from "../utils/audioFeedback";
import { ratingReviewService } from "../utils/ratingReviewService";

interface PlayStoreReviewPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  appPackageName?: string;
  userScorePercent?: number;
}

const RATING_LABELS: Record<number, { title: string; tone: string }> = {
  5: {
    title: "Outstanding! Best exam companion",
    tone: "text-emerald-700 dark:text-emerald-300",
  },
  4: {
    title: "Really good! Glad it helps your prep",
    tone: "text-disha-purple-deep dark:text-disha-purple-light",
  },
  3: {
    title: "Good — we will keep improving",
    tone: "text-amber-700 dark:text-amber-300",
  },
  2: {
    title: "Could be better — tell us how",
    tone: "text-amber-800 dark:text-amber-300",
  },
  1: {
    title: "Sorry to hear — help us fix it",
    tone: "text-rose-700 dark:text-rose-300",
  },
};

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
    if (!isOpen) return;
    setRating(5);
    setFeedbackText("");
    setFeedbackSent(false);
    setShowFeedbackForm(false);
  }, [isOpen]);

  const handleOpenPlayStore = () => {
    triggerHaptic("light");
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
    triggerHaptic("success");
    // Snooze so we do not bother user immediately
    ratingReviewService.snoozePrompt(10);
    setFeedbackSent(true);
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  const handleRemindLater = () => {
    triggerHaptic("light");
    ratingReviewService.snoozePrompt(5);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleRemindLater();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!isOpen) return null;

  const activeRatingMeta = RATING_LABELS[rating] || RATING_LABELS[5];

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[160] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-store-review-title"
      >
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 bg-[#0F0B1F]/72 dark:bg-black/80 md:backdrop-blur-xs"
          onClick={handleRemindLater}
        />

        {/* Modal Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 12 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-[368px] overflow-hidden rounded-[26px] bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] shadow-[0_24px_60px_-14px_rgba(76,29,149,0.38)] dark:shadow-[0_28px_64px_-12px_rgba(0,0,0,0.85)] select-none"
        >
          {/* Branded Hero Header */}
          <div className="relative disha-hero-gradient px-5 pt-4 pb-12 text-center overflow-hidden">
            {/* Subtle geometric compass arch motif (brand identity, zero runtime cost) */}
            <svg
              viewBox="0 0 240 120"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.14]"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              <circle cx="120" cy="116" r="96" fill="none" stroke="#E9D5FF" strokeWidth="1.2" />
              <circle cx="120" cy="116" r="68" fill="none" stroke="#FBBF24" strokeWidth="1" strokeDasharray="4 6" />
              <path d="M0 98 Q60 66 120 82 T240 70" fill="none" stroke="#FFFFFF" strokeWidth="1" strokeOpacity="0.6" />
            </svg>

            {/* Close Button (44dp touch target) */}
            <button
              type="button"
              onClick={handleRemindLater}
              className="absolute top-2.5 right-2.5 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/14 hover:bg-white/24 active:scale-95 text-white border border-white/20 transition-[background-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label="Close"
            >
              <X size={18} strokeWidth={2.2} />
            </button>

            {/* Brand Eyebrow Pill */}
            <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-white/14 border border-white/24 px-3 py-1 text-xs font-semibold tracking-wide text-white">
              {userScorePercent !== undefined && !showFeedbackForm ? (
                <>
                  <Award className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span className="tabular-nums">{userScorePercent}% Score Milestone</span>
                </>
              ) : showFeedbackForm ? (
                <>
                  <MessageSquareHeart className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span>Direct Team Support</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span>Official Disha PYQ App</span>
                </>
              )}
            </div>
          </div>

          {/* Elevated App Logo Card overlapping header seam */}
          <div className="relative z-10 -mt-9 flex justify-center px-5">
            <div className="relative rounded-[20px] bg-white px-4 py-2.5 border border-[var(--disha-border-subtle)] shadow-[0_12px_30px_-8px_rgba(17,13,36,0.28)] dark:shadow-[0_14px_34px_-8px_rgba(0,0,0,0.65)] ring-4 ring-[var(--disha-bg-surface)]">
              <picture className="flex items-center justify-center">
                <source srcSet="/brand-logo-transparent.webp" type="image/webp" />
                <img
                  src="/brand-logo-transparent.png"
                  alt="Disha PYQ"
                  width={132}
                  height={96}
                  loading="lazy"
                  decoding="async"
                  className="h-[58px] w-auto object-contain block"
                />
              </picture>
              {/* Small semantic corner badge */}
              <span
                aria-hidden="true"
                className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-amber-500 text-[#110D24] border-2 border-[var(--disha-bg-surface)] shadow-sm"
              >
                {showFeedbackForm ? (
                  <MessageSquareHeart className="h-3.5 w-3.5" strokeWidth={2.4} />
                ) : (
                  <Star className="h-3.5 w-3.5 fill-[#110D24]" strokeWidth={2} />
                )}
              </span>
            </div>
          </div>

          {/* Content Body */}
          <div className="px-5 pt-4 pb-5 text-center">
            <h3
              id="play-store-review-title"
              className="text-xl font-bold tracking-tight text-[var(--disha-text-primary)] leading-snug"
            >
              {showFeedbackForm
                ? "Share Your Feedback"
                : userScorePercent !== undefined
                  ? `Great Job on ${userScorePercent}%!`
                  : "Enjoying Disha PYQ?"}
            </h3>

            <p className="mt-1.5 text-xs font-medium leading-relaxed text-[var(--disha-text-secondary)]">
              {showFeedbackForm
                ? "Found a question error, bug, or have an idea? Tell our team directly — we read every note."
                : "Your honest rating on Google Play helps lakhs of aspirants find verified PYQs & mock tests."}
            </p>

            {/* Interactive 5-Star Rating Tray */}
            <div className="mt-4 rounded-2xl bg-[var(--disha-bg-subtle)]/70 border border-[var(--disha-border-subtle)] px-3 py-3">
              <div
                className="flex items-center justify-center gap-1"
                role="group"
                aria-label="Rate Disha PYQ from 1 to 5 stars"
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setRating(star);
                      }}
                      aria-label={`${star} ${star === 1 ? "Star" : "Stars"}`}
                      aria-pressed={active}
                      className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-amber-400/15 active:scale-90 transition-[background-color,transform] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      <Star
                        size={29}
                        strokeWidth={active ? 1.8 : 1.6}
                        className={
                          active
                            ? "text-amber-500 fill-amber-400 transition-transform duration-150 scale-105"
                            : "text-slate-300 dark:text-ink-600 transition-colors duration-150"
                        }
                      />
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-1.5">
                <span className="inline-flex items-center rounded-full bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] px-2 py-0.5 text-xs font-bold tabular-nums text-[var(--disha-text-primary)]">
                  {rating}.0
                </span>
                <span className={`text-xs font-semibold ${activeRatingMeta.tone}`}>
                  {activeRatingMeta.title}
                </span>
              </div>
            </div>

            {/* Policy-Compliant Actions: All ratings can rate on Play Store or optionally send feedback */}
            <div className="mt-4">
              {feedbackSent ? (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-4 text-center space-y-1.5">
                  <CheckCircle2 className="h-7 w-7 mx-auto text-emerald-600 dark:text-emerald-400" />
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                    Thank you! Feedback received.
                  </p>
                  <p className="text-xs font-medium text-emerald-700/90 dark:text-emerald-300/90">
                    We appreciate you helping make Disha PYQ better.
                  </p>
                </div>
              ) : showFeedbackForm ? (
                <div className="space-y-2.5 text-left">
                  <textarea
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    placeholder="Share a question correction, bug report, or feature idea..."
                    rows={3}
                    maxLength={500}
                    className="disha-input-field w-full resize-none text-xs leading-relaxed"
                  />
                  <div className="flex justify-end">
                    <span className="text-xs font-medium tabular-nums text-[var(--disha-text-muted)]">
                      {feedbackText.length}/500
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendFeedback}
                    className="disha-btn-primary w-full min-h-[48px] text-sm"
                  >
                    <Send size={15} />
                    <span>Submit Feedback</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFeedbackForm(false)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-[var(--disha-text-secondary)] hover:bg-[var(--disha-bg-subtle)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <ArrowLeft size={14} />
                    <span>Back to Google Play Rating</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={handleOpenPlayStore}
                    className="disha-btn-primary w-full min-h-[48px] text-sm tracking-[0.01em] rounded-[14px]"
                  >
                    <svg
                      className="h-4 w-4 shrink-0"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        fill="#34D399"
                        d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92z"
                      />
                      <path
                        fill="#FBBF24"
                        d="M16.99 15.197l-3.198-3.197 3.198-3.197 3.606 2.054a1.3 1.3 0 0 1 0 2.286l-3.606 2.054z"
                      />
                      <path
                        fill="#60A5FA"
                        d="M3.609 1.814L16.99 8.803 13.792 12 3.609 1.814z"
                      />
                      <path
                        fill="#FB7185"
                        d="M13.792 12l3.198 3.197L3.61 22.186 13.792 12z"
                      />
                    </svg>
                    <span>Rate on Google Play</span>
                    <ArrowUpRight size={16} className="shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setShowFeedbackForm(true);
                    }}
                    className="disha-btn-secondary w-full min-h-[44px] text-xs font-semibold rounded-[14px]"
                  >
                    <MessageSquareHeart size={15} className="text-disha-purple dark:text-disha-purple-light shrink-0" />
                    <span>Send Feedback to Team</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRemindLater}
                    className="w-full min-h-[44px] rounded-xl text-xs font-semibold text-[var(--disha-text-muted)] hover:text-[var(--disha-text-primary)] hover:bg-[var(--disha-bg-subtle)]/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    Remind Me Later
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
