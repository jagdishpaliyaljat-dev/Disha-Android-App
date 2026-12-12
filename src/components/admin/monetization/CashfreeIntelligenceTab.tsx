import React, { useState } from "react";
import {
  Zap,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  AlertTriangle,
  Search,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  ArrowUpRight,
  ExternalLink,
  Copy,
} from "lucide-react";
import { OrderRecord, AbandonedCheckoutRecord } from "../../../types/monetization";
import { computeCashfreeIntelligence } from "../../../services/payment/monetizationIntelligenceService";
import { reconcileAdminOrder } from "../../../services/payment/upiPaymentService";

interface CashfreeIntelligenceTabProps {
  orders: OrderRecord[];
  abandonedCheckouts: AbandonedCheckoutRecord[];
  onRefreshOrders: () => void;
  onNavigateTab: (tab: string) => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail?: string;
}

export const CashfreeIntelligenceTab: React.FC<CashfreeIntelligenceTabProps> = ({
  orders,
  abandonedCheckouts,
  onRefreshOrders,
  onNavigateTab,
  showToast,
}) => {
  const [verifyOrderId, setVerifyOrderId] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [searchLog, setSearchLog] = useState("");

  const intel = computeCashfreeIntelligence(orders, abandonedCheckouts);
  const { successfulCount, failedCount, pendingCount, abandonedCount, duplicateOrders, webhookHealth, recentGatewayLogs } = intel;

  const handleVerifyOrder = async () => {
    if (!verifyOrderId.trim()) {
      showToast("कृपया ऑर्डर आईडी दर्ज करें", "error");
      return;
    }
    setIsVerifying(true);
    try {
      const res = await reconcileAdminOrder(verifyOrderId.trim());
      setIsVerifying(false);
      if (res.success) {
        showToast(`ऑर्डर सत्यापित! स्थिति: ${res.status || "सफल"}`);
        onRefreshOrders();
      } else {
        showToast(res.error || "ऑर्डर सत्यापन विफल", "error");
      }
    } catch (e: any) {
      setIsVerifying(false);
      showToast(e?.message || "गेटवे से कनेक्ट करने में त्रुटि", "error");
    }
  };

  const filteredLogs = recentGatewayLogs.filter((log) => {
    if (!searchLog) return true;
    const term = searchLog.toLowerCase();
    return (
      (log.order_id || "").toLowerCase().includes(term) ||
      (log.cf_payment_id || "").toLowerCase().includes(term) ||
      (log.user_email || "").toLowerCase().includes(term) ||
      (log.utr_number || "").toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-emerald-900/10 via-teal-900/10 to-transparent rounded-[20px] border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-emerald-600 text-white rounded-lg">
              <Zap className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Cashfree Payment Intelligence & Gateway Command
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time webhook health, duplicate order detection, and gateway reconciliation logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateTab("reconcile")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#7045D8] text-white text-xs font-bold rounded-xl hover:bg-[#6035C8] transition-all cursor-pointer shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Batch Reconciliation</span>
          </button>
        </div>
      </div>

      {/* KPI Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Successful Payments</span>
            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-600">
            {successfulCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">100% verified & activated</div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Failed Payments</span>
            <span className="p-1.5 bg-rose-50 dark:bg-rose-950/40 text-rose-500 rounded-lg">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-rose-500">
            {failedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Bank or UPI dropoffs</div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Pending Verification</span>
            <span className="p-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-500 rounded-lg">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-amber-500">
            {pendingCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Awaiting bank settlement</div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Abandoned Checkouts</span>
            <span className="p-1.5 bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[#7045D8]">
            {abandonedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Drop-off recovery candidates</div>
        </div>
      </div>

      {/* Duplicate Payment Detector Card */}
      {duplicateOrders.length > 0 ? (
        <div className="p-5 bg-rose-50/70 dark:bg-rose-950/20 rounded-[20px] border border-rose-200 dark:border-rose-900/40 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-600" />
              <h3 className="text-sm font-bold text-rose-900 dark:text-rose-300">
                Duplicate Orders Detected ({duplicateOrders.length})
              </h3>
            </div>
            <span className="text-xs font-bold text-rose-600">Possible Double-Billing</span>
          </div>
          <p className="text-xs text-rose-700 dark:text-rose-400">
            The scanner found transactions from the same student for the same plan within 15 minutes of each other:
          </p>

          <div className="space-y-2">
            {duplicateOrders.map((dup, idx) => (
              <div
                key={idx}
                className="p-3 bg-white dark:bg-[#1B1536] rounded-xl border border-rose-100 dark:border-rose-900/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {dup.userEmail || dup.userId} — ₹{dup.amount}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Order A: <span className="font-mono text-[#7045D8]">{dup.orderId1}</span> | Order B:{" "}
                    <span className="font-mono text-[#7045D8]">{dup.orderId2}</span> ({dup.timeDiffMinutes} min apart)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onNavigateTab("refunds")}
                    className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg transition-all cursor-pointer shadow-xs"
                  >
                    Open Refunds Desk
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-[20px] border border-emerald-200/50 dark:border-emerald-900/30 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="font-bold text-emerald-900 dark:text-emerald-300">
              Duplicate Payment Scan Clean: Zero double-billing anomalies detected.
            </span>
          </div>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
            All orders uniquely indexed
          </span>
        </div>
      )}

      {/* Webhook Delivery Health & Instant Order Verification Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Webhook Delivery Health */}
        <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-500" />
            Cashfree Webhook Delivery Status
          </h3>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#2D2355]">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Total Webhooks</div>
              <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                {webhookHealth.totalReceived}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#2D2355]">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Delivered</div>
              <div className="text-lg font-black text-emerald-600 mt-0.5">
                {webhookHealth.successfulDelivery}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#2D2355]">
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Success Rate</div>
              <div className="text-lg font-black text-[#7045D8] mt-0.5">
                {webhookHealth.successRate}%
              </div>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Last Webhook Event:</span>
            <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
              {webhookHealth.lastEventType || "PAYMENT_SUCCESS"}
            </span>
          </div>
        </div>

        {/* Instant Order Verification */}
        <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Search className="w-4 h-4 text-[#7045D8]" />
            Instant Cashfree Order Lookup & Verification
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lookup any order directly with Cashfree PG to verify real-time status and sync subscription.
          </p>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              placeholder="e.g. ord_20261129_abc123"
              value={verifyOrderId}
              onChange={(e) => setVerifyOrderId(e.target.value)}
              className="flex-1 px-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs font-mono text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-[#7045D8]"
            />
            <button
              onClick={handleVerifyOrder}
              disabled={isVerifying || !verifyOrderId.trim()}
              className="px-4 py-2 bg-[#7045D8] text-white text-xs font-bold rounded-xl hover:bg-[#6035C8] transition-all cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
            >
              {isVerifying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>Verify Now</span>
            </button>
          </div>
        </div>
      </div>

      {/* Gateway Transaction Logs Table */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#7045D8]" />
              Gateway Transaction Ledger & Verification Logs
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Verified Supabase orders with gateway payment IDs and bank UTR numbers
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search by Order ID, UTR, Email..."
              value={searchLog}
              onChange={(e) => setSearchLog(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs text-slate-900 dark:text-white outline-none w-60"
            />
          </div>
        </div>

        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-[#2D2355] text-slate-400 font-semibold">
                <th className="pb-3">Order ID</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3 text-center">Amount</th>
                <th className="pb-3 text-center">Plan</th>
                <th className="pb-3 text-center">Status</th>
                <th className="pb-3">Gateway Ref / UTR</th>
                <th className="pb-3 text-right">Created At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#2D2355]">
              {filteredLogs.slice(0, 25).map((log) => (
                <tr key={log.order_id} className="hover:bg-slate-50/50 dark:hover:bg-[#251C48]/50">
                  <td className="py-3 font-mono font-bold text-[#7045D8]">
                    {log.order_id}
                  </td>
                  <td className="py-3 text-slate-800 dark:text-slate-200">
                    <div className="font-semibold">{log.user_name || "Aspirant"}</div>
                    <div className="text-[10px] text-slate-400">{log.user_email || "N/A"}</div>
                  </td>
                  <td className="py-3 text-center font-bold text-slate-900 dark:text-white">
                    ₹{log.amount}
                  </td>
                  <td className="py-3 text-center text-slate-500 font-medium">
                    {log.plan_id}
                  </td>
                  <td className="py-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                        log.status === "PAID"
                          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600"
                          : log.status === "PENDING"
                          ? "bg-amber-50 dark:bg-amber-950/40 text-amber-600"
                          : "bg-rose-50 dark:bg-rose-950/40 text-rose-500"
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="py-3 font-mono text-[11px] text-slate-500">
                    {log.cf_payment_id || log.utr_number || "—"}
                  </td>
                  <td className="py-3 text-right text-slate-400 text-[11px]">
                    {new Date(log.created_at).toLocaleDateString("en-IN", {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
