import React, { useState } from "react";
import {
  Users,
  TrendingUp,
  Target,
  Sparkles,
  ArrowRight,
  Filter,
  Layers,
  Eye,
  CheckCircle2,
  Lock,
  Compass,
  Zap,
  ShoppingBag,
  Megaphone,
  Percent,
} from "lucide-react";
import { OrderRecord, SubscriptionRecord, AbandonedCheckoutRecord } from "../../../types/monetization";
import { computeConversionAnalytics } from "../../../services/payment/monetizationIntelligenceService";

interface ConversionAnalyticsTabProps {
  orders: OrderRecord[];
  subscriptions: SubscriptionRecord[];
  abandonedCheckouts: AbandonedCheckoutRecord[];
  onNavigateTab: (tab: string) => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const ConversionAnalyticsTab: React.FC<ConversionAnalyticsTabProps> = ({
  orders,
  subscriptions,
  abandonedCheckouts,
  onNavigateTab,
}) => {
  const conversionData = computeConversionAnalytics(orders, subscriptions, 0, abandonedCheckouts);

  const {
    totalFreeUsers,
    totalPremiumUsers,
    totalRegisteredUsers,
    newConversions,
    dailyConversionRate,
    monthlyConversionRate,
    overallConversionRate,
    journey,
    sources,
    planViewsVsPurchases,
    popupConversion,
    campaignConversion,
  } = conversionData;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-violet-900/10 via-purple-900/10 to-transparent rounded-[20px] border border-disha-purple/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-disha-purple text-white rounded-lg">
              <Compass className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Free-to-Premium Conversion Intelligence
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Student conversion funnel, paywall touchpoint attribution, and plan checkout efficiencies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigateTab("campaigns")}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-disha-purple text-white text-xs font-bold rounded-xl hover:bg-disha-purple transition-ui cursor-pointer shadow-xs"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Launch Offer Campaign</span>
          </button>
        </div>
      </div>

