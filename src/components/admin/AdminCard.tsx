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
    default: "admin-surface admin-shadow-card",
    glass: "admin-surface admin-shadow-card backdrop-blur-md",
    outline: "bg-transparent border-2 border-dashed admin-border",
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
      className={`${variantClasses[variant]} rounded-[20px] sm:rounded-3xl ${
        overflowHidden ? "overflow-hidden" : ""
      } ${interactive ? "admin-lift" : ""} ${className}`}
    >
      {(title || Icon || headerAction) && (
        <div className="px-5 py-4 sm:px-6 sm:py-4.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b admin-border">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            {Icon && (
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-disha-purple/15 to-disha-purple/5 dark:from-disha-purple-light/20 dark:to-disha-purple-light/5 text-disha-purple dark:text-disha-purple-light ring-1 ring-inset ring-disha-purple/20 dark:ring-disha-purple-light/20 flex items-center justify-center shrink-0">
                <Icon className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              {title && (
                <h3 className="text-sm sm:text-base font-black admin-text-1 tracking-tight font-hindi leading-snug">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-[10px] sm:text-xs admin-text-2 font-medium mt-0.5 line-clamp-2 sm:line-clamp-none">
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
      <div className={noPadding ? "" : "p-4 sm:p-6"}>{children}</div>
    </motion.div>
  );
};

export default AdminCard;
