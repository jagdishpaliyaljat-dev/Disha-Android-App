import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { motionGate } from "../../lib/motion-tokens";

export interface AnimatedNumberProps {
  value: number;
  /** Starting value before animating to `value`. Defaults to 0. Pass `value` to skip mount roll-up. */
  startFrom?: number;
  /** Optional prefix rendered before the formatted number (e.g. "₹"). */
  prefix?: string;
  /** Optional suffix rendered after the formatted number (e.g. "%"). */
  suffix?: string;
  /** Format the current (animating) value for display. Default: Indian locale grouping. */
  format?: (n: number) => string;
  className?: string;
}

/**
 * Spring-animated numeric counter (Web/Capacitor equivalent of SwiftUI
 * `.contentTransition(.numericText())`). Animates text via MotionValue with
 * zero React re-renders per frame; falls back to instant value under reduced
 * motion or low-end devices.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  startFrom = 0,
  prefix = "",
  suffix = "",
  format = (n) => Math.round(n).toLocaleString("en-IN"),
  className = "",
}) => {
  const safeValue = Number.isFinite(value) ? value : 0;
  const safeStart = Number.isFinite(startFrom) ? startFrom : safeValue;
  const motionValue = useMotionValue(safeStart);
  const springValue = useSpring(motionValue, { stiffness: 90, damping: 20, mass: 0.6 });
  const display = useTransform(springValue, (v) => `${prefix}${format(v)}${suffix}`);
  const richRef = React.useRef<boolean | null>(null);
  if (richRef.current === null) richRef.current = motionGate.shouldAnimateRich();

  const formattedFinal = `${prefix}${format(safeValue)}${suffix}`;

  React.useEffect(() => {
    if (richRef.current) {
      motionValue.set(safeValue);
    } else {
      motionValue.set(safeValue);
      springValue.jump(safeValue);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeValue]);

  if (!richRef.current) {
    return <span className={className}>{formattedFinal}</span>;
  }

  return (
    <motion.span className={className} aria-label={formattedFinal}>
      {display}
    </motion.span>
  );
};

export default AnimatedNumber;
