import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { springs, motionGate } from "../../lib/motion-tokens";
import { AdminFullPageView } from "./AdminFullPageView";

interface AdminModalShellProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  /** Panel width preset. Default max-w-lg. */
  size?: "sm" | "md" | "lg" | "xl";
  /** Render panel with no internal padding (full-bleed content). */
  noPadding?: boolean;
  ariaLabel?: string;
  /** Stacking order. Default 90; nested confirms can pass a higher value. */
  zIndex?: number;
  /** "modal" (default compact dialog) or "page" (full-viewport Alabaster Studio page). */
  presentation?: "modal" | "page";
  eyebrow?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
}

const SIZE_CLASSES: Record<NonNullable<AdminModalShellProps["size"]>, string> = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

const PAGE_MAX_WIDTH: Record<NonNullable<AdminModalShellProps["size"]>, "md" | "lg" | "xl" | "2xl"> = {
  sm: "md",
  md: "lg",
  lg: "xl",
  xl: "2xl",
};

/**
 * Shared modal/full-page shell for Admin Panel:
 * - presentation="page" renders a full-viewport (100dvh) Alabaster Studio page.
 * - presentation="modal" renders a compact centered Alabaster dialog for short confirmations.
 */
export const AdminModalShell: React.FC<AdminModalShellProps> = ({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
  noPadding = false,
  ariaLabel,
  zIndex = 90,
  presentation = "modal",
  eyebrow,
  headerActions,
  footer,
}) => {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const rich = motionGate.shouldAnimateRich();

  React.useEffect(() => {
    if (!open || presentation === "page") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);

    const t = window.setTimeout(() => {
      const focusables = panelRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      focusables?.[0]?.focus();
    }, 60);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey, true);
      window.clearTimeout(t);
    };
  }, [open, onClose, presentation]);

  if (presentation === "page") {
    return (
      <AdminFullPageView
        open={open}
        onClose={onClose}
        title={title || ariaLabel || "Details"}
        eyebrow={eyebrow}
        subtitle={description}
        headerActions={headerActions}
        footer={footer}
        maxWidth={PAGE_MAX_WIDTH[size]}
        zIndex={Math.max(zIndex, 180)}
        noPadding={noPadding}
        ariaLabel={ariaLabel || title}
      >
        {children}
      </AdminFullPageView>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 flex items-end sm:items-center justify-center"
          style={{ zIndex }}
        >
          <motion.button
            type="button"
            aria-label="Close dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: rich ? 0.2 : 0.12 }}
            onClick={onClose}
            className="admin-scrim absolute inset-0 cursor-default"
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel || title}
            aria-describedby={description ? `${ariaLabel || title || "dialog"}-desc` : undefined}
            initial={rich ? { opacity: 0, y: 28, scale: 0.98 } : { opacity: 0 }}
            animate={rich ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1 }}
            exit={rich ? { opacity: 0, y: 18, scale: 0.98 } : { opacity: 0 }}
            transition={springs.gentle}
            className={`admin-elevated relative w-full ${SIZE_CLASSES[size]} max-h-[92dvh] flex flex-col overflow-hidden rounded-t-[26px] sm:rounded-[26px] max-sm:rounded-b-none bg-[#FFFFFF] border-[0.75px] border-[#E8E5DF]`}
          >
            {(title || description) && (
              <div className="flex items-start justify-between gap-3 px-[22px] sm:px-6 pt-5 pb-4 border-b-[0.75px] border-[#F0EDE7] shrink-0 bg-[#FFFFFF]">
                <div className="min-w-0">
                  {title && (
                    <h2 className="as-headline-sm text-[#111110] leading-snug">
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p
                      id={`${ariaLabel || title || "dialog"}-desc`}
                      className="as-body-sm text-[#7D7C76] mt-1 leading-relaxed"
                    >
                      {description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-9 h-9 -mr-1 rounded-full bg-[#F1EFEA] flex items-center justify-center text-[#4A4A46] hover:text-[#111110] hover:bg-[#E8E5DF] cursor-pointer admin-focus shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </div>
            )}
            <div className={`overflow-y-auto admin-scroll bg-[#FFFFFF] ${noPadding ? "" : "px-[22px] sm:px-6 py-5"}`}>
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default AdminModalShell;
