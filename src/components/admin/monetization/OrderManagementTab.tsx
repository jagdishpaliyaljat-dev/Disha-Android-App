import React, { useState } from "react";
import {
  CreditCard,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  RefreshCw,
  FileText,
  Eye,
  AlertTriangle,
  QrCode,
  Tag,
  Download,
  Filter,
} from "lucide-react";
import { OrderRecord } from "../../../types/monetization";
import { ConfirmDialog } from "../ConfirmDialog";
import {
  approveStudentOrder,
  rejectStudentOrder,
  reconcileAdminOrder,
} from "../../../services/payment/upiPaymentService";
import { printInvoice, downloadInvoiceHtml } from "../../../services/payment/invoiceService";

interface OrderManagementTabProps {
  orders: OrderRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  onOpenRefundModal?: (order: OrderRecord) => void;
}

export const OrderManagementTab: React.FC<OrderManagementTabProps> = ({
  orders,
  isLoading,
  onRefresh,
  showToast,
  onOpenRefundModal,
}) => {
  const [filter, setFilter] = useState<"all" | "paid" | "pending" | "failed" | "refunded">("all");
  const [search, setSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [pendingApproveOrder, setPendingApproveOrder] = useState<OrderRecord | null>(null);
  const [pendingRejectOrder, setPendingRejectOrder] = useState<OrderRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("अमान्य UTR / भुगतान प्राप्त नहीं हुआ");

  const filteredOrders = orders.filter((o) => {
    if (filter === "paid" && o.status !== "PAID") return false;
    if (filter === "pending" && !["PENDING", "PENDING_VERIFICATION"].includes(o.status)) return false;
    if (filter === "failed" && !["FAILED", "REJECTED"].includes(o.status)) return false;
    if (filter === "refunded" && !["REFUNDED", "PARTIALLY_REFUNDED"].includes(o.refund_status || "")) return false;

    if (!search) return true;
    const term = search.toLowerCase();
    return (
      o.order_id.toLowerCase().includes(term) ||
      (o.user_email || "").toLowerCase().includes(term) ||
      (o.user_name || "").toLowerCase().includes(term) ||
      (o.utr_number || "").toLowerCase().includes(term) ||
      (o.cf_payment_id || "").toLowerCase().includes(term) ||
      (o.coupon_code || "").toLowerCase().includes(term)
    );
  });

  const handleApproveUpi = (order: OrderRecord) => {
    setPendingApproveOrder(order);
  };

  const confirmApproveUpi = async () => {
    if (!pendingApproveOrder) return;
    const order = pendingApproveOrder;
    setActionInProgress(order.order_id);
    try {
      const res = await approveStudentOrder(order as any);
      if (res.success) {
        showToast("भुगतान स्वीकृत! छात्र को VIP पास सक्रिय कर दिया गया।");
        onRefresh();
      } else {
        showToast(res.error || "स्वीकृति में त्रुटि हुई", "error");
      }
    } finally {
      setActionInProgress(null);
      setPendingApproveOrder(null);
    }
  };

  const handleRejectUpi = (order: OrderRecord) => {
    setRejectReason("अमान्य UTR / भुगतान प्राप्त नहीं हुआ");
    setPendingRejectOrder(order);
  };

  const confirmRejectUpi = async () => {
    if (!pendingRejectOrder) return;
    const order = pendingRejectOrder;
    const reason = rejectReason.trim() || "अमान्य UTR / भुगतान प्राप्त नहीं हुआ";
    setActionInProgress(order.order_id);
    try {
      const res = await rejectStudentOrder(order.order_id, reason);
      if (res.success) {
        showToast("ऑर्डर अस्वीकृत कर दिया गया।");
        onRefresh();
      } else {
        showToast(res.error || "अस्वीकृति में त्रुटि हुई", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "अस्वीकृति में त्रुटि हुई", "error");
    } finally {
      setActionInProgress(null);
      setPendingRejectOrder(null);
    }
  };

  const handleReconcile = async (orderId: string) => {
    setActionInProgress(orderId);
    try {
      const res = await reconcileAdminOrder(orderId);
      if (res.success) {
        showToast(res.alreadyPaid ? "ऑर्डर पहले से PAID है।" : "गेटवे से सत्यापन सफल! VIP सक्रिय।");
        onRefresh();
      } else {
        showToast(res.error || "गेटवे पर भुगतान की पुष्टि नहीं हुई।", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "गेटवे सत्यापन में त्रुटि हुई।", "error");
    } finally {
      setActionInProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Filter bar */}
      <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF] self-start overflow-x-auto no-scrollbar">
          {(["all", "paid", "pending", "failed", "refunded"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-ui cursor-pointer whitespace-nowrap ${
 filter === tab
 ? "bg-white text-[#0E5A46]"
 : "text-[#7D7C76] hover:text-[#111110]"
 }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#7D7C76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, email, UTR..."
            className="w-full pl-8 pr-3 py-2 text-xs bg-[#FAF9F7] border border-[#E8E5DF] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0E5A46]"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F7] text-[#7D7C76] border-b border-[#E8E5DF] uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Order Details</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Method / UTR</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-[#AAA8A1]">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#0E5A46] mb-2" />
                    Loading orders...
                  </td>
                </tr>
              ) : filteredOrders.length > 0 ? (
                filteredOrders.map((ord) => {
                  const isPaid = ord.status === "PAID";
                  const isPending = ["PENDING", "PENDING_VERIFICATION"].includes(ord.status);
                  const isManualUpi = ord.payment_method === "UPI_QR";

                  return (
                    <tr key={ord.order_id} className="hover:bg-[#FAF9F7]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#111110] font-mono text-[11px]">
                          {ord.order_id}
                        </div>
                        <div className="text-[10px] text-[#AAA8A1] uppercase mt-0.5">
                          {ord.plan_id.replace(/_/g, " ")}
                        </div>
                        {ord.coupon_code && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-[#0E5A46] bg-[#EAF2EF] px-1.5 py-0.2 rounded mt-1">
                            <Tag className="w-2.5 h-2.5" />
                            {ord.coupon_code}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#111110]">
                          {ord.user_name || "Aspirant"}
                        </div>
                        <div className="text-[11px] text-[#AAA8A1] truncate max-w-[140px]">
                          {ord.user_email || ord.user_id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-black text-[#111110] text-sm">
                          ₹{ord.amount}
                        </div>
                        {ord.discount_amount && ord.discount_amount > 0 ? (
                          <div className="text-[10px] text-[#0E5A46]">
                            -₹{ord.discount_amount} off
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#4A4A46] text-[11px]">
                          {ord.payment_method || "ONLINE"}
                        </div>
                        {ord.utr_number && (
                          <div className="font-mono text-[10px] text-[#0E5A46] mt-0.5">
                            UTR: {ord.utr_number}
                          </div>
                        )}
                        {ord.cf_payment_id && (
                          <div className="font-mono text-[9px] text-[#AAA8A1] mt-0.5 truncate max-w-[120px]">
                            {ord.cf_payment_id}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
 isPaid
 ? "bg-[#EAF2EF] text-[#093E30]"
 : isPending
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#FCEEEB] text-[#B8422B]"
 }`}
                        >
                          {ord.status}
                        </span>
                        {ord.refund_status && ord.refund_status !== "NONE" && (
                          <div className="text-[9px] font-bold text-[#B8422B] mt-0.5">
                            {ord.refund_status}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#7D7C76] text-[11px]">
                        {new Date(ord.created_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Pending UPI manual approval */}
                          {isPending && isManualUpi && (
                            <>
                              <button
                                onClick={() => handleApproveUpi(ord)}
                                disabled={actionInProgress === ord.order_id}
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-[#0E5A46] hover:bg-[#093E30] rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleRejectUpi(ord)}
                                disabled={actionInProgress === ord.order_id}
                                className="px-2 py-1 text-[11px] font-semibold text-[#B8422B] hover:bg-[#FCEEEB] rounded-lg cursor-pointer disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {/* Pending Cashfree reconcile */}
                          {isPending && !isManualUpi && (
                            <button
                              onClick={() => handleReconcile(ord.order_id)}
                              disabled={actionInProgress === ord.order_id}
                              className="px-2 py-1 text-[11px] font-bold text-[#0E5A46] bg-[#EAF2EF] hover:bg-[#EAF2EF] rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              Reconcile
                            </button>
                          )}

                          {/* Paid Order Actions */}
                          {isPaid && onOpenRefundModal && (
                            <button
                              onClick={() => onOpenRefundModal(ord)}
                              className="px-2 py-1 text-[11px] font-bold text-[#B8422B] bg-[#FCEEEB] hover:bg-[#FCEEEB] rounded-lg cursor-pointer"
                              title="Initiate Refund"
                            >
                              Refund
                            </button>
                          )}

                          {/* Inspector */}
                          <button
                            onClick={() => setSelectedOrder(ord)}
                            className="p-1 text-[#AAA8A1] hover:text-[#4A4A46] rounded-lg cursor-pointer"
                            title="Inspect Details & Invoice"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-[#AAA8A1]">
                    No orders found matching the filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail & Invoice Full Page */}
      {selectedOrder && (
        <div className="admin-studio fixed inset-0 z-[180] bg-[#FAF9F7] flex flex-col w-full h-[100dvh] overflow-y-auto px-[22px] sm:px-6 lg:px-8 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="mx-auto my-auto bg-[#FFFFFF] w-full max-w-3xl rounded-[24px] border-[0.75px] border-[#E8E5DF] p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between border-b-[0.75px] border-[#F0EDE7] pb-4 gap-3">
              <div>
                <h3 className="as-headline-sm text-[#111110]">
                  Order Inspector
                </h3>
                <p className="as-label-md text-[#7D7C76] tabular-nums mt-0.5">{selectedOrder.order_id}</p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-[#AAA8A1] hover:text-[#4A4A46] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-[#FAF9F7] rounded-xl border-[0.75px] border-[#E8E5DF]/60">
                <div>
                  <span className="text-[#AAA8A1] block text-[10px] uppercase">Status</span>
                  <span className="font-bold text-[#111110]">{selectedOrder.status}</span>
                </div>
                <div>
                  <span className="text-[#AAA8A1] block text-[10px] uppercase">Total Paid</span>
                  <span className="font-bold text-[#111110]">₹{selectedOrder.amount}</span>
                </div>
                <div>
                  <span className="text-[#AAA8A1] block text-[10px] uppercase">Plan</span>
                  <span className="font-bold text-[#111110] uppercase">{selectedOrder.plan_id}</span>
                </div>
                <div>
                  <span className="text-[#AAA8A1] block text-[10px] uppercase">Payment Method</span>
                  <span className="font-bold text-[#111110]">{selectedOrder.payment_method}</span>
                </div>
              </div>

              <div>
                <span className="text-[#AAA8A1] block text-[10px] uppercase mb-1">Customer Info</span>
                <div className="p-3 bg-[#FAF9F7] rounded-xl border-[0.75px] border-[#E8E5DF]/60">
                  <div className="font-bold text-[#111110]">{selectedOrder.user_name || "Aspirant"}</div>
                  <div className="text-[#7D7C76]">{selectedOrder.user_email || "No email"}</div>
                  <div className="text-[10px] text-[#AAA8A1] font-mono mt-1">User ID: {selectedOrder.user_id}</div>
                </div>
              </div>

              {selectedOrder.utr_number && (
                <div className="p-2.5 bg-[#EAF2EF] rounded-xl border border-[#C9DDD5] text-[#0E5A46]">
                  <strong>Student Provided UTR:</strong> {selectedOrder.utr_number}
                </div>
              )}

              {selectedOrder.cf_payment_id && (
                <div className="p-2.5 bg-[#EAF2EF] rounded-xl border border-[#C9DDD5] text-[#0E5A46]">
                  <strong>Cashfree Payment ID:</strong> {selectedOrder.cf_payment_id}
                </div>
              )}
            </div>

            {/* Invoice Print & Download Bar */}
            {selectedOrder.status === "PAID" && (
              <div className="flex items-center gap-2 pt-2 border-t border-[#E8E5DF]">
                <button
                  onClick={() =>
                    printInvoice({
                      invoice_number: selectedOrder.invoice_number || `INV-${selectedOrder.order_id.slice(-6)}`,
                      order_id: selectedOrder.order_id,
                      user_id: selectedOrder.user_id,
                      student_name: selectedOrder.user_name || "Aspirant",
                      student_email: selectedOrder.user_email || "student@disha-pyq.app",
                      plan_id: selectedOrder.plan_id,
                      amount: selectedOrder.amount,
                      discount: selectedOrder.discount_amount || 0,
                      net_amount: selectedOrder.amount,
                      currency: "INR",
                      payment_method: selectedOrder.payment_method || "ONLINE",
                      cf_payment_id: selectedOrder.cf_payment_id,
                      date: selectedOrder.paid_at || selectedOrder.created_at,
                    })
                  }
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#111110] hover:bg-[#111110] text-white rounded-xl cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Print Tax Invoice
                </button>
                <button
                  onClick={() =>
                    downloadInvoiceHtml({
                      invoice_number: selectedOrder.invoice_number || `INV-${selectedOrder.order_id.slice(-6)}`,
                      order_id: selectedOrder.order_id,
                      user_id: selectedOrder.user_id,
                      student_name: selectedOrder.user_name || "Aspirant",
                      student_email: selectedOrder.user_email || "student@disha-pyq.app",
                      plan_id: selectedOrder.plan_id,
                      amount: selectedOrder.amount,
                      discount: selectedOrder.discount_amount || 0,
                      net_amount: selectedOrder.amount,
                      currency: "INR",
                      payment_method: selectedOrder.payment_method || "ONLINE",
                      cf_payment_id: selectedOrder.cf_payment_id,
                      date: selectedOrder.paid_at || selectedOrder.created_at,
                    })
                  }
                  className="p-2 border-[0.75px] border-[#E8E5DF] rounded-xl hover:bg-[#FAF9F7] cursor-pointer"
                  title="Download HTML Invoice"
                >
                  <Download className="w-4 h-4 text-[#4A4A46]" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingApproveOrder)}
        title="UPI भुगतान स्वीकार करें"
        message={`क्या आप ₹${pendingApproveOrder?.amount ?? 0} का UPI भुगतान स्वीकार करना चाहते हैं?`}
        confirmText="स्वीकार करें"
        cancelText="रद्द करें"
        tone="primary"
        isDeleting={Boolean(pendingApproveOrder && actionInProgress === pendingApproveOrder.order_id)}
        onConfirm={confirmApproveUpi}
        onClose={() => setPendingApproveOrder(null)}
      />

      {pendingRejectOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          onClick={() => setPendingRejectOrder(null)}
        >
          <div
            className="bg-white rounded-2xl border border-[#E8E5DF] max-w-md w-full p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-sm font-bold text-[#111110]">UPI ऑर्डर अस्वीकृत करें</h3>
              <p className="text-xs text-[#7D7C76] mt-1">
                Order: <span className="font-mono">{pendingRejectOrder.order_id}</span>
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                अस्वीकृति का कारण (Reason)
              </label>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="अमान्य UTR / भुगतान प्राप्त नहीं हुआ"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#E8E5DF] rounded-xl focus:outline-none focus:ring-1 focus:ring-[#B8422B]"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingRejectOrder(null)}
                className="px-3 py-1.5 rounded-xl border border-[#E8E5DF] text-xs font-semibold text-[#4A4A46] hover:bg-[#FAF9F7] cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                disabled={actionInProgress === pendingRejectOrder.order_id}
                onClick={confirmRejectUpi}
                className="px-3 py-1.5 rounded-xl bg-[#B8422B] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {actionInProgress === pendingRejectOrder.order_id ? "Processing..." : "अस्वीकृत करें"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
