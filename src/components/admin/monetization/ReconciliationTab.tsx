import React, { useState } from "react";
import {
  RotateCcw,
  Search,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Zap,
  Clock,
  Play,
  Activity,
} from "lucide-react";
import {
  runBatchReconciliation,
  fetchPaymentAuditLogs,
} from "../../../services/payment/monetizationService";
import { reconcileAdminOrder } from "../../../services/payment/upiPaymentService";
import { BatchReconcileSummary, PaymentAuditRecord } from "../../../types/monetization";

interface ReconciliationTabProps {
  showToast: (msg: string, type?: "success" | "error") => void;
  onRefreshOrders: () => void;
}

export const ReconciliationTab: React.FC<ReconciliationTabProps> = ({
  showToast,
  onRefreshOrders,
}) => {
  const [singleOrderId, setSingleOrderId] = useState("");
  const [isReconcilingSingle, setIsReconcilingSingle] = useState(false);
  const [singleResult, setSingleResult] = useState<{ success: boolean; message: string } | null>(null);

  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [batchSummary, setBatchSummary] = useState<BatchReconcileSummary | null>(null);

  const [auditLogs, setAuditLogs] = useState<PaymentAuditRecord[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  const handleSingleReconcile = async () => {
    if (!singleOrderId.trim()) {
      showToast("कृपया ऑर्डर आईडी दर्ज करें", "error");
      return;
    }
    setIsReconcilingSingle(true);
    setSingleResult(null);
    const res = await reconcileAdminOrder(singleOrderId.trim());
    setIsReconcilingSingle(false);

    if (res.success) {
      setSingleResult({
        success: true,
        message: res.alreadyPaid
          ? "यह ऑर्डर पहले से PAID स्थिति में है।"
          : "गेटवे से पुष्टि हो गई! भुगतान सफल रहा और VIP पास सक्रिय हो गया।",
      });
      showToast("ऑर्डर सफलतापूर्वक रीकंसाइल हो गया!");
      onRefreshOrders();
    } else {
      setSingleResult({
        success: false,
        message: res.error || "Cashfree गेटवे पर यह ऑर्डर PAID स्थिति में नहीं है।",
      });
      showToast(res.error || "रीकंसाइलेशन असफल रहा", "error");
    }
  };

  const handleRunBatch = async () => {
    setIsRunningBatch(true);
    setBatchSummary(null);
    const res = await runBatchReconciliation();
    setIsRunningBatch(false);

    if (res.success && res.summary) {
      setBatchSummary(res.summary);
      showToast(`बैच रीकंसाइलेशन पूर्ण: ${res.summary.activated} ऑर्डर्स सक्रिय किए गए`);
      onRefreshOrders();
    } else {
      showToast(res.error || "बैच रीकंसाइलेशन में त्रुटि हुई", "error");
    }
  };

  const loadReconcileLogs = async () => {
    setIsLoadingLogs(true);
    const logs = await fetchPaymentAuditLogs({ source: "ADMIN" }, 30);
    setAuditLogs(logs.filter((l) => l.event_type.includes("RECONCILE")));
    setIsLoadingLogs(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <RotateCcw className="w-5 h-5 text-[#7045D8]" />
          Automated Payment Recovery & Reconciliation Center
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Synchronize pending checkouts directly with Cashfree bank status to recover dropped or delayed student payments.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Automated Batch Scanner */}
        <div className="p-6 bg-white dark:bg-[#1B1536] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] rounded-xl">
              <Zap className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Automated Batch Gateway Scanner
              </h3>
              <p className="text-[11px] text-slate-500">
                Scans all pending orders older than 2 mins & verifies with Cashfree API
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300">
            Students who completed UPI payments in PhonePe/GPay but closed the browser before callback will have their VIP Pass automatically unlocked here.
          </p>

          <button
            onClick={handleRunBatch}
            disabled={isRunningBatch}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl shadow-md transition-ui cursor-pointer disabled:opacity-50"
          >
            <Play className={`w-4 h-4 ${isRunningBatch ? "animate-spin" : ""}`} />
            {isRunningBatch ? "Scanning Cashfree Gateway Orders..." : "Run Batch Reconciliation Now"}
          </button>

          {batchSummary && (
            <div className="p-4 bg-slate-50 dark:bg-[#130E26] rounded-[20px] border border-slate-200 dark:border-[#31275E] space-y-2 text-xs">
              <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                <span>Batch Scan Summary</span>
                <span className="text-emerald-500">Completed</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="text-center p-2 bg-white dark:bg-[#1B1536] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60">
                  <div className="text-[10px] text-slate-400">Scanned</div>
                  <div className="font-black text-slate-800 dark:text-white text-sm">{batchSummary.scanned}</div>
                </div>
                <div className="text-center p-2 bg-white dark:bg-[#1B1536] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60">
                  <div className="text-[10px] text-emerald-500 font-bold">Recovered</div>
                  <div className="font-black text-emerald-600 text-sm">{batchSummary.activated}</div>
                </div>
                <div className="text-center p-2 bg-white dark:bg-[#1B1536] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60">
                  <div className="text-[10px] text-slate-400">Pending</div>
                  <div className="font-black text-slate-600 dark:text-slate-300 text-sm">{batchSummary.pending}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Single Order Direct Lookup */}
        <div className="p-6 bg-white dark:bg-[#1B1536] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-[#F5F0FF] dark:bg-[#2E1065]/40 text-[#7045D8] rounded-xl">
              <Search className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Individual Order Verification
              </h3>
              <p className="text-[11px] text-slate-500">
                Direct lookup on Cashfree PG for a specific order ID
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Order Reference (e.g. DPYQ_1700000000_abcd)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={singleOrderId}
                onChange={(e) => setSingleOrderId(e.target.value.trim())}
                placeholder="Enter exact Order ID..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white font-mono"
              />
              <button
                onClick={handleSingleReconcile}
                disabled={isReconcilingSingle}
                className="px-4 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl transition-ui cursor-pointer disabled:opacity-50"
              >
                {isReconcilingSingle ? "Checking..." : "Reconcile"}
              </button>
            </div>
          </div>

          {singleResult && (
            <div
              className={`p-3.5 rounded-[20px] border text-xs flex items-start gap-2.5 ${
                singleResult.success
                  ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800"
              }`}
            >
              {singleResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <div className="font-medium leading-relaxed">{singleResult.message}</div>
            </div>
          )}

          <div className="p-3.5 bg-slate-50 dark:bg-[#130E26] rounded-[20px] border border-slate-200/80 dark:border-[#2D2355] text-[11px] text-slate-500 space-y-1">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              Security Guarantee:
            </div>
            <div>
              Reconciliation queries Cashfree's authoritative server. An admin click alone can NEVER activate an unpaid order without gateway proof.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
