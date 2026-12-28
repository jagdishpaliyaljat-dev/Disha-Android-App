import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileDown,
  FileText,
  PlayCircle,
  RotateCcw,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { AppLogo } from "./AppLogo";
import { useBackHandler } from "../hooks/useBackHandler";
import { triggerHaptic } from "../utils/audioFeedback";
import {
  safeGetLocalStorageItem,
  safeSetLocalStorageItem,
} from "../utils/safeStorage";

const ONBOARDING_STORAGE_KEY = "disha_onboarding_done_v1";

interface OnboardingDialogProps {
  /** Only trigger first-run onboarding automatically when explicitly enabled */
  allowAutoOnboarding?: boolean;
  /** Called when user taps "Get Started" on the final slide */
  onComplete?: () => void;
  /** Called when user taps "Skip" on any slide */
  onSkip?: () => void;
}

interface OnboardingSlide {
  id: "pyq" | "practice" | "mistakes" | "all-in-one";
  step: string;
  title: string;
  description: string;
}

const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    id: "pyq",
    step: "01 / 04",
    title: "Complete PYQ Collection",
    description:
      "RPSC & RSSB exams ke 2010 se Dec 2026 tak ke saare Previous Year Questions ek hi jagah.",
  },
  {
    id: "practice",
    step: "02 / 04",
    title: "Practice Smarter",
    description:
      "Practice Mode mein apni speed se solve karo, aur Test Mode mein real exam jaisa experience lo.",
  },
  {
    id: "mistakes",
    step: "03 / 04",
    title: "Learn From Your Mistakes",
    description:
      "Galat hue questions auto-save hote hain Mistake Bank mein — re-practice karke weak topics strong banao.",
  },
  {
    id: "all-in-one",
    step: "04 / 04",
    title: "Everything You Need",
    description:
      "Coaching Test Series, DISHA PYQ Book Questions, YouTube AI Notes, PDF Download aur Performance Analysis — sab ek app mein.",
  },
];

