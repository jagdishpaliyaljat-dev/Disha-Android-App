/**
 * DISHA PYQ — Advanced Monetization Analytics & Revenue Intelligence Models
 * Authoritative enterprise data structures covering all 12 intelligence modules.
 */

import { OrderRecord } from "./monetization";

export type TimeframePreset = "today" | "7d" | "30d" | "90d" | "1y" | "all" | "custom";

export interface CustomDateRange {
  startDate: string; // ISO date string YYYY-MM-DD
  endDate: string;   // ISO date string YYYY-MM-DD
}

/** 1. Revenue Analytics Dashboard */
export interface RevenueAnalytics {
  timeframe: TimeframePreset;
  startDate: string;
  endDate: string;
  totalVerifiedRevenue: number;
  revenueToday: number;
  revenueWeekly: number;
  revenueMonthly: number;
  revenueAnnual: number;
  netRevenue: number;
  totalRefundedAmount: number;
  pendingSettlements: number;
  successfulTransactions: number;
  failedTransactions: number;
  pendingTransactions: number;
  totalTransactions: number;
  arpu: number; // Average Revenue Per User
  revenueGrowthPct: number; // Period-over-period percentage growth
  previousPeriodRevenue: number;
  planBreakdown: Record<
    string,
    {
      planId: string;
      planName: string;
      count: number;
      revenue: number;
      percentage: number;
    }
  >;
  methodBreakdown: Record<
    string,
    {
      method: string;
      count: number;
      revenue: number;
      percentage: number;
    }
  >;
  dailyTrend: Array<{
    date: string;
    gross: number;
    net: number;
    orders: number;
    successful: number;
    failed: number;
  }>;
}

/** 2. Free-to-Premium Conversion Analytics */
export interface ConversionAnalytics {
  totalFreeUsers: number;
  totalPremiumUsers: number;
  totalRegisteredUsers: number;
  newConversions: number;
  dailyConversionRate: number; // %
  monthlyConversionRate: number; // %
  overallConversionRate: number; // %
  journey: Array<{
    stage: string;
    label: string;
    count: number;
    dropRate: number;
    conversionRate: number;
  }>;
  sources: Array<{
    source: string;
    label: string;
    count: number;
    revenue: number;
    percentage: number;
  }>;
  planViewsVsPurchases: Array<{
    planId: string;
    planName: string;
    views: number;
    purchases: number;
    conversionRate: number;
  }>;
  popupConversion: {
    totalImpressions: number;
    totalDismissed: number;
    totalConverted: number;
    conversionRate: number;
  };
  campaignConversion: {
    totalCampaignClicks: number;
    totalCampaignPurchases: number;
    conversionRate: number;
  };
}

/** 3. Subscription Intelligence */
export interface SubscriptionIntelligence {
  activeSubscriptions: number;
  expiringToday: number;
  expiring3d: number;
  expiring7d: number;
  expiring15d: number;
  expiring30d: number;
  expiredSubscriptions: number;
  cancelledSubscriptions: number;
  renewedSubscriptions: number;
  retentionRate: number; // %
  churnRate: number; // %
  ltv: number; // Customer Lifetime Value (INR)
  avgDurationDays: number; // Average subscription duration in days
  cohorts: Array<{
    cohortMonth: string;
    initialSubscribers: number;
    retainedAfter30dPct: number;
    retainedAfter60dPct: number;
    retainedAfter90dPct: number;
  }>;
}

/** 4. Plan Performance Analytics */
export interface PlanPerformance {
  planId: string;
  planName: string;
  price: number;
  billingCycle: string;
  grossRevenue: number;
  netRevenue: number;
  purchases: number;
  activeSubscribers: number;
  expiryRate: number; // %
  renewalRate: number; // %
  refundRate: number; // %
  conversionRate: number; // %
  avgDurationDays: number;
  popularityRank: number;
}

/** 5. Cashfree Payment Intelligence */
export interface DuplicateOrderAlert {
  orderId1: string;
  orderId2: string;
  userId: string;
  userEmail?: string;
  amount: number;
  timeDiffMinutes: number;
  reason: string;
}

export interface WebhookDeliveryLog {
  id: string;
  eventTime: string;
  eventType: string;
  orderId?: string;
  cfPaymentId?: string;
  status: "DELIVERED" | "FAILED" | "RETRYING";
  latencyMs: number;
}

