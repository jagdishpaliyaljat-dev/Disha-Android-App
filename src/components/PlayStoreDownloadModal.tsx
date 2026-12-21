import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, ExternalLink, Smartphone, WifiOff, BellRing, Zap } from "lucide-react";
import { isNativePlatform } from "../utils/mobileAuthService";

export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.rajexam.prep";

interface PlayStoreDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PlayStoreDownloadModal: React.FC<PlayStoreDownloadModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || isNativePlatform()) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[165] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-store-download-modal-title"
      >
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          onClick={onClose}
        />

        {/* Centered Modal Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 18 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-sm bg-white dark:bg-[#1A1435] rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-ink-600 z-10 text-center"
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#251D4B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            aria-label="Close"
          >
            <X size={18} />
          </button>

          {/* Play Store Icon Badge */}
          <div className="w-14 h-14 mx-auto mb-3.5 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-sm">
            <svg
              className="w-7 h-7"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198l2.807 1.626a1 1 0 0 1 0 1.73l-2.808 1.626L15.206 12l2.492-2.491zM5.864 2.658L16.8 8.99l-2.302 2.302-8.634-8.634z" />
            </svg>
          </div>

          {/* Heading */}
          <h3
            id="play-store-download-modal-title"
            className="text-lg font-bold text-slate-900 dark:text-white leading-snug mb-1.5"
          >
            Practice Better on the App!
          </h3>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
            Download <span className="font-semibold text-slate-900 dark:text-white">Disha PYQ</span> from Google Play for faster mock tests, instant exam alerts &amp; offline PYQ practice.
          </p>

          {/* Key Benefits */}
          <div className="grid grid-cols-3 gap-2 mb-5">
            <div className="rounded-xl bg-slate-50 dark:bg-ink-800/80 border border-slate-200/70 dark:border-ink-600/70 py-2.5 px-1.5">
              <Zap className="w-4 h-4 mx-auto text-emerald-600 dark:text-emerald-400 mb-1" strokeWidth={2} />
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                Faster UI
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-ink-800/80 border border-slate-200/70 dark:border-ink-600/70 py-2.5 px-1.5">
              <WifiOff className="w-4 h-4 mx-auto text-disha-purple dark:text-disha-purple-light mb-1" strokeWidth={2} />
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                Offline PYQs
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-ink-800/80 border border-slate-200/70 dark:border-ink-600/70 py-2.5 px-1.5">
              <BellRing className="w-4 h-4 mx-auto text-amber-600 dark:text-amber-400 mb-1" strokeWidth={2} />
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 leading-tight">
                Exam Alerts
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-2.5">
            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="w-full min-h-[46px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Smartphone size={16} />
              <span>Download on Google Play</span>
              <ExternalLink size={14} className="opacity-85" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[40px] py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              Continue on Web
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
