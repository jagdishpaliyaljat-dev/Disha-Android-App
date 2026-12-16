import React, { useState } from "react";
import {
  Crown,
  Sparkles,
  Plus,
  Edit2,
  Copy,
  Trash2,
  Archive,
  Power,
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Tag,
  Clock,
  Layers,
  ArrowRight,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { SubscriptionPlan, PlanType } from "../../../types/planManagement";
import {
  fetchMonetizationDiagnostics,
  runSubscriptionReconciliation,
  MonetizationDiagnostics,
} from "../../../services/payment/planManagementService";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

interface PlanOverviewTabProps {
  plans: SubscriptionPlan[];
  onOpenCreate: () => void;
  onOpenEdit: (plan: SubscriptionPlan) => void;
  onDuplicate: (planId: string) => void;
  onToggleActive: (planId: string, currentActive: boolean) => void;
  onArchive: (planId: string) => void;
  onReorder: (orderedIds: string[]) => void;
}

export const PlanOverviewTab: React.FC<PlanOverviewTabProps> = ({
  plans,
  onOpenCreate,
  onOpenEdit,
  onDuplicate,
  onToggleActive,
  onArchive,
  onReorder,
}) => {
  const [filter, setFilter] = useState<"all" | "active" | "archived" | "vip" | "free">("all");
  const [diag, setDiag] = useState<MonetizationDiagnostics | null>(null);
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileMsg, setReconcileMsg] = useState<string | null>(null);

  React.useEffect(() => {
    fetchMonetizationDiagnostics().then(setDiag).catch(() => {});
  }, []);

  const handleReconcile = async () => {
    setIsReconciling(true);
    setReconcileMsg(null);
    triggerHaptic("medium");
    const res = await runSubscriptionReconciliation();
    if (res.success) {
      setReconcileMsg(
        `Reconciled: ${res.expired_marked || 0} expired, ${res.profiles_synced || 0} synced, ${res.profiles_downgraded || 0} downgraded`
      );
      fetchMonetizationDiagnostics().then(setDiag).catch(() => {});
    } else {
      setReconcileMsg(res.error || "Reconciliation failed");
    }
    setIsReconciling(false);
  };

  const filteredPlans = plans.filter((p) => {
    if (p.id === "half_yearly" || p.id === "quarterly" || p.id === "custom") return false;
    if (filter === "active") return p.isActive && !p.isArchived;
    if (filter === "archived") return p.isArchived;
    if (filter === "free") return p.type === "free";
    if (filter === "vip") return p.type !== "free" && !p.isArchived;
    return true;
  });

  const activeCount = plans.filter((p) => p.isActive && !p.isArchived).length;
  const vipCount = plans.filter((p) => p.type !== "free" && !p.isArchived).length;
  const popularPlan = plans.find((p) => p.isPopular);

  const handleMove = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= plans.length) return;

    triggerHaptic("light");
    const reordered = [...plans];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    onReorder(reordered.map((p) => p.id));
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <Layers className="w-4 h-4 text-violet-500" />
            <span>कुल प्लान्स (Total)</span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-800 dark:text-white">
            {plans.length} <span className="text-xs font-normal text-slate-400">योजनाएं</span>
          </div>
        </div>

        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-semibold mb-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>सक्रिय प्लान्स (Active)</span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {activeCount} <span className="text-xs font-normal text-slate-400">लाइव</span>
          </div>
        </div>

        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center gap-2 text-amber-500 text-xs font-semibold mb-1">
            <Crown className="w-4 h-4" />
            <span>VIP टियर्स (Tiers)</span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-500">
            {vipCount} <span className="text-xs font-normal text-slate-400">प्रीमियम</span>
          </div>
        </div>

        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>सबसे लोकप्रिय (Top)</span>
          </div>
          <div className="text-sm font-bold text-slate-800 dark:text-white truncate">
            {popularPlan ? `${popularPlan.hindiName} (₹${popularPlan.amount})` : "निर्धारित नहीं"}
          </div>
        </div>
      </div>

      {/* Control Bar: Filters & Create Button */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {[
            { id: "all", label: "सभी (All)" },
            { id: "active", label: "सक्रिय (Active)" },
            { id: "vip", label: "VIP पास (VIP Only)" },
            { id: "free", label: "मुफ़्त (Free)" },
            { id: "archived", label: "आर्काइव (Archived)" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                triggerHaptic("light");
                setFilter(tab.id as any);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-ui whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? "bg-violet-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            triggerHaptic("medium");
            playClickSound();
            onOpenCreate();
          }}
          className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-md shadow-violet-500/20 transition-ui cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>नया प्लान बनाएं (New Plan)</span>
        </button>
      </div>

      {/* Plan Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPlans.map((plan, index) => {
          const discount =
            plan.originalAmount > plan.amount && plan.originalAmount > 0
              ? Math.round(((plan.originalAmount - plan.amount) / plan.originalAmount) * 100)
              : 0;

          const isFree = plan.type === "free" || plan.amount === 0;

          return (
            <div
              key={plan.id}
              className={`relative flex flex-col justify-between p-5 rounded-3xl border transition-ui ${
                plan.isArchived
                  ? "bg-slate-50/70 dark:bg-white/[0.01] border-dashed border-slate-300 dark:border-white/10 opacity-70"
                  : plan.isPopular
                  ? "bg-gradient-to-b from-violet-500/[0.04] to-transparent dark:from-violet-500/10 border-violet-500/40 shadow-lg shadow-violet-500/5"
                  : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 shadow-xs"
              }`}
            >
              {/* Header Badges */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isFree
                          ? "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300"
                          : "bg-violet-500/10 text-violet-600 dark:text-violet-400 border border-violet-500/20"
                      }`}
                    >
                      {plan.type}
                    </span>

                    {plan.tag && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                        {plan.tag}
                      </span>
                    )}

                    {plan.isPopular && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/10 text-rose-600 dark:text-rose-400">
                        ⭐ POPULAR
                      </span>
                    )}

                    {plan.isAutoPay && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                        ⚡ AUTOPAY
                      </span>
                    )}
                  </div>

                  {/* Move Up/Down Order */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleMove(index, "up")}
                      disabled={index === 0}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleMove(index, "down")}
                      disabled={index === plans.length - 1}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Plan Names */}
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {plan.hindiName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                  {plan.name} <span className="font-mono text-[10px] opacity-60">({plan.id})</span>
                </p>

                {/* Pricing Block */}
                <div className="flex items-baseline gap-2 mb-4">
                  <span className="text-2xl font-black text-slate-900 dark:text-white">
                    {isFree ? "मुफ़्त (Free)" : `₹${plan.amount}`}
                  </span>
                  {!isFree && plan.originalAmount > plan.amount && (
                    <span className="text-xs text-slate-400 line-through">
                      ₹{plan.originalAmount}
                    </span>
                  )}
                  {discount > 0 && (
                    <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-md">
                      {discount}% OFF
                    </span>
                  )}
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 ml-auto">
                    {plan.durationType === "lifetime" ? "आजीवन" : `${plan.durationDays} दिन`}
                  </span>
                </div>

                {/* Benefits List */}
                <div className="space-y-1.5 mb-5 border-t border-slate-100 dark:border-white/5 pt-3">
                  {(plan.benefits || []).slice(0, 4).map((b, bIdx) => (
                    <div
                      key={bIdx}
                      className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 line-clamp-1"
                    >
                      <span className="text-emerald-500 font-bold shrink-0">✓</span>
                      <span className="truncate">{b}</span>
                    </div>
                  ))}
                  {(plan.benefits || []).length > 4 && (
                    <div className="text-[10px] text-slate-400 font-medium pl-4">
                      +{(plan.benefits || []).length - 4} और लाभ...
                    </div>
                  )}
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-white/10">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      triggerHaptic("medium");
                      onOpenEdit(plan);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Edit2 className="w-3 h-3 text-violet-500" />
                    <span>संपादित करें</span>
                  </button>

                  <button
                    onClick={() => {
                      triggerHaptic("light");
                      onDuplicate(plan.id);
                    }}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-xs cursor-pointer transition-colors"
                    title="Duplicate Plan"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>

                  {!isFree && (
                    <button
                      onClick={() => {
                        triggerHaptic("light");
                        onArchive(plan.id);
                      }}
                      className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-rose-500/10 hover:text-rose-600 text-slate-400 text-xs cursor-pointer transition-colors"
                      title="Archive Plan"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => {
                    triggerHaptic("medium");
                    onToggleActive(plan.id, plan.isActive);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                    plan.isActive
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                      : "bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
                  }`}
                >
                  <Power className="w-3 h-3" />
                  <span>{plan.isActive ? "सक्रिय" : "बंद"}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Monetization Diagnostics & Safe Reconciliation */}
      {diag && (
        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-violet-500" />
              <span className="text-xs font-bold text-slate-800 dark:text-white">
                Monetization Diagnostics (Live DB)
              </span>
            </div>
            <button
              type="button"
              disabled={isReconciling}
              onClick={handleReconcile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isReconciling ? "animate-spin" : ""}`} />
              <span>{isReconciling ? "Reconciling..." : "Safe Reconcile"}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <div className="font-bold">{diag.active_premium}</div>
              <div className="opacity-80">Active VIP</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300">
              <div className="font-bold">{diag.free_members}</div>
              <div className="opacity-80">Free Users</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300">
              <div className="font-bold">{diag.expired_subscriptions}</div>
              <div className="opacity-80">Expired Subs</div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <div className="font-bold">{diag.paid_orders}</div>
              <div className="opacity-80">Paid Orders</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300">
              <div className="font-bold">{diag.pending_orders}</div>
              <div className="opacity-80">Pending Orders</div>
            </div>
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300">
              <div className="font-bold">{diag.failed_orders}</div>
              <div className="opacity-80">Failed Orders</div>
            </div>
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300">
              <div className="font-bold">{diag.payment_to_activation_failures + diag.subscription_to_entitlement_mismatches}</div>
              <div className="opacity-80">Entitlement Mismatches</div>
            </div>
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-300">
              <div className="font-bold">{diag.webhook_errors}</div>
              <div className="opacity-80">Webhook Errors</div>
            </div>
          </div>
          {reconcileMsg && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{reconcileMsg}</p>
          )}
        </div>
      )}
    </div>
  );
};