function PyqCollectionIllustration() {
  return (
    <div
      className="relative w-full max-w-[292px] h-[220px] mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      {/* Subtle circular backdrop */}
      <div className="absolute w-[200px] h-[200px] rounded-full bg-[var(--disha-bg-subtle)] dark:bg-disha-purple/12" />
      <div className="absolute w-[156px] h-[156px] rounded-full border border-disha-purple/20 dark:border-disha-purple-light/25" />

      {/* Back tilted paper */}
      <div className="absolute w-[166px] h-[190px] rounded-2xl bg-[var(--disha-bg-subtle)] dark:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-disha-purple-light/25 -rotate-6 -translate-x-4 translate-y-1 shadow-xs" />

      {/* Main digital question paper */}
      <div className="relative z-10 w-[176px] h-[192px] rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] shadow-[0_14px_34px_-12px_rgba(76,29,149,0.18)] dark:shadow-[0_16px_36px_-12px_rgba(0,0,0,0.65)] p-4 flex flex-col">
        {/* Paper header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="w-6 h-6 rounded-lg bg-disha-purple-deep dark:bg-disha-purple text-white flex items-center justify-center">
              <FileText className="w-3.5 h-3.5" />
            </span>
            <div>
              <div className="h-2 w-12 rounded-full bg-disha-purple-deep dark:bg-slate-200" />
              <div className="h-1.5 w-8 rounded-full bg-disha-purple/40 dark:bg-disha-purple-light/50 mt-1" />
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-disha-gold/20 text-amber-900 dark:text-amber-300 text-xs font-bold tabular-nums">
            PYQ
          </span>
        </div>

        {/* Question lines */}
        <div className="space-y-2 mb-3">
          <div className="h-2 w-full rounded-full bg-disha-purple-deep/15 dark:bg-slate-600" />
          <div className="h-2 w-4/5 rounded-full bg-disha-purple-deep/10 dark:bg-slate-700" />
        </div>

        {/* Mini MCQ rows */}
        <div className="space-y-1.5 mt-auto">
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[var(--disha-bg-canvas)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)]">
            <span className="w-3.5 h-3.5 rounded-full border border-disha-purple/30 dark:border-slate-500 shrink-0" />
            <span className="h-1.5 flex-1 rounded-full bg-disha-purple-deep/20 dark:bg-slate-600" />
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/25 border border-disha-purple/40 dark:border-disha-purple-light/50">
            <span className="w-3.5 h-3.5 rounded-full bg-disha-purple flex items-center justify-center shrink-0">
              <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
            </span>
            <span className="h-1.5 flex-1 rounded-full bg-disha-purple/60 dark:bg-disha-purple-light/80" />
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[var(--disha-bg-canvas)] dark:bg-[var(--disha-bg-canvas)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)]">
            <span className="w-3.5 h-3.5 rounded-full border border-disha-purple/30 dark:border-slate-500 shrink-0" />
            <span className="h-1.5 w-3/4 rounded-full bg-disha-purple-deep/15 dark:bg-slate-600" />
          </div>
        </div>
      </div>

      {/* Floating Year Badge (2010–2026) */}
      <div className="absolute z-20 -top-1 right-2 px-3 py-1.5 rounded-xl bg-disha-gold text-ink-900 shadow-[0_8px_18px_-6px_rgba(245,158,11,0.40)] flex items-center gap-1.5">
        <span className="text-xs font-bold tracking-tight tabular-nums">
          2010 – 2026
        </span>
      </div>

      {/* Floating Books Chip */}
      <div className="absolute z-20 bottom-4 left-0 w-12 h-12 rounded-2xl bg-disha-purple-deep dark:bg-disha-purple text-white shadow-[0_10px_22px_-8px_rgba(76,29,149,0.40)] flex items-center justify-center">
        <BookOpen className="w-5 h-5" />
      </div>

      {/* Floating Exam Badge Chip */}
      <div className="absolute z-20 bottom-6 right-1 px-2.5 py-1.5 rounded-xl bg-[var(--disha-bg-surface)] border border-disha-purple/25 dark:border-disha-purple-light/35 shadow-[0_8px_20px_-8px_rgba(109,40,217,0.24)] dark:shadow-[0_10px_22px_-8px_rgba(0,0,0,0.65)] flex items-center gap-1">
        <ClipboardCheck className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
        <span className="text-xs font-bold text-[var(--disha-text-primary)] dark:text-slate-100">
          RPSC · RSSB
        </span>
      </div>
    </div>
  );
}

