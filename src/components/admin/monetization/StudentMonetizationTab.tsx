import React, { useState } from "react";
import {
  Users,
  Search,
  Sparkles,
  CreditCard,
  Clock,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Tag,
  ExternalLink,
  Plus,
  ArrowRight,
  Filter,
  DollarSign,
  UserCheck,
  UserX,
} from "lucide-react";
import { OrderRecord, SubscriptionRecord } from "../../../types/monetization";
import { StudentMonetization } from "../../../types/monetizationIntelligence";
import { extendSubscription, cancelSubscription } from "../../../services/payment/monetizationService";
import { grantVipAccess, revokeVipAccess } from "../../../services/payment/upiPaymentService";

interface StudentMonetizationTabProps {
  subscriptions: SubscriptionRecord[];
  orders: OrderRecord[];
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail?: string;
  onOpenRefundModal?: (order: OrderRecord) => void;
}

export const StudentMonetizationTab: React.FC<StudentMonetizationTabProps> = ({
  subscriptions,
  orders,
  onRefresh,
  showToast,
  onOpenRefundModal,
}) => {
  const [search, setSearch] = useState("");
  const [filterTier, setFilterTier] = useState<"all" | "vip" | "free" | "expiring" | "whales" | "expired">("all");
  const [selectedStudent, setSelectedStudent] = useState<StudentMonetization | null>(null);

  // Compute roster data
  const roster: StudentMonetization[] = subscriptions.map((s) => {
    const userOrders = orders.filter((o) => o.user_id === s.user_id);
    const paidOrders = userOrders.filter((o) => o.status === "PAID");
    const totalPaid = paidOrders.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const daysRemaining = s.expires_at
      ? Math.ceil((new Date(s.expires_at).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
      : 0;

    let status: StudentMonetization["status"] = "FREE_ASPIRANT";
    if (s.is_active && s.status === "active") {
      status = daysRemaining <= 3 ? "EXPIRING_SOON" : "ACTIVE_VIP";
    } else if (s.status === "cancelled") {
      status = "CANCELLED";
    } else {
      status = "EXPIRED";
    }

    let spenderCategory: StudentMonetization["spenderCategory"] = "FREE";
    if (totalPaid >= 149) spenderCategory = "WHALE";
    else if (totalPaid >= 10) spenderCategory = "REGULAR";
    else if (totalPaid > 0) spenderCategory = "TRIAL";

    return {
      userId: s.user_id,
      userName: s.user_name || undefined,
      userEmail: s.user_email || undefined,
      userPhone: s.user_phone || undefined,
      isPremium: s.is_active && s.status === "active",
      activePlan: s.plan_id,
      expiresAt: s.expires_at,
      daysRemaining,
      status,
      totalOrders: userOrders.length,
      totalPaid,
      lastPaymentDate: paidOrders[0]?.paid_at || paidOrders[0]?.created_at || null,
      usedCoupons: Array.from(new Set(userOrders.map((o) => o.coupon_code).filter(Boolean))) as string[],
      orders: userOrders,
      spenderCategory,
    };
  });

  const filteredRoster = roster.filter((stu) => {
    if (filterTier === "vip" && stu.status !== "ACTIVE_VIP" && stu.status !== "EXPIRING_SOON") return false;
    if (filterTier === "free" && stu.status !== "FREE_ASPIRANT") return false;
    if (filterTier === "expiring" && stu.status !== "EXPIRING_SOON") return false;
    if (filterTier === "whales" && stu.spenderCategory !== "WHALE") return false;
    if (filterTier === "expired" && stu.status !== "EXPIRED" && stu.status !== "CANCELLED") return false;

    if (!search) return true;
    const term = search.toLowerCase();
    return (
      (stu.userName || "").toLowerCase().includes(term) ||
      (stu.userEmail || "").toLowerCase().includes(term) ||
      (stu.userId || "").toLowerCase().includes(term) ||
      (stu.activePlan || "").toLowerCase().includes(term)
    );
  });

  const handleQuickExtend = async (userId: string, name?: string) => {
    const res = await extendSubscription(userId, 30, "Admin complimentary extension");
    if (res.success) {
      showToast(`${name || "छात्र"} का VIP पास 30 दिनों के लिए बढ़ाया गया!`);
      onRefresh();
    } else {
      showToast(res.error || "अवधि बढ़ाने में त्रुटि", "error");
    }
  };

  const handleRevokeStudent = async (userId: string) => {
    if (!window.confirm("क्या आप वाकई इस छात्र का VIP एक्सेस बंद करना चाहते हैं?")) return;
    const res = await revokeVipAccess({ userId });
    if (res.success) {
      showToast("VIP एक्सेस तुरंत रद्द कर दिया गया");
      onRefresh();
    } else {
      showToast(res.error || "रद्द करने में त्रुटि", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-[#4C1D95]/10 via-purple-900/10 to-transparent rounded-[20px] border border-[#7045D8]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-[#7045D8] text-white rounded-lg">
              <Users className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Student Monetization & VIP Lifetime Insights
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Search individual aspirant financial records, order history, coupon usage, and execute membership actions.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: "all", label: "All Aspirants" },
            { id: "vip", label: "Active VIPs" },
            { id: "expiring", label: "Expiring Soon (<3d)" },
            { id: "whales", label: "High Spenders (Whales >₹100)" },
            { id: "expired", label: "Expired & Churned" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterTier(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-ui cursor-pointer whitespace-nowrap ${
                filterTier === tab.id
                  ? "bg-[#7045D8] text-white shadow-xs"
                  : "bg-slate-100 dark:bg-[#130E26] text-slate-600 dark:text-slate-300 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by student name, email, or user ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs text-slate-900 dark:text-white outline-none w-72"
          />
        </div>
      </div>

      {/* Student Roster Table */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        {filteredRoster.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No student monetization records matching your search or filter.
          </div>
        ) : (
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-[#31275E] text-slate-400 font-semibold">
                  <th className="pb-3">Student Aspirant</th>
                  <th className="pb-3 text-center">Membership Status</th>
                  <th className="pb-3 text-center">Active Pass</th>
                  <th className="pb-3 text-center">Expiry & Days</th>
                  <th className="pb-3 text-right">Lifetime Paid (LTV)</th>
                  <th className="pb-3 text-center">Coupons Used</th>
                  <th className="pb-3 text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#31275E]">
                {filteredRoster.slice(0, 50).map((stu) => (
                  <tr key={stu.userId} className="hover:bg-slate-50/50 dark:hover:bg-[#241D48]/50">
                    <td className="py-3">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {stu.userName || "Student Aspirant"}
                        {stu.spenderCategory === "WHALE" && (
                          <span className="px-1.5 py-0.2 bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 text-[9px] font-black rounded">
                            WHALE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{stu.userEmail || stu.userId}</div>
                    </td>
                    <td className="py-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                          stu.status === "ACTIVE_VIP"
                            ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600"
                            : stu.status === "EXPIRING_SOON"
                            ? "bg-amber-50 dark:bg-amber-950/40 text-amber-600 animate-pulse"
                            : "bg-slate-100 dark:bg-[#241D48] text-slate-500"
                        }`}
                      >
                        {stu.status}
                      </span>
                    </td>
                    <td className="py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                      {stu.activePlan || "None"}
                    </td>
                    <td className="py-3 text-center text-slate-500 font-medium">
                      {stu.expiresAt ? (
                        <div>
                          <div>{new Date(stu.expiresAt).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}</div>
                          <div className="text-[10px] text-slate-400">{stu.daysRemaining}d left</div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3 text-right font-black text-slate-900 dark:text-white">
                      ₹{stu.totalPaid.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 text-center">
                      {stu.usedCoupons.length > 0 ? (
                        <span className="font-mono text-[10px] bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] px-1.5 py-0.5 rounded font-bold">
                          {stu.usedCoupons.join(", ")}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedStudent(stu)}
                          className="px-2.5 py-1 bg-slate-100 dark:bg-[#241D48] text-slate-700 dark:text-slate-200 rounded-lg font-bold text-[11px] hover:bg-slate-200 cursor-pointer"
                        >
                          View Drawer
                        </button>
                        <button
                          onClick={() => handleQuickExtend(stu.userId, stu.userName)}
                          className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg font-bold text-[11px] hover:bg-emerald-600 hover:text-white cursor-pointer"
                          title="Grant +30 days"
                        >
                          +30d
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Profile & Monetization Drawer Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-xl rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#31275E] pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedStudent.userName || "Student Aspirant"}
                </h3>
                <p className="text-xs text-slate-400 font-mono">{selectedStudent.userEmail || selectedStudent.userId}</p>
              </div>
              <span className="px-2.5 py-1 bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] font-bold text-xs rounded-xl">
                {selectedStudent.status}
              </span>
            </div>

            {/* Quick Stats Grid */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#31275E]">
                <div className="text-[10px] text-slate-400">Total Lifetime Paid</div>
                <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">
                  ₹{selectedStudent.totalPaid}
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#31275E]">
                <div className="text-[10px] text-slate-400">Total Orders</div>
                <div className="text-lg font-black text-[#7045D8] mt-0.5">
                  {selectedStudent.totalOrders}
                </div>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#31275E]">
                <div className="text-[10px] text-slate-400">Days Remaining</div>
                <div className="text-lg font-black text-emerald-600 mt-0.5">
                  {selectedStudent.daysRemaining || 0}d
                </div>
              </div>
            </div>

            {/* Order History */}
            <div>
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                Order & Payment Ledger
              </h4>
              {selectedStudent.orders.length === 0 ? (
                <div className="text-xs text-slate-400 py-3 text-center">No orders found.</div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {selectedStudent.orders.map((o) => (
                    <div
                      key={o.order_id}
                      className="p-2.5 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#31275E] flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-[#7045D8]">{o.order_id}</div>
                        <div className="text-[10px] text-slate-400">
                          {o.plan_id} • ₹{o.amount} • {o.status}
                        </div>
                      </div>
                      {o.status === "PAID" && onOpenRefundModal && (
                        <button
                          onClick={() => {
                            onOpenRefundModal(o);
                            setSelectedStudent(null);
                          }}
                          className="px-2 py-0.5 bg-rose-50 text-rose-600 rounded text-[10px] font-bold hover:bg-rose-100"
                        >
                          Refund
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-[#31275E]">
              <button
                onClick={() => handleRevokeStudent(selectedStudent.userId)}
                className="px-3 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl font-bold text-xs"
              >
                Revoke VIP
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    handleQuickExtend(selectedStudent.userId, selectedStudent.userName);
                    setSelectedStudent(null);
                  }}
                  className="px-4 py-1.5 bg-[#7045D8] hover:bg-[#7045D8] text-white text-xs font-bold rounded-xl"
                >
                  +30 Days Extension
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
