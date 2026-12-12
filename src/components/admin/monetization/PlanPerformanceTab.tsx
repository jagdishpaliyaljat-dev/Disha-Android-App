import React, { useState } from "react";
import {
  Crown,
  TrendingUp,
  RotateCcw,
  Clock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Percent,
  Layers,
  Sparkles,
  ArrowUpRight,
} from "lucide-react";
import { OrderRecord, SubscriptionRecord } from "../../../types/monetization";
import { computePlanPerformance } from "../../../services/payment/monetizationIntelligenceService";

interface PlanPerformanceTabProps {
  orders: OrderRecord[];
  subscriptions: SubscriptionRecord[];
  onNavigateTab: (tab: string) => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const PlanPerformanceTab: React.FC<PlanPerformanceTabProps> = ({
  orders,
  subscriptions,
  onNavigateTab,
}) => {
  const plans = computePlanPerformance(orders, subscriptions);
  const totalGross = plans.reduce((sum, p) => sum + p.grossRevenue, 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-amber-900/10 via-purple-900/10 to-transparent rounded-[20px] border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-amber-500 text-white rounded-lg">
              <Crown className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Plan Performance & Comparative Analytics
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Multi-plan matrix comparing revenue, purchases, active subscriber counts, renewal vs churn, and duration.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateTab("plans")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#7045D8] text-white text-xs font-bold rounded-xl hover:bg-[#6035C8] transition-all cursor-pointer shadow-xs"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Manage Plans & Pricing</span>
          </button>
        </div>
      </div>

      {/* Multi-Plan Comparison Matrix Table */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#7045D8]" />
              Plan-by-Plan Performance Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Authoritative comparisons of all available DISHA PYQ VIP tiers
            </p>
          </div>
        </div>

        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-[#2D2355] text-slate-400 font-semibold">
                <th className="pb-3">Rank & Plan</th>
                <th className="pb-3 text-center">Price (INR)</th>
                <th className="pb-3 text-center">Cycle</th>
                <th className="pb-3 text-right">Gross Revenue</th>
                <th className="pb-3 text-right">Net Revenue</th>
                <th className="pb-3 text-center">Purchases</th>
                <th className="pb-3 text-center">Active Subs</th>
                <th className="pb-3 text-center">Renewal %</th>
                <th className="pb-3 text-center">Expiry %</th>
                <th className="pb-3 text-center">Refund %</th>
                <th className="pb-3 text-right">Avg Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#2D2355]">
              {plans.map((p) => (
                <tr key={p.planId} className="hover:bg-slate-50/50 dark:hover:bg-[#251C48]/50">
                  <td className="py-3 font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-[#251C48] text-[#7045D8] flex items-center justify-center text-[10px] font-black">
                      #{p.popularityRank}
                    </span>
                    <span>{p.planName}</span>
                  </td>
                  <td className="py-3 text-center font-bold text-slate-900 dark:text-white">
                    ₹{p.price}
                  </td>
                  <td className="py-3 text-center text-slate-500 font-medium">
                    {p.billingCycle}
                  </td>
                  <td className="py-3 text-right font-extrabold text-slate-900 dark:text-white">
                    ₹{p.grossRevenue.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 text-right font-extrabold text-purple-600 dark:text-purple-400">
                    ₹{p.netRevenue.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 text-center font-bold text-slate-800 dark:text-slate-200">
                    {p.purchases}
                  </td>
                  <td className="py-3 text-center">
                    <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-md font-bold">
                      {p.activeSubscribers}
                    </span>
                  </td>
                  <td className="py-3 text-center font-semibold text-emerald-600">
                    {p.renewalRate}%
                  </td>
                  <td className="py-3 text-center font-medium text-slate-500">
                    {p.expiryRate}%
                  </td>
                  <td className="py-3 text-center font-medium text-rose-500">
                    {p.refundRate}%
                  </td>
                  <td className="py-3 text-right text-slate-500 font-medium">
                    {p.avgDurationDays} days
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plan Revenue Distribution Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {plans.map((p) => {
          const sharePct = totalGross > 0 ? Math.round((p.grossRevenue / totalGross) * 100) : 0;
          return (
            <div
              key={p.planId}
              className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">{p.planName}</span>
                <span className="text-[11px] font-bold text-[#7045D8]">{sharePct}% share</span>
              </div>
              <div className="text-xl font-black text-slate-900 dark:text-white">
                ₹{p.grossRevenue.toLocaleString("en-IN")}
              </div>
              <div className="w-full bg-slate-100 dark:bg-[#130E26] h-2 rounded-full overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, sharePct)}%` }}
                  className="h-full bg-gradient-to-r from-[#7045D8] to-purple-400 rounded-full"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                <span>{p.purchases} sales</span>
                <span>{p.activeSubscribers} active</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
