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

  const isTwoTabs = options.length <= 2;
  const isDense = options.length > 5;

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        wrap
          ? "flex flex-wrap gap-1.5 p-1.5 rounded-[22px]"
          : isTwoTabs
          ? "grid grid-cols-2 gap-1 p-1 rounded-[18px]"
          : isDense
          ? "flex flex-nowrap overflow-x-auto admin-scroll gap-1 p-1 rounded-[18px] lg:grid lg:auto-cols-fr lg:grid-flow-col"
          : "flex flex-nowrap overflow-x-auto admin-scroll gap-1 p-1 rounded-[18px] sm:grid sm:auto-cols-fr sm:grid-flow-col"
      } bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] ${className}`}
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
            className={`relative flex items-center justify-center gap-1.5 rounded-[14px] cursor-pointer admin-focus transition-colors duration-150 whitespace-nowrap ${
              wrap
                ? "shrink-0 min-h-[40px] px-3.5 text-[13px]"
                : isTwoTabs
                ? "min-h-[40px] px-3 text-[13px]"
                : compact
                ? "shrink-0 sm:shrink flex-row gap-1.5 min-h-[40px] px-3 text-[12px]"
                : "shrink-0 sm:shrink min-h-[40px] px-3.5 text-[13px]"
            } ${
              active
                ? "text-[#111110] font-semibold"
                : "text-[#7D7C76] font-medium hover:text-[#111110]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                transition={springs.snappy}
                className="absolute inset-0 rounded-[14px] bg-[#FFFFFF] border-[0.75px] border-[#E8E5DF]"
                aria-hidden="true"
              />
            )}
            {Icon && (
              <Icon
                className={`w-4 h-4 shrink-0 relative z-10 ${active ? "text-[#0E5A46]" : "text-[#7D7C76]"}`}
                strokeWidth={active ? 2 : 1.75}
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 whitespace-nowrap">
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
