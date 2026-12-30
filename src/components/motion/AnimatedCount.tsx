import React, { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { motionGate } from "../../lib/motion-tokens";

interface AnimatedCountProps {
  value: number;
  duration?: number;
  className?: string;
}

/**
 * Animates a number counting up (or down) to `value` with cubic ease-out.
 * Respects prefers-reduced-motion and low-end Android WebView devices.
 */
export const AnimatedCount: React.FC<AnimatedCountProps> = ({
  value,
  duration = 600,
  className,
}) => {
  const reduceMotion = useReducedMotion();
  const skipAnimation = Boolean(reduceMotion) || motionGate.isLowEnd();
  const [display, setDisplay] = useState(() => (skipAnimation ? value : 0));
  const displayRef = useRef(skipAnimation ? value : 0);

  useEffect(() => {
    if (skipAnimation || typeof window === "undefined") {
      displayRef.current = value;
      setDisplay(value);
      return;
    }
    const from = displayRef.current;
    if (from === value) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      // Clamp below at 0 too: rAF timestamps can precede the performance.now()
      // start in some WebView/jsdom clocks, otherwise the eased value goes
      // NEGATIVE and a negative question count flashes on screen (audit P2).
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (value - from) * eased);
      displayRef.current = next;
      setDisplay(next);
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, reduceMotion]);

  return <span className={className}>{display}</span>;
};
