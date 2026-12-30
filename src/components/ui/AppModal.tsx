import React, { useEffect, useId, useRef } from "react";
import { motion, AnimatePresence, animate, useDragControls, useMotionValue, useTransform } from "motion/react";
import { X } from "lucide-react";
import { triggerHaptic } from "../../utils/audioFeedback";
import { acquireBodyScrollLock } from "../../utils/bodyScrollLock";
import { motionGate, motionTokens, pageTransition, springs } from "../../lib/motion-tokens";
import { shouldDismissSwipe } from "../../utils/gesturePhysics";

export interface AppModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: React.ElementType;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "full";
  /** Presentation style: centered dialog (default) or bottom-edge sheet on mobile. */
  variant?: "dialog" | "sheet";
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export const AppModal: React.FC<AppModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon: Icon,
  maxWidth = "lg",
  variant = "dialog",
  children,
  footer,
  className = "",
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const previouslyFocusedRef = useRef<Element | null>(null);
  const prefersReduced = motionGate.prefersReduced();
  const isSheet = variant === "sheet";
  const dragControls = useDragControls();
  const sheetY = useMotionValue(0);
  const sheetBackdropOpacity = useTransform(sheetY, [0, 320], [1, 0.25]);
  const sheetReturnAnimRef = useRef<{ stop: () => void } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const maxWidthClasses = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
    "3xl": "max-w-3xl",
    full: "max-w-5xl",
  }[maxWidth];

  const handleClose = () => {
    sheetReturnAnimRef.current?.stop();
    sheetReturnAnimRef.current = null;
    triggerHaptic("light");
    onCloseRef.current();
  };

  // Keyboard Escape & Tab focusTrap listener for accessibility (WCAG 2.2)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        sheetReturnAnimRef.current?.stop();
        sheetReturnAnimRef.current = null;
        triggerHaptic("light");
        onCloseRef.current();
        return;
      }

      // Keyboard focusTrap for Tab / Shift+Tab cycling inside active modal
      if (e.key === "Tab" && modalRef.current) {
        const focusable = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const firstEl = focusable[0];
        const lastEl = focusable[focusable.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === firstEl) {
            e.preventDefault();
            lastEl.focus();
          }
        } else {
          if (document.activeElement === lastEl) {
            e.preventDefault();
            firstEl.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Move focus into the dialog on open, lock body scroll, restore on close.
  useEffect(() => {
    if (!isOpen) return;
    sheetReturnAnimRef.current?.stop();
    sheetReturnAnimRef.current = null;
    sheetY.set(0);
    previouslyFocusedRef.current = document.activeElement;
    const releaseScrollLock = acquireBodyScrollLock();
    const focusTimer = window.setTimeout(() => {
      const first = modalRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      (first ?? modalRef.current)?.focus();
    }, 0);
    return () => {
      sheetReturnAnimRef.current?.stop();
      sheetReturnAnimRef.current = null;
      window.clearTimeout(focusTimer);
      releaseScrollLock();
      const prev = previouslyFocusedRef.current as HTMLElement | null;
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [isOpen, sheetY]);

  const startSheetDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!isSheet || prefersReduced) return;
    if ((e.target as HTMLElement | null)?.closest?.("button, a, input, select, textarea")) return;
    sheetReturnAnimRef.current?.stop();
    sheetReturnAnimRef.current = null;
    dragControls.start(e);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className={`fixed inset-0 z-50 flex justify-center overflow-y-auto ${
            isSheet ? "items-end sm:items-center p-0 sm:p-5" : "items-center p-3 sm:p-5"
          }`}
        >
          {/* Backdrop */}
          <motion.div
            style={isSheet && !prefersReduced ? { opacity: sheetBackdropOpacity } : undefined}
            className="fixed inset-0"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: { duration: pageTransition.reducedFadeDuration, ease: motionTokens.easing.standard },
              }}
              transition={{ duration: prefersReduced ? pageTransition.reducedFadeDuration : motionTokens.duration.trackFade }}
              onClick={handleClose}
              className="fixed inset-0 bg-ink-900/60 dark:bg-black/80 md:backdrop-blur-xs"
            />
          </motion.div>

          {/* Modal Container */}
          <motion.div
            ref={modalRef}
            drag={isSheet && !prefersReduced ? "y" : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            style={isSheet && !prefersReduced ? { y: sheetY } : undefined}
            onDragStart={() => {
              sheetReturnAnimRef.current?.stop();
              sheetReturnAnimRef.current = null;
            }}
            onDragEnd={
              isSheet && !prefersReduced
                ? (_e, { offset, velocity }) => {
                    if (
                      offset.y > 0 &&
                      shouldDismissSwipe(offset.y, Math.max(0, velocity.y), 320)
                    ) {
                      handleClose();
                    } else {
                      sheetReturnAnimRef.current?.stop();
                      sheetReturnAnimRef.current = animate(sheetY, 0, springs.swipeReturn);
                    }
                  }
                : undefined
            }
            initial={
              prefersReduced
                ? { opacity: 0 }
                : isSheet
                ? { opacity: 0, y: 40 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              prefersReduced
                ? { opacity: 1 }
                : isSheet
                ? { opacity: 1, y: 0 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={{
              opacity: 0,
              y: prefersReduced ? 0 : isSheet ? 32 : 12,
              scale: prefersReduced || isSheet ? 1 : 0.96,
              transition: {
                duration: prefersReduced ? pageTransition.reducedFadeDuration : motionTokens.duration.fast,
                ease: motionTokens.easing.standard,
              },
            }}
            transition={prefersReduced ? { duration: pageTransition.reducedFadeDuration } : springs.swiftSmooth}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={`relative w-full ${maxWidthClasses} bg-[#F8FAFC] dark:bg-ink-900 ${
              isSheet ? "rounded-t-3xl sm:rounded-[28px]" : "rounded-3xl sm:rounded-[28px]"
            } border border-slate-200 dark:border-ink-600 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] z-10 ${className}`}
          >
            {/* Sheet Grab Handle */}
            {isSheet && (
              <div
                onPointerDown={startSheetDrag}
                data-testid="sheet-grab-handle"
                aria-hidden="true"
                className="flex justify-center pt-2.5 pb-1 bg-white/95 dark:bg-ink-800/95 shrink-0 touch-none cursor-grab active:cursor-grabbing sm:hidden"
              >
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-ink-600" />
              </div>
            )}

            {/* Modal Header */}
            {(title || Icon) && (
              <div
                onPointerDown={startSheetDrag}
                className={`px-5 py-4 sm:px-6 sm:py-4.5 bg-white/95 dark:bg-ink-800/95 md:backdrop-blur-xs border-b border-slate-200 dark:border-ink-600 flex items-center justify-between shrink-0 ${
                  isSheet && !prefersReduced ? "touch-none sm:touch-auto" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {Icon && (
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    {title && (
                      <h3 id={titleId} className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 tracking-tight truncate font-hindi">
                        {title}
                      </h3>
                    )}
                    {subtitle && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate mt-0.5">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-ink-600 flex items-center justify-center active:scale-95 transition-ui cursor-pointer shrink-0 ml-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>

            {/* Modal Footer */}
            {footer && (
              <div className="px-5 py-3.5 sm:px-6 sm:py-4 bg-white/95 dark:bg-ink-800/95 border-t border-slate-200 dark:border-ink-600 flex items-center justify-end gap-2.5 shrink-0 pb-[calc(14px+env(safe-area-inset-bottom,0px))]">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