      {/* KPI Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {/* Total Free Users */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Free Aspirants</span>
            <span className="p-1.5 bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 rounded-lg">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {totalFreeUsers.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Potential for VIP monetization
          </div>
        </div>

        {/* Total Premium Users */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Active VIP Members</span>
            <span className="p-1.5 bg-purple-50 dark:bg-purple-950/40 text-disha-purple rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-disha-purple dark:text-disha-purple-light">
            {totalPremiumUsers.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            +{newConversions} converted this month
          </div>
        </div>

        {/* Overall Conversion Rate */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Overall Conversion Rate</span>
            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
              <Percent className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {overallConversionRate}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Registered-to-Paid lifetime
          </div>
        </div>

        {/* Monthly Conversion Rate */}
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
            <span>Monthly Run-rate</span>
            <span className="p-1.5 bg-[#F5F0FF] dark:bg-[#2E1065]/40 text-disha-purple rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white">
            {monthlyConversionRate}%
          </div>
          <div className="text-[11px] text-disha-purple font-semibold mt-1">
            Daily pace: {dailyConversionRate}%
          </div>
        </div>
      </div>

      {/* Full Journey Funnel Visualization */}
      <div className="p-5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-disha-purple" />
              Student Free-to-Paid Conversion Funnel
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Step-by-step conversion progression from student onboarding to paid VIP activation
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {journey.map((stage, idx) => (
            <div key={stage.stage} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-purple-100 dark:bg-purple-950 text-disha-purple flex items-center justify-center text-[10px]">
                    {idx + 1}
                  </span>
                  {stage.label}
                </span>
                <div className="flex items-center gap-3 text-right">
                  <span className="text-slate-900 dark:text-white font-extrabold">
                    {stage.count.toLocaleString("en-IN")}
                  </span>
                  <span className="text-[11px] text-disha-purple dark:text-disha-purple-light font-bold w-14 text-right">
                    {stage.conversionRate}%
                  </span>
                  {idx > 0 && stage.dropRate > 0 && (
                    <span className="text-[11px] text-rose-500 font-medium w-16 text-right">
                      -{stage.dropRate}% drop
                    </span>
                  )}
                </div>
              </div>
              <div className="w-full bg-slate-100 dark:bg-ink-900 h-3 rounded-full overflow-hidden">
                <div
                  style={{ width: `${Math.max(5, stage.conversionRate)}%` }}
                  className="h-full bg-gradient-to-r from-disha-purple via-purple-500 to-disha-purple rounded-full transition-ui duration-500"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Attribution Sources & Popup Performance Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Conversion Source Attribution */}
        <div className="p-5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-emerald-600" />
              Conversion Touchpoint Attribution
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">Share of Total</span>
          </div>

          <div className="space-y-3.5">
            {sources.map((src) => (
              <div key={src.source} className="p-3 bg-slate-50 dark:bg-ink-900 rounded-xl border border-slate-100 dark:border-ink-600">
                <div className="flex items-center justify-between text-xs font-bold mb-1">
                  <span className="text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-disha-purple" />
                    {src.label}
                  </span>
                  <span className="text-disha-purple font-extrabold">{src.percentage}%</span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{src.count} converted students</span>
                  <span className="font-semibold text-emerald-600">₹{src.revenue.toLocaleString("en-IN")} generated</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Popup & Campaign Conversion Efficiency */}
        <div className="p-5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              Modal & Promotion Conversion Health
            </h3>
          </div>

          {/* Paywall Popup Metrics Card */}
          <div className="p-4 bg-purple-50/50 dark:bg-purple-950/20 rounded-xl border border-purple-200/50 dark:border-purple-800/30 space-y-2">
            <div className="text-xs font-bold text-purple-900 dark:text-purple-300">
              Paywall Modal / In-App Popup Efficiency
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div>
                <div className="text-[10px] text-slate-400">Impressions</div>
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  {popupConversion.totalImpressions}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Converted</div>
                <div className="text-sm font-black text-emerald-600">
                  {popupConversion.totalConverted}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Conv. Rate</div>
                <div className="text-sm font-black text-disha-purple">
                  {popupConversion.conversionRate}%
                </div>
              </div>
            </div>
          </div>

          {/* Campaign Impact Card */}
          <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200/50 dark:border-amber-800/30 space-y-2">
            <div className="text-xs font-bold text-amber-900 dark:text-amber-300">
              Exam Campaign & Coupon Conversion
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div>
                <div className="text-[10px] text-slate-400">Promo Clicks</div>
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  {campaignConversion.totalCampaignClicks}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Purchases</div>
                <div className="text-sm font-black text-emerald-600">
                  {campaignConversion.totalCampaignPurchases}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Conversion</div>
                <div className="text-sm font-black text-amber-600">
                  {campaignConversion.conversionRate}%
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-ink-900 rounded-xl text-xs text-slate-500 flex items-center justify-between">
            <span>Need to boost paywall conversion?</span>
            <button
              onClick={() => onNavigateTab("coupons")}
              className="text-disha-purple font-bold hover:underline cursor-pointer"
            >
              Add Promo Coupon →
            </button>
          </div>
        </div>
      </div>

      {/* Most Viewed vs Purchased Plans Table */}
      <div className="p-5 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-xs">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
          <ShoppingBag className="w-4 h-4 text-purple-600" />
          Plan Interest vs Purchase Conversion Efficiency
        </h3>

        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-ink-600 text-slate-400 font-semibold">
                <th className="pb-3">Plan Name</th>
                <th className="pb-3 text-center">Plan Views</th>
                <th className="pb-3 text-center">Verified Purchases</th>
                <th className="pb-3 text-right">View-to-Paid Conversion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-ink-600">
              {planViewsVsPurchases.map((p) => (
                <tr key={p.planId} className="hover:bg-slate-50/50 dark:hover:bg-ink-700/50">
                  <td className="py-3 font-bold text-slate-800 dark:text-slate-200">
                    {p.planName}
                  </td>
                  <td className="py-3 text-center text-slate-600 dark:text-slate-300 font-medium">
                    {p.views}
                  </td>
                  <td className="py-3 text-center font-bold text-emerald-600">
                    {p.purchases}
                  </td>
                  <td className="py-3 text-right font-extrabold text-disha-purple dark:text-disha-purple-light">
                    {p.conversionRate}%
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
