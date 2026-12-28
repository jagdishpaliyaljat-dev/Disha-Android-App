import React, { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { AppBanner } from "../types";

interface BannerSlidesProps {
  banners?: AppBanner[];
  onNavigateTab?: (tab: any) => void;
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
    title: "Official PYQ Vault (2013–2025)",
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

export const BannerSlides: React.FC<BannerSlidesProps> = ({ banners, onNavigateTab }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const prefersReducedMotion = useReducedMotion();
  const bannerPaused = isHovered || !!prefersReducedMotion;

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

  const swipeConfidenceThreshold = 10000;
  const swipePower = (offset: number, velocity: number) => Math.abs(offset) * velocity;

  return (
    <section
      className="relative w-full overflow-hidden rounded-2xl h-[148px] sm:h-[152px] bg-disha-purple disha-hero-gradient touch-pan-y border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-card select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <AnimatePresence initial={false}>
        {displayBanners.map((banner, index) => {
          return (
            index === safeCurrentIndex && (
              <motion.div
                key={banner.id}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                onDragEnd={(_e, { offset, velocity }) => {
                  const swipe = swipePower(offset.x, velocity.x);
                  if (swipe < -swipeConfidenceThreshold) {
                    paginate(1);
                  } else if (swipe > swipeConfidenceThreshold) {
                    paginate(-1);
                  }
                }}
                onClick={() => banner.actionTab && onNavigateTab?.(banner.actionTab)}
                role={banner.actionTab ? "link" : undefined}
                tabIndex={banner.actionTab ? 0 : undefined}
                onKeyDown={(e) => {
                  if (banner.actionTab && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onNavigateTab?.(banner.actionTab);
                  }
                }}
                initial={{ opacity: 0, scale: 1.01 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{
                  duration: 0.3,
                  ease: [0.4, 0, 0.2, 1],
                }}
                className="absolute inset-0 w-full h-full disha-hero-gradient cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
              >
                {banner.imageUrl && !failedImageIds[banner.id] ? (
                  <img
                    src={banner.imageUrl}
                    alt={banner.title ? `${banner.title} — DishaPYQ Exam Banner` : "DishaPYQ Exam Practice Banner"}
                    width={800}
                    height={400}
                    className="w-full h-full object-cover md:object-contain md:bg-white"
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
                    {banner.actionLabel && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (banner.actionTab) onNavigateTab?.(banner.actionTab);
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
