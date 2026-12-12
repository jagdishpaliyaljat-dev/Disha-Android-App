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
    setIsSubmittingExtend(true);
    const res = await extendSubscription(extendModalSub.user_id, extendDays, extendReason);
    setIsSubmittingExtend(false);
    if (res.success) {
      showToast(`सब्सक्रिप्शन ${extendDays} दिनों के लिए सफलतापूर्वक बढ़ाया गया!`);
      setExtendModalSub(null);
      onRefresh();
    } else {
      showToast(res.error || "अवधि बढ़ाने में त्रुटि हुई", "error");
    }
  };

  const handleCancel = async (sub: SubscriptionRecord) => {
    if (!window.confirm(`क्या आप वाकई ${sub.user_name || sub.user_email || "इस छात्र"} का सब्सक्रिप्शन रद्द करना चाहते हैं?`)) {
      return;
    }
    const res = await cancelSubscription(sub.user_id, "Admin cancellation");
    if (res.success) {
      showToast("सब्सक्रिप्शन रद्द कर दिया गया");
      onRefresh();
    } else {
      showToast(res.error || "रद्द करने में त्रुटि हुई", "error");
    }
  };

  const handleRevoke = async (sub: SubscriptionRecord) => {
    if (!window.confirm(`⚠️ सावधान: यह क्रिया तुरंत VIP एक्सेस बंद कर देगी। क्या आप जारी रखना चाहते हैं?`)) {
      return;
    }
    const res = await revokeVipAccess({ userId: sub.user_id });
    if (res.success) {
      showToast("VIP एक्सेस तुरंत रद्द कर दिया गया");
      onRefresh();
    } else {
      showToast(res.error || "रद्द करने में त्रुटि हुई", "error");
    }
  };

  const handleManualGrant = async () => {
    if (!grantEmail.trim()) {
      showToast("कृपया छात्र का ईमेल या यूजर आईडी दर्ज करें", "error");
      return;
    }
    setIsSubmittingGrant(true);
    const res = await grantVipAccess({
      email: grantEmail.trim().toLowerCase(),
      planId: grantPlanId,
      days: grantDays,
    });
    setIsSubmittingGrant(false);
    if (res.success) {
      showToast("VIP एक्सेस सफलतापूर्वक प्रदान किया गया!");
      setShowGrantModal(false);
      setGrantEmail("");
      onRefresh();
    } else {
      showToast(res.error || "VIP प्रदान करने में त्रुटि हुई", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Search Controls */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#7045D8]" />
              Student Subscription Lifecycle Desk
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monitor active student passes, expiry dates, extensions, manual VIP grants, and cancellations.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowGrantModal(true)}
              className="flex items-center gap-2 px-3.5 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Manual VIP Grant
            </button>
            <button
              onClick={onRefresh}
              disabled={isLoading}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48] rounded-xl border border-slate-200 dark:border-[#31275E] transition-all cursor-pointer"
              title="Refresh subscriptions"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl border border-slate-200 dark:border-[#31275E] self-start">
            {(["all", "active", "expired", "cancelled"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer ${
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
              placeholder="Search by student, email or plan..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400"
            />
          </div>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Activated On</th>
                <th className="py-3 px-4">Valid Until</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#251C48]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#7045D8] mb-2" />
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
                    <tr key={sub.id} className="hover:bg-slate-50/50 dark:hover:bg-[#1f183d] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {sub.user_name || "Aspirant"}
                        </div>
                        <div className="text-[11px] text-slate-400">{sub.user_email || sub.user_id}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-800 dark:text-slate-200 uppercase bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[10px]">
                          {sub.plan_id.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            sub.is_active
                              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                              : sub.status === "cancelled"
                              ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          {sub.is_active ? "Active" : sub.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-[11px]">
                        {new Date(sub.starts_at).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 px-4">
                        {expiryDate ? (
                          <div>
                            <div className="text-slate-900 dark:text-white font-medium text-[11px]">
                              {expiryDate.toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </div>
                            <div
                              className={`text-[10px] font-semibold ${
                                daysLeft > 5
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : daysLeft > 0
                                  ? "text-amber-500"
                                  : "text-slate-400"
                              }`}
                            >
                              {daysLeft > 0 ? `${daysLeft} days remaining` : "Expired"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">No Expiry (Lifetime)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setExtendModalSub(sub)}
                            className="px-2 py-1 text-[11px] font-bold text-[#7045D8] bg-[#7045D8]/10 hover:bg-[#7045D8]/20 rounded-lg transition-colors cursor-pointer"
                            title="Extend Subscription"
                          >
                            Extend
                          </button>
                          <button
                            onClick={() => handleOpenHistory(sub)}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                            title="View Purchase History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {sub.is_active && (
                            <button
                              onClick={() => handleRevoke(sub)}
                              className="p-1 text-rose-400 hover:text-rose-600 rounded-lg cursor-pointer"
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
                  <td colSpan={6} className="text-center py-10 text-slate-400">
                    No subscriptions found matching the filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Extend Days Modal */}
      {extendModalSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#7045D8]" />
              Extend Student Subscription
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extending pass for: <strong>{extendModalSub.user_name || extendModalSub.user_email}</strong>
            </p>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                        ? "bg-[#7045D8] text-white border-[#7045D8]"
                        : "bg-slate-50 dark:bg-[#130E26] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#31275E]"
                    }`}
                  >
                    +{d}d
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Reason / Internal Note
              </label>
              <input
                type="text"
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                placeholder="e.g. Compensation for downtime or special reward"
                className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setExtendModalSub(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExtend}
                disabled={isSubmittingExtend}
                className="px-5 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmittingExtend ? "Extending..." : "Confirm Extension"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Grant Modal */}
      {showGrantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-emerald-500" />
              Direct VIP Pass Grant
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grant immediate VIP access without payment (e.g. for scholarship, support, or offline payment).
            </p>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Student Email or User UUID
              </label>
              <input
                type="text"
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                placeholder="e.g. student@gmail.com"
                className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Select Plan
                </label>
                <select
                  value={grantPlanId}
                  onChange={(e) => setGrantPlanId(e.target.value)}
                  className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                >
                  <option value="trial_weekly">7-Day Trial</option>
                  <option value="monthly">1 Month Pass</option>
                  <option value="yearly">1 Year Super Pass</option>
                  <option value="lifetime">Lifetime Pass</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  value={grantDays}
                  onChange={(e) => setGrantDays(Number(e.target.value))}
                  className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowGrantModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleManualGrant}
                disabled={isSubmittingGrant}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmittingGrant ? "Granting..." : "Grant VIP Access"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student History Modal */}
      {selectedSubForHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-2xl max-h-[85vh] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-[#31275E] flex justify-between items-center">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                  Student Purchase & Subscription History
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedSubForHistory.user_name || "Aspirant"} ({selectedSubForHistory.user_email || selectedSubForHistory.user_id})
                </p>
              </div>
              <button
                onClick={() => setSelectedSubForHistory(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {isLoadingHistory ? (
                <div className="text-center py-8 text-xs text-slate-400">Loading orders...</div>
              ) : userHistoryOrders.length > 0 ? (
                userHistoryOrders.map((ord) => (
                  <div
                    key={ord.order_id}
                    className="p-3.5 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {ord.order_id}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Plan: <span className="uppercase">{ord.plan_id}</span> • Method: {ord.payment_method}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {ord.paid_at ? new Date(ord.paid_at).toLocaleString("en-IN") : new Date(ord.created_at).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-black text-slate-900 dark:text-white">₹{ord.amount}</div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          ord.status === "PAID"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {ord.status}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-xs text-slate-400">
                  No orders found for this student.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
