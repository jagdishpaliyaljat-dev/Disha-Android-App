import * as React from "react";
import { motionTokens } from "../../lib/motion-tokens";

export interface FloatingInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "placeholder"> {
  label: string;
  error?: string | null;
  /** Increment on repeated invalid submits to re-trigger the 3x ±6px shake cue. */
  errorTick?: number;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

/**
 * Accessible input with GPU-transform floating label (never animates `font-size`),
 * 3x ±6px error shake over 300ms (`.disha-error-shake`), and `aria-live` error text.
 */
export const FloatingInput = React.forwardRef<HTMLInputElement, FloatingInputProps>(
  (
    {
      label,
      error,
      errorTick = 0,
      helperText,
      leftIcon,
      rightSlot,
      id,
      value,
      defaultValue,
      onFocus,
      onBlur,
      className = "",
      disabled,
      ...rest
    },
    ref
  ) => {
    const autoId = React.useId();
    const inputId = id ?? autoId;
    const messageId = `${inputId}-msg`;
    const [focused, setFocused] = React.useState(false);

    const hasValue =
      value !== undefined
        ? String(value).length > 0
        : defaultValue !== undefined
        ? String(defaultValue).length > 0
        : false;
    const isFloated = focused || hasValue;
    const hasError = Boolean(error);

    return (
      <div className="w-full space-y-1.5">
        <div
          key={hasError ? `err-${errorTick}` : "ok"}
          className={`relative ${hasError ? "disha-error-shake" : ""}`}
        >
          {leftIcon && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center transition-colors duration-[140ms] ${
                hasError
                  ? "text-rose-500"
                  : focused
                  ? "text-disha-purple dark:text-disha-purple-light"
                  : "text-slate-400 dark:text-slate-500"
              }`}
            >
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            value={value}
            defaultValue={defaultValue}
            disabled={disabled}
            placeholder=" "
            aria-invalid={hasError || undefined}
            aria-describedby={hasError || helperText ? messageId : undefined}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            className={`peer w-full min-h-[52px] rounded-2xl border bg-white dark:bg-ink-900 px-3.5 pt-5 pb-1.5 text-sm font-medium text-slate-900 dark:text-slate-50 transition-colors duration-[140ms] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 disabled:cursor-not-allowed ${
              leftIcon ? "pl-10" : ""
            } ${rightSlot ? "pr-11" : ""} ${
              hasError
                ? "border-rose-500 focus-visible:outline-rose-500"
                : "border-slate-200 dark:border-ink-600 focus-visible:outline-disha-purple dark:focus-visible:outline-disha-purple-light"
            } ${className}`}
            {...rest}
          />

          <label
            htmlFor={inputId}
            style={{
              transitionDuration: `${Math.round(motionTokens.duration.hover * 1000)}ms`,
            }}
            className={`pointer-events-none absolute top-3.5 origin-top-left text-sm font-medium transition-[transform,color] ease-out motion-reduce:transition-colors ${
              leftIcon ? "left-10" : "left-3.5"
            } ${
              isFloated
                ? "-translate-y-2.5 scale-[0.78]"
                : "translate-y-0 scale-100"
            } ${
              hasError
                ? "text-rose-600 dark:text-rose-400"
                : focused
                ? "text-disha-purple dark:text-disha-purple-light"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {label}
          </label>

          {rightSlot && (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
              {rightSlot}
            </div>
          )}
        </div>

        {(hasError || helperText) && (
          <p
            id={messageId}
            role={hasError ? "alert" : undefined}
            aria-live={hasError ? "polite" : undefined}
            className={`px-1 text-xs font-medium leading-snug ${
              hasError
                ? "text-rose-600 dark:text-rose-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {hasError ? error : helperText}
          </p>
        )}
      </div>
    );
  }
);

FloatingInput.displayName = "FloatingInput";

export default FloatingInput;
