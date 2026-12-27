import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { AdminModalShell } from "./AdminModalShell";

export const SyncConfirmationModal: React.FC<{
  itemCount: number;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ itemCount, onConfirm, onClose }) => {
  return (
    <AdminModalShell open onClose={onClose} title="Confirm Sync" size="sm" noPadding>
      <div className="px-5 sm:px-6 py-5 space-y-4">
        <div className="p-4 bg-[#EAF2EF] rounded-[20px] border border-[#0E5A46]/20 space-y-2">
          <div className="flex items-center gap-2 text-[#0E5A46] font-bold text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Cloud Sync Confirmation</span>
          </div>
          <p className="text-xs admin-text-2 leading-relaxed">
            You are about to synchronize <strong className="font-black admin-text-1">{itemCount}</strong>{" "}
            records to Supabase PostgreSQL cloud database.
          </p>
        </div>

        <button
          type="button"
          onClick={onConfirm}
          className="w-full min-h-[44px] py-3 bg-[#111110] hover:bg-[#111110] active:scale-[0.98] text-white rounded-2xl font-black text-sm transition-ui cursor-pointer admin-focus"
        >
          Proceed with Sync
        </button>
      </div>
    </AdminModalShell>
  );
};

export default SyncConfirmationModal;
