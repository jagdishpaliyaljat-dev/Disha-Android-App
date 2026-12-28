import React from "react";
import { ActiveTab } from "../types";
import { Compass, Home, BookOpen, Trophy, Archive, User, ArrowLeft } from "lucide-react";

interface NotFoundViewProps {
  onNavigateTab: (tab: ActiveTab) => void;
  requestedPath?: string;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({
  onNavigateTab,
  requestedPath,
}) => {
  const currentPath = requestedPath || (typeof window !== "undefined" ? window.location.pathname : "");

  return (
    <div
      id="disha-not-found-screen"
      role="region"
      aria-label="404 Page Not Found"
      className="min-h-[75dvh] flex flex-col items-center justify-center px-4 py-12 text-center max-w-xl mx-auto"
    >
      {/* 404 Visual Icon Badge */}
      <div className="relative mb-6">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-disha-bg-light dark:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-ink-600 flex items-center justify-center text-disha-purple dark:text-disha-purple-light">
          <Compass className="w-10 h-10 sm:w-12 sm:h-12 stroke-[1.8]" aria-hidden="true" />
        </div>
        <span className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wider uppercase bg-disha-purple-deep text-white dark:bg-disha-purple-light dark:text-ink-900">
          404
        </span>
      </div>

      {/* Headlines */}
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
        Page Not Found
      </h1>

      {/* Description */}
      <p className="text-sm text-[var(--disha-text-secondary)] dark:text-slate-300 mt-3 max-w-md leading-relaxed">
        The link you followed may be broken, or the page may have been moved.
        {currentPath && (
          <span className="block mt-1.5 tabular-nums text-xs text-[var(--disha-text-muted)] dark:text-slate-400 break-all">
            Requested: {currentPath}
          </span>
        )}
      </p>

      {/* Primary Actions */}
      <div className="flex flex-col sm:flex-row items-center gap-3 mt-7 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => onNavigateTab("home")}
          className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-sm active:scale-95 transition-ui cursor-pointer flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>Go to Home</span>
        </button>

        {typeof window !== "undefined" && window.history.length > 1 && (
          <button
            type="button"
            onClick={() => window.history.back()}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-white dark:bg-ink-800 hover:bg-disha-bg-light dark:hover:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-ink-600 text-slate-900 dark:text-slate-50 font-semibold text-sm active:scale-95 transition-ui cursor-pointer flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple focus-visible:ring-offset-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Go Back</span>
          </button>
        )}
      </div>

      {/* Quick Navigation Directory */}
      <div className="mt-10 pt-8 border-t border-[var(--disha-border-subtle)] dark:border-ink-600 w-full">
        <p className="text-xs font-semibold text-disha-purple-deep dark:text-disha-purple-light uppercase tracking-wider mb-4">
          Quick Links
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab("topics")}
            className="min-h-[84px] p-3.5 rounded-xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light text-left transition-ui active:scale-95 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <BookOpen className="w-4 h-4 text-disha-purple dark:text-disha-purple-light mb-1.5" aria-hidden="true" />
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-50">Subjects</div>
            <div className="text-xs text-[var(--disha-text-muted)] dark:text-slate-400">Course Index</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("live_tests")}
            className="min-h-[84px] p-3.5 rounded-xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light text-left transition-ui active:scale-95 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <Trophy className="w-4 h-4 text-disha-purple dark:text-disha-purple-light mb-1.5" aria-hidden="true" />
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-50">Live Tests</div>
            <div className="text-xs text-[var(--disha-text-muted)] dark:text-slate-400">Mock Exams</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("pyq_vault")}
            className="min-h-[84px] p-3.5 rounded-xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light text-left transition-ui active:scale-95 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <Archive className="w-4 h-4 text-disha-purple dark:text-disha-purple-light mb-1.5" aria-hidden="true" />
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-50">PYQ Vault</div>
            <div className="text-xs text-[var(--disha-text-muted)] dark:text-slate-400">Past Papers</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("profile")}
            className="min-h-[84px] p-3.5 rounded-xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light text-left transition-ui active:scale-95 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <User className="w-4 h-4 text-disha-purple dark:text-disha-purple-light mb-1.5" aria-hidden="true" />
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-50">Profile</div>
            <div className="text-xs text-[var(--disha-text-muted)] dark:text-slate-400">Student Profile</div>
          </button>
        </div>
      </div>
    </div>
  );
};
