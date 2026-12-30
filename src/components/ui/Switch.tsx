import * as React from "react";
import { motion } from "motion/react";
import { motionGate, motionTokens, springs } from "../../lib/motion-tokens";
import { triggerHaptic } from "../../utils/audioFeedback";

export interface SwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** Accessible label for screen readers. */
  label: string;
  id?: string;
  size?: "sm" | "md";
  variant?: "student" | "admin";
  /** Fire subtle light haptic on toggle. Defaults to true. */
  haptic?: boolean;
  className?: string;
  title?: string;
}

/**
 * Tactile toggle switch (`role="switch"` + `aria-checked`):
 * - Track colour cross-fades over 160ms
 * - Thumb travels with `springs.control` (stiffness 500, damping 32)
 * - Clear 2px `focus-visible` outline with 2px offset
 * - Drops movement under `prefers-reduced-motion` while keeping colour change
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  label,
  id,
  size = "md",
  variant = "student",
  haptic = true,
  className = "",
  title,
}) => {
  const prefersReduced = motionGate.prefersReduced();
  const isSm = size === "sm";

  const trackClass = isSm ? "h-6 w-11 p-1" : "h-7 w-12 p-1";
  const thumbClass = isSm ? "h-4 w-4" : "h-5 w-5";
  const travelPx = 20;

  const activeBg =
    variant === "admin"
      ? "bg-[#111110]"
      : "bg-disha-purple dark:bg-disha-purple";
  const inactiveBg =
    variant === "admin"
      ? "bg-[#E6E3DC]"
      : "bg-slate-200 dark:bg-ink-600";
  const focusClass =
    variant === "admin"
      ? "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111110]"
      : "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-disha-purple dark:focus-visible:outline-disha-purple-light";

  const handleToggle = () => {
    if (disabled) return;
    if (haptic) triggerHaptic("light");
    onChange(!checked);
  };

  return (
    <motion.button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={handleToggle}
      whileTap={disabled || prefersReduced ? undefined : { scale: motionTokens.scale.tap }}
      transition={prefersReduced ? { duration: 0.01 } : springs.control}
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors duration-[160ms] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${trackClass} ${
        checked ? activeBg : inactiveBg
      } ${focusClass} ${className}`}
    >
      <motion.span
        aria-hidden="true"
        animate={{ x: checked ? travelPx : 0 }}
        transition={prefersReduced ? { duration: 0 } : springs.control}
        className={`inline-block rounded-full bg-white shadow-xs ${thumbClass}`}
      />
    </motion.button>
  );
};

export default Switch;
