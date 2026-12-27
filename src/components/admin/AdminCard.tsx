import * as React from "react";
import { motion } from "motion/react";
import { springs, motionGate } from "../../lib/motion-tokens";

interface AdminCardProps {
  title?: string;
  subtitle?: string;
  icon?: React.ElementType;
  children: React.ReactNode;
  headerAction?: React.ReactNode;
  className?: string;
  noPadding?: boolean;
  variant?: "default" | "glass" | "outline";
  overflowHidden?: boolean;
  /** Subtle hover lift + deepen shadow (desktop pointers only). */
  interactive?: boolean;
  /** Stagger index for section-mount entrance (capped in AdminStaggerList). */
  enterIndex?: number;
}

/**
 * Premium admin card — single palette across Light / Dark / AMOLED via
 * CSS tokens (index.css), layered shadow, entrance rise, optional hover lift.
 */
export const AdminCard: React.FC<AdminCardProps> = ({
  title,
  subtitle,
  icon: Icon,
  children,
  headerAction,
  className = "",
  noPadding = false,
  variant = "default",
  overflowHidden = false,
  interactive = false,
  enterIndex,
}) => {
  const variantClasses = {
    default: "admin-surface",
    glass: "admin-surface",
    outline: "bg-transparent border-[0.75px] border-dashed border-[#E8E5DF]",
  } as const;

  const rich = motionGate.shouldAnimateRich();
  const motionProps =
    enterIndex !== undefined && rich
      ? {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { ...springs.gentle, delay: Math.min(enterIndex, 11) * 0.06 },
        }
      : {};

  return (
    <motion.div
      {...motionProps}
      className={`${variantClasses[variant]} rounded-[24px] ${
 overflowHidden ? "overflow-hidden" : ""
 } ${interactive ? "admin-lift" : ""} ${className}`}
    >
      {(title || Icon || headerAction) && (
        <div className="px-[22px] py-4 sm:px-6 sm:py-[18px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-[0.75px] border-[#F0EDE7]">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            {Icon && (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[14px] bg-[#F1EFEA] text-[#111110] flex items-center justify-center shrink-0">
                <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              {title && (
                <h3 className="as-headline-sm text-[#111110] leading-snug">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="as-body-sm text-[#7D7C76] mt-0.5 line-clamp-2 sm:line-clamp-none">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {headerAction && (
            <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto justify-start sm:justify-end shrink-0">
              {headerAction}
            </div>
          )}
        </div>
      )}
      <div className={noPadding ? "" : "p-[22px] sm:p-6"}>{children}</div>
    </motion.div>
  );
};

export default AdminCard;
