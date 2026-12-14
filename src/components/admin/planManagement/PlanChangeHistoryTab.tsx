import React, { useState, useEffect } from "react";
import {
  History,
  RotateCw,
  Search,
  CheckCircle2,
  Calendar,
  User,
  Tag,
  ChevronDown,
  ChevronRight,
  FileCode,
} from "lucide-react";
import { PlanAuditLog } from "../../../types/planManagement";
import { fetchPlanAuditLogs } from "../../../services/payment/planManagementService";
import { triggerHaptic } from "../../../utils/audioFeedback";

export const PlanChangeHistoryTab: React.FC = () => {
  const [logs, setLogs] = useState<PlanAuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const loadLogs = async () => {
    setIsLoading(true);
    triggerHaptic("light");
    try {
      const data = await fetchPlanAuditLogs(50);
      setLogs(data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const toggleExpand = (id: string) => {
    triggerHaptic("light");
    setExpandedLogId(expandedLogId === id ? null : id);
  };

  const getActionBadge = (action: string) => {
    switch (action) {
      case "PLAN_CREATE":
        return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
      case "PLAN_UPDATE":
        return "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light border-disha-purple/20";
      case "PLAN_ARCHIVE":
        return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
      case "FEATURE_MATRIX_UPDATE":
        return "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20";
      case "FREE_PLAN_UPDATE":
        return "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light border-disha-purple/20";
      case "PRICING_CHANGE":
        return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20";
      default:
        return "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300";
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <History className="w-5 h-5 text-violet-500" />
            <span>प्लान व परमिशन बदलाव इतिहास (Plan Change Audit History)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            प्रत्येक मूल्य परिवर्तन, फ़ीचर परमिशन अपडेट और प्लान आर्काइव का अपरिवर्तनीय ऑडिट ट्रेल।
          </p>
        </div>

        <button
          onClick={loadLogs}
          disabled={isLoading}
          className="p-2.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          title="Refresh History"
        >
          <RotateCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 shadow-xs overflow-hidden">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            {isLoading ? "ऑडिट लॉग्स लोड हो रहे हैं..." : "कोई हालिया ऑडिट रिकॉर्ड नहीं मिला।"}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {logs.map((log) => {
              const isExpanded = expandedLogId === log.id;
              return (
                <div key={log.id} className="p-4 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors">
                  <div
                    onClick={() => toggleExpand(log.id)}
                    className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <button className="p-1 text-slate-400">
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getActionBadge(
                              log.action
                            )}`}
                          >
                            {log.action}
                          </span>
                          <span className="text-xs font-bold text-slate-800 dark:text-white">
                            टारगेट: {log.targetId}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          द्वारा: {log.performedByEmail || "admin"}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-400 shrink-0">
                      {new Date(log.createdAt).toLocaleString("hi-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pl-8 pr-2">
                      <div className="p-3 rounded-[20px] bg-slate-900 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-60 no-scrollbar">
                        <pre>{JSON.stringify(log.details, null, 2)}</pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
