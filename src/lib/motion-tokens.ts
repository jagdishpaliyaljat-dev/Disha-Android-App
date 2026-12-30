/**
 * Shared motion tokens for the whole app (admin included).
 * Values match the CSS `transition-ui` utility (150ms, cubic-bezier(0.4,0,0.2,1))
 * so CSS transitions and motion/react animations feel like one system.
 * Rules: animate transform/opacity only — never layout properties.
 * Reduced motion always wins; low-end devices degrade to light motion.
 */

export const motionTokens = {
  duration: {
    instant: 0.08,
    press: 0.09,
    hover: 0.14,
    fast: 0.15,
    trackFade: 0.16,
    drawCheck: 0.2,
    timing: 0.22,
    normal: 0.25,
    slow: 0.45,
  },
  easing: {
    smooth: [0.22, 1, 0.36, 1] as const,
    expoOut: [0.16, 1, 0.3, 1] as const,
    fluid: [0.22, 1, 0.36, 1] as const,
    standard: [0.4, 0, 0.2, 1] as const,
    bounce: [0.34, 1.56, 0.64, 1] as const,
    linear: [0, 0, 1, 1] as const,
  },
  distance: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 48,
  },
  scale: {
    subtle: 0.98,
    controlPress: 0.97,
    tap: 0.96,
    press: 0.95,
    pop: 1.04,
  },
} as const;

export const springs = {
  snappy: { type: "spring", stiffness: 300, damping: 30 } as const,
  control: { type: "spring", stiffness: 500, damping: 32 } as const,
  tap: { type: "spring", stiffness: 400, damping: 18 } as const,
  navPill: { type: "spring", stiffness: 420, damping: 32 } as const,
  gentle: { type: "spring", stiffness: 120, damping: 16 } as const,
  bouncy: { type: "spring", stiffness: 400, damping: 12 } as const,
  instant: { type: "spring", stiffness: 600, damping: 35 } as const,
  release: { type: "spring", stiffness: 200, damping: 20, restDelta: 0.001 } as const,
  swiftSmooth: { type: "spring", stiffness: 320, damping: 30, mass: 0.85 } as const,
  swipeReturn: { type: "spring", stiffness: 400, damping: 30 } as const,
} as const;

export const timing = {
  smooth: { duration: motionTokens.duration.timing, ease: motionTokens.easing.expoOut } as const,
} as const;

export const pageTransition = {
  tabSlidePx: 18,
  subTabSlidePx: 14,
  drillSlidePx: 20,
  tabDuration: 0.22,
  subTabDuration: 0.2,
  crossFadeDuration: 0.2,
  adminFadeDuration: 0.18,
  drillDuration: 0.24,
  reducedFadeDuration: 0.12,
} as const;

/** Keyframe tracks inspired by SwiftUI KeyframeAnimator (transform-only). */
export const keyframePresets = {
  bounce: {
    scale: [1, 1.24, 0.94, 1],
    transition: { duration: 0.36, ease: [0.16, 1, 0.3, 1] as const },
  },
  shake: {
    x: [0, -5, 5, -2.5, 0],
    transition: { duration: 0.28, ease: "easeOut" as const },
  },
  errorShake: {
    x: [0, -6, 6, -6, 6, -6, 0],
    transition: { duration: 0.3, ease: "easeInOut" as const },
  },
  checkboxPop: {
    scale: [0.85, 1.05, 1],
    transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const },
  },
  pop: {
    scale: [1, 1.06, 1],
    transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] as const },
  },
} as const;

/** Stagger bounds from motion-patterns guidance: 0.05–0.10s feels alive, not sluggish. */
export const stagger = {
  interval: 0.06,
  maxAnimatedItems: 12,
} as const;

export const motionGate = {
  prefersReduced(): boolean {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  },
  isLowEnd(): boolean {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency > 0 &&
      navigator.hardwareConcurrency <= 4
    );
  },
  /**
   * Whether rich (non-essential) animation may run.
   * Core state transitions (opacity/fade) stay on even when this is false.
   */
  shouldAnimateRich(): boolean {
    if (this.prefersReduced()) return false;
    if (this.isLowEnd()) return false;
    return true;
  },
  /**
   * Computes a subtle GPU-composited slide distance. Always 0 for OS reduced-motion,
   * scaled gently on 4-core devices so UI stays smooth instead of feeling rigid.
   */
  slideDistance(base: number = motionTokens.distance.sm): number {
    if (this.prefersReduced()) return 0;
    return this.isLowEnd() ? Math.round(base * 0.6) : base;
  },
} as const;

/** Standard enter/exit pair: returns initial/animate/exit props honouring reduced motion. */
export function safeEnterExit(y: number = motionTokens.distance.sm) {
  const rise = motionGate.slideDistance(y);
  return {
    initial: { opacity: 0, y: rise },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: rise ? -Math.round(rise / 2) : 0 },
  };
}
