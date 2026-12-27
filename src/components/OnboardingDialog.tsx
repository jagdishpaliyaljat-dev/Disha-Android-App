import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BarChart3,
  Compass,
  Trophy,
  CheckCircle2,
  X,
} from "lucide-react";
import { AppLogo } from "./AppLogo";
import { triggerHaptic } from "../utils/audioFeedback";
import {
  safeGetLocalStorageItem,
  safeSetLocalStorageItem,
} from "../utils/safeStorage";

const ONBOARDING_STORAGE_KEY = "disha_onboarding_done_v1";

interface OnboardingDialogProps {
  /** Only trigger first-run onboarding automatically when landing on home without deep links */
  allowAutoOnboarding?: boolean;
}

const ONBOARDING_SLIDES = [
  {
    id: "direction",
    kicker: "01 · RIGHT DIRECTION",
    title: "Structured Exam Curriculum",
    subtitle: "सही दिशा में, चैप्टर-वाइज अभ्यास",
    description:
      "Subject-wise chapters, crisp revision sets, and verified bilingual explanations built for RAS, REET, CET, Patwari, LDC, SI, SSC & UPSC.",
    icon: Compass,
    highlights: [
      "Clear progress tracking across subjects, chapters & topics",
      "Clean, distraction-free study desk with Daylight & AMOLED modes",
    ],
  },
  {
    id: "practice",
    kicker: "02 · ACCURATE PRACTICE",
    title: "Official PYQ Vault & OMR Mocks",
    subtitle: "असली परीक्षा पैटर्न · 5वां विकल्प (E)",
    description:
      "Practice official past year question papers with authentic 5-option (Option E) OMR simulation, 1/3rd negative marking, and instant rank evaluation.",
    icon: Trophy,
    highlights: [
      "Timed exam simulation with official negative marking rules",
      "Official answer keys & step-by-step Disha AI explanations",
    ],
  },
  {
    id: "analysis",
    kicker: "03 · SMART REVISION",
    title: "Mistake Bank & Spaced Repetition",
    subtitle: "गलतियों से सीखें, स्थायी रूप से याद रखें",
    description:
      "Every wrong answer lands automatically in your personal Mistake Bank and returns on a proven 3 → 7 → 21 → 45 day revision cycle.",
    icon: BarChart3,
    highlights: [
      "Day 3 → 7 → 21 → 45 spaced repetition mastery cycles",
      "Accuracy trends & focused readiness insights",
    ],
  },
];

