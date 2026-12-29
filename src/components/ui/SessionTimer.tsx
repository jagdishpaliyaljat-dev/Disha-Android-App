import React, { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";

export function formatTimerClock(totalSeconds: number): string {
  const safeSecs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(safeSecs / 3600);
  const mins = Math.floor((safeSecs % 3600) / 60);
  const secs = safeSecs % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface SessionTimerProps {
  startTimeRef: React.MutableRefObject<number | null>;
  active: boolean;
  className?: string;
}

/**
 * Isolated leaf elapsed-time display so the 1s interval only re-renders the
 * clock badge instead of the entire MCQSessionModal tree (F5).
 */
export const SessionTimer: React.FC<SessionTimerProps> = React.memo(
  ({ startTimeRef, active, className }) => {
    const computeElapsed = () => {
      const start = startTimeRef.current;
      if (start === null) return 0;
      return Math.max(0, Math.floor((Date.now() - start) / 1000));
    };

    const [elapsed, setElapsed] = useState<number>(computeElapsed);

    useEffect(() => {
      if (!active) return;
      if (startTimeRef.current === null) {
        startTimeRef.current = Date.now();
      }
      const tick = () => {
        setElapsed(computeElapsed());
      };
      tick();
      const id = setInterval(tick, 1000);
      const onVisibility = () => {
        if (!document.hidden) tick();
      };
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        clearInterval(id);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }, [active, startTimeRef]);

    return (
      <span className={className}>
        {formatTimerClock(elapsed)}
      </span>
    );
  }
);

SessionTimer.displayName = "SessionTimer";

export interface ExamCountdownProps {
  /** Absolute epoch ms when the exam ends (preferred for fixed-end exams like FullExamModal). */
  endTimeRef?: React.MutableRefObject<number | null>;
  /** Start epoch ms ref paired with totalLimitSecs (for RedesignedLiveAndPYQTestView). */
  startTimeRef?: React.MutableRefObject<number | null>;
  totalLimitSecs?: number;
  active: boolean;
  onExpire?: () => void;
  urgentThresholdSecs?: number;
  variant?: "live-header" | "full-exam-header" | "plain";
  className?: string;
}

/**
 * Isolated leaf countdown display so 1s ticks never re-render question stems,
 * options, KaTeX trees, or OMR palettes (F5).
 */
export const ExamCountdown: React.FC<ExamCountdownProps> = React.memo(
  ({
    endTimeRef,
    startTimeRef,
    totalLimitSecs = 0,
    active,
    onExpire,
    urgentThresholdSecs = 300,
    variant = "plain",
    className,
  }) => {
    const onExpireRef = useRef(onExpire);
    onExpireRef.current = onExpire;
    const hasExpiredRef = useRef(false);

    const computeRemaining = () => {
      const now = Date.now();
      if (endTimeRef) {
        const end = endTimeRef.current;
        if (end === null) return Math.max(0, totalLimitSecs);
        return Math.max(0, Math.ceil((end - now) / 1000));
      }
      if (startTimeRef && totalLimitSecs > 0) {
        const start = startTimeRef.current;
        if (start === null) return totalLimitSecs;
        const elapsed = Math.max(0, Math.floor((now - start) / 1000));
        return Math.max(0, totalLimitSecs - elapsed);
      }
      return Math.max(0, totalLimitSecs);
    };

    const [remaining, setRemaining] = useState<number>(computeRemaining);

    useEffect(() => {
      if (!active) {
        hasExpiredRef.current = false;
        return;
      }
      if (startTimeRef && !endTimeRef && startTimeRef.current === null) {
        startTimeRef.current = Date.now();
      }
      const tick = () => {
        const next = computeRemaining();
        setRemaining(next);
        if (
          next <= 0 &&
          !hasExpiredRef.current &&
          onExpireRef.current &&
          (endTimeRef ? endTimeRef.current !== null : totalLimitSecs > 0)
        ) {
          hasExpiredRef.current = true;
          onExpireRef.current();
        }
      };
      tick();
      const id = setInterval(tick, 1000);
      const onVisibility = () => {
        if (document.visibilityState === "visible") tick();
      };
      document.addEventListener("visibilitychange", onVisibility);
      return () => {
        clearInterval(id);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }, [active, endTimeRef, startTimeRef, totalLimitSecs]);

    const isTimeUrgent = (endTimeRef ? true : totalLimitSecs > 0) && remaining <= urgentThresholdSecs;
    const formatted = formatTimerClock(remaining);

    if (variant === "live-header") {
      return (
        <div
          className={`min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2  tabular-nums font-bold text-sm transition-ui shadow-2xs ${
            isTimeUrgent
              ? "bg-rose-700 text-white border-rose-800"
              : "bg-[var(--disha-bg-subtle)] border-slate-200 dark:border-ink-600 text-slate-900 dark:text-slate-50"
          }`}
        >
          <Clock
            size={14}
            className={isTimeUrgent ? "" : "text-disha-purple dark:text-disha-purple-light"}
          />
          <span>{formatted}</span>
        </div>
      );
    }

    if (variant === "full-exam-header") {
      return (
        <div
          className={`px-3 sm:px-5 py-1.5 rounded-2xl border flex items-center gap-1.5 tabular-nums font-bold text-sm sm:text-lg shadow-xs transition-ui duration-300 ${
            isTimeUrgent
              ? "bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 animate-pulse scale-105"
              : "bg-slate-100 dark:bg-ink-700 border-slate-200 dark:border-ink-600 text-slate-800 dark:text-slate-100"
          }`}
        >
          <Clock
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
              isTimeUrgent ? "text-rose-600 dark:text-rose-400" : "text-amber-700"
            }`}
          />
          <span>{formatted}</span>
        </div>
      );
    }

    return <span className={className}>{formatted}</span>;
  }
);

ExamCountdown.displayName = "ExamCountdown";
