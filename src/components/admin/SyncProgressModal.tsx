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
    <AdminModalShell open onClose={onClose} title="Cloud Data Sync" size="md" noPadding>
      <div className="px-5 sm:px-6 py-5 space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs font-bold admin-text-2">
            <span className="truncate pr-2 flex items-center gap-2 min-w-0">
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 text-disha-purple dark:text-disha-purple-light ${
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
                  ? "bg-rose-500"
                  : progress.status === "success"
                    ? "bg-emerald-500"
                    : "bg-gradient-to-r from-disha-purple to-disha-purple-light"
              }`}
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold">
          <div className="p-2.5 rounded-xl admin-subtle">
            <p className="admin-text-3">Uploaded</p>
            <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {progress.uploadedRecords.toLocaleString("en-IN")}
            </p>
          </div>
          <div className="p-2.5 rounded-xl admin-subtle">
            <p className="admin-text-3">Failed</p>
            <p className="text-sm font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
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
          <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 rounded-[20px] flex items-center gap-3 font-bold text-xs border border-emerald-200/70 dark:border-emerald-900/40">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>All records synchronized successfully with Supabase Cloud Database!</span>
          </div>
        )}

        {(progress.status === "error" || progress.status === "partial_success") && (
          <div className="p-4 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-300 rounded-[20px] space-y-2 text-xs border border-rose-200/70 dark:border-rose-900/40">
            <div className="flex items-center gap-2 font-black text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>
                {progress.status === "error" ? "Sync Encountered Issues" : "Partial Sync Complete"}
              </span>
            </div>
            {progress.errorDetails && progress.errorDetails.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 font-mono text-[11px] text-rose-700 dark:text-rose-400 max-h-28 overflow-y-auto admin-scroll">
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
            className="w-full min-h-[44px] py-3 bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.98] text-white rounded-2xl font-bold text-xs uppercase tracking-wider transition-ui cursor-pointer admin-focus shadow-[0_2px_10px_-2px_rgba(112,69,216,0.5)]"
          >
            Done
          </button>
        )}
      </div>
    </AdminModalShell>
  );
};

export default SyncProgressModal;
