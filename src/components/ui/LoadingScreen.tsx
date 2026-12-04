import React, { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

export interface BootSplashScreenProps {
  message?: string;
  onContinue?: () => void;
  showContinueAfterMs?: number;
}

/**
 * Instant Zero-Asset DishaPYQ Brand Emblem for Boot & Auth Splash Screens.
 * Renders immediately in JS/SVG without waiting on external image decoding.
 */
const DishaSplashEmblem: React.FC = () => (
  <svg
    width="36"
    height="36"
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className="shrink-0"
  >
    <defs>
      <linearGradient id="disha-splash-grad" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
        <stop stopColor="#7045D8" />
        <stop offset="1" stopColor="#A78BFA" />
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="30" height="30" rx="9" fill="url(#disha-splash-grad)" />
    <path
      d="M11 11.5C11 10.6716 11.6716 10 12.5 10H19C23.4183 10 26 12.6863 26 18C26 23.3137 23.4183 26 19 26H12.5C11.6716 26 11 25.3284 11 24.5V11.5Z"
      stroke="white"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path
      d="M15.5 14.5H18.8C20.7 14.5 21.8 15.8 21.8 18C21.8 20.2 20.7 21.5 18.8 21.5H15.5V14.5Z"
      fill="white"
      fillOpacity="0.92"
    />
  </svg>
);

/**
 * Seamless Full-Screen App Boot & Session Splash Screen
 * Visually matches index.html #initial-app-splash so HTML -> React hydration has zero flash.
 */
export const BootSplashScreen: React.FC<BootSplashScreenProps> = ({
  message = "Preparing your study workspace...",
  onContinue,
  showContinueAfterMs = 2500,
}) => {
  const [showContinue, setShowContinue] = useState(false);

  useEffect(() => {
    if (!onContinue) return;
    const timer = setTimeout(() => {
      setShowContinue(true);
    }, showContinueAfterMs);
    return () => clearTimeout(timer);
  }, [onContinue, showContinueAfterMs]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[999] bg-[#F8FAFC] dark:bg-[#130E26] flex flex-col items-center justify-center p-6 text-center select-none"
    >
      <div className="relative flex flex-col items-center max-w-xs w-full">
        <div
          aria-hidden="true"
          className="absolute -top-6 w-28 h-28 rounded-full bg-[#7045D8]/12 dark:bg-[#A78BFA]/15 blur-2xl pointer-events-none"
        />

        <div className="relative w-16 h-16 rounded-2xl bg-white dark:bg-[#1E173B] shadow-lg shadow-[#7045D8]/10 dark:shadow-black/40 flex items-center justify-center mb-4 border border-slate-200/80 dark:border-[#31275E]">
          <DishaSplashEmblem />
        </div>

        <div className="flex items-center gap-1.5 leading-none mb-2">
          <span className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            DISHA
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gradient-to-r from-[#7045D8] to-[#A78BFA] text-white font-black text-xs tracking-wide shadow-2xs">
            PYQ
          </span>
        </div>

        <div className="w-36 h-1 rounded-full bg-slate-200/90 dark:bg-[#241D48] overflow-hidden mb-3">
          <div className="h-full rounded-full disha-splash-bar" />
        </div>

        <p className="text-xs font-semibold text-slate-500 dark:text-[#A39DBE]">
          {message}
        </p>

        {onContinue && showContinue && (
          <button
            type="button"
            onClick={onContinue}
            className="mt-5 px-4 py-2 rounded-xl text-xs font-bold text-[#7045D8] dark:text-[#A78BFA] bg-[#7045D8]/8 dark:bg-[#A78BFA]/10 hover:bg-[#7045D8]/15 transition-all cursor-pointer"
          >
            बिना प्रतीक्षा जारी रखें (Continue) →
          </button>
        )}
      </div>
    </div>
  );
};

export interface FullScreenLoaderProps {
  message?: string;
  submessage?: string;
  showLogo?: boolean;
  onCancel?: () => void;
  cancelLabel?: string;
}

/**
 * Premium Minimalist Full-Screen Loader for DishaPYQ
 * Color Theory:
 * - 60% Dominant: Deep Obsidian Slate (#0D111A) in Dark Mode / Warm Alabaster Ivory (#FAF7F2) in Light Mode
 * - 30% Structural: Royal Antique Gold (#C99A45) for refined rings, subtle borders, and delicate glows
 * - 10% Intentional Accent: Kesariya / Saffron (#F47B20) strictly for focal glow tips, active indicator, and action buttons
 */
export const FullScreenLoader: React.FC<FullScreenLoaderProps> = ({
  message = "Loading chapter content...",
  submessage = "DishaPYQ • Previous Year Questions & Precision Learning",
  showLogo = true,
  onCancel,
  cancelLabel = "Go Back",
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 select-none bg-[#F8FAFC] dark:bg-[#130E26] text-slate-900 dark:text-slate-50"
    >
      <div className="flex flex-col items-center text-center max-w-xs">
        <div className="relative mb-5 flex items-center justify-center w-16 h-16">
          <div
            className="w-16 h-16 rounded-full border-2 border-[#7045D8]/20 dark:border-[#A78BFA]/20 border-t-[#7045D8] dark:border-t-[#A78BFA] animate-spin"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            {showLogo ? (
              <picture className="w-8 h-8 flex items-center justify-center">
                <source srcSet="/brand-logo.avif" type="image/avif" />
                <source srcSet="/brand-logo.webp" type="image/webp" />
                <img
                  src="/brand-logo.png"
                  alt="DishaPYQ App Logo"
                  width={32}
                  height={32}
                  decoding="async"
                  className="w-8 h-8 object-contain rounded-lg"
                />
              </picture>
            ) : (
              <Sparkles className="w-5 h-5 text-[#7045D8] dark:text-[#A78BFA]" />
            )}
          </div>
        </div>

        <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#7045D8] dark:text-[#A78BFA] mb-1">
          DishaPYQ
        </span>

        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug">
          {message}
        </h3>

        {submessage && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
            {submessage}
          </p>
        )}

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-5 px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] active:scale-95 transition-transform cursor-pointer"
          >
            {cancelLabel}
          </button>
        )}
      </div>
    </div>
  );
};

