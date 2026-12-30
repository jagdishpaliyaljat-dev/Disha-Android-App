import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { keyframePresets, motionGate, timing } from "../../lib/motion-tokens";

export interface SymbolEffectProps {
  /** Animation style matching SwiftUI `.symbolEffect(.bounce)` / `.contentTransition(.symbolEffect(.replace))`. */
  mode: "bounce" | "replace";
  /** Changing this value triggers the bounce or icon replacement transition. */
  trigger?: unknown;
  className?: string;
  children: React.ReactNode;
}

/**
 * Lightweight compositor-only icon micro-interaction wrapper.
 * Honors `motionGate.prefersReduced()` (opacity-only swap, zero bounce) and
 * `motionGate.shouldAnimateRich()` (gentle low-end fallback).
 */
export const SymbolEffect: React.FC<SymbolEffectProps> = ({
  mode,
  trigger,
  className = "inline-flex items-center justify-center",
  children,
}) => {
  const prefersReduced = motionGate.prefersReduced();
  const richMotion = motionGate.shouldAnimateRich();
  const keyStr = trigger === undefined ? "static" : String(trigger);

  if (mode === "replace") {
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={keyStr}
          className={className}
          initial={prefersReduced || !richMotion ? { opacity: 0 } : { opacity: 0, scale: 0.78 }}
          animate={prefersReduced || !richMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
          exit={prefersReduced || !richMotion ? { opacity: 0 } : { opacity: 0, scale: 0.78 }}
          transition={timing.smooth}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    );
  }

  return (
    <motion.span
      key={keyStr}
      className={className}
      initial={false}
      animate={prefersReduced || !richMotion || !trigger ? { scale: 1 } : { scale: [...keyframePresets.bounce.scale] }}
      transition={
        prefersReduced || !richMotion || !trigger
          ? { duration: 0.12 }
          : keyframePresets.bounce.transition
      }
    >
      {children}
    </motion.span>
  );
};

SymbolEffect.displayName = "SymbolEffect";
export default SymbolEffect;
