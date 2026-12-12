import React, { useState } from "react";
import {
  ShieldCheck,
  Search,
  Filter,
  RefreshCw,
  Clock,
  Eye,
  Activity,
  Terminal,
} from "lucide-react";
import { PaymentAuditRecord } from "../../../types/monetization";

interface MonetizationAuditTabProps {
  auditLogs: PaymentAuditRecord[];
  isLoading: boolean;
  onRefresh: () => void;
}

export const MonetizationAuditTab: React.FC<MonetizationAuditTabProps> = ({
  auditLogs,
  isLoading,
  onRefresh,
}) => {
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [selectedLog, setSelectedLog] = useState<PaymentAuditRecord | null>(null);

  const filteredLogs = auditLogs.filter((log) => {
    if (sourceFilter !== "ALL" && log.source !== sourceFilter) return false;
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      log.event_type.toLowerCase().includes(term) ||
      (log.order_id || "").toLowerCase().includes(term) ||
      (log.user_id || "").toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#7045D8]" />
            Payment Audit Trail & System Security Logs
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Immutable server-side audit records of every order state change, refund, reconciliation, and admin override.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-xl hover:bg-slate-50 dark:hover:bg-[#251C48] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
          Refresh Logs
        </button>
      </div>

      {/* Audit Log Table */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#31275E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl overflow-x-auto no-scrollbar">
            {(["ALL", "ADMIN", "WEBHOOK", "API", "SYSTEM"] as const).map((src) => (
              <button
                key={src}
                onClick={() => setSourceFilter(src)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  sourceFilter === src
                    ? "bg-white dark:bg-[#1B1536] text-[#7045D8] shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {src}
              </button>
            ))}
          </div>

          <div className="relative max-w-sm flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by event or order ID..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Event Type</th>
                <th className="py-3 px-4">Order / User Reference</th>
                <th className="py-3 px-4">Status Transition</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#251C48]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#7045D8] mb-2" />
                    Loading audit trail...
                  </td>
                </tr>
              ) : filteredLogs.length > 0 ? (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-[#1f183d]">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white text-[11px]">
                      {log.event_type}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300 text-[11px]">
                      {log.order_id || log.user_id || "N/A"}
                    </td>
                    <td className="py-3.5 px-4">
                      {log.previous_status || log.new_status ? (
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {log.previous_status || "—"} → <strong className="text-emerald-600">{log.new_status || "—"}</strong>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-[10px] font-extrabold uppercase bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-700 dark:text-slate-300">
                        {log.source}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                      {new Date(log.created_at).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {log.details && Object.keys(log.details).length > 0 && (
                        <button
                          onClick={() => setSelectedLog(log)}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          title="View JSON Payload"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-400">
                    No payment audit logs found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* JSON Inspector Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-lg rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#31275E] pb-3">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                Audit Event Payload ({selectedLog.event_type})
              </h3>
              <button
                onClick={() => setSelectedLog(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <pre className="p-3 bg-slate-900 text-emerald-400 font-mono text-xs rounded-xl overflow-x-auto max-h-80">
              {JSON.stringify(selectedLog.details, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
