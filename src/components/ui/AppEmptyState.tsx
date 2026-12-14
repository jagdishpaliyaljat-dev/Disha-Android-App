import React from "react";
import { motion, useInView } from "motion/react";
import { AppButton } from "./AppButton";

export interface AppEmptyStateProps {
  icon: React.ElementType;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const AppEmptyState: React.FC<AppEmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  className = "",
}) => {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const isInView = useInView(rootRef, { amount: 0.2 });
  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={`p-8 sm:p-12 text-center bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 flex flex-col items-center max-w-lg mx-auto shadow-xs ${className}`}
    >
      <motion.div
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 2.8, repeat: isInView ? Infinity : 0, ease: "easeInOut" }}
        className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-disha-purple/10 dark:bg-disha-purple-light/15 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-3.5 border border-disha-purple/20 dark:border-disha-purple-light/30 shadow-xs"
      >
        <Icon className="w-7 h-7 sm:w-8 sm:h-8" />
      </motion.div>
      <h3 className="font-black text-base sm:text-lg text-slate-900 dark:text-slate-50 font-hindi">
        {title}
      </h3>
      {description && (
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-sm font-medium">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="mt-5">
          <AppButton variant="primary" size="md" onClick={onAction}>
            {actionLabel}
          </AppButton>
        </div>
      )}
    </motion.div>
  );
};
