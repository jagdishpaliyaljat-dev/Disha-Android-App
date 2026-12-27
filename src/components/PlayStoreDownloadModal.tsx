import React, { useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  ExternalLink,
  WifiOff,
  BellRing,
  Zap,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Cloud,
} from "lucide-react";
import { isNativePlatform } from "../utils/mobileAuthService";
import { useBackHandler } from "../hooks/useBackHandler";
import { AppLogo } from "./AppLogo";

export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.rajexam.prep";

export const PLAY_STORE_PROMPT_DISMISS_KEY =
  "disha_playstore_prompt_dismissed_at";
export const PLAY_STORE_DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000;

interface PlayStoreDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function isPlayStorePromptDismissed(now: number = Date.now()): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(PLAY_STORE_PROMPT_DISMISS_KEY);
    if (!raw) return false;
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return false;
    const elapsed = now - dismissedAt;
    return elapsed >= 0 && elapsed < PLAY_STORE_DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function dismissPlayStorePromptForCooldown(
  now: number = Date.now()
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLAY_STORE_PROMPT_DISMISS_KEY, String(now));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

const FEATURES = [
  {
    icon: Zap,
    title: "Faster Native UI",
    subtitle: "बिना लैग स्मूथ क्विज़",
    iconWrap:
      "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  {
    icon: WifiOff,
    title: "Offline PYQs",
    subtitle: "बिना नेटवर्क भी प्रैक्टिस",
    iconWrap:
      "bg-disha-purple/12 text-disha-purple dark:bg-disha-purple-light/15 dark:text-disha-purple-light",
  },
  {
    icon: BellRing,
    title: "Exam Alerts",
    subtitle: "तुरंत नोटिफ़िकेशन अपडेट",
    iconWrap:
      "bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300",
  },
  {
    icon: CheckCircle2,
    title: "5th Option (E) OMR",
    subtitle: "असली परीक्षा जैसा टेस्ट",
    iconWrap:
      "bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300",
  },
] as const;

const TRUST_ITEMS = [
  { icon: Sparkles, label: "100% Free" },
  { icon: ShieldCheck, label: "Verified App" },
  { icon: Cloud, label: "Instant Sync" },
] as const;

const GooglePlayTriangle: React.FC<{ className?: string }> = ({
  className = "w-7 h-7",
}) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path
      d="M3.609 1.814L13.792 12 3.61 22.186a.996.996 0 0 1-.61-.92V2.734a1 1 0 0 1 .609-.92z"
      fill="#4285F4"
    />
    <path
      d="M13.792 12L16.991 8.802 5.864 2.658A1.05 1.05 0 0 0 3.609 1.814L13.792 12z"
      fill="#34A853"
    />
    <path
      d="M16.991 8.802l2.807 1.626a1 1 0 0 1 0 1.73l-2.808 1.626L13.792 12l3.199-3.198z"
      fill="#FBBC04"
    />
    <path
      d="M13.792 12L3.61 22.186a1.05 1.05 0 0 0 2.254-.844l11.126-7.558L13.792 12z"
      fill="#EA4335"
    />
  </svg>
);