export interface ContentLoaderProps {
  message?: string;
  submessage?: string;
  minHeight?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}

/**
 * Premium In-Page Section / Tab Content Loader
 * Ideal for Suspense fallbacks, tab transitions, and async data fetches
 */
export const ContentLoader: React.FC<ContentLoaderProps> = ({
  message = "Loading content...",
  submessage,
  minHeight = "min-h-[260px]",
  className = "",
  size = "md",
}) => {
  const iconSizes = {
    sm: "w-8 h-8",
    md: "w-12 h-12",
    lg: "w-16 h-16",
  }[size];

  const ringSizes = {
    sm: "w-8 h-8 border-[1.5px]",
    md: "w-12 h-12 border-2",
    lg: "w-16 h-16 border-2",
  }[size];

  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center p-6 text-center ${minHeight} ${className}`}
    >
      <div className="relative mb-3 flex items-center justify-center">
        <div
          className={`${ringSizes} rounded-full border-[#7045D8]/20 dark:border-[#A78BFA]/20 border-t-[#7045D8] dark:border-t-[#A78BFA] animate-spin`}
        />
      </div>

      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 tracking-tight">
        {message}
      </p>

      {submessage && (
        <p className="text-[11px] text-[#6F768A] dark:text-[#9AA2B8] mt-1 font-medium">
          {submessage}
        </p>
      )}
    </div>
  );
};

