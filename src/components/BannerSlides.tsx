import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { AppBanner } from "../types";
import {
  executeBannerAction,
  getBannerActionAriaLabel,
  resolveBannerAction,
} from "../utils/bannerAction";
import { motionGate, motionTokens, pageTransition } from "../lib/motion-tokens";
import { triggerHaptic } from "../utils/audioFeedback";
import { projectEnd } from "../utils/gesturePhysics";

interface BannerSlidesProps {
  banners?: AppBanner[];
  onNavigateTab?: (tab: any) => void;
  onOpenTarget?: (target: string) => void;
  onNavigatePath?: (path: string) => void;
}

const DEFAULT_BANNER_SLIDES: AppBanner[] = [
  {
    id: "default_banner_1",
    title: "Disha PYQ Live Test Series",
    subtitle: "Right Direction, Accurate Preparation · Real-time All-India ranking",
    badge: "Live Arena",
    color: "",
    iconName: "Image",
    actionLabel: "Attempt Live Test",
    actionTab: "live_tests",
    isActive: true,
    order: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "default_banner_2",
    title: "Official PYQ Vault",
    subtitle: "RAS, 1st Grade, Patwar, REET & CET solved papers",
    badge: "PYQ Archive",
    color: "",
    iconName: "Image",
    actionLabel: "Explore PYQ Papers",
    actionTab: "pyq_vault",
    isActive: true,
    order: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

export const BannerSlides: React.FC<BannerSlidesProps> = ({
  banners,
  onNavigateTab,
  onOpenTarget,
  onNavigatePath,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const didDragRef = useRef(false);
  const didDragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isReduced = Boolean(prefersReducedMotion) || motionGate.prefersReduced();
  const bannerPaused = isHovered || isReduced;

  useEffect(() => {
    return () => {
      if (didDragTimerRef.current !== null) {
        clearTimeout(didDragTimerRef.current);
        didDragTimerRef.current = null;
      }
    };
  }, []);

  const displayBanners: AppBanner[] = banners && banners.length > 0 ? banners : DEFAULT_BANNER_SLIDES;
  const safeCurrentIndex = currentIndex < displayBanners.length ? currentIndex : 0;

  useEffect(() => {
    if (displayBanners.length <= 1 || bannerPaused) return;

    const timer = setTimeout(() => {
      setCurrentIndex((curr) => (curr + 1) % displayBanners.length);
    }, 5000);

    return () => clearTimeout(timer);
  }, [currentIndex, bannerPaused, displayBanners.length]);

  const paginate = (newDirection: number) => {
    if (displayBanners.length <= 1) return;
    if (newDirection > 0) {
      setCurrentIndex((prev) => (prev + 1) % displayBanners.length);
    } else {
      setCurrentIndex((prev) => (prev - 1 + displayBanners.length) % displayBanners.length);
    }
  };

  const handleBannerActivate = (banner: AppBanner) => {
    executeBannerAction(banner.actionTab, {
      onNavigateTab,
      onOpenTarget,
      onNavigatePath,
    });
  };

  const projectedSnapThreshold = 95;

  return (
    <section
      className="relative w-full overflow-hidden rounded-2xl h-[148px] sm:h-[152px] bg-disha-purple disha-hero-gradient touch-pan-y border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-card select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <AnimatePresence initial={false}>
        {displayBanners.map((banner, index) => {
          const resolvedAction = resolveBannerAction(banner.actionTab);
          const isInteractive = resolvedAction.kind !== "none";
          const ariaLabel = getBannerActionAriaLabel(banner.title, banner.actionTab);
          return (
            index === safeCurrentIndex && (
              <motion.div
                key={banner.id}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={isReduced ? 0 : 0.2}
                onDragStart={() => {
                  didDragRef.current = false;
                }}
                onDrag={(_e, { offset }) => {
                  if (Math.abs(offset.x) > 8) {
                    didDragRef.current = true;
                  }
                }}
                onDragEnd={(_e, { offset, velocity }) => {
                  if (Math.abs(offset.x) > 8) {
                    didDragRef.current = true;
                    // Clear on next tick so an immediate post-drag click is ignored,
                    // while subsequent taps work normally even if Framer doesn't fire click.
                    if (didDragTimerRef.current !== null) {
                      clearTimeout(didDragTimerRef.current);
                    }
                    didDragTimerRef.current = setTimeout(() => {
                      didDragRef.current = false;
                      didDragTimerRef.current = null;
                    }, 0);
                  }
                  const projectedX = projectEnd(offset.x, velocity.x);
                  if (projectedX <= -projectedSnapThreshold) {
                    if (displayBanners.length > 1) triggerHaptic("light");
                    paginate(1);
                  } else if (projectedX >= projectedSnapThreshold) {
                    if (displayBanners.length > 1) triggerHaptic("light");
                    paginate(-1);
                  }
                }}
                onClick={() => {
                  if (didDragRef.current) {
                    didDragRef.current = false;
                    return;
                  }
                  if (isInteractive) {
                    handleBannerActivate(banner);
                  }
                }}
                role={isInteractive ? "link" : undefined}
                tabIndex={isInteractive ? 0 : undefined}
                aria-label={ariaLabel}
                onKeyDown={(e) => {
                  if (isInteractive && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    handleBannerActivate(banner);
                  }
                }}
                initial={isReduced ? { opacity: 0 } : { opacity: 0, scale: 1.01 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{
                  opacity: 0,
                  scale: isReduced ? 1 : 0.99,
                  pointerEvents: "none",
                  transition: {
                    duration: isReduced ? pageTransition.reducedFadeDuration : motionTokens.duration.fast,
                    ease: motionTokens.easing.standard,
                  },
                }}
                transition={{
                  duration: isReduced ? pageTransition.reducedFadeDuration : motionTokens.duration.normal,
                  ease: motionTokens.easing.expoOut,
                }}
                className={`absolute inset-0 w-full h-full disha-hero-gradient overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white ${
                  isInteractive ? "cursor-pointer" : "cursor-default"
                }`}
              >
                {banner.imageUrl && !failedImageIds[banner.id] ? (
                  <img
                    src={banner.imageUrl}
                    alt={banner.title ? `${banner.title} — DishaPYQ Exam Banner` : "DishaPYQ Exam Practice Banner"}
                    width={800}
                    height={400}
                    draggable={false}
                    className="w-full h-full object-cover md:object-contain md:bg-white select-none"
                    loading="eager"
                    decoding="async"
                    fetchPriority={index === 0 ? "high" : "auto"}
                    onError={() => {
                      setFailedImageIds((prev) => ({ ...prev, [banner.id]: true }));
                    }}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col justify-start sm:justify-center px-4 sm:px-7 pt-2.5 pb-5 sm:py-3 text-white select-none relative z-10 overflow-hidden">
                    {/* Subtle geometric compass arch motif in corner */}
                    <svg
                      viewBox="0 0 120 120"
                      className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 w-16 h-16 sm:w-24 sm:h-24 opacity-15 pointer-events-none"
                      aria-hidden="true"
                    >
                      <path
                        d="M25 100 V46 C25 32 40 20 60 12 C80 20 95 32 95 46 V100"
                        fill="none"
                        stroke="#A78BFA"
                        strokeWidth="4"
                      />
                      <circle cx="60" cy="56" r="24" fill="none" stroke="#F8FAFC" strokeWidth="2.5" />
                    </svg>

                    {banner.badge && (
                      <span className="inline-flex items-center self-start text-xs font-semibold px-2.5 py-0.5 rounded-full bg-ink-900/55 text-white border border-white/30 mb-1 shadow-xs shrink-0">
                        {banner.badge}
                      </span>
                    )}
                    <h2 className="text-base sm:text-lg font-semibold leading-tight max-w-[95%] line-clamp-1 sm:line-clamp-2 shrink-0">
                      {banner.title}
                    </h2>
                    {banner.subtitle && (
                      <p className="text-xs font-medium text-white/95 mt-0.5 max-w-[95%] leading-snug line-clamp-1 sm:line-clamp-2 shrink-0">
                        {banner.subtitle}
                      </p>
                    )}
                    {banner.actionLabel && isInteractive && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBannerActivate(banner);
                        }}
                        className="mt-1.5 inline-flex items-center gap-1.5 self-start min-h-[36px] text-xs sm:text-sm font-semibold bg-white text-disha-purple-deep px-3.5 py-1.5 rounded-xl shadow-xs shrink-0 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        {banner.actionLabel}
                      </button>
                    )}
                  </div>
                )}

              </motion.div>
            )
          );
        })}
      </AnimatePresence>

      {/* Progress Indicators (expanded 44px touch target around visual pill) */}
      <div className="absolute bottom-0.5 sm:bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 z-20">
        {displayBanners.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Banner slide ${i + 1}`}
            aria-current={i === safeCurrentIndex ? "true" : undefined}
            onClick={() => setCurrentIndex(i)}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-lg"
          >
            <span
              className={`h-1.5 rounded-full transition-ui duration-300 overflow-hidden relative block ${
 i === safeCurrentIndex ? (bannerPaused ? "w-9 bg-white" : "w-9 bg-white/35") : "w-2.5 bg-white/55"
 }`}
            >
              {i === safeCurrentIndex && (
                <motion.div
                  key={`${safeCurrentIndex}-${bannerPaused ? "paused" : "playing"}`}
                  className="absolute inset-y-0 left-0 w-full origin-left bg-white"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: bannerPaused ? 0 : 1 }}
                  transition={{ duration: bannerPaused ? 0.2 : 5, ease: "linear" }}
                />
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