export const PlayStoreDownloadModal: React.FC<PlayStoreDownloadModalProps> = ({
  isOpen,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isNative = isNativePlatform();
  const isCoolingDown = isOpen && !isNative && isPlayStorePromptDismissed();
  const shouldRender = isOpen && !isNative && !isCoolingDown;

  // Reset parent state cleanly when suppressed by the 24h cooldown
  useEffect(() => {
    if (isOpen && !isNative && isCoolingDown) {
      onCloseRef.current();
    }
  }, [isOpen, isNative, isCoolingDown]);

  // Dismiss cleanly on Android/browser hardware back
  useBackHandler(shouldRender, onClose);

  // Escape dismissal
  useEffect(() => {
    if (!shouldRender) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shouldRender]);

  // Lock background scroll and restore focus on close
  useEffect(() => {
    if (!shouldRender) return;
    previouslyFocusedRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      modalRef.current?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      const prev = previouslyFocusedRef.current as HTMLElement | null;
      if (prev && typeof prev.focus === "function") {
        prev.focus();
      }
    };
  }, [shouldRender]);

  const handleContinueOnWeb = useCallback(() => {
    dismissPlayStorePromptForCooldown();
    onClose();
  }, [onClose]);

  const handleDownloadClick = useCallback(() => {
    dismissPlayStorePromptForCooldown();
    onClose();
  }, [onClose]);

  if (!shouldRender) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[165] flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-store-download-modal-title"
      >
        {/* Lightweight translucent scrim (no heavy blur on low-end mobile GPUs) */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 bg-ink-900/65 dark:bg-black/75"
          onClick={onClose}
        />

        {/* Responsive Sheet (mobile) / Centered Card (tablet & desktop) */}
        <motion.div
          ref={modalRef}
          tabIndex={-1}
          initial={{ opacity: 0, y: 28, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 28, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-none sm:max-w-[420px] max-h-[92dvh] flex flex-col overflow-hidden rounded-t-[28px] sm:rounded-3xl bg-white dark:bg-ink-800 border-t sm:border border-slate-200/80 dark:border-ink-600 shadow-pop outline-none"
        >
          {/* Branded Royal Purple Hero Header */}
          <div className="relative disha-hero-gradient px-5 pt-3 pb-6 sm:px-6 sm:pt-5 sm:pb-6 text-white text-center shrink-0 overflow-hidden">
            {/* Subtle CSS radial highlights (GPU-cheap, zero blur filter) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 18% 12%, rgba(255,255,255,0.18) 0%, transparent 42%), radial-gradient(circle at 86% 84%, rgba(180,151,255,0.28) 0%, transparent 46%)",
              }}
            />

            {/* Mobile bottom-sheet drag indicator */}
            <div
              aria-hidden="true"
              className="sm:hidden relative w-10 h-1 rounded-full bg-white/40 mx-auto mb-3"
            />

            {/* Header Top Bar: Official Badge & Close */}
            <div className="relative flex items-center justify-between gap-3 mb-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-semibold tracking-wide text-white">
                <ShieldCheck size={14} className="text-emerald-300 shrink-0" />
                <span>Official App</span>
              </span>

              <button
                type="button"
                onClick={onClose}
                className="w-11 h-11 -mr-1.5 -my-1.5 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white flex items-center justify-center transition-ui cursor-pointer m3-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* Official DishaPYQ Logo Lockup */}
            <div className="relative flex flex-col items-center">
              <div className="w-20 h-20 rounded-[22px] bg-white p-2 shadow-lg ring-4 ring-white/25 flex items-center justify-center mb-3">
                <AppLogo variant="icon" size="xl" className="w-full h-full" />
              </div>

              <div className="flex items-center justify-center gap-1.5 leading-none">
                <span className="text-xl font-bold tracking-tight text-white">
                  DISHA
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white text-disha-purple-deep text-xs font-bold tracking-wide shadow-xs">
                  PYQ
                </span>
              </div>

              <p className="mt-1.5 text-xs font-medium text-white/85 tracking-wide">
                Official Android Learning App
              </p>
            </div>
          </div>

          {/* Scrollable Content Body */}
          <div className="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-5 sm:pb-6 overflow-y-auto flex-1">
            {/* Hinglish Headline & Exam Subtitle */}
            <div className="text-center mb-4">
              <h3
                id="play-store-download-modal-title"
                className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white leading-snug font-hindi"
              >
                तैयारी अब और तेज़, DishaPYQ App पर!
              </h3>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-hindi">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  RPSC • RSSB • CET • REET
                </span>{" "}
                के सभी PYQs एक जगह — स्मूथ, ऑफ़लाइन और बिना लैग के।
              </p>
            </div>

            {/* 2×2 Premium Benefit Grid */}
            <div className="grid grid-cols-2 gap-2.5 mb-4">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="flex items-start gap-2.5 rounded-2xl bg-slate-50 dark:bg-ink-900/60 border border-slate-200/80 dark:border-ink-600/80 p-3 text-left"
                  >
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${feature.iconWrap}`}
                    >
                      <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-50 leading-tight">
                        {feature.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-snug font-hindi">
                        {feature.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Compact Trust Strip */}
            <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 mb-5 px-2 py-2 rounded-xl bg-disha-purple/6 dark:bg-disha-purple-light/10 border border-disha-purple/12 dark:border-disha-purple-light/15">
              {TRUST_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light"
                  >
                    <Icon size={13} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                );
              })}
            </div>

            {/* Official Google Play Badge CTA & Secondary Action */}
            <div className="space-y-2.5">
              <a
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleDownloadClick}
                className="w-full min-h-[56px] px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 border border-slate-800 dark:border-slate-200 shadow-lg flex items-center justify-between gap-3 transition-ui m3-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2 dark:focus-visible:ring-offset-ink-800"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <GooglePlayTriangle className="w-7 h-7 shrink-0" />
                  <span className="flex flex-col items-start text-left leading-none">
                    <span className="text-xs font-medium uppercase tracking-wider opacity-80">
                      GET IT ON
                    </span>
                    <span className="mt-0.5 text-lg font-bold tracking-tight leading-tight">
                      Google Play
                    </span>
                  </span>
                </span>
                <ExternalLink
                  size={18}
                  className="shrink-0 opacity-75"
                  aria-hidden="true"
                />
              </a>

              <button
                type="button"
                onClick={handleContinueOnWeb}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-700/70 transition-ui cursor-pointer m3-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Continue on Web
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
