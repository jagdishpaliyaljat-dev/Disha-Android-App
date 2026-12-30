import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { motionGate } from "../lib/motion-tokens";
import { triggerHaptic } from "../utils/audioFeedback";

export interface UseSwipeSnapOptions {
  /** Minimum horizontal displacement (px) required to commit a swipe. Defaults to 64. */
  distanceThreshold?: number;
  /** Minimum horizontal velocity (px/ms) required to commit a flick swipe. Defaults to 0.35. */
  velocityThreshold?: number;
  /** Resistance multiplier applied to raw drag distance. Defaults to 0.55. */
  elastic?: number;
  /** Maximum clamped translation (px) while dragging. Defaults to 120. */
  maxOffset?: number;
  /** Fire a gentle light haptic when a swipe commits. Defaults to false. */
  hapticOnSnap?: boolean;
  /** Disable gesture handling. Defaults to false. */
  disabled?: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
}

export interface SwipeSnapDecision {
  direction: "left" | "right" | null;
  velocityPxPerMs: number;
}

/**
 * Pure threshold evaluator for horizontal pan gestures (exported for unit tests).
 */
export function evaluateSwipeSnap(
  deltaX: number,
  deltaY: number,
  elapsedMs: number,
  options: Pick<UseSwipeSnapOptions, "distanceThreshold" | "velocityThreshold"> = {}
): SwipeSnapDecision {
  const distanceThreshold = options.distanceThreshold ?? 64;
  const velocityThreshold = options.velocityThreshold ?? 0.35;
  const absX = Math.abs(deltaX);
  const absY = Math.abs(deltaY);
  const safeElapsed = Math.max(1, elapsedMs);
  const velocityPxPerMs = absX / safeElapsed;

  // Reject primarily vertical gestures so page scrolling stays natural.
  if (absY > absX * 1.15) {
    return { direction: null, velocityPxPerMs: 0 };
  }

  const meetsDistance = absX >= distanceThreshold;
  const meetsVelocity = absX >= 28 && velocityPxPerMs >= velocityThreshold;
  if (!meetsDistance && !meetsVelocity) {
    return { direction: null, velocityPxPerMs };
  }

  return {
    direction: deltaX < 0 ? "left" : "right",
    velocityPxPerMs,
  };
}

/**
 * Zero-re-render horizontal swipe hook (Web/Capacitor equivalent of Reanimated
 * `Gesture.Pan()` + `withDecay` snap). Writes `translate3d` directly via ref
 * inside `requestAnimationFrame` so dragging never triggers React re-renders.
 */
export function useSwipeSnap<T extends HTMLElement = HTMLDivElement>(
  options: UseSwipeSnapOptions = {}
) {
  const {
    distanceThreshold = 64,
    velocityThreshold = 0.35,
    elastic = 0.55,
    maxOffset = 120,
    hapticOnSnap = false,
    disabled = false,
    onSwipeLeft,
    onSwipeRight,
  } = options;

  const ref = useRef<T | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const latestXRef = useRef(0);
  const latestYRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const applyTransform = useCallback((x: number, withSnapTransition: boolean) => {
    const el = ref.current;
    if (!el) return;
    if (withSnapTransition) {
      el.style.transition = motionGate.prefersReduced()
        ? "none"
        : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)";
    } else {
      el.style.transition = "none";
    }
    el.style.transform = x === 0 ? "translate3d(0, 0, 0)" : `translate3d(${x.toFixed(1)}px, 0, 0)`;
  }, []);

  const scheduleDragTransform = useCallback(
    (rawDeltaX: number) => {
      if (motionGate.prefersReduced()) return;
      const clamped = Math.max(-maxOffset, Math.min(maxOffset, rawDeltaX * elastic));
      if (rafIdRef.current !== null) return;
      if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
        applyTransform(clamped, false);
        return;
      }
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        applyTransform(clamped, false);
      });
    },
    [applyTransform, elastic, maxOffset]
  );

  const resetPointerState = useCallback(() => {
    cancelPendingFrame();
    activePointerIdRef.current = null;
    latestXRef.current = 0;
    latestYRef.current = 0;
    applyTransform(0, true);
  }, [applyTransform, cancelPendingFrame]);

  useEffect(() => cancelPendingFrame, [cancelPendingFrame]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      activePointerIdRef.current = event.pointerId;
      startXRef.current = event.clientX;
      startYRef.current = event.clientY;
      startTimeRef.current = Date.now();
      latestXRef.current = event.clientX;
      latestYRef.current = event.clientY;
    },
    [disabled]
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || activePointerIdRef.current !== event.pointerId) return;
      latestXRef.current = event.clientX;
      latestYRef.current = event.clientY;
      const deltaX = event.clientX - startXRef.current;
      const deltaY = event.clientY - startYRef.current;
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.15 && Math.abs(deltaX) > 6) {
        scheduleDragTransform(deltaX);
      }
    },
    [disabled, scheduleDragTransform]
  );

  const finishPointer = useCallback(
    (event: ReactPointerEvent<T>, cancelled: boolean) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      const deltaX = (cancelled ? startXRef.current : event.clientX) - startXRef.current;
      const deltaY = (cancelled ? startYRef.current : event.clientY) - startYRef.current;
      const elapsedMs = Date.now() - startTimeRef.current;

      resetPointerState();

      if (disabled || cancelled) return;
      const { direction } = evaluateSwipeSnap(deltaX, deltaY, elapsedMs, {
        distanceThreshold,
        velocityThreshold,
      });

      if (direction === "left") {
        if (hapticOnSnap) triggerHaptic("light");
        onSwipeLeft?.();
      } else if (direction === "right") {
        if (hapticOnSnap) triggerHaptic("light");
        onSwipeRight?.();
      }
    },
    [disabled, distanceThreshold, hapticOnSnap, onSwipeLeft, onSwipeRight, resetPointerState, velocityThreshold]
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<T>) => finishPointer(event, false),
    [finishPointer]
  );

  const onPointerCancel = useCallback(
    (event: ReactPointerEvent<T>) => finishPointer(event, true),
    [finishPointer]
  );

  return {
    ref,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
