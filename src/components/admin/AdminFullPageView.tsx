import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { useBackHandler } from "../../hooks/useBackHandler";

export interface AdminFullPageViewProps {
  /** Controls visibility. Defaults to true for conditionally rendered views. */
  open?: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  backLabel?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: "md" | "lg" | "xl" | "2xl" | "full";
  zIndex?: number;
  noPadding?: boolean;
  ariaLabel?: string;
  children: React.ReactNode;
}

const MAX_WIDTH_CLASS: Record<NonNullable<AdminFullPageViewProps["maxWidth"]>, string> = {
  md: "max-w-2xl",
  lg: "max-w-4xl",
  xl: "max-w-5xl",
  "2xl": "max-w-6xl",
  full: "max-w-none",
};

/**
 * Unified Alabaster Studio full-page screen for Admin Panel features,
 * editors, importers, inspectors, and detail views.
 * - Full-viewport (100dvh) on both mobile & desktop with zero floating backdrop chrome
 * - Sticky safe-area top header with Back button + Fraunces editorial title
 * - Smooth scrollable body with generous horizontal breathing room
 * - Optional sticky bottom action bar (safe-area inset aware)
 * - Escape key + Android hardware back button support
 */
export const AdminFullPageView: React.FC<AdminFullPageViewProps> = ({
  open = true,
  onClose,
  title,
  eyebrow,
  subtitle,
  backLabel = "Back",
  headerActions,
  footer,
  maxWidth = "xl",
  zIndex = 180,
  noPadding = false,
  ariaLabel,
  children,
}) => {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useBackHandler(open, () => onCloseRef.current());

  React.useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // AdminFullPageView uses role="region", so any open role="dialog" is nested on top.
        const dialogs = document.querySelectorAll('[role="dialog"]');
        if (dialogs.length > 0) return;
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  if (!open) return null;

  const widthClass = MAX_WIDTH_CLASS[maxWidth];

  return (
    <div
      className="admin-studio fixed inset-0 flex flex-col w-full h-[100dvh] bg-[#FAF9F7] text-[#111110] overflow-hidden"
      style={{ zIndex }}
      role="region"
      aria-label={ariaLabel || title}
    >
      {/* Sticky Top Header */}
      <header className="shrink-0 bg-[#FAF9F7]/95 md:backdrop-blur-xs border-b-[0.75px] border-[#E8E5DF] pt-[env(safe-area-inset-top,0px)]">
        <div
          className={`mx-auto w-full ${widthClass} px-4 sm:px-6 lg:px-8 min-h-[60px] py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3`}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onClose}
              aria-label={backLabel}
              className="inline-flex items-center justify-center gap-1.5 min-w-[38px] h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-full bg-[#F1EFEA] hover:bg-[#E8E5DF] text-[#111110] as-label-md transition-colors shrink-0 cursor-pointer admin-focus"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" strokeWidth={1.85} />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
            <div className="min-w-0 flex-1">
              {eyebrow && (
                <p className="as-eyebrow text-[#7D7C76] truncate">{eyebrow}</p>
              )}
              <h2 className="as-headline-sm text-[#111110] leading-snug break-words sm:truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="as-body-sm text-[#7D7C76] truncate hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {headerActions && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end w-full sm:w-auto">
              {headerActions}
            </div>
          )}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto admin-scroll bg-[#FAF9F7]">
        <div
          className={
            noPadding
              ? `mx-auto w-full ${widthClass} min-h-full`
              : `mx-auto w-full ${widthClass} px-[22px] sm:px-6 lg:px-8 py-5 sm:py-6 pb-8`
          }
        >
          {children}
        </div>
      </div>

      {/* Optional Sticky Footer Action Bar */}
      {footer && (
        <footer className="shrink-0 bg-[#FAF9F7]/95 md:backdrop-blur-xs border-t-[0.75px] border-[#E8E5DF] pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] pt-3.5">
          <div
            className={`mx-auto w-full ${widthClass} px-[22px] sm:px-6 lg:px-8 flex flex-wrap items-center justify-end gap-2.5`}
          >
            {footer}
          </div>
        </footer>
      )}
    </div>
  );
};

export default AdminFullPageView;
