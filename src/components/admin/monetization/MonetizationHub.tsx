import React, { useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  CreditCard,
  Tag,
  Settings,
  Zap,
  CheckCircle2,
  AlertTriangle,
  ArrowDownLeft,
} from "lucide-react";

// Tab Components
import { RevenueDashboardTab } from "./RevenueDashboardTab";
import { CashfreeIntelligenceTab } from "./CashfreeIntelligenceTab";
import { SubscriptionManagementTab } from "./SubscriptionManagementTab";
import { OrderManagementTab } from "./OrderManagementTab";
import { GatewayManagementTab } from "./GatewayManagementTab";
import { RefundManagementTab } from "./RefundManagementTab";
import { CouponManagementTab } from "./CouponManagementTab";

import {
  SubscriptionRecord,
  OrderRecord,
  RefundRecord,
  CouponRecord,
} from "../../../types/monetization";
import {
  PaymentGatewayConfig,
  fetchPaymentGatewayConfigFromCloud,
  getLocalPaymentGatewayConfig,
} from "../../../services/payment/premiumConfigService";
import {
  fetchMonetizationOrders,
  fetchSubscriptions,
  fetchRefunds,
  fetchCoupons,
} from "../../../services/payment/monetizationService";

export type MonetizationTabId =
  | "overview"
  | "cashfree-intel"
  | "orders"
  | "refunds"
  | "coupons"
  | "gateway"
  | "subscriptions";

interface MonetizationHubProps {
  adminEmail?: string;
  initialTab?: MonetizationTabId;
  activeTab?: MonetizationTabId;
  onTabChange?: (tab: MonetizationTabId) => void;
  hideTabBar?: boolean;
}

