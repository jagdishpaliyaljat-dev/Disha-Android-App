import React, { useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  Crown,
  Users,
  CreditCard,
  RotateCcw,
  Tag,
  Gift,
  TrendingDown,
  FileText,
  FileSpreadsheet,
  ShieldCheck,
  Settings,
  RefreshCw,
  Zap,
  CheckCircle2,
  AlertTriangle,
  ArrowDownLeft,
  Compass,
  Layers,
  Bell,
  Clock,
  Megaphone,
} from "lucide-react";

// Tab Components
import { RevenueDashboardTab } from "./RevenueDashboardTab";
import { ConversionAnalyticsTab } from "./ConversionAnalyticsTab";
import { SubscriptionIntelligenceTab } from "./SubscriptionIntelligenceTab";
import { PlanPerformanceTab } from "./PlanPerformanceTab";
import { CashfreeIntelligenceTab } from "./CashfreeIntelligenceTab";
import { ExpiryRenewalManagementTab } from "./ExpiryRenewalManagementTab";
import { OfferCampaignIntelligenceTab } from "./OfferCampaignIntelligenceTab";
import { StudentMonetizationTab } from "./StudentMonetizationTab";
import { BusinessAlertsTab } from "./BusinessAlertsTab";
import { FinancialReportsTab } from "./FinancialReportsTab";
import { PlanManagementTab } from "./PlanManagementTab";
import { SubscriptionManagementTab } from "./SubscriptionManagementTab";
import { OrderManagementTab } from "./OrderManagementTab";
import { GatewayManagementTab } from "./GatewayManagementTab";
import { ReconciliationTab } from "./ReconciliationTab";
import { RefundManagementTab } from "./RefundManagementTab";
import { CouponManagementTab } from "./CouponManagementTab";
import { ReferralManagementTab } from "./ReferralManagementTab";
import { AbandonedCheckoutTab } from "./AbandonedCheckoutTab";
import { InvoiceManagementTab } from "./InvoiceManagementTab";
import { MonetizationAuditTab } from "./MonetizationAuditTab";

import {
  MonetizationAnalytics,
  SubscriptionRecord,
  OrderRecord,
  RefundRecord,
  CouponRecord,
  ReferralRecord,
  AbandonedCheckoutRecord,
  InvoiceRecord,
  PaymentAuditRecord,
} from "../../../types/monetization";
import {
  OfferCampaign,
  BusinessAlert,
} from "../../../types/monetizationIntelligence";
import {
  AdminPremiumPlan,
  PaymentGatewayConfig,
  fetchPremiumConfigFromCloud,
  fetchPaymentGatewayConfigFromCloud,
  getLocalPremiumPlans,
  getLocalPaymentGatewayConfig,
} from "../../../services/payment/premiumConfigService";
import {
  fetchMonetizationAnalytics,
  fetchMonetizationOrders,
  fetchSubscriptions,
  fetchRefunds,
  fetchCoupons,
  fetchReferrals,
  fetchAbandonedCheckouts,
  fetchInvoices,
  fetchPaymentAuditLogs,
} from "../../../services/payment/monetizationService";
import {
  fetchConsolidatedMonetizationIntelligence,
} from "../../../services/payment/monetizationIntelligenceService";

export type MonetizationTabId =
  | "overview"
  | "conversions"
  | "subscription-intel"
  | "plan-performance"
  | "cashfree-intel"
  | "alerts"
  | "expiry-renewals"
  | "student-insights"
  | "campaigns"
  | "orders"
  | "refunds"
  | "coupons"
  | "invoices"
  | "reports"
  | "reconcile"
  | "gateway"
  | "plans"
  | "subscriptions"
  | "referrals"
  | "abandoned"
  | "audit";

interface MonetizationHubProps {
  adminEmail?: string;
  initialTab?: MonetizationTabId;
}

