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
  const [refundAmount, setRefundAmount] = useState(() =>
    targetOrderForRefund
      ? Math.max(0, targetOrderForRefund.amount - (targetOrderForRefund.refunded_amount || 0))
      : 0
  );
  const [refundReason, setRefundReason] = useState("Accidental duplicate purchase");
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  React.useEffect(() => {
    if (targetOrderForRefund) {
      setShowInitiateModal(true);
      setSelectedOrderId(targetOrderForRefund.order_id);
      setRefundAmount(
        Math.max(0, targetOrderForRefund.amount - (targetOrderForRefund.refunded_amount || 0))
      );
    }
  }, [targetOrderForRefund]);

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
    try {
      const res = await initiateRefund(selectedOrderId, refundAmount, refundReason);
      if (res.success) {
        showToast("रिफंड प्रक्रिया शुरू हो गई!");
        setShowInitiateModal(false);
        if (onCloseTargetOrder) onCloseTargetOrder();
        onRefresh();
      } else {
        showToast(res.error || "रिफंड शुरू करने में त्रुटि हुई", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "रिफंड शुरू करने में त्रुटि हुई", "error");
    } finally {
      setIsSubmittingRefund(false);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
        <div>
          <h2 className="text-base font-bold text-[#111110] flex items-center gap-2">
            <ArrowDownLeft className="w-5 h-5 text-[#B8422B]" />
            Refund Management & Cashfree Settlement Sync
          </h2>
          <p className="text-xs text-[#7D7C76] mt-0.5">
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
            className="flex items-center gap-2 px-3.5 py-2 bg-[#B8422B] hover:bg-[#B8422B] text-white text-xs font-bold rounded-xl transition-ui cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Initiate New Refund
          </button>
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 text-[#4A4A46] hover:bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF] transition-ui cursor-pointer"
            title="Refresh refunds"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#0E5A46]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Refunds Table */}
      <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F7] text-[#7D7C76] border-b border-[#E8E5DF] uppercase tracking-wider font-semibold">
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
            <tbody className="divide-y divide-[#F1EFEA]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-[#AAA8A1]">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#B8422B] mb-2" />
                    Loading refunds...
                  </td>
                </tr>
              ) : refunds.length > 0 ? (
                refunds.map((rfd) => (
                  <tr key={rfd.id} className="hover:bg-[#FAF9F7]/50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-[#111110] text-[11px]">
                      {rfd.refund_id}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[#4A4A46] text-[11px]">
                      {rfd.order_id}
                    </td>
                    <td className="py-3.5 px-4 font-black text-[#B8422B] text-sm">
                      ₹{rfd.amount}
                    </td>
                    <td className="py-3.5 px-4 text-[#4A4A46] max-w-[200px] truncate">
                      {rfd.reason}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
 rfd.status === "SUCCESS"
 ? "bg-[#EAF2EF] text-[#093E30]"
 : rfd.status === "PENDING"
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#FCEEEB] text-[#B8422B]"
 }`}
                      >
                        {rfd.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#AAA8A1] text-[11px]">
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
                          className="px-2 py-1 text-[11px] font-bold text-[#0E5A46] bg-[#EAF2EF] hover:bg-[#EAF2EF] rounded-lg cursor-pointer disabled:opacity-50"
                        >
                          {syncingId === rfd.refund_id ? "Syncing..." : "Sync Gateway"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-[#AAA8A1]">
                    No refunds processed yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Initiate Refund Full Page */}
      {showInitiateModal && (
        <div className="admin-studio fixed inset-0 z-[180] bg-[#FAF9F7] flex flex-col w-full h-[100dvh] overflow-y-auto px-[22px] sm:px-6 lg:px-8 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="mx-auto my-auto bg-[#FFFFFF] w-full max-w-2xl rounded-[24px] border-[0.75px] border-[#E8E5DF] p-6 sm:p-7 space-y-5">
            <h3 className="as-headline-sm text-[#111110] flex items-center gap-2.5 pb-3 border-b-[0.75px] border-[#F0EDE7]">
              <RotateCcw className="w-5 h-5 text-[#B8422B]" />
              Initiate Customer Refund
            </h3>
            <p className="as-body-sm text-[#7D7C76]">
              Only completed PAID orders are eligible. Full refund automatically revokes student VIP pass.
            </p>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
                Select Order to Refund
              </label>
              <select
                value={selectedOrderId}
                onChange={(e) => handleOrderSelect(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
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
                <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
                  Refund Amount (₹)
                </label>
                <input
                  type="number"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
                  Speed
                </label>
                <div className="px-3 py-2 text-xs bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#4A4A46]">
                  STANDARD (1-3 days)
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
                Reason for Refund
              </label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="e.g. Duplicate transaction, student withdrawal"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setShowInitiateModal(false);
                  if (onCloseTargetOrder) onCloseTargetOrder();
                }}
                className="px-4 py-2 text-xs font-semibold text-[#4A4A46] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleInitiate}
                disabled={isSubmittingRefund}
                className="px-5 py-2 bg-[#B8422B] hover:bg-[#B8422B] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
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
