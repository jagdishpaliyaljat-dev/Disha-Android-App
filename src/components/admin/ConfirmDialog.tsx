import * as React from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { InlineSpinner } from "../ui/LoadingScreen";
import { AdminModalShell } from "./AdminModalShell";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDeleting?: boolean;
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
  onConfirm,
  onClose,
}) => {
  const handleClose = React.useCallback(() => {
    if (!isDeleting) onClose();
  }, [isDeleting, onClose]);

  return (
    <AdminModalShell
      open={isOpen}
      onClose={handleClose}
      title={title}
      size="sm"
      zIndex={1200}
      noPadding
    >
      <div className="px-5 sm:px-6 py-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/10 text-disha-purple dark:text-disha-purple-light ring-1 ring-inset ring-disha-purple/20 dark:ring-disha-purple-light/20 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs admin-text-2 font-medium leading-relaxed">{message}</p>
        </div>
      </div>

      <div className="px-5 sm:px-6 py-4 admin-subtle border-t admin-border flex items-center gap-3">
        <button
          type="button"
          onClick={handleClose}
          disabled={isDeleting}
          className="flex-1 min-h-[40px] py-2 text-xs font-bold admin-text-2 hover:text-[var(--disha-text-primary)] transition-colors cursor-pointer disabled:opacity-50 admin-focus rounded-xl"
        >
          {cancelText}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isDeleting}
          aria-busy={isDeleting}
          className="flex-1 min-h-[40px] py-2.5 bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.98] text-white rounded-xl text-xs font-bold shadow-[0_2px_10px_-2px_rgba(112,69,216,0.5)] transition-ui flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer admin-focus"
        >
          {isDeleting ? <InlineSpinner size="xs" /> : <Trash2 className="w-4 h-4" aria-hidden="true" />}
          <span>{confirmText}</span>
        </button>
      </div>
    </AdminModalShell>
  );
};

export default ConfirmDialog;
