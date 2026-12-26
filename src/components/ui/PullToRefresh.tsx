import React, { useRef, useState, useCallback } from "react";
import { RefreshCw } from "lucide-react";
import { triggerHaptic } from "../../utils/audioFeedback";

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
  disabled?: boolean;
  threshold?: number;
  maxPull?: number;
}

/**
 * Lightweight Material 3-style pull-to-refresh wrapper for mobile touch devices.
 * Only activates when the page is scrolled to the very top (scrollY <= 1) and
 * the drag gesture is clearly vertical downward.
 */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  children,
  disabled = false,
  threshold = 68,
  maxPull = 104,
}) => {
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const trackingRef = useRef(false);
  const triggeredHapticRef = useRef(false);

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (disabled || isRefreshing || e.touches.length !== 1) return;
      const scrollTop =
        typeof window !== "undefined" ? window.scrollY || document.documentElement.scrollTop || 0 : 0;
      if (scrollTop > 1) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      trackingRef.current = true;
      triggeredHapticRef.current = false;
    },
    [disabled, isRefreshing]
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!trackingRef.current || startYRef.current === null || startXRef.current === null || isRefreshing) {
        return;
      }
      const scrollTop =
        typeof window !== "undefined" ? window.scrollY || document.documentElement.scrollTop || 0 : 0;
      if (scrollTop > 2) {
        trackingRef.current = false;
        setPullDistance(0);
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      const deltaX = Math.abs(e.touches[0].clientX - startXRef.current);

      if (deltaY <= 0 || deltaX > deltaY * 0.85) {
        if (deltaY <= 0) setPullDistance(0);
        return;
      }

      // Elastic damping like Android SwipeRefreshLayout
      const damped = Math.min(maxPull, deltaY * 0.48);
      setPullDistance(damped);

      if (damped >= threshold && !triggeredHapticRef.current) {
        triggeredHapticRef.current = true;
        triggerHaptic("light");
      } else if (damped < threshold && triggeredHapticRef.current) {
        triggeredHapticRef.current = false;
      }
    },
    [isRefreshing, maxPull, threshold]
  );

  const finishGesture = useCallback(async () => {
    if (!trackingRef.current) return;
    trackingRef.current = false;
    startYRef.current = null;
    startXRef.current = null;

    if (pullDistance >= threshold && !isRefreshing) {
      setIsRefreshing(true);
      setPullDistance(48);
      try {
        await Promise.all([
          Promise.resolve(onRefresh()),
          new Promise((r) => setTimeout(r, 420)),
        ]);
      } finally {
        setIsRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }, [isRefreshing, onRefresh, pullDistance, threshold]);

  const progress = Math.min(1, pullDistance / threshold);
  const showIndicator = pullDistance > 8 || isRefreshing;

  return (
    <div
      className="relative w-full"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={finishGesture}
      onTouchCancel={finishGesture}
    >
      {/* Material 3 floating circular refresh indicator */}
      <div
        aria-hidden={!isRefreshing}
        className="pointer-events-none fixed left-1/2 top-0 z-50 md:hidden flex items-center justify-center"
        style={{
          transform: `translate3d(-50%, ${
            showIndicator ? `calc(env(safe-area-inset-top, 0px) + ${Math.round(pullDistance)}px)` : "-48px"
          }, 0) scale(${isRefreshing ? 1 : 0.72 + progress * 0.28})`,
          opacity: showIndicator ? Math.min(1, progress * 1.4) : 0,
          transition: trackingRef.current ? "none" : "transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 180ms ease",
        }}
      >
        <div className="w-10 h-10 rounded-full bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 shadow-lg flex items-center justify-center text-disha-purple dark:text-disha-purple-light">
          <RefreshCw
            className={`w-5 h-5 ${isRefreshing ? "animate-spin" : ""}`}
            style={
              isRefreshing
                ? undefined
                : { transform: `rotate(${Math.round(progress * 270)}deg)` }
            }
          />
        </div>
      </div>

      {children}
    </div>
  );
};
