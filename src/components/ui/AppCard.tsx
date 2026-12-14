import React from "react";

export interface AppCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "elevated" | "subtle" | "interactive" | "heritage";
  noPadding?: boolean;
  header?: React.ReactNode;
  headerAction?: React.ReactNode;
  title?: string;
  subtitle?: string;
  icon?: React.ElementType;
}

export const AppCard: React.FC<AppCardProps> = ({
  variant = "default",
  noPadding = false,
  header,
  headerAction,
  title,
  subtitle,
  icon: Icon,
  children,
  className = "",
  ...props
}) => {
  const variantClasses = {
    default:
      "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs",
    elevated:
      "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-md shadow-slate-900/5 dark:shadow-black/25",
    subtle:
      "bg-slate-100/80 dark:bg-ink-700/70 border border-slate-200/80 dark:border-ink-600/80",
    interactive:
      "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/60 dark:hover:border-disha-purple-light/60 shadow-xs hover:shadow-md transition-ui active:scale-[0.99] cursor-pointer",
    heritage:
      "bg-gradient-to-br from-disha-purple via-disha-purple-deep to-ink-900 text-white border border-disha-purple-light/40 shadow-lg shadow-disha-purple/20",
  }[variant];

  const hasHeader = Boolean(header || title || Icon || headerAction);

  const interactiveProps =
    variant === "interactive"
      ? {
          role: "button" as const,
          tabIndex: 0,
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              (e.currentTarget as HTMLDivElement).click();
            }
          },
        }
      : {};

  return (
    <div
      {...props}
      {...interactiveProps}
      className={`rounded-2xl sm:rounded-3xl overflow-hidden ${variantClasses} ${variant === "interactive" ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light" : ""} ${className}`}
    >
      {hasHeader && (
        <div className={`px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between border-b ${variant === "heritage" ? "border-white/25" : "border-slate-200/80 dark:border-ink-600"}`}>
          {header ? (
            header
          ) : (
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              {Icon && (
                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${variant === "heritage" ? "bg-white/15 text-white" : "bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light"}`}>
                  <Icon className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </div>
              )}
              <div className="min-w-0">
                {title && (
                  <h3 className={`text-sm sm:text-base font-extrabold tracking-tight truncate leading-tight font-hindi ${variant === "heritage" ? "text-white" : "text-slate-900 dark:text-slate-50"}`}>
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p className={`text-[11px] sm:text-xs font-medium mt-0.5 truncate ${variant === "heritage" ? "text-white/80" : "text-slate-600 dark:text-slate-300"}`}>
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
          )}
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      <div className={noPadding ? "" : "p-3.5 sm:p-5"}>{children}</div>
    </div>
  );
};

export interface AppStatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ElementType;
  badge?: string;
  accent?: "brand" | "saffron" | "gold" | "emerald" | "charcoal";
  onClick?: () => void;
  className?: string;
}

export const AppStatCard: React.FC<AppStatCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  badge,
  accent = "brand",
  onClick,
  className = "",
}) => {
  const accentStyles = {
    brand: {
      iconBg: "bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light",
      borderHover: "hover:border-disha-purple/50",
    },
    saffron: {
      iconBg: "bg-amber-500/12 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400",
      borderHover: "hover:border-amber-500/50",
    },
    gold: {
      iconBg: "bg-amber-500/15 dark:bg-amber-500/25 text-amber-600 dark:text-amber-400",
      borderHover: "hover:border-amber-500/50",
    },
    emerald: {
      iconBg: "bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400",
      borderHover: "hover:border-emerald-500/50",
    },
    charcoal: {
      iconBg: "bg-slate-900/10 dark:bg-slate-100/10 text-slate-900 dark:text-slate-100",
      borderHover: "hover:border-slate-500/50",
    },
  }[accent];

  return (
    <div
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={`p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs flex flex-col justify-between transition-ui ${
        onClick ? `cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${accentStyles.borderHover}` : ""
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
          {label}
        </span>
        {Icon && (
          <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${accentStyles.iconBg}`}>
            <Icon className="w-3.5 h-3.5" />
          </div>
        )}
      </div>

      <div className="mt-2">
        <div className="flex items-baseline gap-2">
          <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-50 tracking-tight tabular-nums">
            {value}
          </span>
          {badge && (
            <span className="text-[11px] font-extrabold px-1.5 py-0.5 rounded-md bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light">
              {badge}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate font-medium">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};