export interface CashfreeIntelligence {
  successfulCount: number;
  failedCount: number;
  pendingCount: number;
  abandonedCount: number;
  duplicateOrders: DuplicateOrderAlert[];
  webhookHealth: {
    totalReceived: number;
    successfulDelivery: number;
    failedDelivery: number;
    successRate: number;
    lastReceivedAt: string | null;
    lastEventType: string | null;
  };
  recentGatewayLogs: OrderRecord[];
}

/** 7. Expiry & Renewal Management */
export interface ExpiringStudent {
  userId: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  planId: string;
  expiresAt: string;
  daysRemaining: number;
  hoursRemaining: number;
  status: "EXPIRING_TODAY" | "EXPIRING_3D" | "EXPIRING_7D" | "EXPIRING_15D";
}

export interface RenewalQueueItem {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  daysRemaining: number;
  reminderType: "EXPIRES_IN_7D" | "EXPIRES_IN_3D" | "EXPIRES_TODAY" | "EXPIRED_RENEWAL_OFFER";
  channel: "IN_APP" | "PUSH" | "EMAIL" | "WHATSAPP";
  status: "QUEUED" | "SENT" | "FAILED" | "CONVERTED";
  sentAt?: string;
  offerCouponCode?: string;
}

export interface ExpiredUserRecovery {
  userId: string;
  userName?: string;
  userEmail?: string;
  planId: string;
  expiredAt: string;
  daysSinceExpiry: number;
  suggestedDiscount: number;
  suggestedCoupon: string;
}

export interface ExpiryRenewalData {
  expiringSoonList: ExpiringStudent[];
  renewalQueue: RenewalQueueItem[];
  expiredUsersList: ExpiredUserRecovery[];
}

/** 8. Offer & Campaign Intelligence */
export interface OfferCampaign {
  id: string;
  name: string;
  description?: string;
  examTarget: "ALL" | "CET" | "RPSC" | "REET" | "PATWAR" | "POLICE" | string;
  couponCode?: string;
  discountType: "PERCENTAGE" | "FLAT";
  discountValue: number;
  applicablePlans: string[];
  bannerTitle?: string;
  bannerSubtitle?: string;
  badgeText?: string;
  startsAt: string;
  endsAt?: string | null;
  isActive: boolean;
  impressions: number;
  clicks: number;
  conversions: number;
  revenueGenerated: number;
  ctr: number; // Click Through Rate %
  conversionRate: number; // %
  roi: number; // Return on investment %
  createdBy: string;
  createdAt: string;
}

/** 9. Student Monetization Insights */
export interface StudentMonetization {
  userId: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  isPremium: boolean;
  activePlan?: string;
  expiresAt?: string | null;
  daysRemaining?: number;
  status: "ACTIVE_VIP" | "FREE_ASPIRANT" | "EXPIRING_SOON" | "EXPIRED" | "CANCELLED";
  totalOrders: number;
  totalPaid: number;
  lastPaymentDate?: string | null;
  usedCoupons: string[];
  orders: OrderRecord[];
  spenderCategory: "WHALE" | "REGULAR" | "TRIAL" | "FREE";
}

/** 10. Automated Business Alerts */
export interface BusinessAlert {
  id: string;
  type:
    | "REVENUE_DROP"
    | "UNUSUAL_FAILURES"
    | "WEBHOOK_FAILURE"
    | "HIGH_EXPIRY"
    | "RENEWAL_DECLINE"
    | "REFUND_ACTIVITY"
    | "RECONCILIATION_MISMATCH"
    | "CONVERSION_DROP";
  severity: "CRITICAL" | "WARNING" | "INFO";
  title: string;
  message: string;
  metricValue?: number;
  thresholdValue?: number;
  status: "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";
  createdAt: string;
  resolvedAt?: string;
  actionRecommendation: string;
  actionRoute: string; // Target tab inside MonetizationHub
}

/** Complete Consolidated Monetization Intelligence */
export interface ConsolidatedMonetizationIntelligence {
  revenue: RevenueAnalytics;
  conversion: ConversionAnalytics;
  subscription: SubscriptionIntelligence;
  planPerformance: PlanPerformance[];
  cashfree: CashfreeIntelligence;
  expiryRenewal: ExpiryRenewalData;
  campaigns: OfferCampaign[];
  students: StudentMonetization[];
  alerts: BusinessAlert[];
}
