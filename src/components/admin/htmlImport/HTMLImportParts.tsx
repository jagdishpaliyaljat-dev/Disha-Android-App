import * as React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { HtmlImportSummary } from "../../../utils/htmlMcqParser";

export interface HTMLImportSuccessInfo {
  count: number;
  batchId: string;
  destinationName?: string;
  cloudSynced?: boolean;
  warningMessage?: string;
}

export const HTMLImportSuccessScreen: React.FC<{
  info: HTMLImportSuccessInfo;
  onImportAnother: () => void;
  onClose: () => void;
}> = ({ info, onImportAnother, onClose }) => (
  <div className="p-8 flex flex-col items-center justify-center text-center space-y-4 my-auto">
    {info.cloudSynced === false ? (
      <div className="w-16 h-16 rounded-full bg-[#FBF2E1] text-[#9E6312] flex items-center justify-center">
        <AlertTriangle className="w-9 h-9" />
      </div>
    ) : (
      <div className="w-16 h-16 rounded-full bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center">
        <CheckCircle2 className="w-9 h-9" />
      </div>
    )}
    <div className="space-y-1">
      <h3 className="text-xl font-bold text-[#111110]">
        {info.cloudSynced === false
          ? "Saved Locally Only (Cloud Sync Pending)"
          : "Import Completed Successfully!"}
      </h3>
      <p className="text-sm text-[#7D7C76] max-w-md">
        {info.cloudSynced === false ? (
          <>
            Saved <span className="font-bold text-[#9E6312]">{info.count} MCQs</span> locally in{" "}
            {info.destinationName || "your Question Bank"}, but Supabase cloud sync did not complete.
          </>
        ) : (
          <>
            Successfully saved <span className="font-bold text-[#0E5A46]">{info.count} MCQs</span> directly to{" "}
            {info.destinationName || "your Question Bank"}.
          </>
        )}
      </p>
      {info.warningMessage && (
        <p className="text-xs text-[#9E6312] bg-[#FBF2E1] border border-[#E8D5B0] rounded-xl px-3 py-2 max-w-md mx-auto mt-2">
          {info.warningMessage}
        </p>
      )}
      <p className="text-xs text-[#AAA8A1] font-mono pt-1">Batch ID: {info.batchId}</p>
    </div>

    <div className="pt-4 flex items-center gap-3">
      <button
        onClick={onImportAnother}
        className="px-4 py-2 text-xs font-bold text-[#4A4A46] bg-[#F1EFEA] hover:bg-[#E8E5DF] rounded-xl transition-ui cursor-pointer"
      >
        Import Another HTML File
      </button>
      <button
        onClick={onClose}
        className="px-5 py-2 text-xs font-bold text-white bg-[#111110] hover:bg-[#111110] rounded-xl transition-ui cursor-pointer"
      >
        Done &amp; Close
      </button>
    </div>
  </div>
);

export const HTMLImportStatsCards: React.FC<{ summary: HtmlImportSummary }> = ({ summary }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
    <div className="p-3 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl">
      <span className="text-[10px] font-bold uppercase text-[#AAA8A1] block">Total Detected</span>
      <span className="text-xl font-black text-[#111110]">{summary.totalDetected}</span>
    </div>

    <div className="p-3 bg-[#EAF2EF]/60 border border-[#C9DDD5] rounded-xl">
      <span className="text-[10px] font-bold uppercase text-[#0E5A46] block">Valid Ready</span>
      <span className="text-xl font-black text-[#093E30]">{summary.validCount}</span>
    </div>

    <div className="p-3 bg-[#FBF2E1]/60 border border-[#E8D5B0] rounded-xl">
      <span className="text-[10px] font-bold uppercase text-[#9E6312] block">Duplicates</span>
      <span className="text-xl font-black text-[#9E6312]">{summary.duplicateCount}</span>
    </div>

    <div className="p-3 bg-[#FCEEEB]/60 border border-[#EBC8C0] rounded-xl">
      <span className="text-[10px] font-bold uppercase text-[#B8422B] block">Invalid / Missing</span>
      <span className="text-xl font-black text-[#B8422B]">{summary.invalidCount}</span>
    </div>
  </div>
);
