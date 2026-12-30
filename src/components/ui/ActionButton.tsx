import * as React from "react";
import { Check, Loader2, AlertCircle } from "lucide-react";
import type { ActionFeedbackStatus } from "../../hooks/useActionFeedback";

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

/**
 * In-control progress button: fills background via GPU scaleX, updates label
 * ("Saving…"), morphs to a check mark on success, and shakes gently on error.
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

  return (
    <button
      type={type}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
      className={`relative inline-flex min-h-[44px] items-center justify-center gap-2 overflow-hidden rounded-xl px-4 text-xs sm:text-sm font-semibold transition-ui active:scale-[0.98] disabled:opacity-80 cursor-pointer disabled:cursor-wait ${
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
      {...rest}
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

      <span className="relative z-10 inline-flex items-center gap-2 whitespace-nowrap">
        {isPending ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
        ) : isSuccess ? (
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : isError ? (
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          icon ?? null
        )}
        <span>{displayLabel}</span>
      </span>

      <span className="sr-only" role="status" aria-live="polite">
        {liveText}
      </span>
    </button>
  );
};

export default ActionButton;
