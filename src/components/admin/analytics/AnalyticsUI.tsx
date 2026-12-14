import * as React from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { AdminAnimatedNumber } from "../AdminAnimatedNumber";

export type AnalyticsTone = "purple" | "emerald" | "amber" | "rose" | "blue" | "slate";

const TONE_CHIP: Record<AnalyticsTone, string> = {
  purple: "bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  blue: "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light",
  slate: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
};

const TONE_VALUE: Record<AnalyticsTone, string> = {
  purple: "text-slate-900 dark:text-white",
  emerald: "text-emerald-600 dark:text-emerald-400",
  amber: "text-amber-600 dark:text-amber-400",
  rose: "text-rose-600 dark:text-rose-400",
  blue: "text-disha-purple dark:text-disha-purple-light",
  slate: "text-slate-900 dark:text-white",
};

const TONE_BAR: Record<AnalyticsTone, string> = {
  purple: "bg-gradient-to-r from-disha-purple to-disha-purple-light",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  blue: "bg-disha-purple",
  slate: "bg-slate-400",
};

export const clampPercent = (value: number): number => {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(100, safe));
};

export const formatCount = (value: number | null | undefined): string =>
  (Number(value) || 0).toLocaleString("en-IN");

export const AnalyticsCard: React.FC<{
  icon?: React.ElementType;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ icon: Icon, title, subtitle, action, children, className = "", bodyClassName = "" }) => (
  <section
    className={`overflow-hidden rounded-[20px] border border-slate-200 bg-white dark:border-ink-600 dark:bg-ink-800 ${className}`}
  >
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-ink-600 sm:px-5">
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon ? (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light">
            <Icon className="h-4 w-4" />
          </div>
        ) : null}
        <div className="min-w-0">
          <h3 className="truncate text-sm font-black tracking-tight text-slate-900 dark:text-white">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
    <div className={`p-4 sm:p-5 ${bodyClassName}`}>{children}</div>
  </section>
);

export const AnalyticsKpiCard: React.FC<{
  label: string;
  value: React.ReactNode;
  /** When provided (non-null), renders a spring-animated counter instead of `value`. */
  numericValue?: number | null;
  hint?: React.ReactNode;
  icon: React.ElementType;
  tone?: AnalyticsTone;
  onClick?: () => void;
}> = ({ label, value, numericValue, hint, icon: Icon, tone = "purple", onClick }) => {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </p>
          <p className={`mt-1 text-2xl font-black tabular-nums tracking-tight ${TONE_VALUE[tone]}`}>
            {numericValue != null ? <AdminAnimatedNumber value={numericValue} /> : value}
          </p>
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONE_CHIP[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      {hint ? (
        <p className="mt-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
          {hint}
        </p>
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-[20px] border border-slate-200 bg-white p-3.5 text-left transition-[border-color,background-color,box-shadow,transform] hover:border-disha-purple/50 active:scale-[0.99] dark:border-ink-600 dark:bg-ink-800 sm:p-4"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-[20px] border border-slate-200 bg-white p-3.5 dark:border-ink-600 dark:bg-ink-800 sm:p-4">
      {content}
    </div>
  );
};

export const AnalyticsProgressBar: React.FC<{
  value: number;
  tone?: AnalyticsTone;
  className?: string;
  colorClass?: string;
}> = ({ value, tone = "purple", className = "", colorClass }) => (
  <div
    className={`h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-ink-700 ${className}`}
  >
    <div
      className={`h-full w-full origin-left rounded-full transition-transform duration-500 ease-out ${colorClass || TONE_BAR[tone]}`}
      style={{ transform: `scaleX(${clampPercent(value) / 100})` }}
    />
  </div>
);

export const AnalyticsRangePills: React.FC<{
  value: number;
  options?: readonly number[];
  onChange: (value: number) => void;
}> = ({ value, options = [7, 30, 90], onChange }) => (
  <div className="flex items-center rounded-xl border border-slate-200 bg-white p-1 dark:border-ink-600 dark:bg-ink-900">
    {options.map((option) => (
      <button
        key={option}
        type="button"
        onClick={() => onChange(option)}
        className={`rounded-lg px-2.5 py-1 text-[10px] font-black uppercase tracking-wide transition-ui ${
          value === option
            ? "bg-disha-purple text-white shadow-xs"
            : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        }`}
      >
        {option}D
      </button>
    ))}
  </div>
);

export const AnalyticsEmptyState: React.FC<{
  title: string;
  hint?: string;
  icon?: React.ElementType;
}> = ({ title, hint, icon: Icon = Inbox }) => (
  <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
    <div className="flex h-10 w-10 items-center justify-center rounded-[20px] bg-slate-100 text-slate-400 dark:bg-ink-700 dark:text-slate-500">
      <Icon className="h-5 w-5" />
    </div>
    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{title}</p>
    {hint ? <p className="max-w-xs text-[11px] font-medium text-slate-400">{hint}</p> : null}
  </div>
);

export const AnalyticsErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
  tone?: "rose" | "amber";
}> = ({ message, onRetry, tone = "rose" }) => {
  const classes =
    tone === "amber"
      ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
      : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-300";

  return (
    <div className={`flex items-start justify-between gap-3 rounded-xl border px-3 py-2.5 ${classes}`}>
      <div className="flex min-w-0 items-start gap-2">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p className="text-[11px] font-semibold leading-relaxed">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg bg-white/70 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-slate-700 transition-colors hover:bg-white dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
};
