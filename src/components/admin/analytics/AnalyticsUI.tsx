import * as React from "react";
import { AlertCircle, Inbox } from "lucide-react";
import { AdminAnimatedNumber } from "../AdminAnimatedNumber";

export type AnalyticsTone = "purple" | "emerald" | "amber" | "rose" | "blue" | "slate";

const TONE_CHIP: Record<AnalyticsTone, string> = {
  purple: "bg-[#F1EFEA] text-[#111110]",
  emerald: "bg-[#EAF2EF] text-[#0E5A46]",
  amber: "bg-[#FBF2E1] text-[#9E6312]",
  rose: "bg-[#FCEEEB] text-[#B8422B]",
  blue: "bg-[#EAF2EF] text-[#0E5A46]",
  slate: "bg-[#F1EFEA] text-[#4A4A46]",
};

const TONE_VALUE: Record<AnalyticsTone, string> = {
  purple: "text-[#111110]",
  emerald: "text-[#0E5A46]",
  amber: "text-[#9E6312]",
  rose: "text-[#B8422B]",
  blue: "text-[#0E5A46]",
  slate: "text-[#111110]",
};

const TONE_BAR: Record<AnalyticsTone, string> = {
  purple: "bg-[#0E5A46]",
  emerald: "bg-[#0E5A46]",
  amber: "bg-[#9E6312]",
  rose: "bg-[#B8422B]",
  blue: "bg-[#0E5A46]",
  slate: "bg-[#7D7C76]",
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
    className={`overflow-hidden rounded-[24px] border-[0.75px] border-[#E8E5DF] bg-[#FFFFFF] ${className}`}
  >
    <div className="flex items-start justify-between gap-3 border-b-[0.75px] border-[#F0EDE7] px-[22px] py-4 sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        {Icon ? (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#F1EFEA] text-[#111110]">
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </div>
        ) : null}
        <div className="min-w-0">
          <h3 className="truncate as-headline-sm text-[#111110]">
            {title}
          </h3>
          {subtitle ? (
            <p className="mt-0.5 as-body-sm text-[#7D7C76]">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
    <div className={`p-[22px] sm:p-6 ${bodyClassName}`}>{children}</div>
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
          <p className="as-eyebrow text-[#7D7C76]">
            {label}
          </p>
          <p className={`mt-2 as-display-sm tabular-nums ${TONE_VALUE[tone]}`}>
            {numericValue != null ? <AdminAnimatedNumber value={numericValue} /> : value}
          </p>
        </div>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ${TONE_CHIP[tone]}`}>
          <Icon className="h-4 w-4" strokeWidth={1.75} />
        </div>
      </div>
      {hint ? (
        <p className="mt-2 as-label-md text-[#7D7C76]">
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
        className="rounded-[22px] border-[0.75px] border-[#E8E5DF] bg-[#FFFFFF] p-4 text-left transition-colors hover:border-[#0E5A46]/40 active:scale-[0.99] sm:p-5 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-[22px] border-[0.75px] border-[#E8E5DF] bg-[#FFFFFF] p-4 sm:p-5">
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
    className={`h-1.5 w-full overflow-hidden rounded-full bg-[#E8E5DF] ${className}`}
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
  <div className="flex items-center rounded-full border-[0.75px] border-[#E8E5DF] bg-[#F1EFEA] p-1">
    {options.map((option) => (
      <button
        key={option}
        type="button"
        onClick={() => onChange(option)}
        className={`rounded-full px-3 py-1 as-eyebrow transition-colors cursor-pointer ${
 value === option
 ? "bg-[#FFFFFF] text-[#111110] border-[0.75px] border-[#E8E5DF]"
 : "text-[#7D7C76] hover:text-[#111110]"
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
  <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F1EFEA] text-[#7D7C76]">
      <Icon className="h-5 w-5" strokeWidth={1.6} />
    </div>
    <p className="as-title-sm text-[#111110]">{title}</p>
    {hint ? <p className="max-w-xs as-body-sm text-[#7D7C76]">{hint}</p> : null}
  </div>
);

export const AnalyticsErrorBanner: React.FC<{
  message: string;
  onRetry?: () => void;
  tone?: "rose" | "amber";
}> = ({ message, onRetry, tone = "rose" }) => {
  const classes =
    tone === "amber"
      ? "border-[#E8D5B0] bg-[#FBF2E1] text-[#9E6312]"
      : "border-[#EBC8C0] bg-[#FCEEEB] text-[#B8422B]";

  return (
    <div className={`flex items-start justify-between gap-3 rounded-[16px] border-[0.75px] px-4 py-3 ${classes}`}>
      <div className="flex min-w-0 items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
        <p className="as-body-sm leading-relaxed">{message}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-full bg-[#FFFFFF] border-[0.75px] border-[#E8E5DF] px-3 py-1 as-eyebrow text-[#111110] transition-colors hover:bg-[#F1EFEA] cursor-pointer"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
};
