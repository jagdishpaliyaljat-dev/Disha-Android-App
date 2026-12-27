import * as React from "react";
import { AlertTriangle, CheckCircle2, Trash2 } from "lucide-react";
import { InlineSpinner } from "../ui/LoadingScreen";
import { AdminModalShell } from "./AdminModalShell";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDeleting?: boolean;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Shared admin confirm dialog on the premium AdminModalShell —
 * token colors for Light/Dark/AMOLED, spring enter/exit, Escape handling.
 * Kept API-identical for all existing callers.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = "Delete",
  cancelText = "Cancel",
  isDeleting = false,
  tone = "danger",
  onConfirm,
  onClose,
}) => {
  const handleClose = React.useCallback(() => {
    if (!isDeleting) onClose();
  }, [isDeleting, onClose]);

  const isPrimary = tone === "primary";

  return (
    <AdminModalShell
      open={isOpen}
      onClose={handleClose}
      title={title}
      size="sm"
      zIndex={1200}
      noPadding
    >
      <div className="px-[22px] sm:px-6 py-5 space-y-4">
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 ${
              isPrimary
                ? "bg-[#EAF2EF] text-[#0E5A46]"
                : "bg-[#FCEEEB] text-[#B8422B]"
            }`}
          >
            {isPrimary ? (
              <CheckCircle2 className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
            )}
          </div>
          <p className="as-body-md text-[#4A4A46] leading-relaxed whitespace-pre-line">{message}</p>
        </div>
      </div>

      <div className="px-[22px] sm:px-6 py-4 bg-[#FAF9F7] border-t-[0.75px] border-[#F0EDE7] flex items-center gap-3">
        <button
          type="button"
          onClick={handleClose}
          disabled={isDeleting}
          className="flex-1 min-h-[44px] py-2 as-btn-secondary rounded-full as-label-lg cursor-pointer disabled:opacity-50 admin-focus"
        >
          {cancelText}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isDeleting}
          aria-busy={isDeleting}
          className="flex-1 min-h-[44px] py-2.5 as-btn-primary active:scale-[0.98] rounded-full as-label-lg flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer admin-focus"
        >
          {isDeleting ? (
            <InlineSpinner size="xs" />
          ) : isPrimary ? (
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{confirmText}</span>
        </button>
      </div>
    </AdminModalShell>
  );
};

export default ConfirmDialog;
