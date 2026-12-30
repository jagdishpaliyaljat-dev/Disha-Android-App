import * as React from "react";
import { motion, AnimatePresence } from "motion/react";
import { Loader2, AlertCircle } from "lucide-react";
import type { ActionFeedbackStatus } from "../../hooks/useActionFeedback";
import { motionGate, motionTokens, springs } from "../../lib/motion-tokens";

export interface ActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  status?: ActionFeedbackStatus;
  /** Optional 0..100 determinate background fill progress while pending. */
  progress?: number;
  /** Trigger brief horizontal rollback shake when an optimistic action fails. */
  shake?: boolean;
  label: React.ReactNode;
  pendingLabel?: React.ReactNode;
  successLabel?: React.ReactNode;
  errorLabel?: React.ReactNode;
  icon?: React.ReactNode;
  variant?: "student" | "admin-primary" | "admin-secondary";
  /** Accessible status announcement when state changes. */
  statusAnnouncement?: string;
}

const VARIANT_CLASSES: Record<NonNullable<ActionButtonProps["variant"]>, string> = {
  student:
    "bg-disha-purple hover:bg-disha-purple-deep text-white border border-transparent",
  "admin-primary":
    "bg-[#111110] hover:bg-[#2A2A28] text-white border border-transparent",
  "admin-secondary":
    "bg-[#FFFFFF] hover:bg-[#F1EFEA] text-[#111110] border-[0.75px] border-[#E8E5DF]",
};

function canFineHover(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
}

/**
 * In-control progress button with micro-interaction polish:
 * - Stable width via invisible widest-label sizer (zero layout jump)
 * - Vertical label roll (old slides up, new rises from below)
 * - Spinner morphs into SVG check mark (`pathLength` 0 → 1 over 220ms)
 * - Press scales to 0.97 via `springs.control` (stiffness 500, damping 32)
 * - Reduced motion drops movement while preserving colour, icon, and label changes
 */
export const ActionButton: React.FC<ActionButtonProps> = ({
  status = "idle",
  progress,
  shake = false,
  label,
  pendingLabel = "Saving…",
  successLabel = "Saved",
  errorLabel,
  icon,
  variant = "student",
  statusAnnouncement,
  className = "",
  disabled,
  type = "button",
  ...rest
}) => {
  const isPending = status === "pending";
  const isSuccess = status === "success";
  const isError = status === "error";
  const prefersReduced = motionGate.prefersReduced();
  const hoverEnabled = !prefersReduced && canFineHover();

  const clampedProgress =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, progress))
      : undefined;

  const displayLabel = isPending
    ? pendingLabel
    : isSuccess
    ? successLabel
    : isError && errorLabel
    ? errorLabel
    : label;

  const fillScale = isSuccess
    ? 1
    : isPending && clampedProgress !== undefined
    ? clampedProgress / 100
    : isPending
    ? 0.65
    : 0;

  const liveText =
    statusAnnouncement ??
    (isPending
      ? typeof pendingLabel === "string"
        ? pendingLabel
        : "Working…"
      : isSuccess
      ? typeof successLabel === "string"
        ? successLabel
        : "Done"
      : isError
      ? typeof errorLabel === "string"
        ? errorLabel
        : "Action failed"
      : "");

  const isDisabled = Boolean(disabled || isPending);

  return (
    <motion.button
      type={type}
      disabled={isDisabled}
      aria-busy={isPending || undefined}
      whileHover={!isDisabled && hoverEnabled ? { y: -1 } : undefined}
      whileTap={!isDisabled && !prefersReduced ? { scale: motionTokens.scale.controlPress } : undefined}
      transition={prefersReduced ? { duration: 0.01 } : springs.control}
      className={`disha-focus-ring relative inline-flex min-h-[44px] items-center justify-center gap-2 overflow-hidden rounded-xl px-4 text-xs sm:text-sm font-semibold transition-colors duration-[140ms] disabled:opacity-80 cursor-pointer disabled:cursor-wait ${
        isSuccess
          ? variant === "student"
            ? "bg-disha-emerald text-white border border-transparent"
            : "bg-[#0E5A46] text-white border border-transparent"
          : isError
          ? variant === "student"
            ? "bg-disha-crimson text-white border border-transparent"
            : "bg-[#B8422B] text-white border border-transparent"
          : VARIANT_CLASSES[variant]
      } ${shake ? "disha-error-shake" : ""} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {/* Background progress fill (compositor-only scaleX) */}
      {(isPending || isSuccess) && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 origin-left transition-transform duration-300 ease-out ${
            variant === "admin-secondary" && !isSuccess
              ? "bg-[#0E5A46]/12"
              : "bg-white/18"
          }`}
          style={{ transform: `scaleX(${fillScale})` }}
        />
      )}

      {/* Icon slot (spinner -> animated SVG check pathLength morph) */}
      <span className="relative z-10 inline-flex items-center gap-2 whitespace-nowrap">
        {(isPending || isSuccess || isError || icon) && (
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isSuccess ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
                <motion.path
                  d="M5 12.5l4.2 4.2L19 7"
                  initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={prefersReduced ? { duration: 0 } : { duration: motionTokens.duration.drawCheck, ease: motionTokens.easing.expoOut }}
                />
              </svg>
            ) : isError ? (
              <AlertCircle className="h-4 w-4" />
            ) : (
              icon ?? null
            )}
          </span>
        )}

        {/* Stable-width label stack with vertical roll */}
        <span className="relative grid overflow-hidden text-center">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 pointer-events-none select-none">
            {label}
          </span>
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 pointer-events-none select-none">
            {pendingLabel}
          </span>
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 pointer-events-none select-none">
            {successLabel}
          </span>
          {errorLabel && (
            <span aria-hidden="true" className="invisible col-start-1 row-start-1 pointer-events-none select-none">
              {errorLabel}
            </span>
          )}
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={status}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                y: prefersReduced ? 0 : -7,
                transition: { duration: motionTokens.duration.instant, ease: motionTokens.easing.standard },
              }}
              transition={{
                duration: prefersReduced ? motionTokens.duration.instant : motionTokens.duration.hover,
                ease: motionTokens.easing.expoOut,
              }}
              className="col-start-1 row-start-1"
            >
              {displayLabel}
            </motion.span>
          </AnimatePresence>
        </span>
      </span>

      <span className="sr-only" role="status" aria-live="polite">
        {liveText}
      </span>
    </motion.button>
  );
};

export default ActionButton;
