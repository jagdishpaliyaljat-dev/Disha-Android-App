import * as React from "react";
import { motion } from "motion/react";
import { springs } from "../../lib/motion-tokens";

export interface AdminSegmentedOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ElementType;
  /** Optional trailing badge (e.g. live pulse dot). */
  badge?: React.ReactNode;
}

interface AdminSegmentedControlProps<T extends string = string> {
  options: AdminSegmentedOption<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
  /** Compact = icon-sized buttons (theme toggle, dense toolbars). */
  compact?: boolean;
  /** Wrap mode = variable-width pills that wrap (filter-chip style bars). */
  wrap?: boolean;
}

/**
 * Premium segmented control with a spring-sliding active pill (layoutId).
 * Replaces hand-rolled tab bars whose active background swaps instantly.
 * Reduced motion is handled globally by MotionConfig in App.
 */
export const AdminSegmentedControl = <T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  compact = false,
  wrap = false,
}: AdminSegmentedControlProps<T>) => {
  const rawId = React.useId();
  const pillId = `admin-seg-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        wrap ? "flex flex-wrap gap-1.5 p-1.5 rounded-[20px]" : "grid auto-cols-fr grid-flow-col gap-1 p-1 rounded-2xl"
      } admin-surface admin-shadow-card ${className}`}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            title={opt.label}
            aria-label={opt.label}
            className={`relative flex items-center justify-center gap-1.5 rounded-xl font-bold cursor-pointer admin-focus transition-colors duration-150 ${
              wrap
                ? "shrink-0 min-h-[36px] px-3.5 text-xs"
                : compact
                  ? "flex-col sm:flex-row gap-0.5 sm:gap-1.5 min-h-[44px] sm:min-h-[36px] px-1.5 sm:px-2 py-1.5 sm:py-0 text-[11px]"
                  : "min-h-[40px] px-3 text-xs"
            } ${
              active
                ? "text-white"
                : "admin-text-2 hover:text-[var(--disha-text-primary)] hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/10"
            }`}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                transition={springs.snappy}
                className="absolute inset-0 rounded-xl bg-disha-purple shadow-[0_2px_10px_-2px_rgba(112,69,216,0.55)]"
                aria-hidden="true"
              />
            )}
            {Icon && (
              <Icon className={compact ? "w-4 h-4 shrink-0 relative z-10" : "w-4 h-4 shrink-0 relative z-10"} aria-hidden="true" />
            )}
            <span className={`relative z-10 truncate ${compact ? "text-[9px] leading-none sm:text-[11px] sm:leading-normal" : ""}`}>
              {opt.label}
            </span>
            {opt.badge && <span className="relative z-10 shrink-0 flex items-center">{opt.badge}</span>}
          </button>
        );
      })}
    </div>
  );
};

export default AdminSegmentedControl;
