import * as React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { motionGate } from "../../lib/motion-tokens";

interface AdminAnimatedNumberProps {
  value: number;
  /** Format the current (animating) value for display. Default: Indian locale grouping. */
  format?: (n: number) => string;
  className?: string;
}

/**
 * Spring-animated metric number (dashboard counters).
 * Animates only transform-independent text content; reduced-motion and
 * low-end devices render the final value instantly.
 */
export const AdminAnimatedNumber: React.FC<AdminAnimatedNumberProps> = ({
  value,
  format = (n) => Math.round(n).toLocaleString("en-IN"),
  className = "",
}) => {
  const motionValue = useMotionValue(0);
  const springValue = useSpring(motionValue, { stiffness: 90, damping: 20, mass: 0.6 });
  const display = useTransform(springValue, (v) => format(v));
  const richRef = React.useRef<boolean | null>(null);
  if (richRef.current === null) richRef.current = motionGate.shouldAnimateRich();

  React.useEffect(() => {
    if (richRef.current) {
      motionValue.set(value);
    } else {
      motionValue.set(value);
      springValue.jump(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  if (!richRef.current) {
    return <span className={className}>{format(value)}</span>;
  }

  return (
    <motion.span className={className} aria-label={format(value)}>
      {display}
    </motion.span>
  );
};

export default AdminAnimatedNumber;