export interface InlineSpinnerProps {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

/**
 * Ultra-Clean Precision Inline SVG Spinner
 * Featuring Antique Gold track (#C99A45) and Saffron accent sweep (#F47B20)
 */
export const InlineSpinner: React.FC<InlineSpinnerProps> = ({
  size = "sm",
  className = "",
}) => {
  const sizePx = {
    xs: 14,
    sm: 18,
    md: 24,
    lg: 32,
  }[size];

  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`animate-spin shrink-0 ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="#A78BFA"
        strokeWidth="2.5"
        strokeOpacity="0.25"
      />
      <path
        d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12C21.5 13.5683 21.1189 15.0475 20.4497 16.3475"
        stroke="url(#spinner-kesariya-grad)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient
          id="spinner-kesariya-grad"
          x1="12"
          y1="2.5"
          x2="21.5"
          y2="16.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#7045D8" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
    </svg>
  );
};

/**
 * Next-Gen Premium Shimmer Skeleton Block
 * Clean Slate base in light mode, Royal Obsidian in dark mode with Purple shimmer
 */
export const PremiumSkeleton: React.FC<{
  className?: string;
  rounded?: string;
}> = ({ className = "h-4 w-full", rounded = "rounded-xl" }) => {
  return (
    <div
      className={`disha-shimmer bg-slate-200/80 dark:bg-[#1E173D] ${rounded} ${className}`}
    />
  );
};

/**
 * Tab Content Skeleton Loader
 * Layout-matching skeleton for tab transitions (Home, Topics, Analytics, Live Tests, Profile)
 * Prevents Layout Shift (CLS = 0) and delivers instant perceived responsiveness.
 */
export const TabContentSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <div
      role="status"
      aria-label="Loading content..."
      className={`max-w-5xl mx-auto px-4 py-6 space-y-6 select-none ${className}`}
    >
      {/* 1. Header & Quick Controls Skeleton */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="disha-shimmer h-6 w-40 sm:w-56 bg-slate-200/80 dark:bg-[#241D48] rounded-xl" />
          <div className="disha-shimmer h-3.5 w-28 sm:w-36 bg-slate-200/50 dark:bg-[#1E173D] rounded-lg" />
        </div>
        <div className="disha-shimmer h-10 w-10 sm:w-28 bg-slate-200/80 dark:bg-[#241D48] rounded-xl" />
      </div>

      {/* 2. Top Filter / Category Pills Skeleton */}
      <div className="flex gap-2.5 overflow-x-hidden pt-1">
        <div className="disha-shimmer h-9 w-24 bg-[#7045D8]/20 rounded-full shrink-0" />
        <div className="disha-shimmer h-9 w-28 bg-slate-200/80 dark:bg-[#241D48] rounded-full shrink-0" />
        <div className="disha-shimmer h-9 w-20 bg-slate-200/80 dark:bg-[#241D48] rounded-full shrink-0" />
        <div className="disha-shimmer h-9 w-32 bg-slate-200/80 dark:bg-[#241D48] rounded-full shrink-0" />
      </div>

      {/* 3. Hero Action Card Skeleton */}
      <div className="disha-shimmer h-36 sm:h-40 w-full bg-gradient-to-br from-slate-200/80 via-slate-200/50 to-slate-200/80 dark:from-[#241D48] dark:via-[#1B1536] dark:to-[#241D48] rounded-3xl p-5 flex flex-col justify-between border border-slate-200/60 dark:border-[#31275E]/60 shadow-xs">
        <div className="space-y-2">
          <div className="h-4 w-28 bg-slate-300/70 dark:bg-[#31275E] rounded-md" />
          <div className="h-6 w-3/4 sm:w-1/2 bg-slate-300/80 dark:bg-[#31275E] rounded-lg" />
        </div>
        <div className="flex items-center justify-between pt-2">
          <div className="h-4 w-32 bg-slate-300/70 dark:bg-[#31275E] rounded-md" />
          <div className="h-9 w-28 bg-[#7045D8]/30 rounded-xl" />
        </div>
      </div>

      {/* 4. Grid Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="disha-shimmer h-28 rounded-2xl bg-white/80 dark:bg-[#1B1536] border border-slate-200/80 dark:border-[#31275E] p-4 flex items-center gap-3.5 shadow-xs"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-200/80 dark:bg-[#241D48] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 bg-slate-200/80 dark:bg-[#241D48] rounded-md" />
              <div className="h-3 w-1/2 bg-slate-200/50 dark:bg-[#1E173D] rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Question Card Skeleton Loader
 * Shimmer preview for MCQ questions and test sessions
 */
export const QuestionCardSkeleton: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  return (
    <div
      role="status"
      aria-label="Loading question..."
      className={`max-w-3xl mx-auto p-4 sm:p-6 space-y-5 select-none ${className}`}
    >
      {/* Question Header Meta */}
      <div className="flex items-center justify-between">
        <div className="disha-shimmer h-6 w-28 bg-[#7045D8]/20 rounded-full" />
        <div className="disha-shimmer h-8 w-20 bg-slate-200/80 dark:bg-[#241D48] rounded-xl" />
      </div>

      {/* Question Body Text */}
      <div className="space-y-2.5 pt-2">
        <div className="disha-shimmer h-5 w-full bg-slate-200/80 dark:bg-[#241D48] rounded-lg" />
        <div className="disha-shimmer h-5 w-5/6 bg-slate-200/80 dark:bg-[#241D48] rounded-lg" />
        <div className="disha-shimmer h-5 w-2/3 bg-slate-200/60 dark:bg-[#1E173D] rounded-lg" />
      </div>

      {/* 4 Option Buttons Skeleton */}
      <div className="space-y-3 pt-3">
        {[1, 2, 3, 4].map((opt) => (
          <div
            key={opt}
            className="disha-shimmer h-14 w-full rounded-2xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] p-3.5 flex items-center gap-3.5 shadow-xs"
          >
            <div className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-[#241D48] shrink-0" />
            <div className="h-4 w-2/3 bg-slate-200/70 dark:bg-[#241D48] rounded-md" />
          </div>
        ))}
      </div>

      {/* Bottom Actions Bar */}
      <div className="flex items-center justify-between pt-4">
        <div className="disha-shimmer h-11 w-28 bg-slate-200/80 dark:bg-[#241D48] rounded-xl" />
        <div className="disha-shimmer h-11 w-32 bg-[#7045D8]/30 rounded-xl" />
      </div>
    </div>
  );
};