function SlideVisual({ id }: { id: string }) {
  if (id === "direction") {
    return (
      <div className="w-full max-w-[260px] mx-auto space-y-2" aria-hidden="true">
        {[
          { label: "Rajasthan History", pct: "82%", width: "w-[82%]" },
          { label: "Indian Polity", pct: "64%", width: "w-[64%]" },
          { label: "General Science", pct: "48%", width: "w-[48%]" },
        ].map((row) => (
          <div
            key={row.label}
            className="bg-white dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 rounded-xl px-3 py-2 shadow-2xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-slate-100 mb-1.5">
              <span>{row.label}</span>
              <span className="text-disha-purple dark:text-disha-purple-light tabular-nums">
                {row.pct}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#EDE9F7] dark:bg-ink-700 overflow-hidden">
              <div
                className={`h-full rounded-full bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo ${row.width}`}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (id === "practice") {
    return (
      <div
        className="w-full max-w-[268px] mx-auto bg-white dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 rounded-2xl p-3.5 shadow-card"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold tracking-[0.1em] uppercase text-slate-500 dark:text-slate-400 tabular-nums">
            OMR · Q.14
          </span>
          <span className="px-2 py-0.5 rounded-md bg-amber-500/12 dark:bg-amber-400/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold tabular-nums">
            -1/3 Marking
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          {["A", "B", "C", "D", "E"].map((opt) => (
            <div
              key={opt}
              className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold border transition-ui ${
                opt === "E"
                  ? "bg-gradient-to-br from-disha-purple-deep to-disha-purple text-white border-disha-purple shadow-sm"
                  : "bg-[#F7F5FC] dark:bg-ink-900 text-slate-700 dark:text-slate-300 border-[#DDD6EE] dark:border-ink-600"
              }`}
            >
              {opt}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full max-w-[272px] mx-auto bg-white dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 rounded-2xl p-3.5 shadow-card"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-bold tracking-[0.1em] uppercase text-slate-500 dark:text-slate-400">
          Revision Cycle
        </span>
        <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
          Active
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[
          { day: "D3", state: "done" },
          { day: "D7", state: "done" },
          { day: "D21", state: "active" },
          { day: "D45", state: "next" },
        ].map((step) => (
          <div
            key={step.day}
            className={`rounded-xl py-2.5 text-center border text-xs font-bold tabular-nums ${
              step.state === "done"
                ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60"
                : step.state === "active"
                ? "bg-gradient-to-br from-disha-purple-deep to-disha-purple text-white border-disha-purple shadow-sm"
                : "bg-[#F7F5FC] dark:bg-ink-900 text-slate-500 dark:text-slate-400 border-[#DDD6EE] dark:border-ink-600"
            }`}
          >
            {step.day}
          </div>
        ))}
      </div>
    </div>
  );
}

export const OnboardingDialog: React.FC<OnboardingDialogProps> = ({ allowAutoOnboarding = false }) => {
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [isClosing, setIsClosing] = useState<boolean>(false);

  // First-run auto-show (native app only, so web first paint stays unobstructed).
  useEffect(() => {
    if (allowAutoOnboarding && !safeGetLocalStorageItem(ONBOARDING_STORAGE_KEY)) {
      setShowOnboarding(true);
    }
  }, [allowAutoOnboarding]);

  useEffect(() => {
    const handleReplay = () => {
      setSlideIndex(0);
      setShowOnboarding(true);
    };
    window.addEventListener("disha-replay-onboarding", handleReplay);
    return () => window.removeEventListener("disha-replay-onboarding", handleReplay);
  }, []);

  const completeOnboarding = () => {
    if (isClosing) return;
    setIsClosing(true);
    try {
      triggerHaptic("light");
      safeSetLocalStorageItem(ONBOARDING_STORAGE_KEY, "1");
    } catch {}
    setShowOnboarding(false);
    setTimeout(() => setIsClosing(false), 200);
  };

  const currentSlide = ONBOARDING_SLIDES[slideIndex] || ONBOARDING_SLIDES[0];
  const SlideIcon = currentSlide.icon;
  const isLastSlide = slideIndex >= ONBOARDING_SLIDES.length - 1;

  return (
    <AnimatePresence>
      {showOnboarding && (
        <motion.div
          key="disha-onboarding"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to Disha PYQ"
          className="fixed inset-0 z-[115] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 20, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 14, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-md bg-white dark:bg-ink-900 text-slate-900 dark:text-slate-50 rounded-t-[28px] sm:rounded-[28px] border border-[#DDD6EE] dark:border-ink-600 shadow-pop overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
          >
            {/* Brand hairline accent */}
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-disha-purple-deep via-disha-purple to-amber-500"
            />

            {/* Header */}
            <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-[#EDE9F7] dark:border-ink-600">
              <AppLogo size="sm" variant="horizontal" showTagline={false} />
              <button
                type="button"
                onClick={completeOnboarding}
                className="min-h-[44px] px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-[#F0ECF8] dark:hover:bg-ink-700 transition-colors cursor-pointer flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <span>Skip</span>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Slide Content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.id}
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -14 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                {/* Visual showcase stage */}
                <div
                  className="relative px-6 py-6 bg-[#F4F2FA] dark:bg-ink-800 border-b border-[#EDE9F7] dark:border-ink-600 overflow-hidden"
                  style={{
                    backgroundImage:
                      "radial-gradient(ellipse 80% 70% at 50% 0%, rgba(109, 40, 217, 0.14), transparent 70%)",
                  }}
                >
                  <div className="flex items-center justify-center mb-4">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-ink-900 border border-[#DDD6EE] dark:border-ink-600 text-[11px] font-bold tracking-[0.12em] text-disha-purple-deep dark:text-disha-purple-light shadow-2xs tabular-nums">
                      <SlideIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      {currentSlide.kicker}
                    </span>
                  </div>
                  <SlideVisual id={currentSlide.id} />
                </div>

                {/* Copy & highlights */}
                <div className="px-6 pt-5 pb-4 space-y-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                      {currentSlide.title}
                    </h2>
                    <p className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light mt-1">
                      {currentSlide.subtitle}
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {currentSlide.description}
                  </p>

                  <div className="pt-2.5 space-y-2 border-t border-[#EDE9F7] dark:border-ink-600">
                    {currentSlide.highlights.map((item) => (
                      <div
                        key={item}
                        className="flex items-start gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug"
                      >
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Footer navigation */}
            <div className="px-6 pb-5 pt-2 flex items-center justify-between gap-3">
              {/* Progress indicator dots */}
              <div className="flex items-center gap-1">
                {ONBOARDING_SLIDES.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSlideIndex(idx);
                    }}
                    aria-label={`Go to step ${idx + 1}`}
                    className="min-w-[24px] min-h-[44px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-lg"
                  >
                    <span
                      className={`h-2 rounded-full transition-ui block ${
                        idx === slideIndex
                          ? "w-7 bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo"
                          : "w-2 bg-[#DDD6EE] dark:bg-ink-600"
                      }`}
                    />
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {slideIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSlideIndex((prev) => Math.max(0, prev - 1));
                    }}
                    aria-label="Previous step"
                    className="w-12 h-12 rounded-xl bg-[#F0ECF8] dark:bg-ink-800 border border-[#DDD6EE] dark:border-ink-600 text-slate-700 dark:text-slate-200 hover:bg-disha-purple/12 flex items-center justify-center transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                {!isLastSlide ? (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setSlideIndex((prev) => prev + 1);
                    }}
                    className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo hover:brightness-105 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-md shadow-disha-purple/25 active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isClosing}
                    onClick={completeOnboarding}
                    className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-disha-purple-deep via-disha-purple to-disha-indigo hover:brightness-105 disabled:opacity-70 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-md shadow-disha-purple/25 active:scale-[0.98] transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Start Practice</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
