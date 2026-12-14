import React from "react";

export interface AppBadgeProps {
  variant?: "brand" | "saffron" | "gold" | "live" | "success" | "neutral" | "danger";
  size?: "sm" | "md";
  pulse?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const AppBadge: React.FC<AppBadgeProps> = ({
  variant = "brand",
  size = "md",
  pulse = false,
  children,
  className = "",
}) => {
  const sizeClasses = {
    sm: "px-2 py-0.5 text-[11px]",
    md: "px-2.5 py-1 text-[11px]",
  }[size];

  const variantClasses = {
    brand:
      "bg-disha-purple/10 dark:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light border border-disha-purple/20 dark:border-disha-purple-light/30",
    saffron:
      "bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/25 dark:border-amber-400/30",
    gold:
      "bg-amber-500/15 dark:bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/35 dark:border-amber-400/40",
    live:
      "bg-disha-purple text-white shadow-xs font-black",
    success:
      "bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
    neutral:
      "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-ink-600",
    danger:
      "bg-rose-500/10 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/25",
  }[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold tabular-nums rounded-lg sm:rounded-xl select-none leading-none ${sizeClasses} ${variantClasses} ${className}`}
    >
      {pulse && (
        <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping shrink-0" />
      )}
      {children}
    </span>
  );
};
