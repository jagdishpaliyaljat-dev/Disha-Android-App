import React, { useState } from "react";
import {
  TrendingUp,
  Wallet,
  CreditCard,
  CheckCircle2,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  BarChart3,
  Download,
  Zap,
} from "lucide-react";
import { OrderRecord } from "../../../types/monetization";
import {
  TimeframePreset,
  CustomDateRange,
  RevenueAnalytics,
} from "../../../types/monetizationIntelligence";
import {
  computeRevenueAnalytics,
  exportReportToCsv,
} from "../../../services/payment/monetizationIntelligenceService";

interface RevenueDashboardTabProps {
  orders: OrderRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  onNavigateTab: (tab: string) => void;
  adminEmail?: string;
}

export const RevenueDashboardTab: React.FC<RevenueDashboardTabProps> = ({
  orders,
  isLoading: _isLoading,
  onRefresh: _onRefresh,
  onNavigateTab,
}) => {
  const [timeframe, setTimeframe] = useState<TimeframePreset>("30d");
  const [showCustomRange, setShowCustomRange] = useState(false);
  const [customRange, setCustomRange] = useState<CustomDateRange>({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
  });
  const [hoveredTrendDay, setHoveredTrendDay] = useState<{
    date: string;
    gross: number;
    net: number;
    orders: number;
    successful: number;
    failed: number;
  } | null>(null);

  const analytics: RevenueAnalytics = computeRevenueAnalytics(
    orders,
    timeframe,
    timeframe === "custom" ? customRange : undefined
  );

  const gross = analytics.totalVerifiedRevenue;
  const net = analytics.netRevenue;
  const refunded = analytics.totalRefundedAmount;
  const today = analytics.revenueToday;
  const weekly = analytics.revenueWeekly;
  const monthly = analytics.revenueMonthly;
  const annual = analytics.revenueAnnual;
  const pendingSettlements = analytics.pendingSettlements;
  const successful = analytics.successfulTransactions;
  const failed = analytics.failedTransactions;
  const pending = analytics.pendingTransactions;
  const totalTx = analytics.totalTransactions;
  const arpu = analytics.arpu;
  const growthPct = analytics.revenueGrowthPct;

  const planBreakdown = analytics.planBreakdown;
  const methodBreakdown = analytics.methodBreakdown;
  const dailyTrend = analytics.dailyTrend;

  const maxGross = Math.max(...dailyTrend.map((d) => d.gross), 100);
  const successRate =
    totalTx > 0 ? Math.round((successful / totalTx) * 1000) / 10 : null;
  const hasAnyRevenue = dailyTrend.some((d) => d.gross > 0 || d.orders > 0);

  const timeframePresets: Array<{ id: TimeframePreset; label: string }> = [
    { id: "today", label: "Today" },
    { id: "7d", label: "7D" },
    { id: "30d", label: "30D" },
    { id: "90d", label: "90D" },
    { id: "1y", label: "1Y" },
    { id: "all", label: "All" },
  ];

  return (
    <div className="space-y-4">
      {/* Responsive Timeframe Pills + CSV Export */}
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 grid grid-cols-7 gap-1 p-1 bg-white rounded-2xl border-[0.75px] border-[#E8E5DF]">
          {timeframePresets.map((preset) => {
            const active = timeframe === preset.id && !showCustomRange;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setTimeframe(preset.id);
                  setShowCustomRange(false);
                }}
                className={`py-1.5 px-1 rounded-xl text-[11px] font-bold transition-ui cursor-pointer truncate ${
                  active
                    ? "bg-[#111110] text-white"
                    : "text-[#4A4A46] hover:bg-[#F1EFEA]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setShowCustomRange(!showCustomRange);
              setTimeframe("custom");
            }}
            aria-label="Custom date range"
            className={`py-1.5 px-1 rounded-xl text-[11px] font-bold transition-ui cursor-pointer flex items-center justify-center gap-1 truncate ${
              timeframe === "custom" || showCustomRange
                ? "bg-[#111110] text-white"
                : "text-[#4A4A46] hover:bg-[#F1EFEA]"
            }`}
          >
            <Calendar className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">Custom</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => exportReportToCsv("SUMMARY", timeframe, orders)}
          className="h-9 px-3 rounded-xl bg-white border-[0.75px] border-[#E8E5DF] hover:bg-[#F1EFEA] text-xs font-bold text-[#4A4A46] flex items-center gap-1.5 cursor-pointer shrink-0"
          aria-label="Export CSV"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">CSV</span>
        </button>
      </div>

      {/* Custom Date Range Picker */}
      {showCustomRange && (
        <div className="p-3.5 bg-white rounded-[20px] border border-[#0E5A46]/30 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[#7D7C76]">
            <span>From:</span>
            <input
              type="date"
              value={customRange.startDate}
              onChange={(e) =>
                setCustomRange((prev) => ({
                  ...prev,
                  startDate: e.target.value,
                }))
              }
              className="px-3 py-1.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#111110]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs font-semibold text-[#7D7C76]">
            <span>To:</span>
            <input
              type="date"
              value={customRange.endDate}
              onChange={(e) =>
                setCustomRange((prev) => ({
                  ...prev,
                  endDate: e.target.value,
                }))
              }
              className="px-3 py-1.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#111110]"
            />
          </label>
        </div>
      )}

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#7D7C76] mb-1.5">
            <span>Gross Revenue</span>
            <TrendingUp className="w-4 h-4 text-[#0E5A46]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#111110] tabular-nums">
            ₹{gross.toLocaleString("en-IN")}
          </div>
          <div className="mt-1.5 text-[11px] font-bold">
            {growthPct >= 0 ? (
              <span className="inline-flex items-center text-[#0E5A46]">
                <ArrowUpRight className="w-3.5 h-3.5" />+{growthPct}%
              </span>
            ) : (
              <span className="inline-flex items-center text-[#B8422B]">
                <ArrowDownRight className="w-3.5 h-3.5" />
                {growthPct}%
              </span>
            )}
          </div>
        </div>

        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#7D7C76] mb-1.5">
            <span>Net Revenue</span>
            <Wallet className="w-4 h-4 text-[#0E5A46]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#111110] tabular-nums">
            ₹{net.toLocaleString("en-IN")}
          </div>
          <div className="mt-1.5 text-[11px] text-[#7D7C76] truncate">
            ₹{refunded.toLocaleString("en-IN")} refunded
          </div>
        </div>

        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#7D7C76] mb-1.5">
            <span>ARPU</span>
            <Sparkles className="w-4 h-4 text-[#0E5A46]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#111110] tabular-nums">
            ₹{arpu.toLocaleString("en-IN")}
          </div>
          <div className="mt-1.5 text-[11px] text-[#0E5A46] font-semibold truncate">
            {successful} paying users
          </div>
        </div>

        <div className="p-4 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
          <div className="flex items-center justify-between text-[11px] font-bold text-[#7D7C76] mb-1.5">
            <span>Orders</span>
            <CheckCircle2 className="w-4 h-4 text-[#9E6312]" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-[#111110] tabular-nums">
            {successful}{" "}
            <span className="text-xs font-bold text-[#AAA8A1]">/ {totalTx}</span>
          </div>
          <div className="mt-1.5 text-[11px] text-[#7D7C76] flex items-center gap-1.5">
            <span className="text-[#0E5A46] font-bold">
              {successRate !== null ? `${successRate}%` : "—"}
            </span>
            <span>•</span>
            <span className="text-[#B8422B]">{failed} failed</span>
          </div>
        </div>
      </div>

      {/* Period Summary Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {[
          { label: "Today", val: `₹${today.toLocaleString("en-IN")}` },
          { label: "7 Days", val: `₹${weekly.toLocaleString("en-IN")}` },
          { label: "30 Days", val: `₹${monthly.toLocaleString("en-IN")}` },
          { label: "Annual Rate", val: `₹${annual.toLocaleString("en-IN")}` },
          {
            label: "Pending",
            val: `₹${pendingSettlements.toLocaleString("en-IN")} (${pending})`,
            accent: "text-[#9E6312]",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="p-3 bg-white rounded-xl border-[0.75px] border-[#E8E5DF] text-center"
          >
            <div className="text-[10px] font-bold text-[#AAA8A1] uppercase tracking-wider">
              {item.label}
            </div>
            <div
              className={`text-sm font-black mt-0.5 tabular-nums ${
 item.accent || "text-[#111110]"
 }`}
            >
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* Daily Revenue Timeline */}
      <div className="p-4 sm:p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#111110] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#0E5A46]" />
            <span>Daily Revenue</span>
          </h3>
          {hoveredTrendDay && (
            <span className="px-2.5 py-1 bg-[#EAF2EF] text-[#0E5A46] rounded-lg text-[11px] font-bold">
              {hoveredTrendDay.date}: ₹
              {hoveredTrendDay.gross.toLocaleString("en-IN")} (
              {hoveredTrendDay.orders} orders)
            </span>
          )}
        </div>

        {dailyTrend.length === 0 || !hasAnyRevenue ? (
          <div className="py-8 text-center text-xs text-[#7D7C76]">
            No transactions in this timeframe.
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="h-36 flex items-end gap-1 pt-2 border-b border-[#F1EFEA] pb-1.5 overflow-x-auto no-scrollbar">
              {dailyTrend.map((d) => {
                const heightPct = Math.max(
                  4,
                  Math.round((d.gross / maxGross) * 100)
                );
                const isHovered = hoveredTrendDay?.date === d.date;
                return (
                  <div
                    key={d.date}
                    onMouseEnter={() => setHoveredTrendDay(d)}
                    onMouseLeave={() => setHoveredTrendDay(null)}
                    onClick={() => setHoveredTrendDay(d)}
                    className="flex-1 min-w-[14px] flex flex-col items-center cursor-pointer"
                  >
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t transition-ui ${
 isHovered
 ? "bg-[#111110]"
 : d.gross > 0
 ? "bg-[#EAF2EF] hover:bg-[#111110]"
 : "bg-[#E8E5DF]"
 }`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#AAA8A1]">
              <span>{dailyTrend[0]?.date}</span>
              <span>{dailyTrend[dailyTrend.length - 1]?.date}</span>
            </div>
          </div>
        )}
      </div>

      {/* Plan & Channel Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 sm:p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#111110] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#0E5A46]" />
              <span>By Plan</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("plans")}
              className="text-xs font-bold text-[#0E5A46] hover:underline cursor-pointer"
            >
              Manage →
            </button>
          </div>

          <div className="space-y-3">
            {Object.keys(planBreakdown).length === 0 ? (
              <div className="text-xs text-[#AAA8A1] py-6 text-center">
                No plan data yet.
              </div>
            ) : (
              Object.values(planBreakdown).map((p) => (
                <div key={p.planId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#4A4A46]">
                      {p.planName}
                    </span>
                    <span className="text-[#111110] tabular-nums">
                      ₹{p.revenue.toLocaleString("en-IN")} ({p.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-[#F1EFEA] h-1.5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, p.percentage)}%` }}
                      className="h-full bg-[#111110] rounded-full"
                    />
                  </div>
                  <div className="text-[10px] text-[#AAA8A1] flex justify-between">
                    <span>{p.count} orders</span>
                    <span>
                      Avg ₹{p.count > 0 ? (p.revenue / p.count).toFixed(0) : 0}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#111110] flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#0E5A46]" />
              <span>By Payment Method</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab("gateway")}
              className="text-xs font-bold text-[#0E5A46] hover:underline cursor-pointer"
            >
              Gateway →
            </button>
          </div>

          <div className="space-y-3">
            {Object.keys(methodBreakdown).length === 0 ? (
              <div className="text-xs text-[#AAA8A1] py-6 text-center">
                No payment logs yet.
              </div>
            ) : (
              Object.values(methodBreakdown).map((m) => (
                <div key={m.method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#4A4A46]">
                      {m.method}
                    </span>
                    <span className="text-[#111110] tabular-nums">
                      ₹{m.revenue.toLocaleString("en-IN")} ({m.percentage}%)
                    </span>
                  </div>
                  <div className="w-full bg-[#F1EFEA] h-1.5 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, m.percentage)}%` }}
                      className="h-full bg-[#1F8A68] rounded-full"
                    />
                  </div>
                  <div className="text-[10px] text-[#AAA8A1]">
                    {m.count} verified transactions
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