export const MonetizationHub: React.FC<MonetizationHubProps> = ({
  adminEmail = "admin",
  initialTab = "overview",
  activeTab: controlledTab,
  onTabChange,
  hideTabBar = false,
}) => {
  const [internalTab, setInternalTab] = useState<MonetizationTabId>(initialTab);
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: MonetizationTabId) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  // Core Data States
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig>(() =>
    getLocalPaymentGatewayConfig()
  );

  // Target order for immediate refund initiation
  const [targetOrderForRefund, setTargetOrderForRefund] = useState<OrderRecord | null>(null);

  // Loading States
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [isLoadingSubs, setIsLoadingSubs] = useState(false);
  const [isLoadingRefunds, setIsLoadingRefunds] = useState(false);
  const [isLoadingCoupons, setIsLoadingCoupons] = useState(false);

  // Toast State
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Track which lazy tabs have already been fetched at least once so switching tabs is instant
  const loadedTabsRef = React.useRef<Set<string>>(new Set());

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

  // Initial Boot: load only lightweight essential config
  useEffect(() => {
    fetchPaymentGatewayConfigFromCloud().then((res) => {
      if (res) setGatewayConfig(res);
    }).catch(() => {});
  }, []);

  // Lazy load tab data only when that tab is opened
  useEffect(() => {
    if (
      activeTab === "orders" ||
      activeTab === "overview" ||
      activeTab === "cashfree-intel" ||
      activeTab === "refunds"
    ) {
      loadOrders();
    }
    if (activeTab === "subscriptions") {
      loadSubscriptions();
    }
    if (activeTab === "refunds") loadRefunds();
    if (activeTab === "coupons") loadCoupons();
  }, [activeTab, loadOrders, loadSubscriptions, loadRefunds, loadCoupons]);

  // Auto-refresh active monetization tab data every 5 minutes while the panel is visible
  const [autoRefreshTick, setAutoRefreshTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setAutoRefreshTick((prev) => prev + 1);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (autoRefreshTick === 0) return;
    switch (activeTab) {
      case "overview":
      case "orders":
      case "cashfree-intel":
        loadOrders(true);
        break;
      case "subscriptions":
        loadSubscriptions(true);
        break;
      case "refunds":
        loadRefunds(true);
        loadOrders(true);
        break;
      case "coupons":
        loadCoupons(true);
        break;
      default:
        break;
    }
  }, [autoRefreshTick, activeTab, loadOrders, loadSubscriptions, loadRefunds, loadCoupons]);

  // Core Navigation Items (7 essential tabs)
  const navItems: Array<{ id: MonetizationTabId; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: "overview", label: "Revenue", icon: TrendingUp },
    { id: "orders", label: "Orders", icon: CreditCard },
    { id: "subscriptions", label: "VIP Subs", icon: CheckCircle2 },
    { id: "cashfree-intel", label: "Cashfree", icon: Zap },
    { id: "coupons", label: "Coupons", icon: Tag },
    { id: "refunds", label: "Refunds", icon: ArrowDownLeft },
    { id: "gateway", label: "Gateway", icon: Settings },
  ];

  const handleNavigateTab = (tab: string) => {
    if (tab === "plans") {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha-admin-navigate", { detail: { tab: "plans" } }));
      }
      setActiveTab("subscriptions");
      return;
    }
    const allowed: MonetizationTabId[] = [
      "overview",
      "orders",
      "subscriptions",
      "cashfree-intel",
      "coupons",
      "refunds",
      "gateway",
    ];
    setActiveTab(allowed.includes(tab as MonetizationTabId) ? (tab as MonetizationTabId) : "overview");
  };

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-[20px] border text-xs font-bold animate-in fade-in slide-in-from-bottom-4 duration-200 ${
 toast.type === "success"
 ? "bg-[#0E5A46] text-white border-[#0E5A46]"
 : "bg-[#B8422B] text-white border-[#B8422B]"
 }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Wrapping Sub-Tab Pills */}
      {!hideTabBar && (
        <div className="p-1.5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-ui cursor-pointer ${
 isActive
 ? "bg-[#111110] text-white"
 : "text-[#4A4A46] hover:bg-[#F1EFEA]"
 }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 1. Revenue Analytics Dashboard */}
      {activeTab === "overview" && (
        <RevenueDashboardTab
          orders={orders}
          isLoading={isLoadingOrders}
          onRefresh={() => loadOrders(true)}
          onNavigateTab={handleNavigateTab}
          adminEmail={adminEmail}
        />
      )}

      {/* 2. Cashfree Payment Intelligence */}
      {activeTab === "cashfree-intel" && (
        <CashfreeIntelligenceTab
          orders={orders}
          abandonedCheckouts={[]}
          onRefreshOrders={() => loadOrders(true)}
          onNavigateTab={handleNavigateTab}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* Operational Modules */}
      {activeTab === "orders" && (
        <OrderManagementTab
          orders={orders}
          isLoading={isLoadingOrders}
          onRefresh={() => loadOrders(true)}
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
          onRefresh={() => {
            loadRefunds(true);
            loadOrders(true);
          }}
          showToast={showToast}
          targetOrderForRefund={targetOrderForRefund}
          onCloseTargetOrder={() => setTargetOrderForRefund(null)}
        />
      )}

      {activeTab === "coupons" && (
        <CouponManagementTab
          coupons={coupons}
          isLoading={isLoadingCoupons}
          onRefresh={() => loadCoupons(true)}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {activeTab === "subscriptions" && (
        <SubscriptionManagementTab
          subscriptions={subscriptions}
          isLoading={isLoadingSubs}
          onRefresh={() => loadSubscriptions(true)}
          showToast={showToast}
          adminEmail={adminEmail}
        />
      )}

      {/* Compliance & Controls */}
      {activeTab === "gateway" && (
        <GatewayManagementTab
          gatewayConfig={gatewayConfig}
          onConfigUpdated={setGatewayConfig}
          adminEmail={adminEmail}
          showToast={showToast}
        />
      )}
    </div>
  );
};
