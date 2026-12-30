import React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { motionGate, motionTokens, stagger, timing } from "../../lib/motion-tokens";

export interface ListItemMotionProps extends HTMLMotionProps<"div"> {
  /** Zero-based list index; stagger delay is capped at `stagger.maxAnimatedItems` (12). */
  index?: number;
  /** Optional vertical rise in pixels (defaults to motionTokens.distance.sm = 8). */
  riseY?: number;
}

/**
 * Compositor-only list item enter/exit wrapper (Web/Capacitor equivalent of
 * Reanimated `FadeInDown.springify()` / `FadeOut`, without any `layout` projection).
 * Caps stagger at `stagger.maxAnimatedItems` so long lists stay instant below the fold.
 */
export const ListItemMotion: React.FC<ListItemMotionProps> = ({
  index = 0,
  riseY = motionTokens.distance.sm,
  transition,
  children,
  ...rest
}) => {
  const prefersReduced = motionGate.prefersReduced();
  const cappedIndex = Math.min(Math.max(0, Math.floor(index)), stagger.maxAnimatedItems);
  const rise = motionGate.slideDistance(riseY);
  const delay = prefersReduced || index >= stagger.maxAnimatedItems ? 0 : cappedIndex * stagger.interval;

  return (
    <motion.div
      {...rest}
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: rise }}
      animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: rise ? -Math.round(rise / 2) : 0 }}
      transition={transition ?? { ...timing.smooth, delay }}
    >
      {children}
    </motion.div>
  );
};

ListItemMotion.displayName = "ListItemMotion";
