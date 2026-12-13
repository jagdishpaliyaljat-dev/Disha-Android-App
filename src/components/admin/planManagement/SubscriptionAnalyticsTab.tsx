import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  Users,
  Wallet,
  Crown,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Layers,
  Calendar,
  Download,
  Search,
  Filter,
  RefreshCw,
} from "lucide-react";
import { PlanRevenueMetrics, SubscriptionPlan } from "../../../types/planManagement";
import { fetchPlanAnalytics } from "../../../services/payment/planManagementService";
import {
  StudentOrderRecord,
  fetchAdminOrders,
  reconcileAdminOrder,
} from "../../../services/payment/upiPaymentService";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

interface SubscriptionAnalyticsTabProps {
  plans: SubscriptionPlan[];
  adminEmail?: string;
}

export const SubscriptionAnalyticsTab: React.FC<SubscriptionAnalyticsTabProps> = ({
  plans,
  adminEmail = "admin",
}) => {
  const [metrics, setMetrics] = useState<PlanRevenueMetrics | null>(null);
  const [orders, setOrders] = useState<StudentOrderRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [reconcileId, setReconcileId] = useState("");
  const [isReconciling, setIsReconciling] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "PAID" | "PENDING_VERIFICATION" | "REFUNDED">("all");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [m, ords] = await Promise.all([
        fetchPlanAnalytics(),
        fetchAdminOrders("all", 50),
      ]);
      setMetrics(m);
      setOrders(ords);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReconcile = async () => {
    if (!reconcileId.trim()) return;
    setIsReconciling(true);
    triggerHaptic("medium");
    playClickSound();

    try {
      const res = await reconcileAdminOrder(reconcileId.trim());
      if (res.success) {
        showToast(`ऑर्डर ${reconcileId} सफलतापूर्वक रिकन्साइल हो गया: ${res.status}`);
        setReconcileId("");
        loadData();
      } else {
        showToast(`त्रुटि: ${res.error}`);
      }
    } finally {
      setIsReconciling(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <Wallet className="w-4 h-4 text-emerald-500" />
            <span>कुल राजस्व (Total Revenue)</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
            ₹{(metrics?.totalRevenue ?? 0).toLocaleString("en-IN")}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">सफल भुगतान से अर्जित कुल राशि</p>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <Crown className="w-4 h-4 text-amber-500" />
            <span>सक्रिय VIP सदस्य (Subscribers)</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-500">
            {metrics?.activeSubscribers ?? 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">वर्तमान सक्रिय VIP पास धारक</p>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <Users className="w-4 h-4 text-[#7045D8]" />
            <span>मुफ़्त छात्र (Free Students)</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#7045D8]">
            {metrics?.freeUsers ?? 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">मुफ़्त प्लान का उपयोग कर रहे छात्र</p>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <TrendingUp className="w-4 h-4 text-violet-500" />
            <span>मासिक अनुमानित (MRR)</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-violet-500">
            ₹{(metrics?.mrr ?? 0).toLocaleString("en-IN")}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">औसत मासिक आवर्ती राजस्व</p>
        </div>
      </div>

      {toast && (
        <div className="p-4 rounded-[20px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold animate-in fade-in flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Plan Breakdown Grid */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4">
          प्लान-वाइज़ ग्राहक व राजस्व विभाजन (Plan Revenue Breakdown)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {plans
            .filter((p) => p.type !== "free")
            .map((plan) => {
              const data = metrics?.planBreakdown?.[plan.id] || { count: 0, revenue: 0 };
              return (
                <div
                  key={plan.id}
                  className="p-3.5 rounded-[20px] bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5 space-y-1"
                >
                  <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">
                    {plan.hindiName}
                  </div>
                  <div className="text-lg font-black text-slate-900 dark:text-white">
                    ₹{data.revenue.toLocaleString("en-IN")}
                  </div>
                  <div className="text-[10px] text-slate-400 font-medium">
                    {data.count} सदस्य (Subscribers)
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Reconcile Order Tool & Transactions List */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              भुगतान ऑर्डर व रिकन्सिलेशन डेस्क (Orders & Reconciliation Desk)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cashfree PG के साथ सीधे लाइव पेमेंट स्टेटस चेक करें।
            </p>
          </div>

          {/* 1-Click Reconcile Input */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={reconcileId}
              onChange={(e) => setReconcileId(e.target.value)}
              placeholder="Order ID पेस्ट करें..."
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-mono"
            />
            <button
              onClick={handleReconcile}
              disabled={isReconciling || !reconcileId.trim()}
              className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {isReconciling ? "जाँच जारी..." : "Reconcile"}
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2">
          {[
            { id: "all", label: "सभी ऑर्डर्स" },
            { id: "PAID", label: "सफल (PAID)" },
            { id: "PENDING_VERIFICATION", label: "लंबित (Pending)" },
            { id: "REFUNDED", label: "रिफंडेड (Refunded)" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-ui ${
                statusFilter === tab.id
                  ? "bg-violet-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Orders Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-slate-400 text-[10px] uppercase font-bold">
                <th className="py-2.5 px-3">Order ID</th>
                <th className="py-2.5 px-3">छात्र (User)</th>
                <th className="py-2.5 px-3">प्लान (Plan)</th>
                <th className="py-2.5 px-3">राशि (Amount)</th>
                <th className="py-2.5 px-3">स्थिति (Status)</th>
                <th className="py-2.5 px-3">दिनांक (Date)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {filteredOrders.slice(0, 15).map((o) => (
                <tr key={o.order_id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.01]">
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-white truncate max-w-[140px]">
                    {o.order_id}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 truncate max-w-[150px]">
                    {o.user_email || o.user_name || o.user_id}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{o.plan_id}</td>
                  <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">₹{o.amount}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        o.status === "PAID"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : (o.status as any) === "REFUNDED"
                          ? "bg-purple-500/10 text-purple-600"
                          : "bg-amber-500/10 text-amber-600"
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                    {new Date(o.created_at).toLocaleDateString("hi-IN")}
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
