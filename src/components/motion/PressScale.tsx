import React from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { motionGate, motionTokens, springs } from "../../lib/motion-tokens";
import { triggerHaptic } from "../../utils/audioFeedback";

export interface PressScaleProps extends Omit<HTMLMotionProps<"div">, "whileTap"> {
  /** Optional gentle haptic feedback triggered on tap/press. */
  haptic?: "light" | "medium";
  /** Whether haptic feedback is enabled (defaults to true when `haptic` is set). */
  hapticEnabled?: boolean;
  /** Disable press animation (e.g. when disabled). */
  disabled?: boolean;
  /** Custom tap scale; defaults to motionTokens.scale.tap (0.96). */
  tapScale?: number;
}

/**
 * Compositor-only press feedback primitive (Web/Capacitor equivalent of
 * Reanimated `withSpring(0.96, { damping: 18, stiffness: 400 })`).
 * Honors `motionGate.shouldAnimateRich()` and `motionGate.prefersReduced()`.
 */
export const PressScale: React.FC<PressScaleProps> = ({
  haptic,
  hapticEnabled = true,
  disabled = false,
  tapScale = motionTokens.scale.tap,
  onPointerDown,
  transition,
  children,
  ...rest
}) => {
  const prefersReduced = motionGate.prefersReduced();
  const richMotion = motionGate.shouldAnimateRich();

  const handlePointerDown: React.PointerEventHandler<HTMLDivElement> = (event) => {
    if (!disabled && haptic) {
      triggerHaptic(haptic, hapticEnabled);
    }
    onPointerDown?.(event);
  };

  return (
    <motion.div
      {...rest}
      onPointerDown={handlePointerDown}
      whileTap={
        disabled || prefersReduced
          ? undefined
          : { scale: richMotion ? tapScale : motionTokens.scale.subtle }
      }
      transition={transition ?? (richMotion ? springs.tap : { duration: motionTokens.duration.instant })}
    >
      {children}
    </motion.div>
  );
};

PressScale.displayName = "PressScale";
