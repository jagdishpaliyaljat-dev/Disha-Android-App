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
  const [isRefreshing, setIsRefreshing] = useState(false);

  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const iconRef = useRef<SVGSVGElement | null>(null);
  const pullDistanceRef = useRef(0);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const trackingRef = useRef(false);
  const draggingRef = useRef(false);
  const triggeredHapticRef = useRef(false);

  const applyIndicatorStyle = useCallback(
    (distance: number, refreshing: boolean, animate: boolean) => {
      const el = indicatorRef.current;
      if (!el) return;
      const progress = Math.min(1, distance / threshold);
      const show = distance > 8 || refreshing;
      el.style.transition = animate
        ? "transform 220ms cubic-bezier(0.2, 0, 0, 1), opacity 180ms ease"
        : "none";
      el.style.transform = `translate3d(-50%, ${
        show ? `calc(env(safe-area-inset-top, 0px) + ${Math.round(distance)}px)` : "-48px"
      }, 0) scale(${refreshing ? 1 : 0.72 + progress * 0.28})`;
      el.style.opacity = show ? String(Math.min(1, progress * 1.4)) : "0";
      const icon = iconRef.current;
      if (icon && !refreshing) {
        icon.style.transform = `rotate(${Math.round(progress * 270)}deg)`;
      }
    },
    [threshold]
  );

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (disabled || isRefreshing || e.touches.length !== 1) return;
      const scrollTop =
        typeof window !== "undefined" ? window.scrollY || document.documentElement.scrollTop || 0 : 0;
      if (scrollTop > 0) return;

      startYRef.current = e.touches[0].clientY;
      startXRef.current = e.touches[0].clientX;
      trackingRef.current = true;
      draggingRef.current = false;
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
        draggingRef.current = false;
        pullDistanceRef.current = 0;
        applyIndicatorStyle(0, false, true);
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      const deltaX = Math.abs(e.touches[0].clientX - startXRef.current);

      if (deltaY <= 10 || deltaX > deltaY * 0.8) {
        if (draggingRef.current && deltaY <= 0) {
          draggingRef.current = false;
          pullDistanceRef.current = 0;
          applyIndicatorStyle(0, false, false);
        }
        return;
      }

      draggingRef.current = true;
      // Elastic damping like Android SwipeRefreshLayout
      const damped = Math.min(maxPull, (deltaY - 10) * 0.48);
      pullDistanceRef.current = damped;
      applyIndicatorStyle(damped, false, false);

      if (damped >= threshold && !triggeredHapticRef.current) {
        triggeredHapticRef.current = true;
        triggerHaptic("light");
      } else if (damped < threshold && triggeredHapticRef.current) {
        triggeredHapticRef.current = false;
      }
    },
    [applyIndicatorStyle, isRefreshing, maxPull, threshold]
  );

  const finishGesture = useCallback(async () => {
    if (!trackingRef.current) return;
    trackingRef.current = false;
    const pulled = pullDistanceRef.current;
    draggingRef.current = false;
    startYRef.current = null;
    startXRef.current = null;

    if (pulled >= threshold && !isRefreshing) {
      setIsRefreshing(true);
      pullDistanceRef.current = 48;
      applyIndicatorStyle(48, true, true);
      try {
        await Promise.all([
          Promise.resolve(onRefresh()),
          new Promise((r) => setTimeout(r, 420)),
        ]);
      } finally {
        setIsRefreshing(false);
        pullDistanceRef.current = 0;
        applyIndicatorStyle(0, false, true);
      }
    } else if (pulled > 0) {
      pullDistanceRef.current = 0;
      applyIndicatorStyle(0, false, true);
    }
  }, [applyIndicatorStyle, isRefreshing, onRefresh, threshold]);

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
        ref={indicatorRef}
        aria-hidden={!isRefreshing}
        className="pointer-events-none fixed left-1/2 top-0 z-50 md:hidden flex items-center justify-center"
        style={{
          transform: "translate3d(-50%, -48px, 0) scale(0.72)",
          opacity: 0,
        }}
      >
        <div className="w-10 h-10 rounded-full bg-white dark:bg-ink-800 border border-slate-200/80 dark:border-ink-600 shadow-lg flex items-center justify-center text-disha-purple dark:text-disha-purple-light">
          <RefreshCw
            ref={iconRef}
            className={`w-5 h-5 ${isRefreshing ? "animate-spin" : ""}`}
          />
        </div>
      </div>

      {children}
    </div>
  );
};
