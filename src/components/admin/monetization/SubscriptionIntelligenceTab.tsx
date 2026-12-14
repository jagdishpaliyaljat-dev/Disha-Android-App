import React from "react";
import {
  Users,
  Clock,
  RotateCcw,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Sparkles,
  CheckCircle2,
  XCircle,
  Calendar,
  Layers,
  ArrowRight,
  ShieldCheck,
  Percent,
} from "lucide-react";
import { SubscriptionRecord, OrderRecord } from "../../../types/monetization";
import { computeSubscriptionIntelligence } from "../../../services/payment/monetizationIntelligenceService";

interface SubscriptionIntelligenceTabProps {
  subscriptions: SubscriptionRecord[];
  orders: OrderRecord[];
  onNavigateTab: (tab: string) => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const SubscriptionIntelligenceTab: React.FC<SubscriptionIntelligenceTabProps> = ({
  subscriptions,
  orders,
  onNavigateTab,
}) => {
  const intel = computeSubscriptionIntelligence(subscriptions, orders);

  const {
    activeSubscriptions,
    expiringToday,
    expiring3d,
    expiring7d,
    expiring15d,
    expiring30d,
    expiredSubscriptions,
    cancelledSubscriptions,
    renewedSubscriptions,
    retentionRate,
    churnRate,
    ltv,
    avgDurationDays,
    cohorts,
  } = intel;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-purple-900/10 via-[#4C1D95]/10 to-transparent rounded-[20px] border border-disha-purple/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-disha-purple text-white rounded-lg">
              <Users className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Subscription & Retention Intelligence
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Track student VIP lifecycle cohorts, upcoming expirations, churn risks, and lifetime value.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateTab("expiry-renewals")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-disha-purple text-white text-xs font-bold rounded-xl hover:bg-disha-purple transition-ui cursor-pointer shadow-xs"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Open Expiry & Renewal Desk</span>
          </button>
        </div>
      </div>

      {/* KPI Cards — Primary Subscription Health */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {/* Active Subscriptions */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Active VIP Subscribers</span>
            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {activeSubscriptions}
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Current active passes
          </div>
        </div>

        {/* Retention Rate */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Retention Rate</span>
            <span className="p-1.5 bg-purple-50 dark:bg-purple-950/40 text-disha-purple rounded-lg">
              <RotateCcw className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-disha-purple dark:text-disha-purple-light">
            {retentionRate}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {renewedSubscriptions} renewed passes
          </div>
        </div>

        {/* Churn Rate */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Churn Rate</span>
            <span className="p-1.5 bg-rose-50 dark:bg-rose-950/40 text-rose-500 rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-rose-500">
            {churnRate}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {expiredSubscriptions} expired, {cancelledSubscriptions} cancelled
          </div>
        </div>

        {/* Student LTV */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Customer Lifetime Value</span>
            <span className="p-1.5 bg-[#F5F0FF] dark:bg-[#2E1065]/40 text-disha-purple rounded-lg">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            ₹{ltv.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-disha-purple font-semibold mt-1">
            Avg duration: {avgDurationDays} days
          </div>
        </div>
      </div>

      {/* Upcoming Expiry Buckets Strip */}
      <div className="p-5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-500" />
              Subscription Expiration Timetable & Upcoming Renewal Buckets
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aspirants whose VIP access will expire soon — high-priority retention targets
            </p>
          </div>
          <button
            onClick={() => onNavigateTab("expiry-renewals")}
            className="text-xs font-bold text-disha-purple hover:underline cursor-pointer"
          >
            Manage Renewal Queue →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {/* Expiring Today */}
          <div className="p-3.5 bg-rose-50/60 dark:bg-rose-950/20 rounded-xl border border-rose-200/50 dark:border-rose-900/30 text-center">
            <span className="inline-block px-2 py-0.5 bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-[10px] font-bold rounded-md mb-1.5">
              CRITICAL
            </span>
            <div className="text-xl font-black text-rose-600 dark:text-rose-400">
              {expiringToday}
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
              Expiring Today
            </div>
            <div className="text-[10px] text-slate-400">&lt; 24 hours remaining</div>
          </div>

          {/* Expiring in 3 Days */}
          <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/20 rounded-xl border border-amber-200/50 dark:border-amber-900/30 text-center">
            <span className="inline-block px-2 py-0.5 bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[10px] font-bold rounded-md mb-1.5">
              HIGH RISK
            </span>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400">
              {expiring3d}
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
              Next 3 Days
            </div>
            <div className="text-[10px] text-slate-400">24h – 72h window</div>
          </div>

          {/* Expiring in 7 Days */}
          <div className="p-3.5 bg-purple-50/60 dark:bg-purple-950/20 rounded-xl border border-purple-200/50 dark:border-purple-900/30 text-center">
            <span className="inline-block px-2 py-0.5 bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-[10px] font-bold rounded-md mb-1.5">
              REMINDER
            </span>
            <div className="text-xl font-black text-disha-purple dark:text-disha-purple-light">
              {expiring7d}
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
              Next 7 Days
            </div>
            <div className="text-[10px] text-slate-400">Send 1st notice</div>
          </div>

          {/* Expiring in 15 Days */}
          <div className="p-3.5 bg-[#F5F0FF]/60 dark:bg-[#2E1065]/20 rounded-xl border border-[#DDD6FE]/50 dark:border-[#4C1D95]/30 text-center">
            <span className="inline-block px-2 py-0.5 bg-[#EDE9FE] dark:bg-[#4C1D95]/50 text-disha-purple-deep dark:text-[#C4B5FD] text-[10px] font-bold rounded-md mb-1.5">
              UPCOMING
            </span>
            <div className="text-xl font-black text-disha-purple dark:text-disha-purple-light">
              {expiring15d}
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
              Next 15 Days
            </div>
            <div className="text-[10px] text-slate-400">Mid-term queue</div>
          </div>

          {/* Expiring in 30 Days */}
          <div className="p-3.5 bg-slate-50 dark:bg-ink-900 rounded-xl border border-slate-200 dark:border-ink-600 text-center">
            <span className="inline-block px-2 py-0.5 bg-slate-200 dark:bg-ink-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold rounded-md mb-1.5">
              HEALTHY
            </span>
            <div className="text-xl font-black text-slate-800 dark:text-slate-200">
              {expiring30d}
            </div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">
              Next 30 Days
            </div>
            <div className="text-[10px] text-slate-400">Active engagement</div>
          </div>
        </div>
      </div>

      {/* Monthly Retention Cohorts Table */}
      <div className="p-5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-disha-purple" />
              Historical Student Retention Cohorts
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Percentage of subscribing aspirants retaining active membership after 30, 60, and 90 days
            </p>
          </div>
        </div>

        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-ink-600 text-slate-400 font-semibold">
                <th className="pb-3">Cohort Period</th>
                <th className="pb-3 text-center">New Subscribers</th>
                <th className="pb-3 text-center">30-Day Retention</th>
                <th className="pb-3 text-center">60-Day Retention</th>
                <th className="pb-3 text-right">90-Day Retention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-ink-600">
              {cohorts.map((c) => (
                <tr key={c.cohortMonth} className="hover:bg-slate-50/50 dark:hover:bg-ink-700/50">
                  <td className="py-3 font-bold text-slate-800 dark:text-slate-200">
                    {c.cohortMonth}
                  </td>
                  <td className="py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                    {c.initialSubscribers}
                  </td>
                  <td className="py-3 text-center">
                    <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-md font-bold">
                      {c.retainedAfter30dPct}%
                    </span>
                  </td>
                  <td className="py-3 text-center">
                    <span className="px-2 py-0.5 bg-purple-50 dark:bg-purple-950/40 text-disha-purple rounded-md font-bold">
                      {c.retainedAfter60dPct}%
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <span className="px-2 py-0.5 bg-[#F5F0FF] dark:bg-[#2E1065]/40 text-disha-purple rounded-md font-bold">
                      {c.retainedAfter90dPct}%
                    </span>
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
