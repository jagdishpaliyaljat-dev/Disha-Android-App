import React from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { AppLogo } from "../AppLogo";

interface LegalPageHeaderProps {
  /** Document name shown under the wordmark in the stacked layout. */
  title: string;
  onNavigateHome: () => void;
  /**
   * `stacked` shows the wordmark with the document title underneath and an
   * optional close button. `horizontal` shows the full logo lockup only.
   */
  variant?: "stacked" | "horizontal";
  showClose?: boolean;
  ariaLabel?: string;
}

/**
 * Shared sticky top bar for the legal/about/contact pages. Keeps one
 * 44px back target, one focus treatment, and one dark chrome colour
 * across all five documents.
 */
export const LegalPageHeader: React.FC<LegalPageHeaderProps> = ({
  title,
  onNavigateHome,
  variant = "stacked",
  showClose = variant === "stacked",
  ariaLabel = "Disha PYQ Home",
}) => {
  const stacked = variant === "stacked";

  return (
    <header className="sticky top-0 z-40 bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-600 px-4 py-2.5 flex items-center justify-between gap-3 pt-[env(safe-area-inset-top,0px)]">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onNavigateHome}
          aria-label="Back to Homepage"
          className="min-h-[44px] px-3 -ml-1 rounded-xl text-[var(--disha-text-secondary)] dark:text-slate-300 hover:bg-[var(--disha-bg-subtle)] dark:hover:bg-ink-700 transition-ui active:scale-95 cursor-pointer flex items-center gap-1.5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-ink-900"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Home</span>
        </button>

        <div className="h-4 w-px bg-[var(--disha-border-subtle)] dark:bg-ink-600" aria-hidden="true" />

        <div
          className="flex items-center gap-2 min-w-0 cursor-pointer rounded-xl px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-ink-900"
          onClick={onNavigateHome}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onNavigateHome();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label={ariaLabel}
        >
          {stacked ? (
            <>
              <AppLogo size="sm" variant="icon" />
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-tight tracking-tight truncate">
                  DISHA{" "}
                  <span className="text-disha-purple dark:text-disha-purple-light">PYQ</span>
                </span>
                <span className="text-xs text-disha-purple dark:text-disha-purple-light font-semibold leading-none truncate">
                  {title}
                </span>
              </div>
            </>
          ) : (
            <AppLogo size="sm" variant="horizontal" showTagline={false} />
          )}
        </div>
      </div>

      {showClose && (
        <button
          type="button"
          onClick={onNavigateHome}
          aria-label="Close"
          className="w-11 h-11 shrink-0 rounded-2xl bg-[var(--disha-bg-subtle)] dark:bg-ink-700 text-[var(--disha-text-secondary)] dark:text-slate-300 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-ink-600 border border-[var(--disha-border-subtle)] dark:border-ink-600 transition-ui active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:focus-visible:ring-disha-purple-light focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-ink-900"
        >
          <ChevronRight className="w-5 h-5 rotate-90" aria-hidden="true" />
        </button>
      )}
    </header>
  );
};
