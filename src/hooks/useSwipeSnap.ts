import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { motionGate, motionTokens } from "../lib/motion-tokens";
import { triggerHaptic } from "../utils/audioFeedback";
import { projectEnd, rubberBand, swipeCardRotation } from "../utils/gesturePhysics";

export interface UseSwipeSnapOptions {
  /** Minimum horizontal displacement (px) required to commit a swipe. Defaults to 64. */
  distanceThreshold?: number;
  /** Minimum horizontal velocity (px/ms) required to commit a flick swipe. Defaults to 0.35. */
  velocityThreshold?: number;
  /** Resistance constant applied to asymptotic rubber-banding past rest. Defaults to 0.55. */
  elastic?: number;
  /** Maximum asymptotic drag reference distance (px). Defaults to 120. */
  maxOffset?: number;
  /** Apply subtle clamped rotation (±10deg) proportional to horizontal drag. Defaults to false. */
  rotateOnDrag?: boolean;
  /** Optional callback receiving normalized drag progress [0..1]. */
  onProgress?: (progress: number) => void;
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
 * `Gesture.Pan()` + `withDecay` snap). Uses pointer capture, asymptotic
 * rubber-banding, projected end-point snapping, and optional card tilt while
 * writing `translate3d` directly inside `requestAnimationFrame`.
 */
export function useSwipeSnap<T extends HTMLElement = HTMLDivElement>(
  options: UseSwipeSnapOptions = {}
) {
  const {
    distanceThreshold = 64,
    velocityThreshold = 0.35,
    elastic = 0.55,
    maxOffset = 120,
    rotateOnDrag = false,
    onProgress,
    hapticOnSnap = false,
    disabled = false,
    onSwipeLeft,
    onSwipeRight,
  } = options;

  const ref = useRef<T | null>(null);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const activePointerIdRef = useRef<number | null>(null);
  const capturedPointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const latestXRef = useRef(0);
  const latestYRef = useRef(0);
  const lastSampleXRef = useRef(0);
  const lastSampleTimeRef = useRef(0);
  const velocityPxPerSecRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);

  const cancelPendingFrame = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const applyTransform = useCallback(
    (x: number, withSnapTransition: boolean) => {
      const el = ref.current;
      if (!el) return;
      if (withSnapTransition) {
        const snapMs = Math.round(motionTokens.duration.timing * 1000);
        const snapEase = motionTokens.easing.expoOut.join(", ");
        el.style.transition = motionGate.prefersReduced()
          ? "none"
          : `transform ${snapMs}ms cubic-bezier(${snapEase})`;
      } else {
        el.style.transition = "none";
      }
      if (x === 0) {
        el.style.transform = "translate3d(0, 0, 0)";
        return;
      }
      const rot = rotateOnDrag ? swipeCardRotation(x, maxOffset * 2) : 0;
      el.style.transform = rotateOnDrag
        ? `translate3d(${x.toFixed(1)}px, 0, 0) rotate(${rot.toFixed(2)}deg)`
        : `translate3d(${x.toFixed(1)}px, 0, 0)`;
    },
    [maxOffset, rotateOnDrag]
  );

  const scheduleDragTransform = useCallback(
    (rawDeltaX: number) => {
      if (motionGate.prefersReduced()) return;
      const resisted = rubberBand(rawDeltaX, maxOffset * 2, elastic);
      const progress = Math.min(1, Math.abs(resisted) / Math.max(1, maxOffset));
      onProgressRef.current?.(progress);
      if (rafIdRef.current !== null) return;
      if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
        applyTransform(resisted, false);
        return;
      }
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        applyTransform(resisted, false);
      });
    },
    [applyTransform, elastic, maxOffset]
  );

  const resetPointerState = useCallback(() => {
    cancelPendingFrame();
    activePointerIdRef.current = null;
    capturedPointerIdRef.current = null;
    latestXRef.current = 0;
    latestYRef.current = 0;
    velocityPxPerSecRef.current = 0;
    onProgressRef.current?.(0);
    applyTransform(0, true);
  }, [applyTransform, cancelPendingFrame]);

  useEffect(() => cancelPendingFrame, [cancelPendingFrame]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const now = Date.now();
      activePointerIdRef.current = event.pointerId;
      capturedPointerIdRef.current = null;
      startXRef.current = event.clientX;
      startYRef.current = event.clientY;
      startTimeRef.current = now;
      latestXRef.current = event.clientX;
      latestYRef.current = event.clientY;
      lastSampleXRef.current = event.clientX;
      lastSampleTimeRef.current = now;
      velocityPxPerSecRef.current = 0;
    },
    [disabled]
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || activePointerIdRef.current !== event.pointerId) return;
      const now = Date.now();
      const dt = now - lastSampleTimeRef.current;
      if (dt > 0) {
        velocityPxPerSecRef.current = ((event.clientX - lastSampleXRef.current) / dt) * 1000;
        lastSampleXRef.current = event.clientX;
        lastSampleTimeRef.current = now;
      }
      latestXRef.current = event.clientX;
      latestYRef.current = event.clientY;
      const deltaX = event.clientX - startXRef.current;
      const deltaY = event.clientY - startYRef.current;
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.15 && Math.abs(deltaX) > 6) {
        if (capturedPointerIdRef.current !== event.pointerId) {
          try {
            event.currentTarget.setPointerCapture?.(event.pointerId);
            capturedPointerIdRef.current = event.pointerId;
          } catch {
            // Synthetic or unsupported pointer capture environments safely degrade.
          }
        }
        scheduleDragTransform(deltaX);
      }
    },
    [disabled, scheduleDragTransform]
  );

  const finishPointer = useCallback(
    (event: ReactPointerEvent<T>, cancelled: boolean) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      if (capturedPointerIdRef.current === event.pointerId) {
        try {
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        } catch {
          // Ignore if capture was already implicitly released.
        }
      }
      const deltaX = (cancelled ? startXRef.current : event.clientX) - startXRef.current;
      const deltaY = (cancelled ? startYRef.current : event.clientY) - startYRef.current;
      const now = Date.now();
      const elapsedMs = now - startTimeRef.current;
      // Ignore stale velocity if the user paused for >120ms before lifting their finger.
      const releaseVelocity =
        now - lastSampleTimeRef.current <= 120
          ? velocityPxPerSecRef.current
          : (deltaX / Math.max(1, elapsedMs)) * 1000;

      resetPointerState();

      if (disabled || cancelled) return;
      let { direction } = evaluateSwipeSnap(deltaX, deltaY, elapsedMs, {
        distanceThreshold,
        velocityThreshold,
      });

      // Fallback projection check so a crisp final flick after a slow hold still snaps.
      if (!direction && Math.abs(deltaY) <= Math.abs(deltaX) * 1.15 && Math.abs(deltaX) >= 24) {
        const projectedX = projectEnd(deltaX, releaseVelocity);
        if (
          Math.abs(projectedX) >= distanceThreshold &&
          Math.sign(releaseVelocity) === Math.sign(deltaX)
        ) {
          direction = deltaX < 0 ? "left" : "right";
        }
      }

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
