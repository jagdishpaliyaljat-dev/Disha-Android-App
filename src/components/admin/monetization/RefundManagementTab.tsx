import React, { useState } from "react";
import {
  RotateCcw,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Plus,
  ArrowDownLeft,
  Calendar,
} from "lucide-react";
import { RefundRecord, OrderRecord } from "../../../types/monetization";
import {
  initiateRefund,
  syncRefundStatus,
} from "../../../services/payment/monetizationService";

interface RefundManagementTabProps {
  refunds: RefundRecord[];
  orders: OrderRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  targetOrderForRefund?: OrderRecord | null;
  onCloseTargetOrder?: () => void;
}

export const RefundManagementTab: React.FC<RefundManagementTabProps> = ({
  refunds,
  orders,
  isLoading,
  onRefresh,
  showToast,
  targetOrderForRefund,
  onCloseTargetOrder,
}) => {
  const [showInitiateModal, setShowInitiateModal] = useState(Boolean(targetOrderForRefund));
  const [selectedOrderId, setSelectedOrderId] = useState(targetOrderForRefund?.order_id || "");
  const [refundAmount, setRefundAmount] = useState(targetOrderForRefund?.amount || 0);
  const [refundReason, setRefundReason] = useState("Accidental duplicate purchase");
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const paidOrders = orders.filter((o) => o.status === "PAID");

  const handleOrderSelect = (orderId: string) => {
    setSelectedOrderId(orderId);
    const ord = paidOrders.find((o) => o.order_id === orderId);
    if (ord) {
      const remainingEligible = Math.max(0, ord.amount - (ord.refunded_amount || 0));
      setRefundAmount(remainingEligible);
    }
  };

  const handleInitiate = async () => {
    if (!selectedOrderId || refundAmount <= 0) {
      showToast("कृपया वैध ऑर्डर और रिफंड राशि दर्ज करें", "error");
      return;
    }
    setIsSubmittingRefund(true);
    const res = await initiateRefund(selectedOrderId, refundAmount, refundReason);
    setIsSubmittingRefund(false);

    if (res.success) {
      showToast("रिफंड प्रक्रिया शुरू हो गई!");
      setShowInitiateModal(false);
      if (onCloseTargetOrder) onCloseTargetOrder();
      onRefresh();
    } else {
      showToast(res.error || "रिफंड शुरू करने में त्रुटि हुई", "error");
    }
  };

  const handleSyncStatus = async (rfd: RefundRecord) => {
    setSyncingId(rfd.refund_id);
    const res = await syncRefundStatus(rfd.order_id, rfd.cf_refund_id || rfd.refund_id);
    setSyncingId(null);
    if (res.success) {
      showToast(`रिफंड स्थिति अपडेट: ${res.status}`);
      onRefresh();
    } else {
      showToast(res.error || "सिंक विफल रहा", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ArrowDownLeft className="w-5 h-5 text-rose-500" />
            Refund Management & Cashfree Settlement Sync
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Process full or partial customer refunds with automatic Cashfree PG reversal and subscription revocation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setShowInitiateModal(true);
              if (paidOrders.length > 0 && !selectedOrderId) {
                handleOrderSelect(paidOrders[0].order_id);
              }
            }}
            className="flex items-center gap-2 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Initiate New Refund
          </button>
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48] rounded-xl border border-slate-200 dark:border-[#31275E] transition-all cursor-pointer"
            title="Refresh refunds"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Refunds Table */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Refund ID</th>
                <th className="py-3 px-4">Order ID</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#251C48]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-rose-500 mb-2" />
                    Loading refunds...
                  </td>
                </tr>
              ) : refunds.length > 0 ? (
                refunds.map((rfd) => (
                  <tr key={rfd.id} className="hover:bg-slate-50/50 dark:hover:bg-[#1f183d] transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white text-[11px]">
                      {rfd.refund_id}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-300 text-[11px]">
                      {rfd.order_id}
                    </td>
                    <td className="py-3.5 px-4 font-black text-rose-600 dark:text-rose-400 text-sm">
                      ₹{rfd.amount}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 max-w-[200px] truncate">
                      {rfd.reason}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          rfd.status === "SUCCESS"
                            ? "bg-emerald-100 text-emerald-700"
                            : rfd.status === "PENDING"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {rfd.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                      {new Date(rfd.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {rfd.status === "PENDING" && (
                        <button
                          onClick={() => handleSyncStatus(rfd)}
                          disabled={syncingId === rfd.refund_id}
                          className="px-2 py-1 text-[11px] font-bold text-[#7045D8] bg-[#7045D8]/10 hover:bg-[#7045D8]/20 rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          {syncingId === rfd.refund_id ? "Syncing..." : "Sync Gateway"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    No refunds processed yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Initiate Refund Modal */}
      {showInitiateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-rose-500" />
              Initiate Customer Refund
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Only completed PAID orders are eligible. Full refund automatically revokes student VIP pass.
            </p>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Select Order to Refund
              </label>
              <select
                value={selectedOrderId}
                onChange={(e) => handleOrderSelect(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              >
                <option value="">-- Choose Paid Order --</option>
                {paidOrders.map((o) => (
                  <option key={o.order_id} value={o.order_id}>
                    {o.order_id} - ₹{o.amount} ({o.user_name || o.user_email || "Aspirant"})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Refund Amount (₹)
                </label>
                <input
                  type="number"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Speed
                </label>
                <div className="px-3 py-2 text-xs bg-slate-100 dark:bg-[#16102D] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-600 dark:text-slate-400">
                  STANDARD (1-3 days)
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Reason for Refund
              </label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Duplicate transaction, student withdrawal"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setShowInitiateModal(false);
                  if (onCloseTargetOrder) onCloseTargetOrder();
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleInitiate}
                disabled={isSubmittingRefund}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmittingRefund ? "Processing..." : "Process Refund"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
