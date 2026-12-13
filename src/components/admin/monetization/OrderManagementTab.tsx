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

  const handleApproveUpi = async (order: OrderRecord) => {
    if (!window.confirm(`क्या आप ₹${order.amount} का UPI भुगतान स्वीकार करना चाहते हैं?`)) return;
    setActionInProgress(order.order_id);
    const res = await approveStudentOrder(order as any);
    setActionInProgress(null);
    if (res.success) {
      showToast("भुगतान स्वीकृत! छात्र को VIP पास सक्रिय कर दिया गया।");
      onRefresh();
    } else {
      showToast(res.error || "स्वीकृति में त्रुटि हुई", "error");
    }
  };

  const handleRejectUpi = async (order: OrderRecord) => {
    const reason = window.prompt("अस्वीकृति का कारण (Reason):", "अमान्य UTR / भुगतान प्राप्त नहीं हुआ");
    if (!reason) return;
    setActionInProgress(order.order_id);
    const res = await rejectStudentOrder(order.order_id, reason);
    setActionInProgress(null);
    if (res.success) {
      showToast("ऑर्डर अस्वीकृत कर दिया गया।");
      onRefresh();
    } else {
      showToast(res.error || "अस्वीकृति में त्रुटि हुई", "error");
    }
  };

  const handleReconcile = async (orderId: string) => {
    setActionInProgress(orderId);
    const res = await reconcileAdminOrder(orderId);
    setActionInProgress(null);
    if (res.success) {
      showToast(res.alreadyPaid ? "ऑर्डर पहले से PAID है।" : "गेटवे से सत्यापन सफल! VIP सक्रिय।");
      onRefresh();
    } else {
      showToast(res.error || "गेटवे पर भुगतान की पुष्टि नहीं हुई।", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#7045D8]" />
              Payment Orders & Transaction Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Authoritative transaction audit records, UPI UTR verification, gateway synchronization, and receipts.
            </p>
          </div>
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1B1536] hover:bg-slate-50 dark:hover:bg-[#251C48] border border-slate-200 dark:border-[#31275E] rounded-xl transition-ui cursor-pointer shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
            Refresh Orders
          </button>
        </div>

        {/* Filter and search bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl border border-slate-200 dark:border-[#31275E] self-start overflow-x-auto no-scrollbar">
            {(["all", "paid", "pending", "failed", "refunded"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-ui cursor-pointer whitespace-nowrap ${
                  filter === tab
                    ? "bg-white dark:bg-[#1B1536] text-[#7045D8] shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by Order ID, UTR, email..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400"
            />
          </div>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase tracking-wider font-semibold">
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
            <tbody className="divide-y divide-slate-100 dark:divide-[#251C48]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#7045D8] mb-2" />
                    Loading orders...
                  </td>
                </tr>
              ) : filteredOrders.length > 0 ? (
                filteredOrders.map((ord) => {
                  const isPaid = ord.status === "PAID";
                  const isPending = ["PENDING", "PENDING_VERIFICATION"].includes(ord.status);
                  const isManualUpi = ord.payment_method === "UPI_QR";

                  return (
                    <tr key={ord.order_id} className="hover:bg-slate-50/50 dark:hover:bg-[#1f183d] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white font-mono text-[11px]">
                          {ord.order_id}
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase mt-0.5">
                          {ord.plan_id.replace(/_/g, " ")}
                        </div>
                        {ord.coupon_code && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.2 rounded mt-1">
                            <Tag className="w-2.5 h-2.5" />
                            {ord.coupon_code}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {ord.user_name || "Aspirant"}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                          {ord.user_email || ord.user_id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-black text-slate-900 dark:text-white text-sm">
                          ₹{ord.amount}
                        </div>
                        {ord.discount_amount && ord.discount_amount > 0 ? (
                          <div className="text-[10px] text-emerald-600">
                            -₹{ord.discount_amount} off
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">
                          {ord.payment_method || "ONLINE"}
                        </div>
                        {ord.utr_number && (
                          <div className="font-mono text-[10px] text-purple-600 dark:text-purple-400 mt-0.5">
                            UTR: {ord.utr_number}
                          </div>
                        )}
                        {ord.cf_payment_id && (
                          <div className="font-mono text-[9px] text-slate-400 mt-0.5 truncate max-w-[120px]">
                            {ord.cf_payment_id}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isPaid
                              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                              : isPending
                              ? "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                              : "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                          }`}
                        >
                          {ord.status}
                        </span>
                        {ord.refund_status && ord.refund_status !== "NONE" && (
                          <div className="text-[9px] font-bold text-rose-500 mt-0.5">
                            {ord.refund_status}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-[11px]">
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
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => handleRejectUpi(ord)}
                                disabled={actionInProgress === ord.order_id}
                                className="px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-50"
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
                              className="px-2 py-1 text-[11px] font-bold text-[#7045D8] bg-[#7045D8]/10 hover:bg-[#7045D8]/20 rounded-lg cursor-pointer disabled:opacity-50"
                            >
                              Reconcile
                            </button>
                          )}

                          {/* Paid Order Actions */}
                          {isPaid && onOpenRefundModal && (
                            <button
                              onClick={() => onOpenRefundModal(ord)}
                              className="px-2 py-1 text-[11px] font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 rounded-lg cursor-pointer"
                              title="Initiate Refund"
                            >
                              Refund
                            </button>
                          )}

                          {/* Inspector */}
                          <button
                            onClick={() => setSelectedOrder(ord)}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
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
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    No orders found matching the filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Detail & Invoice Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-lg rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#31275E] pb-3">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Order Inspector
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">{selectedOrder.order_id}</p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Status</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedOrder.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Total Paid</span>
                  <span className="font-bold text-slate-900 dark:text-white">₹{selectedOrder.amount}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Plan</span>
                  <span className="font-bold text-slate-900 dark:text-white uppercase">{selectedOrder.plan_id}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase">Payment Method</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedOrder.payment_method}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 block text-[10px] uppercase mb-1">Customer Info</span>
                <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60">
                  <div className="font-bold text-slate-900 dark:text-white">{selectedOrder.user_name || "Aspirant"}</div>
                  <div className="text-slate-500">{selectedOrder.user_email || "No email"}</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-1">User ID: {selectedOrder.user_id}</div>
                </div>
              </div>

              {selectedOrder.utr_number && (
                <div className="p-2.5 bg-purple-50 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300">
                  <strong>Student Provided UTR:</strong> {selectedOrder.utr_number}
                </div>
              )}

              {selectedOrder.cf_payment_id && (
                <div className="p-2.5 bg-[#F5F0FF] dark:bg-[#2E1065]/30 rounded-xl border border-[#DDD6FE] dark:border-[#5B32BF] text-[#5B32BF] dark:text-[#C4B5FD]">
                  <strong>Cashfree Payment ID:</strong> {selectedOrder.cf_payment_id}
                </div>
              )}
            </div>

            {/* Invoice Print & Download Bar */}
            {selectedOrder.status === "PAID" && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-[#31275E]">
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
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-[#7045D8] hover:bg-[#5E37BD] text-white rounded-xl shadow-xs cursor-pointer"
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
                  className="p-2 border border-slate-200 dark:border-[#31275E] rounded-xl hover:bg-slate-50 dark:hover:bg-[#251C48] cursor-pointer"
                  title="Download HTML Invoice"
                >
                  <Download className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
