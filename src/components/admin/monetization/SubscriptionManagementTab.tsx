import React, { useState } from "react";
import {
  Users,
  Search,
  Calendar,
  Clock,
  ShieldCheck,
  RotateCcw,
  Plus,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  History,
  MoreVertical,
  ChevronRight,
  UserCheck,
  UserX,
  CreditCard,
  RefreshCw,
} from "lucide-react";
import { SubscriptionRecord, OrderRecord } from "../../../types/monetization";
import { ConfirmDialog } from "../ConfirmDialog";
import {
  extendSubscription,
  cancelSubscription,
  fetchMonetizationOrders,
} from "../../../services/payment/monetizationService";
import { grantVipAccess, revokeVipAccess } from "../../../services/payment/upiPaymentService";

interface SubscriptionManagementTabProps {
  subscriptions: SubscriptionRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail: string;
}

export const SubscriptionManagementTab: React.FC<SubscriptionManagementTabProps> = ({
  subscriptions,
  isLoading,
  onRefresh,
  showToast,
  adminEmail,
}) => {
  const [filter, setFilter] = useState<"all" | "active" | "expired" | "cancelled">("all");
  const [search, setSearch] = useState("");
  const [selectedSubForHistory, setSelectedSubForHistory] = useState<SubscriptionRecord | null>(null);
  const [userHistoryOrders, setUserHistoryOrders] = useState<OrderRecord[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Extend Modal state
  const [extendModalSub, setExtendModalSub] = useState<SubscriptionRecord | null>(null);
  const [extendDays, setExtendDays] = useState(30);
  const [extendReason, setExtendReason] = useState("Complimentary extension");
  const [isSubmittingExtend, setIsSubmittingExtend] = useState(false);

  // Manual Grant Modal
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [grantEmail, setGrantEmail] = useState("");
  const [grantPlanId, setGrantPlanId] = useState("monthly");
  const [grantDays, setGrantDays] = useState(30);
  const [isSubmittingGrant, setIsSubmittingGrant] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    type: "cancel" | "revoke";
    sub: SubscriptionRecord;
  } | null>(null);
  const [isProcessingConfirm, setIsProcessingConfirm] = useState(false);

  const filteredSubs = subscriptions.filter((s) => {
    if (filter === "active" && !s.is_active) return false;
    if (filter === "expired" && s.status !== "expired" && s.is_active) return false;
    if (filter === "cancelled" && s.status !== "cancelled") return false;
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      (s.user_email || "").toLowerCase().includes(term) ||
      (s.user_name || "").toLowerCase().includes(term) ||
      (s.plan_id || "").toLowerCase().includes(term) ||
      (s.user_id || "").toLowerCase().includes(term)
    );
  });

  const handleOpenHistory = async (sub: SubscriptionRecord) => {
    setSelectedSubForHistory(sub);
    setIsLoadingHistory(true);
    const orders = await fetchMonetizationOrders("all", sub.user_email || sub.user_id, 50);
    setUserHistoryOrders(orders);
    setIsLoadingHistory(false);
  };

  const handleExtend = async () => {
    if (!extendModalSub) return;
    const daysNum = Math.round(Number(extendDays));
    if (!Number.isFinite(daysNum) || daysNum < 1 || daysNum > 3650) {
      showToast("कृपया 1 से 3650 दिनों के बीच मान दर्ज करें", "error");
      return;
    }
    setIsSubmittingExtend(true);
    try {
      const res = await extendSubscription(extendModalSub.user_id, daysNum, extendReason);
      if (res.success) {
        showToast(`सब्सक्रिप्शन ${daysNum} दिनों के लिए सफलतापूर्वक बढ़ाया गया!`);
        setExtendModalSub(null);
        onRefresh();
      } else {
        showToast(res.error || "अवधि बढ़ाने में त्रुटि हुई", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "अवधि बढ़ाने में त्रुटि हुई", "error");
    } finally {
      setIsSubmittingExtend(false);
    }
  };

  const handleCancel = (sub: SubscriptionRecord) => {
    setPendingConfirm({ type: "cancel", sub });
  };

  const handleRevoke = (sub: SubscriptionRecord) => {
    setPendingConfirm({ type: "revoke", sub });
  };

  const handleConfirmAction = async () => {
    if (!pendingConfirm) return;
    setIsProcessingConfirm(true);
    try {
      if (pendingConfirm.type === "cancel") {
        const res = await cancelSubscription(pendingConfirm.sub.user_id, "Admin cancellation");
        if (res.success) {
          showToast("सब्सक्रिप्शन रद्द कर दिया गया");
          onRefresh();
        } else {
          showToast(res.error || "रद्द करने में त्रुटि हुई", "error");
        }
      } else {
        const res = await revokeVipAccess({ userId: pendingConfirm.sub.user_id });
        if (res.success) {
          showToast("VIP एक्सेस तुरंत रद्द कर दिया गया");
          onRefresh();
        } else {
          showToast(res.error || "रद्द करने में त्रुटि हुई", "error");
        }
      }
    } finally {
      setIsProcessingConfirm(false);
      setPendingConfirm(null);
    }
  };

  const handleManualGrant = async () => {
    if (!grantEmail.trim()) {
      showToast("कृपया छात्र का ईमेल या यूजर आईडी दर्ज करें", "error");
      return;
    }
    const daysNum = Math.round(Number(grantDays));
    if (!Number.isFinite(daysNum) || daysNum < 1 || daysNum > 3650) {
      showToast("कृपया 1 से 3650 दिनों के बीच मान दर्ज करें", "error");
      return;
    }
    setIsSubmittingGrant(true);
    try {
      const res = await grantVipAccess({
        email: grantEmail.trim().toLowerCase(),
        planId: grantPlanId,
        days: daysNum,
      });
      if (res.success) {
        showToast("VIP एक्सेस सफलतापूर्वक प्रदान किया गया!");
        setShowGrantModal(false);
        setGrantEmail("");
        onRefresh();
      } else {
        showToast(res.error || "VIP प्रदान करने में त्रुटि हुई", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "VIP प्रदान करने में त्रुटि हुई", "error");
    } finally {
      setIsSubmittingGrant(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Search Controls */}
      <div className="p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#111110] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#0E5A46]" />
              Student Subscription Lifecycle Desk
            </h2>
            <p className="text-xs text-[#7D7C76] mt-0.5">
              Monitor active student passes, expiry dates, extensions, manual VIP grants, and cancellations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGrantModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-[#111110] hover:bg-[#111110] text-white text-xs font-bold rounded-xl transition-ui cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Manual VIP Grant
            </button>
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="p-2 text-[#4A4A46] hover:bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF] transition-ui cursor-pointer"
              title="Refresh subscriptions"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#0E5A46]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 p-1 bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF] self-start">
            {(["all", "active", "expired", "cancelled"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-ui cursor-pointer ${
 filter === tab
 ? "bg-white text-[#0E5A46]"
 : "text-[#7D7C76] hover:text-[#111110]"
 }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-[#AAA8A1] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student, email or plan..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110] placeholder:text-[#AAA8A1]"
            />
          </div>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F7] text-[#7D7C76] border-b border-[#E8E5DF] uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Activated On</th>
                <th className="py-3 px-4">Valid Until</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-[#AAA8A1]">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#0E5A46] mb-2" />
                    Loading subscriptions...
                  </td>
                </tr>
              ) : filteredSubs.length > 0 ? (
                filteredSubs.map((sub) => {
                  const expiryDate = sub.expires_at ? new Date(sub.expires_at) : null;
                  const daysLeft = expiryDate
                    ? Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                    : 0;

                  return (
                    <tr key={sub.id} className="hover:bg-[#FAF9F7]/50 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#111110]">
                          {sub.user_name || "Aspirant"}
                        </div>
                        <div className="text-[11px] text-[#AAA8A1]">{sub.user_email || sub.user_id}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-[#111110] uppercase bg-[#F1EFEA] px-2 py-0.5 rounded text-[10px]">
                          {sub.plan_id.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
 sub.is_active
 ? "bg-[#EAF2EF] text-[#093E30]"
 : sub.status === "cancelled"
 ? "bg-[#FCEEEB] text-[#B8422B]"
 : "bg-[#E8E5DF] text-[#4A4A46]"
 }`}
                        >
                          {sub.is_active ? "Active" : sub.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-[#4A4A46] text-[11px]">
                        {new Date(sub.starts_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 px-4">
                        {expiryDate ? (
                          <div>
                            <div className="text-[#111110] font-medium text-[11px]">
                              {expiryDate.toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </div>
                            <div
                              className={`text-[10px] font-semibold ${
 daysLeft > 5
 ? "text-[#0E5A46]"
 : daysLeft > 0
 ? "text-[#9E6312]"
 : "text-[#AAA8A1]"
 }`}
                            >
                              {daysLeft > 0 ? `${daysLeft} days remaining` : "Expired"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#AAA8A1] text-[11px]">No Expiry (Lifetime)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setExtendModalSub(sub)}
                            className="px-2 py-1 text-[11px] font-bold text-[#0E5A46] bg-[#EAF2EF] hover:bg-[#EAF2EF] rounded-lg transition-colors cursor-pointer"
                            title="Extend Subscription"
                          >
                            Extend
                          </button>
                          <button
                            onClick={() => handleOpenHistory(sub)}
                            className="p-1 text-[#AAA8A1] hover:text-[#4A4A46] rounded-lg cursor-pointer"
                            title="View Purchase History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {sub.is_active && (
                            <button
                              onClick={() => handleRevoke(sub)}
                              className="p-1 text-[#B8422B] hover:text-[#B8422B] rounded-lg cursor-pointer"
                              title="Revoke VIP Access"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-[#AAA8A1]">
                    No subscriptions found matching the filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Extend Days Full Page */}
      {extendModalSub && (
        <div className="admin-studio fixed inset-0 z-[180] bg-[#FAF9F7] flex flex-col w-full h-[100dvh] overflow-y-auto px-[22px] sm:px-6 lg:px-8 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="mx-auto my-auto bg-[#FFFFFF] w-full max-w-2xl rounded-[24px] border-[0.75px] border-[#E8E5DF] p-6 sm:p-7 space-y-5">
            <h3 className="as-headline-sm text-[#111110] flex items-center gap-2.5 pb-3 border-b-[0.75px] border-[#F0EDE7]">
              <Clock className="w-5 h-5 text-[#0E5A46]" />
              Extend Student Subscription
            </h3>
            <p className="text-xs text-[#7D7C76]">
              Extending pass for: <strong>{extendModalSub.user_name || extendModalSub.user_email}</strong>
            </p>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46]">
                Days to Add
              </label>
              <div className="flex gap-2 mt-1.5">
                {[7, 15, 30, 90, 365].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setExtendDays(d)}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-xl border cursor-pointer ${
 extendDays === d
 ? "bg-[#111110] text-white border-[#0E5A46]"
 : "bg-[#FAF9F7] text-[#4A4A46] border-[#E8E5DF]"
 }`}
                  >
                    +{d}d
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46]">
                Reason / Internal Note
              </label>
              <input
                type="text"
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                placeholder="e.g. Compensation for downtime or special reward"
                className="w-full mt-1.5 px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setExtendModalSub(null)}
                className="px-4 py-2 text-xs font-semibold text-[#4A4A46] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExtend}
                disabled={isSubmittingExtend}
                className="px-5 py-2 bg-[#111110] hover:bg-[#111110] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSubmittingExtend ? "Extending..." : "Confirm Extension"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Grant Full Page */}
      {showGrantModal && (
        <div className="admin-studio fixed inset-0 z-[180] bg-[#FAF9F7] flex flex-col w-full h-[100dvh] overflow-y-auto px-[22px] sm:px-6 lg:px-8 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="mx-auto my-auto bg-[#FFFFFF] w-full max-w-2xl rounded-[24px] border-[0.75px] border-[#E8E5DF] p-6 sm:p-7 space-y-5">
            <h3 className="as-headline-sm text-[#111110] flex items-center gap-2.5 pb-3 border-b-[0.75px] border-[#F0EDE7]">
              <UserCheck className="w-5 h-5 text-[#0E5A46]" />
              Direct VIP Pass Grant
            </h3>
            <p className="text-xs text-[#7D7C76]">
              Grant immediate VIP access without payment (e.g. for scholarship, support, or offline payment).
            </p>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46]">
                Student Email or User UUID
              </label>
              <input
                type="text"
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                placeholder="e.g. student@gmail.com"
                className="w-full mt-1.5 px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-[#4A4A46]">
                  Select Plan
                </label>
                <select
                  value={grantPlanId}
                  onChange={(e) => setGrantPlanId(e.target.value)}
                  className="w-full mt-1.5 px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
                >
                  <option value="trial_weekly">7-Day Trial</option>
                  <option value="monthly">1 Month Pass</option>
                  <option value="yearly">1 Year Super Pass</option>
                  <option value="lifetime">Lifetime Pass</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#4A4A46]">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  value={grantDays}
                  onChange={(e) => setGrantDays(Number(e.target.value))}
                  className="w-full mt-1.5 px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowGrantModal(false)}
                className="px-4 py-2 text-xs font-semibold text-[#4A4A46] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleManualGrant}
                disabled={isSubmittingGrant}
                className="px-5 py-2 bg-[#0E5A46] hover:bg-[#093E30] text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSubmittingGrant ? "Granting..." : "Grant VIP Access"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student History Full Page */}
      {selectedSubForHistory && (
        <div className="admin-studio fixed inset-0 z-[180] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden">
          <div className="bg-[#FAF9F7] w-full h-full flex flex-col overflow-hidden">
            <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-4 border-b-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="as-headline-sm text-[#111110] truncate">
                  Student Purchase &amp; Subscription History
                </h3>
                <p className="as-body-sm text-[#7D7C76] mt-0.5 truncate">
                  {selectedSubForHistory.user_name || "Aspirant"} ({selectedSubForHistory.user_email || selectedSubForHistory.user_id})
                </p>
              </div>
              <button
                onClick={() => setSelectedSubForHistory(null)}
                aria-label="Close"
                className="w-10 h-10 rounded-full bg-[#F1EFEA] hover:bg-[#E8E5DF] text-[#4A4A46] hover:text-[#111110] flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {isLoadingHistory ? (
                <div className="text-center py-8 text-xs text-[#AAA8A1]">Loading orders...</div>
              ) : userHistoryOrders.length > 0 ? (
                userHistoryOrders.map((ord) => (
                  <div
                    key={ord.order_id}
                    className="p-3.5 bg-[#FAF9F7] rounded-xl border-[0.75px] border-[#E8E5DF]/60 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#111110]">
                        {ord.order_id}
                      </div>
                      <div className="text-[11px] text-[#7D7C76] mt-0.5">
                        Plan: <span className="uppercase">{ord.plan_id}</span> • Method: {ord.payment_method}
                      </div>
                      <div className="text-[10px] text-[#AAA8A1] mt-0.5">
                        {ord.paid_at ? new Date(ord.paid_at).toLocaleString("en-IN") : new Date(ord.created_at).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-black text-[#111110]">₹{ord.amount}</div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
 ord.status === "PAID"
 ? "bg-[#EAF2EF] text-[#093E30]"
 : "bg-[#FBF2E1] text-[#9E6312]"
 }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-xs text-[#AAA8A1]">
                  No orders found for this student.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingConfirm)}
        title={pendingConfirm?.type === "revoke" ? "VIP एक्सेस रद्द करें" : "सब्सक्रिप्शन रद्द करें"}
        message={
          pendingConfirm?.type === "revoke"
            ? "सावधान: यह क्रिया तुरंत VIP एक्सेस बंद कर देगी। क्या आप जारी रखना चाहते हैं?"
            : `क्या आप वाकई ${pendingConfirm?.sub.user_name || pendingConfirm?.sub.user_email || "इस छात्र"} का सब्सक्रिप्शन रद्द करना चाहते हैं?`
        }
        confirmText={pendingConfirm?.type === "revoke" ? "रद्द करें" : "पुष्टि करें"}
        cancelText="वापस जाएँ"
        isDeleting={isProcessingConfirm}
        onConfirm={handleConfirmAction}
        onClose={() => setPendingConfirm(null)}
      />
    </div>
  );
};
