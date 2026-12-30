import React, { useState } from "react";
import {
  Zap,
  CheckCircle2,
  XCircle,
  Clock,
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
      <div className="p-5 bg-[#EAF2EF]/60 rounded-[22px] border-[0.75px] border-[#C9DDD5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-[#0E5A46] text-white rounded-lg">
              <Zap className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-[#111110]">
              Cashfree Payment Intelligence & Gateway Command
            </h2>
          </div>
          <p className="text-xs text-[#7D7C76] mt-1">
            Real-time webhook health, duplicate order detection, and gateway reconciliation logs.
          </p>
        </div>
      </div>

      {/* KPI Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#AAA8A1] mb-1">
            <span>Successful Payments</span>
            <span className="p-1.5 bg-[#EAF2EF] text-[#0E5A46] rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[#0E5A46]">
            {successfulCount}
          </div>
          <div className="text-[11px] text-[#7D7C76] mt-1">100% verified & activated</div>
        </div>

        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#AAA8A1] mb-1">
            <span>Failed Payments</span>
            <span className="p-1.5 bg-[#FCEEEB] text-[#B8422B] rounded-lg">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[#B8422B]">
            {failedCount}
          </div>
          <div className="text-[11px] text-[#7D7C76] mt-1">Bank or UPI dropoffs</div>
        </div>

        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#AAA8A1] mb-1">
            <span>Pending Verification</span>
            <span className="p-1.5 bg-[#FBF2E1] text-[#9E6312] rounded-lg">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[#9E6312]">
            {pendingCount}
          </div>
          <div className="text-[11px] text-[#7D7C76] mt-1">Awaiting bank settlement</div>
        </div>

        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-xs font-semibold text-[#AAA8A1] mb-1">
            <span>Abandoned Checkouts</span>
            <span className="p-1.5 bg-[#EAF2EF] text-[#0E5A46] rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-[#0E5A46]">
            {abandonedCount}
          </div>
          <div className="text-[11px] text-[#7D7C76] mt-1">Drop-off recovery candidates</div>
        </div>
      </div>

      {/* Duplicate Payment Detector Card */}
      {duplicateOrders.length > 0 ? (
        <div className="p-5 bg-[#FCEEEB]/70 rounded-[20px] border border-[#EBC8C0] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#B8422B]" />
              <h3 className="text-sm font-bold text-[#B8422B]">
                Duplicate Orders Detected ({duplicateOrders.length})
              </h3>
            </div>
            <span className="text-xs font-bold text-[#B8422B]">Possible Double-Billing</span>
          </div>
          <p className="text-xs text-[#B8422B]">
            The scanner found transactions from the same student for the same plan within 15 minutes of each other:
          </p>

          <div className="space-y-2">
            {duplicateOrders.map((dup, idx) => (
              <div
                key={idx}
                className="p-3 bg-white rounded-xl border border-[#FCEEEB] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-[#111110]">
                    {dup.userEmail || dup.userId} — ₹{dup.amount}
                  </div>
                  <div className="text-[11px] text-[#AAA8A1]">
                    Order A: <span className="font-mono text-[#0E5A46]">{dup.orderId1}</span> | Order B:{" "}
                    <span className="font-mono text-[#0E5A46]">{dup.orderId2}</span> ({dup.timeDiffMinutes} min apart)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onNavigateTab("refunds")}
                    className="px-3 py-1 bg-[#B8422B] hover:bg-[#B8422B] text-white text-[11px] font-bold rounded-lg transition-ui cursor-pointer"
                  >
                    Open Refunds Desk
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-4 bg-[#EAF2EF]/60 rounded-[20px] border border-[#C9DDD5]/50 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0E5A46]" />
            <span className="font-bold text-[#093E30]">
              Duplicate Payment Scan Clean: Zero double-billing anomalies detected.
            </span>
          </div>
          <span className="text-[11px] text-[#093E30] font-semibold">
            All orders uniquely indexed
          </span>
        </div>
      )}

      {/* Webhook Delivery Health & Instant Order Verification Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Webhook Delivery Health */}
        <div className="p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-4">
          <h3 className="text-sm font-bold text-[#111110] flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#0E5A46]" />
            Cashfree Webhook Delivery Status
          </h3>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-[#FAF9F7] rounded-xl border border-[#F1EFEA]">
              <div className="text-[10px] text-[#AAA8A1] font-semibold uppercase">Total Webhooks</div>
              <div className="text-lg font-black text-[#111110] mt-0.5">
                {webhookHealth.totalReceived}
              </div>
            </div>
            <div className="p-3 bg-[#FAF9F7] rounded-xl border border-[#F1EFEA]">
              <div className="text-[10px] text-[#AAA8A1] font-semibold uppercase">Delivered</div>
              <div className="text-lg font-black text-[#0E5A46] mt-0.5">
                {webhookHealth.successfulDelivery}
              </div>
            </div>
            <div className="p-3 bg-[#FAF9F7] rounded-xl border border-[#F1EFEA]">
              <div className="text-[10px] text-[#AAA8A1] font-semibold uppercase">Success Rate</div>
              <div className="text-lg font-black text-[#0E5A46] mt-0.5">
                {webhookHealth.successRate}%
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#7D7C76] flex items-center justify-between">
            <span>Last Webhook Event:</span>
            <span className="font-mono text-xs font-bold text-[#4A4A46]">
              {webhookHealth.lastEventType || (webhookHealth.totalReceived > 0 ? "—" : "None received yet")}
            </span>
          </div>
        </div>

        {/* Instant Order Verification */}
        <div className="p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-3">
          <h3 className="text-sm font-bold text-[#111110] flex items-center gap-2">
            <Search className="w-4 h-4 text-[#0E5A46]" />
            Instant Cashfree Order Lookup & Verification
          </h3>
          <p className="text-xs text-[#7D7C76]">
            Lookup any order directly with Cashfree PG to verify real-time status and sync subscription.
          </p>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              placeholder="e.g. ord_20261129_abc123"
              value={verifyOrderId}
              onChange={(e) => setVerifyOrderId(e.target.value)}
              className="flex-1 px-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-mono text-[#111110] outline-none focus:ring-1 focus:ring-[#0E5A46]"
            />
            <button
              onClick={handleVerifyOrder}
              disabled={isVerifying || !verifyOrderId.trim()}
              className="px-4 py-2 bg-[#111110] text-white text-xs font-bold rounded-xl hover:bg-[#111110] transition-ui cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
            >
              {isVerifying ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              <span>Verify Now</span>
            </button>
          </div>
        </div>
      </div>

      {/* Gateway Transaction Logs Table */}
      <div className="p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#111110] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0E5A46]" />
              Gateway Transaction Ledger & Verification Logs
            </h3>
            <p className="text-xs text-[#7D7C76] mt-0.5">
              Verified Supabase orders with gateway payment IDs and bank UTR numbers
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Search by Order ID, UTR, Email..."
              value={searchLog}
              onChange={(e) => setSearchLog(e.target.value)}
              className="px-3 py-1.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs text-[#111110] outline-none w-60"
            />
          </div>
        </div>

        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#F1EFEA] text-[#AAA8A1] font-semibold">
                <th className="pb-3">Order ID</th>
                <th className="pb-3">Customer</th>
                <th className="pb-3 text-center">Amount</th>
                <th className="pb-3 text-center">Plan</th>
                <th className="pb-3 text-center">Status</th>
                <th className="pb-3">Gateway Ref / UTR</th>
                <th className="pb-3 text-right">Created At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {filteredLogs.slice(0, 25).map((log) => (
                <tr key={log.order_id} className="hover:bg-[#FAF9F7]/50">
                  <td className="py-3 font-mono font-bold text-[#0E5A46]">
                    {log.order_id}
                  </td>
                  <td className="py-3 text-[#111110]">
                    <div className="font-semibold">{log.user_name || "Aspirant"}</div>
                    <div className="text-[10px] text-[#AAA8A1]">{log.user_email || "N/A"}</div>
                  </td>
                  <td className="py-3 text-center font-bold text-[#111110]">
                    ₹{log.amount}
                  </td>
                  <td className="py-3 text-center text-[#7D7C76] font-medium">
                    {log.plan_id}
                  </td>
                  <td className="py-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
 log.status === "PAID"
 ? "bg-[#EAF2EF] text-[#0E5A46]"
 : log.status === "PENDING"
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#FCEEEB] text-[#B8422B]"
 }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="py-3 font-mono text-[11px] text-[#7D7C76]">
                    {log.cf_payment_id || log.utr_number || "—"}
                  </td>
                  <td className="py-3 text-right text-[#AAA8A1] text-[11px]">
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
