import React, { useState } from "react";
import {
  Clock,
  Send,
  AlertTriangle,
  RefreshCw,
  Search,
  CheckCircle2,
  Bell,
  ArrowRight,
  TrendingDown,
} from "lucide-react";
import { AbandonedCheckoutRecord } from "../../../types/monetization";
import { sendRecoveryAlert } from "../../../services/payment/monetizationService";

interface AbandonedCheckoutTabProps {
  checkouts: AbandonedCheckoutRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const AbandonedCheckoutTab: React.FC<AbandonedCheckoutTabProps> = ({
  checkouts,
  isLoading,
  onRefresh,
  showToast,
}) => {
  const [search, setSearch] = useState("");
  const [sendingId, setSendingId] = useState<string | null>(null);

  const total = checkouts.length;
  const unrecovered = checkouts.filter((c) => c.recovery_status === "UNRECOVERED").length;
  const recovered = checkouts.filter((c) => c.recovery_status === "CONVERTED").length;

  const handleSendAlert = async (c: AbandonedCheckoutRecord) => {
    setSendingId(c.id);
    const res = await sendRecoveryAlert(c.id);
    setSendingId(null);
    if (res.success) {
      showToast("रिकवरी सूचना छात्र को सफलतापूर्वक भेजी गई!");
      onRefresh();
    } else {
      showToast(res.error || "नोटिफिकेशन भेजने में त्रुटि हुई", "error");
    }
  };

  const filtered = checkouts.filter((c) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      (c.user_email || "").toLowerCase().includes(term) ||
      (c.user_name || "").toLowerCase().includes(term) ||
      c.plan_id.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingDown className="w-5 h-5 text-rose-500" />
            Abandoned Checkout & Drop-Off Funnel Recovery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track students who initiated pass checkout but did not complete payment. Send automated reminders to recover lost revenue.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-xl hover:bg-slate-50 dark:hover:bg-[#241D48] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Funnel Stages Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-slate-400 font-semibold">Total Drop-Offs</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{total}</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-amber-500 font-semibold">Awaiting Recovery</div>
          <div className="text-2xl font-black text-amber-500 mt-1">{unrecovered}</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-[#7045D8] font-semibold">Reminded</div>
          <div className="text-2xl font-black text-[#7045D8] mt-1">
            {checkouts.filter((c) => c.recovery_status === "NOTIFICATION_SENT").length}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-emerald-500 font-semibold">Recovered (Converted)</div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{recovered}</div>
        </div>
      </div>

      {/* Abandoned Checkouts Table */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#31275E]">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name or email..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Plan & Amount</th>
                <th className="py-3 px-4">Drop-off Stage</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Time Elapsed</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#241D48]">
              {filtered.length > 0 ? (
                filtered.map((c) => {
                  const created = new Date(c.created_at).getTime();
                  const hoursAgo = Math.round((Date.now() - created) / (1000 * 60 * 60));

                  return (
                    <tr key={c.id} className="hover:bg-slate-50/50 dark:hover:bg-[#1B1536]">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{c.user_name || "Aspirant"}</div>
                        <div className="text-[11px] text-slate-400">{c.user_email || c.user_id}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white text-sm">₹{c.amount}</div>
                        <div className="text-[10px] text-slate-400 uppercase">{c.plan_id.replace(/_/g, " ")}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[10px]">
                          {c.drop_stage}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            c.recovery_status === "CONVERTED"
                              ? "bg-emerald-100 text-emerald-700"
                              : c.recovery_status === "NOTIFICATION_SENT"
                              ? "bg-[#EDE9FE] text-[#5B32BF]"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {c.recovery_status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                        {hoursAgo > 24 ? `${Math.round(hoursAgo / 24)} days ago` : `${hoursAgo}h ago`}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {c.recovery_status === "UNRECOVERED" && (
                          <button
                            onClick={() => handleSendAlert(c)}
                            disabled={sendingId === c.id}
                            className="flex items-center gap-1.5 ml-auto px-2.5 py-1 text-[11px] font-bold text-white bg-[#7045D8] hover:bg-[#7045D8] rounded-lg shadow-xs cursor-pointer"
                          >
                            <Bell className="w-3 h-3" />
                            {sendingId === c.id ? "Sending..." : "Send Reminder"}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-400">
                    No abandoned checkouts recorded.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
