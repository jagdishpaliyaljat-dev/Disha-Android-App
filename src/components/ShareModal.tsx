import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Check, Copy, Share2, Sparkles } from "lucide-react";
import { triggerHaptic } from "../utils/audioFeedback";
import { trackShareClick } from "../utils/analytics";
import { showAppToast } from "../utils/adminToast";
import { sanitizePublicShareUrl } from "../config/siteConfig";
import { AppIcon } from "./ui/AppIcon";

export interface ShareData {
  title: string;
  text?: string;
  url: string;
  category?: string;
}

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ShareData;
}

const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  data,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const shareUrl = sanitizePublicShareUrl(data.url || (typeof window !== "undefined" ? window.location.href : ""));
  const shareTitle = data.title || "Disha PYQ Exam Prep";
  const shareText = data.text ? `${data.text}\n\n` : "";

  // Copy to clipboard
  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      triggerHaptic("success");
      trackShareClick(shareUrl, "copy_link");
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.warn("Failed to copy link:", err);
      showAppToast("Copy failed — please copy the link manually.", "error");
    }
  };

  // Native Web Share API
  const handleNativeShare = async () => {
    triggerHaptic("light");
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: data.text || shareTitle,
          url: shareUrl,
        });
        trackShareClick(shareUrl, "native_share");
        onClose();
      } catch (err: any) {
        if (err.name !== "AbortError") {
          console.warn("Native share error:", err);
        }
      }
    } else {
      handleCopyLink();
    }
  };

  // Social Share Handlers
  const openShareLink = (url: string) => {
    triggerHaptic("light");
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const shareToWhatsApp = () => {
    const waText = encodeURIComponent(`${shareTitle}\n\n${shareText}👉 ${shareUrl}`);
    trackShareClick(shareUrl, "whatsapp");
    openShareLink(`https://api.whatsapp.com/send?text=${waText}`);
  };

  const shareToTelegram = () => {
    const tgUrl = encodeURIComponent(shareUrl);
    const tgText = encodeURIComponent(`${shareTitle}\n${shareText}`);
    trackShareClick(shareUrl, "telegram");
    openShareLink(`https://t.me/share/url?url=${tgUrl}&text=${tgText}`);
  };

  const shareToTwitter = () => {
    const twText = encodeURIComponent(`${shareTitle} — Practice on Disha PYQ!`);
    const twUrl = encodeURIComponent(shareUrl);
    openShareLink(`https://twitter.com/intent/tweet?text=${twText}&url=${twUrl}`);
  };

  const shareToFacebook = () => {
    const fbUrl = encodeURIComponent(shareUrl);
    openShareLink(`https://www.facebook.com/sharer/sharer.php?u=${fbUrl}`);
  };

  const shareToLinkedIn = () => {
    const liUrl = encodeURIComponent(shareUrl);
    openShareLink(`https://www.linkedin.com/sharing/share-offsite/?url=${liUrl}`);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/60 md:backdrop-blur-xs transition-opacity"
        />

        {/* Modal Sheet */}
        <motion.div
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={{ type: "spring", damping: 25, stiffness: 300 }}
          className="relative z-10 w-full max-w-md bg-white dark:bg-ink-800 rounded-t-[20px] sm:rounded-[20px] shadow-pop border border-slate-200 dark:border-ink-600 overflow-hidden flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="px-5 pt-5 pb-3 flex items-center justify-between border-b border-slate-200 dark:border-ink-600">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shadow-2xs">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 leading-tight">
                  Share on Social Media
                </h3>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Share practice tests and performance with study partners
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-ui cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-4">
            {/* Content Preview Box */}
            <div className="p-3.5 rounded-[20px] bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-disha-purple dark:text-disha-purple-light mb-1">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>{data.category || "Disha PYQ Practice"}</span>
              </div>
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug line-clamp-2 font-hindi">
                {shareTitle}
              </h4>
              {data.text && (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 font-hindi">
                  {data.text}
                </p>
              )}
            </div>

            {/* 1-Tap Social Icons Grid */}
            <div>
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-2.5 px-0.5">
                Choose Platform:
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
                {/* 1. WhatsApp */}
                <button
                  onClick={shareToWhatsApp}
                  className="flex flex-col items-center gap-1.5 p-2.5 rounded-[14px] bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#25D366] transition-ui active:scale-95 cursor-pointer group"
                  title="Share to WhatsApp"
                >
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-ui">
                    <AppIcon name="whatsapp" size={40} />
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    WhatsApp
                  </span>
                </button>

                {/* 2. Telegram */}
                <button
                  onClick={shareToTelegram}
                  className="flex flex-col items-center gap-1.5 p-2.5 rounded-[14px] bg-[#0088cc]/10 hover:bg-[#0088cc]/20 text-[#0088cc] transition-ui active:scale-95 cursor-pointer group"
                  title="Share to Telegram"
                >
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-ui">
                    <AppIcon name="telegram" size={40} />
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Telegram
                  </span>
                </button>

                {/* 3. Twitter / X */}
                <button
                  onClick={shareToTwitter}
                  className="flex flex-col items-center gap-1.5 p-2.5 rounded-[14px] bg-slate-900/10 hover:bg-slate-900/20 text-slate-900 dark:text-white transition-ui active:scale-95 cursor-pointer group"
                  title="Share to Twitter / X"
                >
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-ui">
                    <AppIcon name="x" size={40} />
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    X (Twitter)
                  </span>
                </button>

                {/* 4. Facebook */}
                <button
                  onClick={shareToFacebook}
                  className="flex flex-col items-center gap-1.5 p-2.5 rounded-[14px] bg-[#1877F2]/10 hover:bg-[#1877F2]/20 text-[#1877F2] transition-ui active:scale-95 cursor-pointer group"
                  title="Share to Facebook"
                >
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-ui">
                    <AppIcon name="facebook" size={40} />
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Facebook
                  </span>
                </button>

                {/* 5. LinkedIn */}
                <button
                  onClick={shareToLinkedIn}
                  className="flex flex-col items-center gap-1.5 p-2.5 rounded-[14px] bg-[#0A66C2]/10 hover:bg-[#0A66C2]/20 text-[#0A66C2] transition-ui active:scale-95 cursor-pointer group"
                  title="Share to LinkedIn"
                >
                  <div className="w-11 h-11 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-ui">
                    <AppIcon name="linkedin" size={40} />
                  </div>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    LinkedIn
                  </span>
                </button>
              </div>
            </div>

            {/* Quick Copy Link Box */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block px-0.5">
                Direct Link:
              </label>
              <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/80">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Direct share URL"
                  className="flex-1 px-2.5 py-1 text-xs tabular-nums text-slate-700 dark:text-slate-300 bg-transparent border-none outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg select-all truncate"
                />
                <button
                  onClick={handleCopyLink}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-ui shadow-xs active:scale-95 cursor-pointer shrink-0 ${
                    copied
                      ? "bg-emerald-600 text-white"
                      : "bg-disha-purple hover:bg-disha-purple-deep dark:bg-disha-purple dark:hover:bg-disha-purple-deep text-white"
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Native Device Share Action (Mobile Web Share Sheet) */}
            <div className="pt-2">
              <button
                onClick={handleNativeShare}
                className="w-full min-h-[44px] py-3 rounded-[14px] bg-slate-100 dark:bg-ink-700 hover:border-disha-purple border border-slate-200 dark:border-ink-600 text-slate-900 dark:text-slate-50 text-xs font-semibold flex items-center justify-center gap-2 transition-ui active:scale-95 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-disha-purple dark:text-disha-purple-light" />
                <span>More Sharing Options (Device Apps)</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ShareModal;
