import * as React from "react";
import { motion } from "motion/react";
import { keyframePresets, motionGate, motionTokens } from "../../lib/motion-tokens";
import { triggerHaptic } from "../../utils/audioFeedback";

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  id?: string;
  /** Accessible label if no visible `label` prop is supplied. */
  ariaLabel?: string;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Animate a left-to-right GPU strikethrough across `label` when checked. */
  strikethrough?: boolean;
  haptic?: boolean;
  className?: string;
}

/**
 * Tactile checkbox backed by a real `<input type="checkbox">` for native keyboard
 * (`Space`) and screen-reader semantics:
 * - Box fills with quick `0.85 → 1.05 → 1` pop
 * - Tick draws via SVG `pathLength` / `stroke-dashoffset` over 200ms
 * - Optional left-to-right `scaleX` strikethrough across the label
 * - Preserves clear 2px `focus-visible` outline with 2px offset
 */
export const Checkbox: React.FC<CheckboxProps> = ({
  checked,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  label,
  description,
  strikethrough = false,
  haptic = true,
  className = "",
}) => {
  const prefersReduced = motionGate.prefersReduced();
  const autoId = React.useId();
  const inputId = id ?? autoId;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (haptic) triggerHaptic("light");
    onChange(e.target.checked);
  };

  return (
    <label
      htmlFor={inputId}
      className={`inline-flex items-center gap-2.5 select-none ${
        disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
      } ${className}`}
    >
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-label={!label ? ariaLabel : undefined}
        onChange={handleChange}
        className="sr-only peer"
      />
      <motion.span
        aria-hidden="true"
        animate={
          prefersReduced
            ? { scale: 1 }
            : checked
            ? { scale: [...keyframePresets.checkboxPop.scale] }
            : { scale: 1 }
        }
        transition={prefersReduced ? { duration: 0 } : keyframePresets.checkboxPop.transition}
        className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-[160ms] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-disha-purple dark:peer-focus-visible:outline-disha-purple-light ${
          checked
            ? "bg-disha-purple border-disha-purple text-white"
            : "bg-white dark:bg-ink-900 border-slate-300 dark:border-ink-500 text-transparent"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <motion.path
            d="M5 12.5l4.2 4.2L19 7"
            initial={false}
            animate={{
              pathLength: checked ? 1 : 0,
              opacity: checked ? 1 : 0,
            }}
            transition={
              prefersReduced
                ? { duration: 0.08 }
                : { duration: motionTokens.duration.drawCheck, ease: motionTokens.easing.expoOut }
            }
          />
        </svg>
      </motion.span>

      {(label || description) && (
        <span className="min-w-0 flex flex-col">
          {label && (
            <span className="relative inline-block w-fit text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
              <span className={strikethrough && checked ? "opacity-60 transition-opacity duration-150" : ""}>
                {label}
              </span>
              {strikethrough && (
                <motion.span
                  aria-hidden="true"
                  initial={false}
                  animate={{ scaleX: checked ? 1 : 0 }}
                  transition={prefersReduced ? { duration: 0 } : { duration: 0.2, ease: motionTokens.easing.expoOut }}
                  className="pointer-events-none absolute inset-x-0 top-1/2 h-[1.5px] origin-left bg-current opacity-60"
                />
              )}
            </span>
          )}
          {description && (
            <span className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
              {description}
            </span>
          )}
        </span>
      )}
    </label>
  );
};

export default Checkbox;
