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
      "RPSC एवं RSSB परीक्षाओं के 2010 से दिसंबर 2026 तक के Previous Year Questions एक ही जगह।",
  },
  {
    id: "practice",
    step: "02 / 04",
    title: "Practice Smarter",
    description:
      "Practice Mode में अपनी गति से प्रश्न हल करें और Test Mode में वास्तविक परीक्षा जैसा अनुभव प्राप्त करें।",
  },
  {
    id: "mistakes",
    step: "03 / 04",
    title: "Learn From Your Mistakes",
    description:
      "गलत किए गए प्रश्न अपने आप Mistake Bank में जोड़ें और दोबारा अभ्यास करके अपनी कमजोरियों को सुधारें।",
  },
  {
    id: "all-in-one",
    step: "04 / 04",
    title: "Everything You Need",
    description:
      "Coaching Test Series, DISHA PYQ Book Questions, YouTube से Notes, PDF Download और Performance Analysis – सब एक ही ऐप में।",
  },
];

function PyqCollectionIllustration() {
  return (
    <div
      className="relative w-full max-w-[292px] h-[220px] mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      {/* Subtle circular backdrop */}
      <div className="absolute w-[200px] h-[200px] rounded-full bg-[#EEF3FF] dark:bg-[#155EEF]/12" />
      <div className="absolute w-[156px] h-[156px] rounded-full border border-[#155EEF]/15 dark:border-[#60A5FA]/20" />

      {/* Back tilted paper */}
      <div className="absolute w-[166px] h-[190px] rounded-2xl bg-[#E5ECFA] dark:bg-[#152246] border border-[#0B1F5B]/10 dark:border-[#60A5FA]/20 -rotate-6 -translate-x-4 translate-y-1 shadow-xs" />

      {/* Main digital question paper */}
      <div className="relative z-10 w-[176px] h-[192px] rounded-2xl bg-white dark:bg-ink-800 border border-[#0B1F5B]/12 dark:border-ink-600 shadow-[0_14px_34px_-12px_rgba(11,31,91,0.22)] dark:shadow-[0_16px_36px_-12px_rgba(0,0,0,0.65)] p-4 flex flex-col">
        {/* Paper header */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <span className="w-6 h-6 rounded-lg bg-[#0B1F5B] dark:bg-[#155EEF] text-white flex items-center justify-center">
              <FileText className="w-3.5 h-3.5" />
            </span>
            <div>
              <div className="h-2 w-12 rounded-full bg-[#0B1F5B] dark:bg-slate-200" />
              <div className="h-1.5 w-8 rounded-full bg-[#155EEF]/40 dark:bg-[#60A5FA]/50 mt-1" />
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-[#FFB800]/20 text-[#0B1F5B] dark:text-[#FFB800] text-[10px] font-bold tabular-nums">
            PYQ
          </span>
        </div>

        {/* Question lines */}
        <div className="space-y-2 mb-3">
          <div className="h-2 w-full rounded-full bg-[#0B1F5B]/15 dark:bg-slate-600" />
          <div className="h-2 w-4/5 rounded-full bg-[#0B1F5B]/10 dark:bg-slate-700" />
        </div>

        {/* Mini MCQ rows */}
        <div className="space-y-1.5 mt-auto">
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#F4F7FC] dark:bg-ink-900 border border-[#0B1F5B]/8 dark:border-ink-600">
            <span className="w-3.5 h-3.5 rounded-full border border-[#0B1F5B]/25 dark:border-slate-500 shrink-0" />
            <span className="h-1.5 flex-1 rounded-full bg-[#0B1F5B]/20 dark:bg-slate-600" />
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#155EEF]/10 dark:bg-[#155EEF]/20 border border-[#155EEF]/35 dark:border-[#60A5FA]/50">
            <span className="w-3.5 h-3.5 rounded-full bg-[#155EEF] flex items-center justify-center shrink-0">
              <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
            </span>
            <span className="h-1.5 flex-1 rounded-full bg-[#155EEF]/60 dark:bg-[#93C5FD]/80" />
          </div>
          <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#F4F7FC] dark:bg-ink-900 border border-[#0B1F5B]/8 dark:border-ink-600">
            <span className="w-3.5 h-3.5 rounded-full border border-[#0B1F5B]/25 dark:border-slate-500 shrink-0" />
            <span className="h-1.5 w-3/4 rounded-full bg-[#0B1F5B]/15 dark:bg-slate-600" />
          </div>
        </div>
      </div>

      {/* Floating Year Badge (2010–2026) */}
      <div className="absolute z-20 -top-1 right-2 px-3 py-1.5 rounded-xl bg-[#FFB800] text-[#0B1F5B] shadow-[0_8px_18px_-6px_rgba(255,184,0,0.65)] flex items-center gap-1.5">
        <span className="text-[11px] font-bold tracking-tight tabular-nums">
          2010 – 2026
        </span>
      </div>

      {/* Floating Books Chip */}
      <div className="absolute z-20 bottom-4 left-0 w-12 h-12 rounded-2xl bg-[#0B1F5B] dark:bg-[#155EEF] text-white shadow-[0_10px_22px_-8px_rgba(11,31,91,0.5)] flex items-center justify-center">
        <BookOpen className="w-5 h-5" />
      </div>

      {/* Floating Exam Badge Chip */}
      <div className="absolute z-20 bottom-6 right-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-ink-800 border border-[#155EEF]/20 dark:border-[#60A5FA]/35 shadow-[0_8px_20px_-8px_rgba(21,94,239,0.28)] dark:shadow-[0_10px_22px_-8px_rgba(0,0,0,0.65)] flex items-center gap-1">
        <ClipboardCheck className="w-3.5 h-3.5 text-[#155EEF] dark:text-[#60A5FA]" />
        <span className="text-[10px] font-bold text-[#0B1F5B] dark:text-slate-100">
          RPSC · RSSB
        </span>
      </div>
    </div>
  );
}

function PracticeSmarterIllustration() {
  return (
    <div
      className="relative w-full max-w-[292px] h-[220px] mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      <div className="absolute w-[202px] h-[202px] rounded-full bg-[#EEF3FF] dark:bg-[#155EEF]/12" />

      {/* Minimal mobile quiz frame */}
      <div className="relative z-10 w-[166px] h-[200px] rounded-[26px] bg-[#0B1F5B] dark:bg-[#1E2E5C] p-[5px] shadow-[0_18px_36px_-14px_rgba(11,31,91,0.42)] dark:shadow-[0_20px_40px_-14px_rgba(0,0,0,0.75)] ring-1 ring-transparent dark:ring-white/10">
        <div className="w-full h-full rounded-[21px] bg-white dark:bg-ink-900 p-3 flex flex-col">
          {/* Top bar + timer pill */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-[#0B1F5B] dark:text-slate-100 tabular-nums">
              Q.12/150
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FFB800]/20 text-[#0B1F5B] dark:text-[#FFB800] text-[9px] font-bold tabular-nums">
              <Clock className="w-2.5 h-2.5" />
              45:00
            </span>
          </div>

          {/* Progress line */}
          <div className="h-1.5 w-full rounded-full bg-[#E5ECFA] dark:bg-ink-700 overflow-hidden mb-3">
            <div className="h-full w-3/5 rounded-full bg-[#155EEF]" />
          </div>

          {/* Question skeleton */}
          <div className="space-y-1.5 mb-3">
            <div className="h-2 w-full rounded-full bg-[#0B1F5B]/15 dark:bg-slate-600" />
            <div className="h-2 w-2/3 rounded-full bg-[#0B1F5B]/10 dark:bg-slate-700" />
          </div>

          {/* MCQ Option Cards */}
          <div className="space-y-1.5 mt-auto">
            <div className="h-7 rounded-xl bg-[#F4F7FC] dark:bg-ink-800 border border-[#0B1F5B]/10 dark:border-ink-600 px-2.5 flex items-center gap-2">
              <span className="text-[10px] font-bold text-[#0B1F5B]/60 dark:text-slate-400">
                A
              </span>
              <span className="h-1.5 w-14 rounded-full bg-[#0B1F5B]/15 dark:bg-slate-600" />
            </div>
            <div className="h-7 rounded-xl bg-[#155EEF] px-2.5 flex items-center justify-between shadow-[0_6px_14px_-6px_rgba(21,94,239,0.7)]">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-white">B</span>
                <span className="h-1.5 w-14 rounded-full bg-white/85" />
              </div>
              <CheckCircle2 className="w-3.5 h-3.5 text-[#FFB800]" />
            </div>
            <div className="h-7 rounded-xl bg-[#F4F7FC] dark:bg-ink-800 border border-[#0B1F5B]/10 dark:border-ink-600 px-2.5 flex items-center gap-2">
              <span className="text-[10px] font-bold text-[#0B1F5B]/60 dark:text-slate-400">
                C
              </span>
              <span className="h-1.5 w-12 rounded-full bg-[#0B1F5B]/15 dark:bg-slate-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Floating Practice Mode chip */}
      <div className="absolute z-20 top-7 left-0 px-2.5 py-2 rounded-2xl bg-white dark:bg-ink-800 border border-[#155EEF]/20 dark:border-[#60A5FA]/35 shadow-[0_10px_22px_-10px_rgba(11,31,91,0.28)] dark:shadow-[0_12px_24px_-10px_rgba(0,0,0,0.65)] flex items-center gap-1.5">
        <span className="w-6 h-6 rounded-lg bg-[#155EEF]/12 dark:bg-[#155EEF]/25 text-[#155EEF] dark:text-[#60A5FA] flex items-center justify-center">
          <BookOpen className="w-3.5 h-3.5" />
        </span>
        <span className="text-[10px] font-bold text-[#0B1F5B] dark:text-slate-100">
          Practice
        </span>
      </div>

      {/* Floating Test Mode chip */}
      <div className="absolute z-20 bottom-9 right-0 px-2.5 py-2 rounded-2xl bg-[#FFB800] text-[#0B1F5B] shadow-[0_10px_22px_-8px_rgba(255,184,0,0.65)] flex items-center gap-1.5">
        <ClipboardCheck className="w-3.5 h-3.5" />
        <span className="text-[10px] font-bold">Test Mode</span>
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
      <div className="absolute w-[200px] h-[200px] rounded-full bg-[#EEF3FF] dark:bg-[#155EEF]/12" />

      <div className="relative z-10 w-full max-w-[258px] space-y-3">
        {/* Wrong answer -> Retry -> Correct card */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex-1 rounded-2xl bg-white dark:bg-ink-800 border border-rose-200 dark:border-rose-900/60 shadow-[0_10px_22px_-12px_rgba(11,31,91,0.18)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.6)] p-3 flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <XCircle className="w-4 h-4" />
            </span>
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="h-1.5 w-full rounded-full bg-rose-200 dark:bg-rose-800/80" />
              <div className="h-1.5 w-2/3 rounded-full bg-slate-200 dark:bg-slate-600" />
            </div>
          </div>

          <div className="w-9 h-9 rounded-full bg-[#155EEF] text-white shadow-[0_8px_18px_-6px_rgba(21,94,239,0.65)] flex items-center justify-center shrink-0">
            <RotateCcw className="w-4 h-4" />
          </div>

          <div className="flex-1 rounded-2xl bg-white dark:bg-ink-800 border border-emerald-200 dark:border-emerald-900/60 shadow-[0_10px_22px_-12px_rgba(11,31,91,0.18)] dark:shadow-[0_12px_24px_-12px_rgba(0,0,0,0.6)] p-3 flex items-center gap-2">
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
        <div className="rounded-2xl bg-white dark:bg-ink-800 border border-[#0B1F5B]/12 dark:border-ink-600 shadow-[0_14px_30px_-14px_rgba(11,31,91,0.25)] dark:shadow-[0_16px_34px_-14px_rgba(0,0,0,0.65)] p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-6 rounded-lg bg-[#0B1F5B] dark:bg-[#155EEF] text-[#FFB800] dark:text-white flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-bold text-[#0B1F5B] dark:text-slate-100">
                Accuracy Progress
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#FFB800]/20 text-[#0B1F5B] dark:text-[#FFB800] text-[10px] font-bold">
              Retry Bank
            </span>
          </div>

          <div className="flex items-end justify-between gap-2.5 h-[56px] px-1">
            {[
              { h: "h-[22px]", color: "bg-[#E5ECFA] dark:bg-ink-700" },
              { h: "h-[32px]", color: "bg-[#155EEF]/35 dark:bg-[#155EEF]/45" },
              { h: "h-[44px]", color: "bg-[#155EEF]" },
              { h: "h-[56px]", color: "bg-[#FFB800]" },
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
      bg: "bg-[#0B1F5B] dark:bg-[#162C6B] border border-transparent dark:border-[#60A5FA]/20",
      iconColor: "text-[#FFB800]",
      textColor: "text-white",
      subColor: "bg-white/25",
    },
    {
      icon: PlayCircle,
      label: "YT → Notes",
      bg: "bg-white dark:bg-ink-800 border border-[#155EEF]/25 dark:border-[#60A5FA]/35",
      iconColor: "text-[#155EEF] dark:text-[#60A5FA]",
      textColor: "text-[#0B1F5B] dark:text-slate-100",
      subColor: "bg-[#155EEF]/20 dark:bg-[#60A5FA]/30",
    },
    {
      icon: FileDown,
      label: "PDF & Tests",
      bg: "bg-[#FFB800]",
      iconColor: "text-[#0B1F5B]",
      textColor: "text-[#0B1F5B]",
      subColor: "bg-[#0B1F5B]/20",
    },
    {
      icon: TrendingUp,
      label: "Analysis",
      bg: "bg-[#155EEF]",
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
      <div className="absolute w-[204px] h-[204px] rounded-full bg-[#EEF3FF] dark:bg-[#155EEF]/12" />

      <div className="relative z-10 grid grid-cols-2 gap-3 w-full max-w-[252px]">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.label}
              className={`rounded-2xl p-3.5 shadow-[0_12px_26px_-12px_rgba(11,31,91,0.28)] dark:shadow-[0_14px_28px_-12px_rgba(0,0,0,0.65)] flex flex-col justify-between h-[94px] ${tile.bg}`}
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
      className="fixed inset-0 z-[115] bg-white dark:bg-ink-900 text-[#0B1F5B] dark:text-slate-50 flex flex-col overflow-y-auto overflow-x-hidden pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] select-none"
    >
      {/* Top Navy -> Royal Blue -> Golden Yellow Material 3 accent strip */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-[#0B1F5B] via-[#155EEF] to-[#FFB800] shrink-0"
      />

      {/* Centered mobile-first container */}
      <div className="w-full max-w-[460px] mx-auto flex-1 flex flex-col justify-between px-5 sm:px-7 py-4 sm:py-6">
        {/* Top bar: Real DISHA PYQ logo (clean white plinth for dark mode contrast) + Skip button */}
        <header className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E8F0] dark:border-white/15 flex items-center justify-center p-0.5 shrink-0 shadow-2xs">
              <AppLogo size="sm" variant="icon" showText={false} />
            </div>
            <div className="flex items-center gap-1.5 leading-none">
              <span className="text-sm font-bold tracking-[0.14em] text-[#0B1F5B] dark:text-white">
                DISHA
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#0B1F5B] dark:bg-[#162C6B] border border-transparent dark:border-[#FFB800]/35 text-[#FFB800] text-[11px] font-bold tracking-wider">
                PYQ
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => finishOnboarding("skip")}
            className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-[#155EEF] dark:text-[#60A5FA] hover:bg-[#EEF3FF] dark:hover:bg-ink-800 active:scale-[0.97] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF]"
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
            <span className="mt-4 inline-flex items-center px-3 py-1 rounded-full bg-[#EEF3FF] dark:bg-[#155EEF]/15 border border-transparent dark:border-[#60A5FA]/25 text-[#155EEF] dark:text-[#93C5FD] text-[11px] font-bold tracking-[0.1em] tabular-nums">
              {currentSlide.step}
            </span>

            {/* Title */}
            <h1 className="mt-3 text-2xl sm:text-[1.75rem] font-bold tracking-tight text-[#0B1F5B] dark:text-white leading-tight">
              {currentSlide.title}
            </h1>

            {/* Description (Hindi & English crisp readability) */}
            <p className="mt-3 max-w-[360px] text-[15px] sm:text-base text-[#334155] dark:text-slate-300 leading-relaxed font-medium">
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
                  className="min-w-[24px] min-h-[36px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF] rounded-full"
                >
                  <span
                    className={`h-2 rounded-full transition-ui block ${
                      active
                        ? "w-8 bg-[#155EEF] dark:bg-[#60A5FA]"
                        : "w-2 bg-[#CBD5E1] dark:bg-ink-600 hover:bg-[#94A3B8] dark:hover:bg-slate-500"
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
                className="w-[54px] h-[54px] rounded-2xl border border-[#CBD5E1] dark:border-ink-600 bg-white dark:bg-ink-800 hover:bg-[#F4F7FC] dark:hover:bg-ink-700 text-[#0B1F5B] dark:text-slate-100 flex items-center justify-center shrink-0 active:scale-[0.96] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#155EEF]"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            {!isLastSlide ? (
              <button
                type="button"
                onClick={() => goToSlide(slideIndex + 1)}
                className="flex-1 min-h-[54px] px-6 rounded-2xl bg-[#0B1F5B] hover:bg-[#102A78] dark:bg-[#155EEF] dark:hover:bg-[#1D6BFF] text-white text-base font-bold flex items-center justify-center gap-2 shadow-[0_10px_24px_-10px_rgba(11,31,91,0.55)] dark:shadow-[0_12px_26px_-10px_rgba(21,94,239,0.55)] active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#155EEF] dark:focus-visible:ring-offset-ink-900"
              >
                <span>Next</span>
                <ArrowRight className="w-5 h-5 text-[#FFB800]" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isClosing}
                onClick={() => finishOnboarding("complete")}
                className="flex-1 min-h-[54px] px-6 rounded-2xl bg-[#155EEF] hover:bg-[#104CC9] disabled:opacity-70 text-white text-base font-bold flex items-center justify-center gap-2 shadow-[0_12px_26px_-10px_rgba(21,94,239,0.6)] active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#155EEF] dark:focus-visible:ring-offset-ink-900"
              >
                <span>Get Started</span>
                <ArrowRight className="w-5 h-5 text-[#FFB800]" aria-hidden="true" />
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
