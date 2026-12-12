import type { Transition, Variants } from "motion/react";

/**
 * Shared premium motion presets for DISHA student UI.
 * Keep animations transform/opacity-only for smooth 60fps on low-end Android.
 * MotionConfig reducedMotion="user" (App.tsx) disables these for users who
 * prefer reduced motion at the OS/browser level.
 */

export const pressSpring: Transition = { type: "spring", stiffness: 500, damping: 32 };

export const staggerContainer: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.045, delayChildren: 0.02 },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
  },
};

/**
 * Stagger item for long lists: delay caps at item 8 (8 × 0.045s ≈ 0.36s max)
 * so a 100-row list doesn't cascade for seconds. Pass `custom={index}`.
 * Pair with a plain `initial="hidden" animate="show"` container (no staggerChildren).
 */
export const staggerItemCapped: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, delay: Math.min(i, 8) * 0.045, ease: [0.22, 1, 0.36, 1] },
  }),
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
  },
};

export const popIn: Variants = {
  hidden: { opacity: 0, scale: 0.92 },
  show: {
    opacity: 1,
    scale: 1,
    transition: { type: "spring", stiffness: 420, damping: 28 },
  },
};
