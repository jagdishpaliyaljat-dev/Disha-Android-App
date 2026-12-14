import React, { useEffect, useId, useState } from "react";
import { Sparkles } from "lucide-react";

export interface BootSplashScreenProps {
  message?: string;
  onContinue?: () => void;
  showContinueAfterMs?: number;
  /** P1: fade/scale the splash out over the next screen instead of a hard cut. */
  exiting?: boolean;
}

/**
 * Seamless Full-Screen App Boot & Session Splash Screen
 * Renders the unmodified DishaPYQ branded logo with smooth GPU-accelerated animation,
 * visually matching index.html #initial-app-splash for zero-flash hydration.
 */
export const BootSplashScreen: React.FC<BootSplashScreenProps> = ({
  message = "आपका स्टडी स्पेस तैयार हो रहा है...",
  onContinue,
  showContinueAfterMs = 1500,
  exiting = false,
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
      className={`fixed inset-0 z-[999] bg-ink-900 flex flex-col items-center justify-center p-6 text-center select-none transition-ui duration-300 ${exiting ? "opacity-0 scale-[1.03] pointer-events-none" : "opacity-100"}`}
    >
      <div className={`relative flex flex-col items-center max-w-xs w-full ${exiting ? "" : "disha-splash-stage"}`}>
        {/* Unified splash (P0): fixed deep-navy screen + one white card with the
            wordmark logo — identical to index.html #initial-app-splash and the
            native Android splash, so boot has zero visual jumps on any layer. */}
        <div className="relative rounded-[28px] bg-white px-6 py-5 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.55),0_0_32px_-4px_rgba(167,139,250,0.28)] flex items-center justify-center mb-5 border border-white/15 disha-splash-float">
          <picture className="flex items-center justify-center">
            <source srcSet="/brand-logo-transparent.webp" type="image/webp" />
            <img
              src="/brand-logo-transparent.png"
              alt="DishaPYQ"
              width={230}
              height={168}
              decoding="sync"
              className="w-[min(58vw,230px)] h-auto object-contain block"
            />
          </picture>
        </div>

        <div className="w-36 h-1 rounded-full bg-ink-700 overflow-hidden mb-3">
          <div className="h-full rounded-full disha-splash-bar" />
        </div>

        <p className="text-xs font-semibold text-[#A39DBE]">
          {message}
        </p>

        {onContinue && showContinue && !exiting && (
          <button
            type="button"
            onClick={onContinue}
            className="mt-5 min-h-[44px] px-5 inline-flex items-center justify-center rounded-xl text-xs font-bold text-disha-purple-light bg-disha-purple-light/10 hover:bg-disha-purple-light/15 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple-light focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900"
          >
            Continue without waiting →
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
 * Colour system (UI plan 2026-12-13): quiet slate canvas, brand purple
 * (#7045D8 / #A78BFA) as the single accent for rings and indicators. 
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
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-6 select-none bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50"
    >
      <div className="flex flex-col items-center text-center max-w-xs">
        <div className="relative mb-5 flex items-center justify-center w-16 h-16">
          <div
            className="w-16 h-16 rounded-full border-2 border-disha-purple/20 dark:border-disha-purple-light/20 border-t-disha-purple dark:border-t-disha-purple-light animate-spin"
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
              <Sparkles className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
            )}
          </div>
        </div>

        <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-disha-purple dark:text-disha-purple-light mb-1">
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
            className="mt-5 min-h-[44px] px-5 inline-flex items-center justify-center rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light"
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
          className={`${ringSizes} rounded-full border-disha-purple/20 dark:border-disha-purple-light/20 border-t-disha-purple dark:border-t-disha-purple-light animate-spin`}
        />
      </div>

      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 tracking-tight">
        {message}
      </p>

      {submessage && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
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
 * Inline SVG spinner: lavender track, brand purple-to-lavender accent sweep. 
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
  const gradientId = useId();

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
        stroke={`url(#${gradientId})`}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient
          id={gradientId}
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
      className={`disha-shimmer bg-slate-200/80 dark:bg-ink-700 ${rounded} ${className}`}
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
          <div className="disha-shimmer h-6 w-40 sm:w-56 bg-slate-200/80 dark:bg-ink-700 rounded-xl" />
          <div className="disha-shimmer h-3.5 w-28 sm:w-36 bg-slate-200/50 dark:bg-ink-700 rounded-lg" />
        </div>
        <div className="disha-shimmer h-10 w-10 sm:w-28 bg-slate-200/80 dark:bg-ink-700 rounded-xl" />
      </div>

      {/* 2. Top Filter / Category Pills Skeleton */}
      <div className="flex gap-2.5 overflow-x-hidden pt-1">
        <div className="disha-shimmer h-9 w-24 bg-disha-purple/20 rounded-full shrink-0" />
        <div className="disha-shimmer h-9 w-28 bg-slate-200/80 dark:bg-ink-700 rounded-full shrink-0" />
        <div className="disha-shimmer h-9 w-20 bg-slate-200/80 dark:bg-ink-700 rounded-full shrink-0" />
        <div className="disha-shimmer h-9 w-32 bg-slate-200/80 dark:bg-ink-700 rounded-full shrink-0" />
      </div>

      {/* 3. Hero Action Card Skeleton */}
      <div className="disha-shimmer h-36 sm:h-40 w-full bg-gradient-to-br from-slate-200/80 via-slate-200/50 to-slate-200/80 dark:from-ink-700 dark:via-ink-800 dark:to-ink-700 rounded-3xl p-5 flex flex-col justify-between border border-slate-200/60 dark:border-ink-600/60 shadow-xs">
        <div className="space-y-2">
          <div className="h-4 w-28 bg-slate-300/70 dark:bg-ink-600 rounded-md" />
          <div className="h-6 w-3/4 sm:w-1/2 bg-slate-300/80 dark:bg-ink-600 rounded-lg" />
        </div>
        <div className="flex items-center justify-between pt-2">
          <div className="h-4 w-32 bg-slate-300/70 dark:bg-ink-600 rounded-md" />
          <div className="h-9 w-28 bg-disha-purple/30 rounded-xl" />
        </div>
      </div>

      {/* 4. Grid Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="disha-shimmer h-28 rounded-2xl bg-white/80 dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 p-4 flex items-center gap-3.5 shadow-xs"
          >
            <div className="w-12 h-12 rounded-2xl bg-slate-200/80 dark:bg-ink-700 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 bg-slate-200/80 dark:bg-ink-700 rounded-md" />
              <div className="h-3 w-1/2 bg-slate-200/50 dark:bg-ink-700 rounded-md" />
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
        <div className="disha-shimmer h-6 w-28 bg-disha-purple/20 rounded-full" />
        <div className="disha-shimmer h-8 w-20 bg-slate-200/80 dark:bg-ink-700 rounded-xl" />
      </div>

      {/* Question Body Text */}
      <div className="space-y-2.5 pt-2">
        <div className="disha-shimmer h-5 w-full bg-slate-200/80 dark:bg-ink-700 rounded-lg" />
        <div className="disha-shimmer h-5 w-5/6 bg-slate-200/80 dark:bg-ink-700 rounded-lg" />
        <div className="disha-shimmer h-5 w-2/3 bg-slate-200/60 dark:bg-ink-700 rounded-lg" />
      </div>

      {/* 4 Option Buttons Skeleton */}
      <div className="space-y-3 pt-3">
        {[1, 2, 3, 4].map((opt) => (
          <div
            key={opt}
            className="disha-shimmer h-14 w-full rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-3.5 flex items-center gap-3.5 shadow-xs"
          >
            <div className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-ink-700 shrink-0" />
            <div className="h-4 w-2/3 bg-slate-200/70 dark:bg-ink-700 rounded-md" />
          </div>
        ))}
      </div>

      {/* Bottom Actions Bar */}
      <div className="flex items-center justify-between pt-4">
        <div className="disha-shimmer h-11 w-28 bg-slate-200/80 dark:bg-ink-700 rounded-xl" />
        <div className="disha-shimmer h-11 w-32 bg-disha-purple/30 rounded-xl" />
      </div>
    </div>
  );
};
