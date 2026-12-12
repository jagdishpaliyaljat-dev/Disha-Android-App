import React, { useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Calendar,
  Filter,
  CheckCircle2,
  FileText,
  ShieldCheck,
  TrendingUp,
  Tag,
  Users,
  AlertTriangle,
  RotateCcw,
  Layers,
} from "lucide-react";
import { OrderRecord, RefundRecord, SubscriptionRecord } from "../../../types/monetization";
import {
  exportFinancialLedgerCsv,
  exportTaxSummaryCsv,
} from "../../../services/payment/reportExportService";
import {
  exportReportToCsv,
  exportReportToExcel,
} from "../../../services/payment/monetizationIntelligenceService";

interface FinancialReportsTabProps {
  orders: OrderRecord[];
  refunds?: RefundRecord[];
  subscriptions?: SubscriptionRecord[];
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail?: string;
}

export const FinancialReportsTab: React.FC<FinancialReportsTabProps> = ({
  orders,
  refunds = [],
  subscriptions = [],
  showToast,
}) => {
  const [timeframe, setTimeframe] = useState<"daily" | "weekly" | "monthly" | "yearly" | "custom" | "all">("monthly");
  const [reportType, setReportType] = useState<
    "LEDGER" | "TAX_GST" | "PLAN_WISE" | "COUPON_WISE" | "STUDENT_WISE" | "FAILURES" | "REFUNDS"
  >("LEDGER");
  const [customStart, setCustomStart] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().split("T")[0]);

  // Filter orders by chosen timeframe
  const filteredOrders = orders.filter((o) => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const orderTime = o.paid_at ? new Date(o.paid_at).getTime() : new Date(o.created_at).getTime();

    if (timeframe === "daily") return now - orderTime <= dayMs;
    if (timeframe === "weekly") return now - orderTime <= 7 * dayMs;
    if (timeframe === "monthly") return now - orderTime <= 30 * dayMs;
    if (timeframe === "yearly") return now - orderTime <= 365 * dayMs;
    if (timeframe === "custom") {
      const startMs = new Date(customStart).getTime();
      const endMs = new Date(customEnd).getTime() + dayMs - 1;
      return orderTime >= startMs && orderTime <= endMs;
    }
    return true; // "all"
  });

  const paidCount = filteredOrders.filter((o) => o.status === "PAID").length;
  const grossSum = filteredOrders
    .filter((o) => o.status === "PAID")
    .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
  const refundSum = filteredOrders.reduce((sum, o) => sum + (Number(o.refunded_amount) || 0), 0);
  const netSum = Math.max(0, grossSum - refundSum);

  const handleDownload = (format: "csv" | "excel") => {
    if (reportType === "LEDGER") {
      exportFinancialLedgerCsv(filteredOrders);
    } else if (reportType === "TAX_GST") {
      exportTaxSummaryCsv(filteredOrders);
    } else {
      if (format === "csv") {
        exportReportToCsv(reportType as any, timeframe, filteredOrders, { refunds, subscriptions });
      } else {
        exportReportToExcel(reportType as any, timeframe, filteredOrders, { refunds, subscriptions });
      }
    }
    showToast(`रिपोर्ट सफलतापूर्वक ${format.toUpperCase()} प्रारूप में डाउनलोड की गई!`);
  };

  const reportTypeCards = [
    {
      id: "LEDGER",
      name: "Complete Financial Ledger",
      desc: "Full order transactions with GST invoices, UTR, and user details",
      icon: FileText,
      badge: "AUDIT READY",
    },
    {
      id: "TAX_GST",
      name: "GST / Tax Filing Report",
      desc: "18% inclusive GST calculation (CGST 9% + SGST 9%) under SAC 998439",
      icon: ShieldCheck,
      badge: "GOVT COMPLIANT",
    },
    {
      id: "PLAN_WISE",
      name: "Plan-wise Revenue & Sales",
      desc: "Compare Trial ₹1, Monthly ₹10, Yearly ₹149, and Lifetime VIP collections",
      icon: Layers,
      badge: "ANALYTICS",
    },
    {
      id: "COUPON_WISE",
      name: "Coupon & Discount Performance",
      desc: "Promotional code redemptions, discount amounts, and revenue driven",
      icon: Tag,
      badge: "MARKETING",
    },
    {
      id: "STUDENT_WISE",
      name: "Student Monetization & LTV",
      desc: "Individual aspirant lifetime spending, active plans, and order counts",
      icon: Users,
      badge: "CUSTOMER INTEL",
    },
    {
      id: "FAILURES",
      name: "Payment Failure & Drop Analysis",
      desc: "Root-cause breakdown of bank rejections, user drop-offs, and UPI timeouts",
      icon: AlertTriangle,
      badge: "GATEWAY",
    },
    {
      id: "REFUNDS",
      name: "Refunds & Chargebacks Desk",
      desc: "All processed and pending refunds with Cashfree refund references",
      icon: RotateCcw,
      badge: "ACCOUNTING",
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
          Enterprise Revenue & Conversion Financial Reports
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Generate verified CSV and Excel spreadsheets for accounting, GST filings, and business intelligence.
        </p>

        {/* Timeframe Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-[#2D2355]">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Reporting Window:
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl">
            {[
              { id: "daily", label: "Today (Daily)" },
              { id: "weekly", label: "Last 7 Days" },
              { id: "monthly", label: "Monthly (30D)" },
              { id: "yearly", label: "Annual (1Y)" },
              { id: "custom", label: "Custom Range" },
              { id: "all", label: "All Time" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTimeframe(t.id as any)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  timeframe === t.id
                    ? "bg-white dark:bg-[#1B1536] text-[#7045D8] shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Range Picker */}
        {timeframe === "custom" && (
          <div className="flex items-center gap-3 mt-3 pt-2 text-xs">
            <span className="font-semibold text-slate-500">From:</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
            />
            <span className="font-semibold text-slate-500">To:</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
            />
          </div>
        )}
      </div>

      {/* Scope Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-slate-400 font-semibold">Orders in Report Scope</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {filteredOrders.length}{" "}
            <span className="text-xs text-emerald-600 font-bold">({paidCount} paid)</span>
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-slate-400 font-semibold">Gross Revenue in Scope</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            ₹{grossSum.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-slate-400 font-semibold">Total Refunds Deducted</div>
          <div className="text-2xl font-black text-rose-500 mt-1">
            ₹{refundSum.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs text-slate-400 font-semibold">Net Verified Revenue</div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400 mt-1">
            ₹{netSum.toLocaleString("en-IN")}
          </div>
        </div>
      </div>

      {/* Report Types Selection Grid */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Filter className="w-4 h-4 text-[#7045D8]" />
          Select Report Dimension
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {reportTypeCards.map((card) => {
            const Icon = card.icon;
            const isSelected = reportType === card.id;
            return (
              <div
                key={card.id}
                onClick={() => setReportType(card.id as any)}
                className={`p-4 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
                  isSelected
                    ? "bg-purple-50/70 dark:bg-purple-950/30 border-[#7045D8] shadow-sm"
                    : "bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E] hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`p-2 rounded-xl ${isSelected ? "bg-[#7045D8] text-white" : "bg-slate-100 dark:bg-[#251C48] text-slate-600 dark:text-slate-300"}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#251C48] text-slate-600 dark:text-slate-300">
                    {card.badge}
                  </span>
                </div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white">{card.name}</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Export Action Card */}
      <div className="p-5 bg-gradient-to-r from-emerald-900/10 via-teal-900/10 to-transparent rounded-[20px] border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Ready to Generate: {reportTypeCards.find((c) => c.id === reportType)?.name}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Includes {filteredOrders.length} transactions for window:{" "}
            <span className="font-bold text-slate-700 dark:text-slate-200">{timeframe.toUpperCase()}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleDownload("csv")}
            className="flex items-center gap-1.5 px-4 py-2 bg-white dark:bg-[#1B1536] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#251C48] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
          <button
            onClick={() => handleDownload("excel")}
            className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Download Excel</span>
          </button>
        </div>
      </div>
    </div>
  );
};