function PracticeSmarterIllustration() {
  return (
    <div
      className="relative w-full max-w-[328px] h-[220px] mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <div className="absolute w-[202px] h-[202px] rounded-full bg-[var(--disha-bg-subtle)] dark:bg-disha-purple/12" />

      {/* Minimal mobile quiz frame */}
      <div className="relative z-10 w-[166px] h-[200px] rounded-[26px] bg-ink-900 dark:bg-ink-700 p-[5px] shadow-[0_18px_36px_-14px_rgba(76,29,149,0.34)] dark:shadow-[0_20px_40px_-14px_rgba(0,0,0,0.75)] ring-1 ring-transparent dark:ring-white/10">
        <div className="w-full h-full rounded-[21px] bg-white dark:bg-[var(--disha-bg-canvas)] p-3 flex flex-col">
          {/* Top bar + timer pill */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[var(--disha-text-primary)] dark:text-slate-100 tabular-nums">
              Q.12/150
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-disha-gold/20 text-amber-900 dark:text-amber-300 text-xs font-bold tabular-nums">
              <Clock className="w-2.5 h-2.5" />
              45:00
            </span>
          </div>

          {/* Progress line */}
          <div className="h-1.5 w-full rounded-full bg-[var(--disha-bg-subtle)] dark:bg-ink-700 overflow-hidden mb-3">
            <div className="h-full w-3/5 rounded-full bg-disha-purple" />
          </div>

          {/* Question skeleton */}
          <div className="space-y-1.5 mb-3">
            <div className="h-2 w-full rounded-full bg-disha-purple-deep/15 dark:bg-slate-600" />
            <div className="h-2 w-2/3 rounded-full bg-disha-purple-deep/10 dark:bg-slate-700" />
          </div>

          {/* MCQ Option Cards */}
          <div className="space-y-1.5 mt-auto">
            <div className="h-7 rounded-xl bg-[var(--disha-bg-canvas)] dark:bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] px-2.5 flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--disha-text-muted)] dark:text-slate-400">
                A
              </span>
              <span className="h-1.5 w-14 rounded-full bg-disha-purple-deep/15 dark:bg-slate-600" />
            </div>
            <div className="h-7 rounded-xl bg-disha-purple px-2.5 flex items-center justify-between shadow-[0_6px_14px_-6px_rgba(109,40,217,0.52)]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">B</span>
                <span className="h-1.5 w-14 rounded-full bg-white/85" />
              </div>
              <CheckCircle2 className="w-3.5 h-3.5 text-white/90" />
            </div>
            <div className="h-7 rounded-xl bg-[var(--disha-bg-canvas)] dark:bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] px-2.5 flex items-center gap-2">
              <span className="text-xs font-bold text-[var(--disha-text-muted)] dark:text-slate-400">
                C
              </span>
              <span className="h-1.5 w-12 rounded-full bg-disha-purple-deep/15 dark:bg-slate-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Floating Practice Mode chip */}
      <div className="absolute z-20 -top-2 left-0 px-2.5 py-2 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/25 dark:border-disha-purple-light/35 shadow-[0_10px_22px_-10px_rgba(76,29,149,0.22)] dark:shadow-[0_12px_24px_-10px_rgba(0,0,0,0.65)] flex items-center gap-1.5">
        <span className="w-6 h-6 rounded-lg bg-disha-purple/12 dark:bg-disha-purple/30 text-disha-purple dark:text-disha-purple-light flex items-center justify-center">
          <BookOpen className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-bold text-[var(--disha-text-primary)] dark:text-slate-100">
          Practice
        </span>
      </div>

      {/* Floating Test Mode chip */}
      <div className="absolute z-20 -bottom-1 right-0 px-2.5 py-2 rounded-2xl bg-disha-gold text-ink-900 shadow-[0_10px_22px_-8px_rgba(245,158,11,0.40)] flex items-center gap-1.5">
        <ClipboardCheck className="w-3.5 h-3.5" />
        <span className="text-xs font-bold">Test Mode</span>
      </div>
    </div>
  );
}

function MistakeBankIllustration() {
  return (
    <div
      className="relative w-full max-w-[292px] h-[220px] mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <div className="absolute w-[200px] h-[200px] rounded-full bg-[var(--disha-bg-subtle)] dark:bg-disha-purple/12" />

      <div className="relative z-10 w-full max-w-[258px] space-y-3">
        {/* Wrong answer -> Retry -> Correct card */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 rounded-2xl bg-[var(--disha-bg-surface)] border border-rose-200 dark:border-rose-900/60 shadow-[0_10px_22px_-12px_rgba(76,29,149,0.14)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.6)] p-3 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <XCircle className="w-4 h-4" />
            </span>
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="h-1.5 w-full rounded-full bg-rose-200 dark:bg-rose-800/80" />
              <div className="h-1.5 w-2/3 rounded-full bg-slate-200 dark:bg-slate-600" />
            </div>
          </div>

          <div className="w-9 h-9 rounded-full bg-disha-purple text-white shadow-[0_8px_18px_-6px_rgba(109,40,217,0.48)] flex items-center justify-center shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>

          <div className="flex-1 rounded-2xl bg-[var(--disha-bg-surface)] border border-emerald-200 dark:border-emerald-900/60 shadow-[0_10px_22px_-12px_rgba(76,29,149,0.14)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.6)] p-3 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="h-1.5 w-full rounded-full bg-emerald-300 dark:bg-emerald-700/80" />
              <div className="h-1.5 w-2/3 rounded-full bg-slate-200 dark:bg-slate-600" />
            </div>
          </div>
        </div>

        {/* Progress Improvement Graph Card */}
        <div className="rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] shadow-[0_14px_30px_-14px_rgba(76,29,149,0.20)] dark:shadow-[0_16px_34px_-14px_rgba(0,0,0,0.65)] p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-lg bg-disha-purple-deep dark:bg-disha-purple text-white flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-bold text-[var(--disha-text-primary)] dark:text-slate-100">
                Accuracy Progress
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-disha-gold/20 text-amber-900 dark:text-amber-300 text-xs font-bold">
              Retry Bank
            </span>
          </div>

          <div className="flex items-end justify-between gap-2.5 h-[56px] px-1">
            {[
              { h: "h-[22px]", color: "bg-[var(--disha-bg-subtle)] dark:bg-ink-700" },
              { h: "h-[32px]", color: "bg-disha-purple/35 dark:bg-disha-purple/60" },
              { h: "h-[44px]", color: "bg-disha-purple" },
              { h: "h-[56px]", color: "bg-disha-gold" },
            ].map((bar, idx) => (
              <div
                key={idx}
                className="flex-1 flex flex-col items-center justify-end h-full"
              >
                <div className={`w-full rounded-t-lg ${bar.h} ${bar.color}`} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function AllInOneIllustration() {
  const tiles = [
    {
      icon: BookOpen,
      label: "PYQ Books",
      bg: "bg-disha-purple-deep border border-transparent dark:border-disha-purple-light/25",
      iconColor: "text-white/90",
      textColor: "text-white",
      subColor: "bg-white/25",
    },
    {
      icon: PlayCircle,
      label: "YT → Notes",
      bg: "bg-[var(--disha-bg-surface)] border border-disha-purple/25 dark:border-disha-purple-light/35",
      iconColor: "text-disha-purple dark:text-disha-purple-light",
      textColor: "text-[var(--disha-text-primary)] dark:text-slate-100",
      subColor: "bg-disha-purple/20 dark:bg-disha-purple-light/30",
    },
    {
      icon: FileDown,
      label: "PDF & Tests",
      bg: "bg-disha-gold",
      iconColor: "text-[var(--disha-text-primary)]",
      textColor: "text-[var(--disha-text-primary)]",
      subColor: "bg-disha-purple-deep/20",
    },
    {
      icon: TrendingUp,
      label: "Analysis",
      bg: "bg-disha-purple",
      iconColor: "text-white",
      textColor: "text-white",
      subColor: "bg-white/30",
    },
  ];

  return (
    <div
      className="relative w-full max-w-[292px] h-[220px] mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <div className="absolute w-[204px] h-[204px] rounded-full bg-[var(--disha-bg-subtle)] dark:bg-disha-purple/12" />

      <div className="relative z-10 grid grid-cols-2 gap-3 w-full max-w-[252px]">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.label}
              className={`rounded-2xl p-3.5 shadow-[0_12px_26px_-12px_rgba(76,29,149,0.22)] dark:shadow-[0_14px_28px_-12px_rgba(0,0,0,0.65)] flex flex-col justify-between h-[94px] ${tile.bg}`}
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-6 h-6 ${tile.iconColor}`} />
                <span className={`w-2 h-2 rounded-full ${tile.subColor}`} />
              </div>
              <div>
                <p className={`text-xs font-bold leading-tight ${tile.textColor}`}>
                  {tile.label}
                </p>
                <div className={`h-1.5 w-10 rounded-full mt-1.5 ${tile.subColor}`} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SlideIllustration({ id }: { id: OnboardingSlide["id"] }) {
  switch (id) {
    case "pyq":
      return <PyqCollectionIllustration />;
    case "practice":
      return <PracticeSmarterIllustration />;
    case "mistakes":
      return <MistakeBankIllustration />;
    case "all-in-one":
      return <AllInOneIllustration />;
  }
}

export const OnboardingDialog: React.FC<OnboardingDialogProps> = ({
  allowAutoOnboarding = false,
  onComplete,
  onSkip,
}) => {
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [direction, setDirection] = useState<number>(1);
  const [isClosing, setIsClosing] = useState<boolean>(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (allowAutoOnboarding && !safeGetLocalStorageItem(ONBOARDING_STORAGE_KEY)) {
      setSlideIndex(0);
      setDirection(1);
      setShowOnboarding(true);
    }
  }, [allowAutoOnboarding]);

  useEffect(() => {
    const handleReplay = () => {
      setSlideIndex(0);
      setDirection(1);
      setShowOnboarding(true);
    };
    window.addEventListener("disha-replay-onboarding", handleReplay);
    return () => window.removeEventListener("disha-replay-onboarding", handleReplay);
  }, []);

  const finishOnboarding = useCallback(
    (source: "complete" | "skip") => {
      if (isClosing) return;
      setIsClosing(true);
      try {
        triggerHaptic("light");
        safeSetLocalStorageItem(ONBOARDING_STORAGE_KEY, "1");
      } catch {}
      setShowOnboarding(false);
      if (source === "skip" && onSkip) {
        onSkip();
      } else {
        onComplete?.();
      }
      setTimeout(() => setIsClosing(false), 180);
    },
    [isClosing, onComplete, onSkip]
  );

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_SLIDES.length - 1, nextIndex));
      if (clamped === slideIndex) return;
      triggerHaptic("light");
      setDirection(clamped > slideIndex ? 1 : -1);
      setSlideIndex(clamped);
    },
    [slideIndex]
  );

  // Native Android hardware Back & browser/PWA Back step backward across slides
  useBackHandler(showOnboarding && slideIndex > 0, () => {
    goToSlide(slideIndex - 1);
  });

  // Keyboard navigation (Arrow keys + Escape to skip)
  useEffect(() => {
    if (!showOnboarding) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        goToSlide(slideIndex + 1);
      } else if (e.key === "ArrowLeft") {
        goToSlide(slideIndex - 1);
      } else if (e.key === "Escape") {
        finishOnboarding("skip");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showOnboarding, slideIndex, goToSlide, finishOnboarding]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    const startY = touchStartYRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    if (startX === null || startY === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0 && slideIndex < ONBOARDING_SLIDES.length - 1) {
        goToSlide(slideIndex + 1);
      } else if (dx > 0 && slideIndex > 0) {
        goToSlide(slideIndex - 1);
      }
    }
  };

  if (!showOnboarding) return null;

  const currentSlide = ONBOARDING_SLIDES[slideIndex] || ONBOARDING_SLIDES[0];
  const isLastSlide = slideIndex >= ONBOARDING_SLIDES.length - 1;

  return (
    <div
      key="disha-onboarding"
      role="dialog"
      aria-modal="true"
      aria-label="DISHA PYQ Onboarding"
      className="fixed inset-0 z-[115] bg-[var(--disha-bg-canvas)] text-[var(--disha-text-primary)] flex flex-col overflow-y-auto overflow-x-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] select-none"
    >
      {/* Top Royal Purple -> Indigo accent strip */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo shrink-0"
      />

      {/* Centered mobile-first container */}
      <div className="w-full max-w-[460px] mx-auto flex-1 flex flex-col justify-between px-5 sm:px-7 py-4 sm:py-6">
        {/* Top bar: Real DISHA PYQ logo (clean white plinth for dark mode contrast) + Skip button */}
        <header className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-[var(--disha-border-subtle)] dark:border-white/15 flex items-center justify-center p-0.5 shrink-0 shadow-2xs">
              <AppLogo size="sm" variant="icon" showText={false} />
            </div>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="text-sm font-bold tracking-[0.14em] text-[var(--disha-text-primary)] dark:text-white">
                DISHA
              </span>
              <span className="px-2 py-0.5 rounded-md bg-disha-purple-deep text-white text-xs font-bold tracking-wider">
                PYQ
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => finishOnboarding("skip")}
            className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-disha-purple dark:text-disha-purple-light hover:bg-[var(--disha-bg-subtle)] dark:hover:bg-ink-800 active:scale-[0.97] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            Skip
          </button>
        </header>

        {/* Swipeable main slide stage — pure CSS entrance (never stalls on WebView rAF / AnimatePresence exit) */}
        <div
          className="flex-1 flex flex-col justify-center py-4 sm:py-6"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div
            key={currentSlide.id}
            style={{
              animation: `${direction > 0 ? "disha-onboard-next" : "disha-onboard-prev"} 220ms cubic-bezier(0.22, 1, 0.36, 1) both`,
            }}
            className="flex flex-col items-center text-center"
          >
            {/* Minimal EduTech Illustration */}
            <div className="w-full py-2 sm:py-4">
              <SlideIllustration id={currentSlide.id} />
            </div>

            {/* Step badge */}
            <span className="mt-4 inline-flex items-center px-3 py-1 rounded-full bg-[var(--disha-bg-subtle)] dark:bg-disha-purple/20 border border-transparent dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light text-xs font-bold tracking-[0.1em] tabular-nums">
              {currentSlide.step}
            </span>

            {/* Title */}
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--disha-text-primary)] dark:text-white leading-tight">
              {currentSlide.title}
            </h1>

            {/* Description (Hindi & English crisp readability) */}
            <p className="mt-3 max-w-[360px] text-sm sm:text-base text-[var(--disha-text-secondary)] dark:text-slate-300 leading-relaxed font-medium">
              {currentSlide.description}
            </p>
          </div>
          <style>{`
            @keyframes disha-onboard-next {
              from { opacity: 0.72; transform: translate3d(18px, 0, 0); }
              to { opacity: 1; transform: translate3d(0, 0, 0); }
            }
            @keyframes disha-onboard-prev {
              from { opacity: 0.72; transform: translate3d(-18px, 0, 0); }
              to { opacity: 1; transform: translate3d(0, 0, 0); }
            }
            @media (prefers-reduced-motion: reduce) {
              @keyframes disha-onboard-next { from { opacity: 1; transform: none; } to { opacity: 1; transform: none; } }
              @keyframes disha-onboard-prev { from { opacity: 1; transform: none; } to { opacity: 1; transform: none; } }
            }
          `}</style>
        </div>

        {/* Bottom navigation: 4 Progress indicators + Back + Next / Get Started */}
        <footer className="pt-2 pb-1 space-y-5">
          {/* 4 progress dots */}
          <div
            className="flex items-center justify-center gap-1.5"
            role="tablist"
            aria-label="Onboarding steps"
          >
            {ONBOARDING_SLIDES.map((s, idx) => {
              const active = idx === slideIndex;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Step ${idx + 1}: ${s.title}`}
                  onClick={() => goToSlide(idx)}
                  className="min-w-[36px] min-h-[44px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-full"
                >
                  <span
                    className={`h-2 rounded-full transition-ui block ${
                      active
                        ? "w-8 bg-disha-purple dark:bg-disha-purple-light"
                        : "w-2 bg-[var(--disha-border-subtle)] dark:bg-ink-600 hover:bg-[#94A3B8] dark:hover:bg-slate-500"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-3">
            {slideIndex > 0 && (
              <button
                type="button"
                onClick={() => goToSlide(slideIndex - 1)}
                aria-label="Previous screen"
                className="w-[54px] h-[54px] rounded-2xl border border-[var(--disha-border-subtle)] dark:border-[var(--disha-border-subtle)] bg-[var(--disha-bg-surface)] hover:bg-[var(--disha-bg-canvas)] dark:hover:bg-ink-700 text-[var(--disha-text-primary)] dark:text-slate-100 flex items-center justify-center shrink-0 active:scale-[0.96] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            {!isLastSlide ? (
              <button
                type="button"
                onClick={() => goToSlide(slideIndex + 1)}
                className="flex-1 min-h-[54px] px-6 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep text-white text-base font-bold flex items-center justify-center gap-2 shadow-[0_10px_24px_-10px_rgba(76,29,149,0.42)] dark:shadow-[0_12px_26px_-10px_rgba(109,40,217,0.45)] active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-900"
              >
                <span>Next</span>
                <ArrowRight className="w-5 h-5 text-white/90" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isClosing}
                onClick={() => finishOnboarding("complete")}
                className="flex-1 min-h-[54px] px-6 rounded-2xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-70 text-white text-base font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_-10px_rgba(109,40,217,0.48)] active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-disha-purple dark:focus-visible:ring-offset-ink-900"
              >
                <span>Get Started</span>
                <ArrowRight className="w-5 h-5 text-white/90" aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
