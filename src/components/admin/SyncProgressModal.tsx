import * as React from "react";
import { CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { AdminModalShell } from "./AdminModalShell";

export interface SyncProgressState {
  status: "idle" | "validating" | "syncing" | "success" | "partial_success" | "error";
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  existingRecords: number;
  uploadedRecords: number;
  updatedRecords: number;
  skippedRecords: number;
  deletedRecords?: number;
  failedRecords: number;
  currentBatch: number;
  totalBatches: number;
  progressPercentage: number;
  currentStatusMessage: string;
  errorDetails: string[];
}

export const SyncProgressModal: React.FC<{
  progress: SyncProgressState | null;
  onClose: () => void;
}> = ({ progress, onClose }) => {
  if (!progress) return null;

  const isFinished =
    progress.status === "success" ||
    progress.status === "partial_success" ||
    progress.status === "error";
  const pct = Math.max(0, Math.min(100, progress.progressPercentage));

  return (
    <AdminModalShell open onClose={onClose} presentation="page" eyebrow="Cloud Sync" title="Cloud Data Sync" size="md" noPadding>
      <div className="px-5 sm:px-6 py-5 space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs font-bold admin-text-2">
            <span className="truncate pr-2 flex items-center gap-2 min-w-0">
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 text-[#0E5A46] ${
 !isFinished ? "animate-spin" : ""
 }`}
                aria-hidden="true"
              />
              <span className="truncate">{progress.currentStatusMessage}</span>
            </span>
            <span className="tabular-nums shrink-0" aria-live="polite">
              {pct}%
            </span>
          </div>
          {/* Determinate bar via scaleX transform (compositor-only, no layout anim) */}
          <div
            className="w-full h-2.5 admin-subtle rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Sync progress"
          >
            <div
              className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-out ${
 progress.status === "error"
 ? "bg-[#B8422B]"
 : progress.status === "success"
 ? "bg-[#1F8A68]"
 : ""
 }`}
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold">
          <div className="p-2.5 rounded-xl admin-subtle">
            <p className="admin-text-3">Uploaded</p>
            <p className="text-sm font-black text-[#0E5A46] tabular-nums mt-0.5">
              {progress.uploadedRecords.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="p-2.5 rounded-xl admin-subtle">
            <p className="admin-text-3">Failed</p>
            <p className="text-sm font-black text-[#B8422B] tabular-nums mt-0.5">
              {progress.failedRecords.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="p-2.5 rounded-xl admin-subtle">
            <p className="admin-text-3">Total</p>
            <p className="text-sm font-black admin-text-1 tabular-nums mt-0.5">
              {progress.totalRecords.toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        {progress.status === "success" && (
          <div className="p-4 bg-[#EAF2EF] text-[#093E30] rounded-[20px] flex items-center gap-3 font-bold text-xs border border-[#C9DDD5]/70">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-[#0E5A46]" aria-hidden="true" />
            <span>All records synchronized successfully with Supabase Cloud Database!</span>
          </div>
        )}

        {(progress.status === "error" || progress.status === "partial_success") && (
          <div className="p-4 bg-[#FCEEEB] text-[#B8422B] rounded-[20px] space-y-2 text-xs border border-[#EBC8C0]/70">
            <div className="flex items-center gap-2 font-black text-[#B8422B]">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {progress.status === "error" ? "Sync Encountered Issues" : "Partial Sync Complete"}
              </span>
            </div>
            {progress.errorDetails && progress.errorDetails.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 font-mono text-[11px] text-[#B8422B] max-h-28 overflow-y-auto admin-scroll">
                {progress.errorDetails.slice(0, 5).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {isFinished && (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] py-3 bg-[#111110] hover:bg-[#111110] active:scale-[0.98] text-white rounded-2xl font-bold text-xs uppercase tracking-wider transition-ui cursor-pointer admin-focus"
          >
            Done
          </button>
        )}
      </div>
    </AdminModalShell>
  );
};

export default SyncProgressModal;
