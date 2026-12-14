import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Bell,
  TrendingDown,
  RotateCcw,
  Clock,
  ShieldCheck,
  Zap,
  ArrowRight,
  Sparkles,
  Info,
} from "lucide-react";
import { OrderRecord, SubscriptionRecord, AbandonedCheckoutRecord } from "../../../types/monetization";
import {
  computeRevenueAnalytics,
  computeConversionAnalytics,
  computeSubscriptionIntelligence,
  computeCashfreeIntelligence,
  evaluateBusinessAlerts,
} from "../../../services/payment/monetizationIntelligenceService";
import { BusinessAlert } from "../../../types/monetizationIntelligence";

interface BusinessAlertsTabProps {
  orders: OrderRecord[];
  subscriptions: SubscriptionRecord[];
  abandonedCheckouts: AbandonedCheckoutRecord[];
  onNavigateTab: (tab: string) => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail?: string;
}

export const BusinessAlertsTab: React.FC<BusinessAlertsTabProps> = ({
  orders,
  subscriptions,
  abandonedCheckouts,
  onNavigateTab,
  showToast,
}) => {
  const [acknowledgedAlerts, setAcknowledgedAlerts] = useState<Set<string>>(new Set());

  // Compute live parameters
  const revenue = computeRevenueAnalytics(orders, "30d");
  const conversion = computeConversionAnalytics(orders, subscriptions, 0, abandonedCheckouts);
  const subscription = computeSubscriptionIntelligence(subscriptions, orders);
  const cashfree = computeCashfreeIntelligence(orders, abandonedCheckouts);

  const rawAlerts = evaluateBusinessAlerts(revenue, conversion, subscription, cashfree);

  const alerts = rawAlerts.map((a) => {
    if (acknowledgedAlerts.has(a.id)) {
      return { ...a, status: "ACKNOWLEDGED" as const };
    }
    return a;
  });

  const criticalCount = alerts.filter((a) => a.severity === "CRITICAL" && a.status === "ACTIVE").length;
  const warningCount = alerts.filter((a) => a.severity === "WARNING" && a.status === "ACTIVE").length;
  const activeAlerts = alerts.filter((a) => a.status === "ACTIVE");

  const handleAcknowledge = (alertId: string) => {
    setAcknowledgedAlerts((prev) => new Set([...prev, alertId]));
    showToast("अलर्ट की पुष्टि की गई (Acknowledged)");
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-rose-900/10 via-amber-900/10 to-transparent rounded-[20px] border border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-rose-600 text-white rounded-lg">
              <Bell className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Automated Financial & Business Alert Sentinel
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time rule engine detecting revenue anomalies, payment failure spikes, webhook timeouts, and student churn risks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {criticalCount > 0 ? (
            <span className="px-3 py-1 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-black animate-pulse flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {criticalCount} Critical Action Items
            </span>
          ) : (
            <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              All Systems Operational
            </span>
          )}
        </div>
      </div>

      {/* Alert Severity Counter Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-rose-200/50 dark:border-rose-900/30 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-600">
            <span>Critical Alerts</span>
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          </div>
          <div className="text-2xl font-black text-rose-600 mt-1">{criticalCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">Requires immediate admin remediation</div>
        </div>

        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-amber-200/50 dark:border-amber-900/30 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-600">
            <span>Warnings</span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1">{warningCount}</div>
          <div className="text-[11px] text-slate-400 mt-1">Approaching threshold limits</div>
        </div>

        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-emerald-200/50 dark:border-emerald-900/30 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-600">
            <span>Automated Rules Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">8 Rules</div>
          <div className="text-[11px] text-slate-400 mt-1">Revenue, Gateway, Expiry & Churn</div>
        </div>
      </div>

      {/* Alert List */}
      <div className="space-y-3">
        {alerts.map((alert) => {
          const isCritical = alert.severity === "CRITICAL";
          const isWarning = alert.severity === "WARNING";
          const isAck = alert.status === "ACKNOWLEDGED";

          return (
            <div
              key={alert.id}
              className={`p-5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] ${
                isCritical
                  ? "bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/40"
                  : isWarning
                  ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40"
                  : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600"
              } ${isAck ? "opacity-60" : ""}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2 rounded-xl mt-0.5 ${
                      isCritical
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300"
                        : isWarning
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        : "bg-[#EDE9FE] text-disha-purple-deep dark:bg-[#4C1D95]/60 dark:text-[#C4B5FD]"
                    }`}
                  >
                    {isCritical ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : isWarning ? (
                      <TrendingDown className="w-4 h-4" />
                    ) : (
                      <Info className="w-4 h-4" />
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {alert.title}
                      </h3>
                      <span
                        className={`px-2 py-0.2 rounded-md font-black text-[9px] ${
                          isCritical
                            ? "bg-rose-600 text-white"
                            : isWarning
                            ? "bg-amber-500 text-white"
                            : "bg-disha-purple text-white"
                        }`}
                      >
                        {alert.severity}
                      </span>
                      {isAck && (
                        <span className="text-[10px] text-slate-400 font-semibold">
                          (Acknowledged)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                      {alert.message}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
                      💡 Recommended Action: {alert.actionRecommendation}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isAck && alert.status === "ACTIVE" && (
                    <button
                      onClick={() => handleAcknowledge(alert.id)}
                      className="px-3 py-1.5 bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-xl font-bold text-xs cursor-pointer transition-ui"
                    >
                      Acknowledge
                    </button>
                  )}
                  <button
                    onClick={() => onNavigateTab(alert.actionRoute)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-disha-purple hover:bg-disha-purple text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-ui"
                  >
                    <span>Take Action</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