export const MonetizationHub: React.FC<MonetizationHubProps> = ({
  adminEmail = "admin",
  initialTab = "overview",
}) => {
  const [activeTab, setActiveTab] = useState<MonetizationTabId>(initialTab);
  const [navCategory, setNavCategory] = useState<"analytics" | "operations" | "compliance">("analytics");

  // Core Data States
  const [analytics, setAnalytics] = useState<MonetizationAnalytics | null>(null);
  const [plans, setPlans] = useState<AdminPremiumPlan[]>(() => getLocalPremiumPlans());
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [referrals, setReferrals] = useState<ReferralRecord[]>([]);
  const [abandoned, setAbandoned] = useState<AbandonedCheckoutRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<PaymentAuditRecord[]>([]);
  const [campaigns, setCampaigns] = useState<OfferCampaign[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>(() =>
    getLocalPaymentPaymentGatewayConfig()
  );

  function getLocalPaymentPaymentGatewayConfig(): PaymentGatewayConfig {
    return getLocalPaymentGatewayConfig();
  }

  // Target order for immediate refund initiation
  const [targetOrderForRefund, setTargetOrderForRefund] = useState<OrderRecord | null>(null);

  // Loading States
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isLoadingSubs, setIsLoadingSubs] = useState(false);
  const [isLoadingRefunds, setIsLoadingRefunds] = useState(false);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);
  const [isLoadingReferrals, setIsLoadingReferrals] = useState(false);
  const [isLoadingAbandoned, setIsLoadingAbandoned] = useState(false);
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(false);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);

  // Toast State
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Track which lazy tabs have already been fetched at least once so switching tabs is instant
  const loadedTabsRef = React.useRef<Set<string>>(new Set());

  // Load Primary Data (all wrapped in try/finally so loading spinners never get stuck)
  const loadAnalytics = useCallback(async () => {
    setIsLoadingAnalytics(true);
    try {
      const data = await fetchMonetizationAnalytics();
      if (data) setAnalytics(data);
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, []);

  const loadOrders = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("orders")) return;
    setIsLoadingOrders(true);
    try {
      const data = await fetchMonetizationOrders("all", "", 300);
      setOrders(data);
      loadedTabsRef.current.add("orders");
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  const loadSubscriptions = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("subscriptions")) return;
    setIsLoadingSubs(true);
    try {
      const data = await fetchSubscriptions("all", "", 200);
      setSubscriptions(data);
      loadedTabsRef.current.add("subscriptions");
    } finally {
      setIsLoadingSubs(false);
    }
  }, []);

  const loadRefunds = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("refunds")) return;
    setIsLoadingRefunds(true);
    try {
      const data = await fetchRefunds();
      setRefunds(data);
      loadedTabsRef.current.add("refunds");
    } finally {
      setIsLoadingRefunds(false);
    }
  }, []);

  const loadCoupons = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("coupons")) return;
    setIsLoadingCoupons(true);
    try {
      const data = await fetchCoupons();
      setCoupons(data);
      loadedTabsRef.current.add("coupons");
    } finally {
      setIsLoadingCoupons(false);
    }
  }, []);

  const loadReferrals = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("referrals")) return;
    setIsLoadingReferrals(true);
    try {
      const data = await fetchReferrals();
      setReferrals(data);
      loadedTabsRef.current.add("referrals");
    } finally {
      setIsLoadingReferrals(false);
    }
  }, []);

  const loadAbandoned = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("abandoned")) return;
    setIsLoadingAbandoned(true);
    try {
      const data = await fetchAbandonedCheckouts();
      setAbandoned(data);
      loadedTabsRef.current.add("abandoned");
    } finally {
      setIsLoadingAbandoned(false);
    }
  }, []);

  const loadInvoices = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("invoices")) return;
    setIsLoadingInvoices(true);
    try {
      const data = await fetchInvoices();
      setInvoices(data);
      loadedTabsRef.current.add("invoices");
    } finally {
      setIsLoadingInvoices(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async (force = false) => {
    if (!force && loadedTabsRef.current.has("audit")) return;
    setIsLoadingAudit(true);
    try {
      const data = await fetchPaymentAuditLogs({}, 100);
      setAuditLogs(data);
      loadedTabsRef.current.add("audit");
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  const loadConsolidatedIntel = useCallback(async () => {
    try {
      const intel = await fetchConsolidatedMonetizationIntelligence();
      if (intel?.campaigns) setCampaigns(intel.campaigns);
      loadedTabsRef.current.add("intel");
    } catch {}
  }, []);

  // Initial Boot: load only lightweight essential config + active overview data (no 8-request storm)
  useEffect(() => {
    loadAnalytics();
    fetchPremiumConfigFromCloud().then((res) => {
      if (res?.plans) setPlans(res.plans);
    }).catch(() => {});
    fetchPaymentGatewayConfigFromCloud().then((res) => {
      if (res) setGatewayConfig(res);
    }).catch(() => {});
  }, [loadAnalytics]);

  // Lazy load tab data only when that tab is opened
  useEffect(() => {
    if (activeTab === "orders" || activeTab === "overview") {
      loadOrders();
    }
    if (activeTab === "subscriptions" || activeTab === "subscription-intel" || activeTab === "expiry-renewals") {
      loadSubscriptions();
    }
    if (activeTab === "refunds") loadRefunds();
    if (activeTab === "coupons") loadCoupons();
    if (activeTab === "referrals") loadReferrals();
    if (activeTab === "abandoned") loadAbandoned();
    if (activeTab === "invoices") loadInvoices();
    if (activeTab === "audit") loadAuditLogs();
    if (activeTab === "campaigns" && !loadedTabsRef.current.has("intel")) loadConsolidatedIntel();
  }, [activeTab, loadOrders, loadSubscriptions, loadRefunds, loadCoupons, loadReferrals, loadAbandoned, loadInvoices, loadAuditLogs, loadConsolidatedIntel]);

  // Auto-refresh active monetization tab data every 60s while the panel is visible
  const [autoRefreshTick, setAutoRefreshTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setAutoRefreshTick((prev) => prev + 1);
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (autoRefreshTick === 0) return;
    loadAnalytics();
    switch (activeTab) {
      case "orders":
        loadOrders(true);
        break;
      case "subscriptions":
        loadSubscriptions(true);
        break;
      case "refunds":
        loadRefunds(true);
        break;
      case "coupons":
        loadCoupons(true);
        break;
      case "referrals":
        loadReferrals(true);
        break;
      case "abandoned":
        loadAbandoned(true);
        break;
      case "invoices":
        loadInvoices(true);
        break;
      case "audit":
        loadAuditLogs(true);
        break;
      case "campaigns":
      case "alerts":
      case "subscription-intel":
      case "plan-performance":
      case "cashfree-intel":
      case "expiry-renewals":
      case "student-insights":
        loadConsolidatedIntel();
        break;
      default:
        break;
    }
  }, [autoRefreshTick, activeTab, loadAnalytics, loadOrders, loadSubscriptions, loadRefunds, loadCoupons, loadReferrals, loadAbandoned, loadInvoices, loadAuditLogs, loadConsolidatedIntel]);

  // Categorized Navigation Items
  const analyticsNav = [
    { id: "overview", label: "Revenue", icon: TrendingUp },
    { id: "conversions", label: "Funnels", icon: Compass },
    { id: "subscription-intel", label: "Subs Intel", icon: Users },
    { id: "plan-performance", label: "Plans", icon: Layers },
    { id: "cashfree-intel", label: "Cashfree", icon: Zap },
    { id: "alerts", label: "Alerts", icon: Bell },
  ] as const;

  const operationsNav = [
    { id: "orders", label: "Orders", icon: CreditCard },
    { id: "subscriptions", label: "VIP Subs", icon: CheckCircle2 },
    { id: "plans", label: "Pricing", icon: Crown },
    { id: "expiry-renewals", label: "Renewals", icon: Clock },
    { id: "coupons", label: "Coupons", icon: Tag },
    { id: "refunds", label: "Refunds", icon: ArrowDownLeft },
    { id: "invoices", label: "Invoices", icon: FileText },
    { id: "campaigns", label: "Offers", icon: Megaphone },
    { id: "student-insights", label: "LTV", icon: Users },
    { id: "abandoned", label: "Abandoned", icon: TrendingDown },
    { id: "referrals", label: "Referrals", icon: Gift },
  ] as const;

  const complianceNav = [
    { id: "reports", label: "Reports", icon: FileSpreadsheet },
    { id: "reconcile", label: "Reconcile", icon: RotateCcw },
    { id: "gateway", label: "Gateway", icon: Settings },
    { id: "audit", label: "Audit", icon: ShieldCheck },
  ] as const;

  const currentNavItems =
    navCategory === "analytics"
      ? analyticsNav
      : navCategory === "operations"
      ? operationsNav
      : complianceNav;

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-[20px] shadow-xl border text-xs font-bold animate-in fade-in slide-in-from-bottom-4 duration-200 ${
            toast.type === "success"
              ? "bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-500/20"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Minimalist Category Switcher (3 equal columns on mobile, clean inline on desktop) */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#130E26] rounded-2xl border border-slate-200/80 dark:border-[#2D2355]">
        <button
          type="button"
          onClick={() => setNavCategory("analytics")}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            navCategory === "analytics"
              ? "bg-white dark:bg-[#1B1536] text-[#7045D8] shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Analytics</span>
        </button>

        <button
          type="button"
          onClick={() => setNavCategory("operations")}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            navCategory === "operations"
              ? "bg-white dark:bg-[#1B1536] text-[#7045D8] shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Operations</span>
        </button>

        <button
          type="button"
          onClick={() => setNavCategory("compliance")}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            navCategory === "compliance"
              ? "bg-white dark:bg-[#1B1536] text-[#7045D8] shadow-xs"
              : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Reports</span>
        </button>
      </div>

      {/* Wrapping Sub-Tab Pills (no hidden horizontal scroll on mobile or desktop) */}
      <div className="p-1.5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] flex flex-wrap items-center gap-1">
        {currentNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id as MonetizationTabId)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-[#7045D8] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Revenue Analytics Dashboard */}
      {activeTab === "overview" && (
        <RevenueDashboardTab
          orders={orders}
          isLoading={isLoadingOrders}
          onRefresh={loadOrders}
          onNavigateTab={(tab) => {
            if (["conversions", "subscription-intel", "plan-performance", "cashfree-intel", "alerts"].includes(tab)) {
              setNavCategory("analytics");
            } else if (["expiry-renewals", "student-insights", "campaigns", "orders", "refunds", "coupons", "invoices", "plans"].includes(tab)) {
              setNavCategory("operations");
            } else {
              setNavCategory("compliance");
            }
            setActiveTab(tab as MonetizationTabId);
          }}
          adminEmail={adminEmail}
        />
      )}

      {/* 2. Free-to-Premium Conversion Analytics */}
      {activeTab === "conversions" && (
        <ConversionAnalyticsTab
          orders={orders}
          subscriptions={subscriptions}
          abandonedCheckouts={abandoned}
          onNavigateTab={(tab) => setActiveTab(tab as MonetizationTabId)}
          showToast={showToast}
        />
      )}

      {/* 3. Subscription Intelligence */}
      {activeTab === "subscription-intel" && (
        <SubscriptionIntelligenceTab
          subscriptions={subscriptions}
          orders={orders}
          onNavigateTab={(tab) => setActiveTab(tab as MonetizationTabId)}
          showToast={showToast}
        />
      )}

      {/* 4. Plan Performance Analytics */}
      {activeTab === "plan-performance" && (
        <PlanPerformanceTab
          orders={orders}
          subscriptions={subscriptions}
          onNavigateTab={(tab) => setActiveTab(tab as MonetizationTabId)}
          showToast={showToast}
        />
      )}

      {/* 5. Cashfree Payment Intelligence */}
      {activeTab === "cashfree-intel" && (
        <CashfreeIntelligenceTab
          orders={orders}
          abandonedCheckouts={abandoned}
          onRefreshOrders={loadOrders}
          onNavigateTab={(tab) => setActiveTab(tab as MonetizationTabId)}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* 10. Automated Business Alerts */}
      {activeTab === "alerts" && (
        <BusinessAlertsTab
          orders={orders}
          subscriptions={subscriptions}
          abandonedCheckouts={abandoned}
          onNavigateTab={(tab) => {
            if (["conversions", "subscription-intel", "plan-performance", "cashfree-intel", "overview"].includes(tab)) {
              setNavCategory("analytics");
            } else if (["expiry-renewals", "student-insights", "campaigns", "orders", "refunds", "coupons", "invoices", "plans"].includes(tab)) {
              setNavCategory("operations");
            } else {
              setNavCategory("compliance");
            }
            setActiveTab(tab as MonetizationTabId);
          }}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* 7. Expiry & Renewal Management */}
      {activeTab === "expiry-renewals" && (
        <ExpiryRenewalManagementTab
          subscriptions={subscriptions}
          onRefreshSubscriptions={loadSubscriptions}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* 9. Student Monetization Insights */}
      {activeTab === "student-insights" && (
        <StudentMonetizationTab
          subscriptions={subscriptions}
          orders={orders}
          onRefresh={() => {
            loadSubscriptions();
            loadOrders();
          }}
          showToast={showToast}
          adminEmail={adminEmail}
          onOpenRefundModal={(ord) => {
            setTargetOrderForRefund(ord);
            setNavCategory("operations");
            setActiveTab("refunds");
          }}
        />
      )}

      {/* 8. Offer & Campaign Intelligence */}
      {activeTab === "campaigns" && (
        <OfferCampaignIntelligenceTab
          campaigns={campaigns}
          coupons={coupons}
          onRefreshCampaigns={loadConsolidatedIntel}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* 6. Revenue & Conversion Reports */}
      {activeTab === "reports" && (
        <FinancialReportsTab
          orders={orders}
          refunds={refunds}
          subscriptions={subscriptions}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* Operational Modules */}
      {activeTab === "orders" && (
        <OrderManagementTab
          orders={orders}
          isLoading={isLoadingOrders}
          onRefresh={loadOrders}
          showToast={showToast}
          onOpenRefundModal={(ord) => {
            setTargetOrderForRefund(ord);
            setActiveTab("refunds");
          }}
        />
      )}

      {activeTab === "refunds" && (
        <RefundManagementTab
          refunds={refunds}
          orders={orders}
          isLoading={isLoadingRefunds}
          onRefresh={loadRefunds}
          showToast={showToast}
          targetOrderForRefund={targetOrderForRefund}
          onCloseTargetOrder={() => setTargetOrderForRefund(null)}
        />
      )}

      {activeTab === "coupons" && (
        <CouponManagementTab
          coupons={coupons}
          isLoading={isLoadingCoupons}
          onRefresh={loadCoupons}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {activeTab === "plans" && (
        <PlanManagementTab
          plans={plans}
          onPlansUpdated={setPlans}
          adminEmail={adminEmail}
          showToast={showToast}
        />
      )}

      {activeTab === "subscriptions" && (
        <SubscriptionManagementTab
          subscriptions={subscriptions}
          isLoading={isLoadingSubs}
          onRefresh={loadSubscriptions}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {activeTab === "invoices" && (
        <InvoiceManagementTab
          invoices={invoices}
          isLoading={isLoadingInvoices}
          onRefresh={loadInvoices}
          showToast={showToast}
        />
      )}

      {activeTab === "abandoned" && (
        <AbandonedCheckoutTab
          checkouts={abandoned}
          isLoading={isLoadingAbandoned}
          onRefresh={loadAbandoned}
          showToast={showToast}
        />
      )}

      {activeTab === "referrals" && (
        <ReferralManagementTab
          referrals={referrals}
          isLoading={isLoadingReferrals}
          onRefresh={loadReferrals}
          showToast={showToast}
        />
      )}

      {/* Compliance & Controls */}
      {activeTab === "reconcile" && (
        <ReconciliationTab
          showToast={showToast}
          onRefreshOrders={loadOrders}
        />
      )}

      {activeTab === "gateway" && (
        <GatewayManagementTab
          gatewayConfig={gatewayConfig}
          onConfigUpdated={setGatewayConfig}
          adminEmail={adminEmail}
          showToast={showToast}
        />
      )}

      {activeTab === "audit" && (
        <MonetizationAuditTab
          auditLogs={auditLogs}
          isLoading={isLoadingAudit}
          onRefresh={loadAuditLogs}
        />
      )}
    </div>
  );
};
