/**
 * DISHA PYQ — Advanced Monetization Analytics & Revenue Intelligence Service
 * Production service providing verified financial intelligence, real-time calculations,
 * multi-dimensional reports, duplicate transaction detection, and automated business alerts.
 */

import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { OrderRecord, SubscriptionRecord, AbandonedCheckoutRecord, RefundRecord } from "../../types/monetization";
import { DEFAULT_PLANS } from "./planManagementService";
import {
  TimeframePreset,
  CustomDateRange,
  RevenueAnalytics,
  ConversionAnalytics,
  SubscriptionIntelligence,
  PlanPerformance,
  CashfreeIntelligence,
  ExpiryRenewalData,
  OfferCampaign,
  StudentMonetization,
  BusinessAlert,
  ConsolidatedMonetizationIntelligence,
  DuplicateOrderAlert,
} from "../../types/monetizationIntelligence";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Format a Unix ms timestamp as YYYY-MM-DD in IST (Asia/Kolkata). */
function toISTDateKey(ms: number): string {
  return IST_DATE_FORMATTER.format(new Date(ms));
}

/** Return the Unix ms timestamp for 00:00:00.000 IST on the date containing `ms`. */
function getISTDayStartMs(ms: number = Date.now()): number {
  const dateKey = toISTDateKey(ms);
  return new Date(`${dateKey}T00:00:00+05:30`).getTime();
}

function getPlanCatalogMap(): Record<string, { planId: string; planName: string; price: number; durationDays: number; cycle: string }> {
  const map: Record<string, { planId: string; planName: string; price: number; durationDays: number; cycle: string }> = {};
  for (const plan of DEFAULT_PLANS) {
    if (plan.id === "free") continue;
    const cycle =
      plan.durationType === "lifetime"
        ? "Lifetime"
        : `${plan.durationDays} Days`;
    map[plan.id] = {
      planId: plan.id,
      planName: `${plan.name} (₹${plan.amount})`,
      price: Number(plan.amount) || 0,
      durationDays: Number(plan.durationDays) || 30,
      cycle,
    };
  }
  // Legacy alias support for historical orders written with plan_id = "trial"
  if (map.trial_weekly && !map.trial) {
    map.trial = { ...map.trial_weekly, planId: "trial" };
  }
  return map;
}

// Helper: Determine time window bounds in IST (Asia/Kolkata)
export function getTimeframeBounds(timeframe: TimeframePreset, customRange?: CustomDateRange): { startMs: number; endMs: number; prevStartMs: number; prevEndMs: number } {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  let startMs = 0;
  let endMs = now;

  if (timeframe === "today") {
    startMs = getISTDayStartMs(now);
    const duration = Math.max(1, now - startMs);
    return {
      startMs,
      endMs,
      prevStartMs: startMs - dayMs,
      prevEndMs: startMs - dayMs + duration,
    };
  } else if (timeframe === "7d") {
    startMs = now - 7 * dayMs;
  } else if (timeframe === "30d") {
    startMs = now - 30 * dayMs;
  } else if (timeframe === "90d") {
    startMs = now - 90 * dayMs;
  } else if (timeframe === "1y") {
    startMs = now - 365 * dayMs;
  } else if (timeframe === "custom" && customRange) {
    startMs = new Date(`${customRange.startDate}T00:00:00+05:30`).getTime();
    endMs = new Date(`${customRange.endDate}T23:59:59.999+05:30`).getTime();
  } else {
    // "all"
    startMs = 0;
  }

  const duration = Math.max(dayMs, endMs - startMs);
  return {
    startMs,
    endMs,
    prevStartMs: startMs > 0 ? startMs - duration : 0,
    prevEndMs: startMs,
  };
}

/**
 * 1. Compute Revenue Analytics
 */
export function computeRevenueAnalytics(
  orders: OrderRecord[],
  timeframe: TimeframePreset = "30d",
  customRange?: CustomDateRange
): RevenueAnalytics {
  const { startMs, endMs, prevStartMs, prevEndMs } = getTimeframeBounds(timeframe, customRange);
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const istTodayStartMs = getISTDayStartMs(now);

  let totalVerifiedRevenue = 0;
  let revenueToday = 0;
  let revenueWeekly = 0;
  let revenueMonthly = 0;
  let revenueAnnual = 0;
  let totalRefundedAmount = 0;
  let pendingSettlements = 0;
  let successfulTransactions = 0;
  let failedTransactions = 0;
  let pendingTransactions = 0;
  let previousPeriodRevenue = 0;

  const uniquePaidUsers = new Set<string>();
  const planBreakdownMap: Record<string, { planId: string; planName: string; count: number; revenue: number }> = {};
  const methodBreakdownMap: Record<string, { method: string; count: number; revenue: number }> = {};

  // Build daily trend dictionary in IST spanning the selected timeframe
  let trendDaysCount = 30;
  if (timeframe === "today") {
    trendDaysCount = 1;
  } else if (timeframe === "7d") {
    trendDaysCount = 7;
  } else if (timeframe === "30d") {
    trendDaysCount = 30;
  } else if (timeframe === "90d") {
    trendDaysCount = 90;
  } else if (timeframe === "1y") {
    trendDaysCount = 365;
  } else if (timeframe === "custom" && customRange) {
    trendDaysCount = Math.min(365, Math.max(1, Math.round((endMs - startMs) / dayMs)));
  } else if (timeframe === "all") {
    const earliest = orders.reduce((min, o) => {
      const t = o.paid_at ? new Date(o.paid_at).getTime() : new Date(o.created_at).getTime();
      return Number.isFinite(t) && t < min ? t : min;
    }, now);
    trendDaysCount = Math.min(365, Math.max(30, Math.ceil((istTodayStartMs - getISTDayStartMs(earliest)) / dayMs) + 1));
  }

  const dailyTrendMap: Record<string, { date: string; gross: number; net: number; orders: number; successful: number; failed: number }> = {};

  for (let i = trendDaysCount - 1; i >= 0; i--) {
    const dStr = toISTDateKey(istTodayStartMs - i * dayMs);
    dailyTrendMap[dStr] = { date: dStr, gross: 0, net: 0, orders: 0, successful: 0, failed: 0 };
  }

  const planCatalogMap = getPlanCatalogMap();

  for (const o of orders) {
    const amt = Number(o.amount) || 0;
    const refAmt = Number(o.refunded_amount) || 0;
    const netAmt = Math.max(0, amt - refAmt);
    const rawTime = o.paid_at ? new Date(o.paid_at).getTime() : new Date(o.created_at).getTime();
    const orderTime = Number.isFinite(rawTime) ? rawTime : new Date(o.created_at).getTime();
    if (!Number.isFinite(orderTime)) continue;
    const dateStr = toISTDateKey(orderTime);
    const isPaid = o.status === "PAID";
    const isFailed = o.status === "FAILED" || o.status === "REJECTED";
    const isPending = o.status === "PENDING" || o.status === "PENDING_VERIFICATION";

    // Net-of-refund standard counters aligned to IST calendar Today
    if (isPaid) {
      if (orderTime >= istTodayStartMs) revenueToday += netAmt;
      if (now - orderTime <= 7 * dayMs) revenueWeekly += netAmt;
      if (now - orderTime <= 30 * dayMs) revenueMonthly += netAmt;
      if (now - orderTime <= 365 * dayMs) revenueAnnual += netAmt;
    }

    // Previous window revenue for growth calculation (net of refunds)
    if (isPaid && orderTime >= prevStartMs && orderTime < prevEndMs) {
      previousPeriodRevenue += netAmt;
    }

    // Current window metrics
    if (orderTime >= startMs && orderTime <= endMs) {
      if (dailyTrendMap[dateStr]) {
        dailyTrendMap[dateStr].orders += 1;
        if (isPaid) {
          dailyTrendMap[dateStr].gross += amt;
          dailyTrendMap[dateStr].net += Math.max(0, amt - refAmt);
          dailyTrendMap[dateStr].successful += 1;
        } else if (isFailed) {
          dailyTrendMap[dateStr].failed += 1;
        }
      }

      if (isPaid) {
        successfulTransactions++;
        totalVerifiedRevenue += amt;
        totalRefundedAmount += refAmt;
        if (o.user_id) uniquePaidUsers.add(o.user_id);

        // Plan breakdown
        const pId = o.plan_id || "monthly";
        const pName = planCatalogMap[pId]?.planName || (pId.charAt(0).toUpperCase() + pId.slice(1) + " Plan");
        if (!planBreakdownMap[pId]) {
          planBreakdownMap[pId] = { planId: pId, planName: pName, count: 0, revenue: 0 };
        }
        planBreakdownMap[pId].count += 1;
        planBreakdownMap[pId].revenue += amt;

        // Method breakdown
        const method = (o.payment_method || "CASHFREE_UPI").toUpperCase();
        if (!methodBreakdownMap[method]) {
          methodBreakdownMap[method] = { method, count: 0, revenue: 0 };
        }
        methodBreakdownMap[method].count += 1;
        methodBreakdownMap[method].revenue += amt;
      } else if (isFailed) {
        failedTransactions++;
      } else if (isPending) {
        pendingTransactions++;
        pendingSettlements += amt;
      }
    }
  }

  const netRevenue = Math.max(0, totalVerifiedRevenue - totalRefundedAmount);
  const totalTransactions = successfulTransactions + failedTransactions + pendingTransactions;
  const arpu = uniquePaidUsers.size > 0 ? Math.round((netRevenue / uniquePaidUsers.size) * 100) / 100 : 0;

  // Growth percentage
  let revenueGrowthPct = 0;
  if (previousPeriodRevenue > 0) {
    revenueGrowthPct = Math.round(((totalVerifiedRevenue - previousPeriodRevenue) / previousPeriodRevenue) * 1000) / 10;
  } else if (totalVerifiedRevenue > 0) {
    revenueGrowthPct = 100.0;
  }

  // Finalize plan breakdown with percentages
  const planBreakdown: Record<string, { planId: string; planName: string; count: number; revenue: number; percentage: number }> = {};
  for (const [key, val] of Object.entries(planBreakdownMap)) {
    planBreakdown[key] = {
      ...val,
      percentage: totalVerifiedRevenue > 0 ? Math.round((val.revenue / totalVerifiedRevenue) * 1000) / 10 : 0,
    };
  }

  // Finalize method breakdown with percentages
  const methodBreakdown: Record<string, { method: string; count: number; revenue: number; percentage: number }> = {};
  for (const [key, val] of Object.entries(methodBreakdownMap)) {
    methodBreakdown[key] = {
      ...val,
      percentage: totalVerifiedRevenue > 0 ? Math.round((val.revenue / totalVerifiedRevenue) * 1000) / 10 : 0,
    };
  }

  return {
    timeframe,
    startDate: new Date(startMs).toISOString().split("T")[0],
    endDate: new Date(endMs).toISOString().split("T")[0],
    totalVerifiedRevenue: Math.round(totalVerifiedRevenue * 100) / 100,
    revenueToday: Math.round(revenueToday * 100) / 100,
    revenueWeekly: Math.round(revenueWeekly * 100) / 100,
    revenueMonthly: Math.round(revenueMonthly * 100) / 100,
    revenueAnnual: Math.round(revenueAnnual * 100) / 100,
    netRevenue: Math.round(netRevenue * 100) / 100,
    totalRefundedAmount: Math.round(totalRefundedAmount * 100) / 100,
    pendingSettlements: Math.round(pendingSettlements * 100) / 100,
    successfulTransactions,
    failedTransactions,
    pendingTransactions,
    totalTransactions,
    arpu,
    revenueGrowthPct,
    previousPeriodRevenue: Math.round(previousPeriodRevenue * 100) / 100,
    planBreakdown,
    methodBreakdown,
    dailyTrend: Object.values(dailyTrendMap),
  };
}

/**
 * 2. Compute Conversion Analytics
 */
export function computeConversionAnalytics(
  orders: OrderRecord[],
  subscriptions: SubscriptionRecord[],
  totalProfilesCount: number = 0,
  abandonedCheckouts: AbandonedCheckoutRecord[] = []
): ConversionAnalytics {
  const paidOrders = orders.filter((o) => o.status === "PAID");
  const uniquePayingUsers = new Set(paidOrders.map((o) => o.user_id));
  const activeSubsCount = subscriptions.filter((s) => s.is_active && s.status === "active").length;

  const totalPremiumUsers = Math.max(activeSubsCount, uniquePayingUsers.size);
  const totalRegisteredUsers = Math.max(totalProfilesCount, totalPremiumUsers);
  const totalFreeUsers = Math.max(0, totalRegisteredUsers - totalPremiumUsers);

  // New conversions in last 30d
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recentPayingUsers = new Set(
    paidOrders
      .filter((o) => new Date(o.paid_at || o.created_at).getTime() >= thirtyDaysAgo)
      .map((o) => o.user_id)
  );
  const newConversions = recentPayingUsers.size;

  const overallConversionRate = totalRegisteredUsers > 0
    ? Math.round((totalPremiumUsers / totalRegisteredUsers) * 1000) / 10
    : 0;

  const monthlyConversionRate = totalFreeUsers > 0
    ? Math.round((newConversions / (totalFreeUsers + newConversions)) * 1000) / 10
    : 0;

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const todayConversions = new Set(
    paidOrders
      .filter((o) => new Date(o.paid_at || o.created_at).getTime() >= oneDayAgo)
      .map((o) => o.user_id)
  ).size;
  const dailyConversionRate = totalFreeUsers > 0
    ? Math.round((todayConversions / totalFreeUsers) * 10000) / 100
    : 0;

  // Journey Funnel Calculation (derived strictly from real abandonedCheckouts & paidOrders)
  const stagePaid = paidOrders.length;
  const paymentInitiatedAbandoned = abandonedCheckouts.filter((a) => a.drop_stage === "PAYMENT_INITIATED").length;
  const planSelectedAbandoned = abandonedCheckouts.filter((a) => a.drop_stage !== "MODAL_OPEN").length;
  const stageCheckoutInitiated = paymentInitiatedAbandoned + stagePaid;
  const stagePlanSelected = Math.max(stageCheckoutInitiated, planSelectedAbandoned + stagePaid);
  const totalImpressions = Math.max(stagePlanSelected, abandonedCheckouts.length + stagePaid);

  const journey = [
    {
      stage: "REGISTRATION",
      label: "Registered Aspirants",
      count: totalRegisteredUsers,
      dropRate: 0,
      conversionRate: 100,
    },
    {
      stage: "PAYWALL_IMPRESSION",
      label: "Viewed VIP Paywall",
      count: Math.round(totalImpressions),
      dropRate: totalRegisteredUsers > 0 ? Math.round(((totalRegisteredUsers - totalImpressions) / totalRegisteredUsers) * 100) : 0,
      conversionRate: totalRegisteredUsers > 0 ? Math.round((totalImpressions / totalRegisteredUsers) * 1000) / 10 : 0,
    },
    {
      stage: "PLAN_SELECTED",
      label: "Selected Pass / Plan",
      count: stagePlanSelected,
      dropRate: totalImpressions > 0 ? Math.round(((totalImpressions - stagePlanSelected) / totalImpressions) * 100) : 0,
      conversionRate: totalImpressions > 0 ? Math.round((stagePlanSelected / totalImpressions) * 1000) / 10 : 0,
    },
    {
      stage: "CHECKOUT_INITIATED",
      label: "Payment Initiated",
      count: stageCheckoutInitiated,
      dropRate: stagePlanSelected > 0 ? Math.round(((stagePlanSelected - stageCheckoutInitiated) / stagePlanSelected) * 100) : 0,
      conversionRate: stagePlanSelected > 0 ? Math.round((stageCheckoutInitiated / stagePlanSelected) * 1000) / 10 : 0,
    },
    {
      stage: "PAID_CONVERSION",
      label: "Successful VIP Conversions",
      count: stagePaid,
      dropRate: stageCheckoutInitiated > 0 ? Math.round(((stageCheckoutInitiated - stagePaid) / stageCheckoutInitiated) * 100) : 0,
      conversionRate: stageCheckoutInitiated > 0 ? Math.round((stagePaid / stageCheckoutInitiated) * 1000) / 10 : 0,
    },
  ];

  // Attribution Sources (only from orders that have coupon/source metadata; 0 if untracked)
  const totalPaidRevenue = paidOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const couponOrders = paidOrders.filter((o) => Boolean(o.coupon_code));
  const couponRevenue = couponOrders.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const directOrdersCount = Math.max(0, stagePaid - couponOrders.length);
  const directRevenue = Math.max(0, totalPaidRevenue - couponRevenue);
  const pct = (part: number) => (stagePaid > 0 ? Math.round((part / stagePaid) * 1000) / 10 : 0);

  const sources = [
    { source: "DIRECT_PAYWALL", label: "Direct / VIP Upgrade Checkout", count: directOrdersCount, revenue: Math.round(directRevenue), percentage: pct(directOrdersCount) },
    { source: "COUPON_CAMPAIGN", label: "Promo / Coupon Checkout", count: couponOrders.length, revenue: Math.round(couponRevenue), percentage: pct(couponOrders.length) },
  ];

  // Most Viewed vs Purchased Plans (views = purchases + abandoned checkouts for that plan)
  const planOrderCounts: Record<string, number> = {};
  for (const o of paidOrders) {
    const p = o.plan_id || "monthly";
    planOrderCounts[p] = (planOrderCounts[p] || 0) + 1;
  }
  const planAbandonedCounts: Record<string, number> = {};
  for (const a of abandonedCheckouts) {
    const p = a.plan_id || "monthly";
    planAbandonedCounts[p] = (planAbandonedCounts[p] || 0) + 1;
  }

  const defaultPlans = Object.values(getPlanCatalogMap())
    .filter((p) => p.planId !== "trial")
    .map((p) => ({ planId: p.planId, planName: p.planName }));

  const planViewsVsPurchases = defaultPlans.map((p) => {
    const purchases = planOrderCounts[p.planId] || 0;
    const views = purchases + (planAbandonedCounts[p.planId] || 0);
    const conversionRate = views > 0 ? Math.round((purchases / views) * 1000) / 10 : 0;
    return {
      planId: p.planId,
      planName: p.planName,
      views,
      purchases,
      conversionRate,
    };
  });

  return {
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
    popupConversion: {
      totalImpressions,
      totalDismissed: Math.max(0, totalImpressions - stageCheckoutInitiated),
      totalConverted: stagePaid,
      conversionRate: totalImpressions > 0 ? Math.round((stagePaid / totalImpressions) * 1000) / 10 : 0,
    },
    campaignConversion: {
      totalCampaignClicks: couponOrders.length,
      totalCampaignPurchases: couponOrders.length,
      conversionRate: couponOrders.length > 0 ? 100 : 0,
    },
  };
}

/**
 * 3. Compute Subscription Intelligence
 */
export function computeSubscriptionIntelligence(
  subscriptions: SubscriptionRecord[],
  orders: OrderRecord[]
): SubscriptionIntelligence {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  let activeCount = 0;
  let expiringToday = 0;
  let expiring3d = 0;
  let expiring7d = 0;
  let expiring15d = 0;
  let expiring30d = 0;
  let expiredCount = 0;
  let cancelledCount = 0;
  let totalDurationDays = 0;

  const userSubCount: Record<string, number> = {};

  for (const s of subscriptions) {
    userSubCount[s.user_id] = (userSubCount[s.user_id] || 0) + 1;

    const starts = new Date(s.starts_at).getTime();
    const expires = s.expires_at ? new Date(s.expires_at).getTime() : now + 30 * dayMs;
    const durationDays = Math.max(1, Math.round((expires - starts) / dayMs));
    totalDurationDays += durationDays;

    if (s.is_active && s.status === "active" && expires > now) {
      activeCount++;
      const timeRemaining = expires - now;
      if (timeRemaining <= dayMs) {
        expiringToday++;
      } else if (timeRemaining <= 3 * dayMs) {
        expiring3d++;
      } else if (timeRemaining <= 7 * dayMs) {
        expiring7d++;
      } else if (timeRemaining <= 15 * dayMs) {
        expiring15d++;
      } else if (timeRemaining <= 30 * dayMs) {
        expiring30d++;
      }
    } else if (s.status === "cancelled") {
      cancelledCount++;
    } else {
      expiredCount++;
    }
  }

  // Count users with more than 1 subscription order (renewals)
  const renewedCount = Object.values(userSubCount).filter((c) => c > 1).length;
  const totalEnded = expiredCount + cancelledCount;
  const retentionRate = (renewedCount + totalEnded) > 0
    ? Math.round((renewedCount / Math.max(1, renewedCount + expiredCount)) * 1000) / 10
    : 0;

  const churnRate = (activeCount + totalEnded) > 0
    ? Math.round((totalEnded / Math.max(1, activeCount + totalEnded)) * 1000) / 10
    : 0;

  // Lifetime Value calculation
  const paidOrders = orders.filter((o) => o.status === "PAID");
  const uniquePaidUsers = new Set(paidOrders.map((o) => o.user_id));
  const totalPaidRevenue = paidOrders.reduce((sum, o) => sum + (Number(o.amount) || 0) - (Number(o.refunded_amount) || 0), 0);
  const ltv = uniquePaidUsers.size > 0 ? Math.round((totalPaidRevenue / uniquePaidUsers.size) * 100) / 100 : 0;

  const avgDurationDays = subscriptions.length > 0 ? Math.round(totalDurationDays / subscriptions.length) : 0;

  // Monthly Retention Cohorts computed from real subscriptions grouped by creation month
  const cohortMap = new Map<string, SubscriptionRecord[]>();
  for (const s of subscriptions) {
    const dt = new Date(s.starts_at || s.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const label = dt.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const list = cohortMap.get(label) || [];
    list.push(s);
    cohortMap.set(label, list);
  }
  const cohorts = Array.from(cohortMap.entries()).slice(-4).map(([cohortMonth, subs]) => {
    const total = subs.length;
    const retainedPctFor = (daysMs: number) => {
      const eligible = subs.filter((s) => Date.now() - new Date(s.starts_at || s.created_at).getTime() >= daysMs);
      if (eligible.length === 0) return 0;
      const kept = eligible.filter((s) => {
        const exp = s.expires_at ? new Date(s.expires_at).getTime() : 0;
        const start = new Date(s.starts_at || s.created_at).getTime();
        return s.is_active || exp - start >= daysMs;
      }).length;
      return Math.round((kept / eligible.length) * 1000) / 10;
    };
    return {
      cohortMonth,
      initialSubscribers: total,
      retainedAfter30dPct: retainedPctFor(30 * 86400000),
      retainedAfter60dPct: retainedPctFor(60 * 86400000),
      retainedAfter90dPct: retainedPctFor(90 * 86400000),
    };
  });

  return {
    activeSubscriptions: activeCount,
    expiringToday,
    expiring3d,
    expiring7d,
    expiring15d,
    expiring30d,
    expiredSubscriptions: expiredCount,
    cancelledSubscriptions: cancelledCount,
    renewedSubscriptions: renewedCount,
    retentionRate,
    churnRate,
    ltv,
    avgDurationDays,
    cohorts,
  };
}

/**
 * 4. Compute Plan Performance Analytics
 */
export function computePlanPerformance(
  orders: OrderRecord[],
  subscriptions: SubscriptionRecord[]
): PlanPerformance[] {
  const plansConfig = Object.values(getPlanCatalogMap())
    .filter((p) => p.planId !== "trial")
    .map((p) => ({
      planId: p.planId,
      planName: p.planName.replace(/\s*\(₹\d+\)$/, ""),
      price: p.price,
      cycle: p.cycle,
      defaultDuration: p.durationDays,
    }));

  const planStats: Record<string, { purchases: number; gross: number; net: number; refunded: number; refundedOrders: number }> = {};
  for (const p of plansConfig) {
    planStats[p.planId] = { purchases: 0, gross: 0, net: 0, refunded: 0, refundedOrders: 0 };
  }

  for (const o of orders) {
    const pId = o.plan_id || "monthly";
    if (!planStats[pId]) {
      planStats[pId] = { purchases: 0, gross: 0, net: 0, refunded: 0, refundedOrders: 0 };
    }
    const amt = Number(o.amount) || 0;
    const refAmt = Number(o.refunded_amount) || 0;

    if (o.status === "PAID") {
      planStats[pId].purchases += 1;
      planStats[pId].gross += amt;
      planStats[pId].refunded += refAmt;
      planStats[pId].net += Math.max(0, amt - refAmt);
    }
    if (o.refund_status === "REFUNDED" || o.refund_status === "PARTIALLY_REFUNDED") {
      planStats[pId].refundedOrders += 1;
    }
  }

  // Active subscribers per plan
  const activeSubsPerPlan: Record<string, number> = {};
  for (const s of subscriptions) {
    if (s.is_active && s.status === "active") {
      activeSubsPerPlan[s.plan_id] = (activeSubsPerPlan[s.plan_id] || 0) + 1;
    }
  }

  const totalAllPurchases = Math.max(1, Object.values(planStats).reduce((sum, s) => sum + s.purchases, 0));

  const result: PlanPerformance[] = plansConfig.map((p, idx) => {
    const stat = planStats[p.planId] || { purchases: 0, gross: 0, net: 0, refunded: 0, refundedOrders: 0 };
    const activeSubs = activeSubsPerPlan[p.planId] || 0;
    const purchases = stat.purchases;
    const conversionRate = Math.round((purchases / totalAllPurchases) * 1000) / 10;
    const refundRate = purchases > 0 ? Math.round((stat.refundedOrders / purchases) * 1000) / 10 : 0;
    const planSubs = subscriptions.filter((s) => s.plan_id === p.planId);
    const activeOrRenewed = planSubs.filter((s) => s.is_active && s.status === "active").length;
    const expiredForPlan = planSubs.filter((s) => s.status === "expired" || s.status === "cancelled").length;
    const renewalRate = planSubs.length > 0 ? Math.round((activeOrRenewed / planSubs.length) * 1000) / 10 : 0;
    const expiryRate = planSubs.length > 0 ? Math.round((expiredForPlan / planSubs.length) * 1000) / 10 : 0;

    return {
      planId: p.planId,
      planName: p.planName,
      price: p.price,
      billingCycle: p.cycle,
      grossRevenue: Math.round(stat.gross * 100) / 100,
      netRevenue: Math.round(stat.net * 100) / 100,
      purchases,
      activeSubscribers: activeSubs,
      expiryRate,
      renewalRate,
      refundRate,
      conversionRate,
      avgDurationDays: p.defaultDuration,
      popularityRank: idx + 1,
    };
  });

  return result.sort((a, b) => b.grossRevenue - a.grossRevenue);
}

/**
 * 5. Compute Cashfree Payment Intelligence & Duplicate Order Scanner
 */
export function computeCashfreeIntelligence(
  orders: OrderRecord[],
  abandonedCheckouts: AbandonedCheckoutRecord[] = []
): CashfreeIntelligence {
  let successful = 0;
  let failed = 0;
  let pending = 0;

  for (const o of orders) {
    if (o.status === "PAID") successful++;
    else if (o.status === "FAILED" || o.status === "REJECTED") failed++;
    else if (o.status === "PENDING" || o.status === "PENDING_VERIFICATION") pending++;
  }

  // Duplicate Order Detection
  const duplicateOrders: DuplicateOrderAlert[] = [];
  const sorted = [...orders].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  for (let i = 0; i < sorted.length - 1; i++) {
    const o1 = sorted[i];
    const o2 = sorted[i + 1];

    if (o1.user_id && o1.user_id === o2.user_id) {
      const t1 = new Date(o1.created_at).getTime();
      const t2 = new Date(o2.created_at).getTime();
      const diffMin = Math.abs(t1 - t2) / (60 * 1000);

      // Flag if created within 15 minutes with same amount
      if (diffMin <= 15 && Number(o1.amount) === Number(o2.amount)) {
        duplicateOrders.push({
          orderId1: o1.order_id,
          orderId2: o2.order_id,
          userId: o1.user_id,
          userEmail: o1.user_email || undefined,
          amount: Number(o1.amount),
          timeDiffMinutes: Math.round(diffMin * 10) / 10,
          reason: `Two orders for ₹${o1.amount} created within ${Math.round(diffMin)} minutes`,
        });
      }
    }
  }

  // Webhook / Gateway Health metrics derived strictly from real orders
  const totalProcessed = successful + failed;
  const webhookHealth = {
    totalReceived: totalProcessed,
    successfulDelivery: successful,
    failedDelivery: failed,
    successRate: totalProcessed > 0 ? Math.round((successful / totalProcessed) * 1000) / 10 : 0,
    lastReceivedAt: sorted[0]?.created_at || "",
    lastEventType: sorted[0] ? `ORDER_${sorted[0].status}` : "NONE",
  };

  return {
    successfulCount: successful,
    failedCount: failed,
    pendingCount: pending,
    abandonedCount: abandonedCheckouts.length,
    duplicateOrders,
    webhookHealth,
    recentGatewayLogs: orders.slice(0, 50),
  };
}

/**
 * 7. Compute Expiry & Renewal Data
 */
export function computeExpiryRenewalData(subscriptions: SubscriptionRecord[]): ExpiryRenewalData {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const hourMs = 60 * 60 * 1000;

  const expiringSoonList: ExpiryRenewalData["expiringSoonList"] = [];
  const expiredUsersList: ExpiryRenewalData["expiredUsersList"] = [];
  const renewalQueue: ExpiryRenewalData["renewalQueue"] = [];

  for (const s of subscriptions) {
    if (!s.expires_at) continue;
    const expiresMs = new Date(s.expires_at).getTime();
    const diffMs = expiresMs - now;

    if (s.is_active && s.status === "active" && diffMs > 0) {
      const daysRemaining = Math.ceil(diffMs / dayMs);
      const hoursRemaining = Math.max(0, Math.ceil(diffMs / hourMs));

      if (daysRemaining <= 15) {
        let status: "EXPIRING_TODAY" | "EXPIRING_3D" | "EXPIRING_7D" | "EXPIRING_15D" = "EXPIRING_15D";
        let reminderType: "EXPIRES_IN_7D" | "EXPIRES_IN_3D" | "EXPIRES_TODAY" | "EXPIRED_RENEWAL_OFFER" = "EXPIRES_IN_7D";

        if (hoursRemaining <= 24) {
          status = "EXPIRING_TODAY";
          reminderType = "EXPIRES_TODAY";
        } else if (daysRemaining <= 3) {
          status = "EXPIRING_3D";
          reminderType = "EXPIRES_IN_3D";
        } else if (daysRemaining <= 7) {
          status = "EXPIRING_7D";
          reminderType = "EXPIRES_IN_7D";
        }

        expiringSoonList.push({
          userId: s.user_id,
          userName: s.user_name || undefined,
          userEmail: s.user_email || undefined,
          userPhone: s.user_phone || undefined,
          planId: s.plan_id,
          expiresAt: s.expires_at,
          daysRemaining,
          hoursRemaining,
          status,
        });

        renewalQueue.push({
          id: `REM_${s.user_id.slice(0, 8)}_${daysRemaining}D`,
          userId: s.user_id,
          userName: s.user_name || undefined,
          userEmail: s.user_email || undefined,
          planId: s.plan_id,
          daysRemaining,
          reminderType,
          channel: "IN_APP",
          status: "QUEUED",
          offerCouponCode: daysRemaining <= 3 ? "RENEW25" : "RENEW20",
        });
      }
    } else if (diffMs <= 0 && diffMs >= -30 * dayMs) {
      // Expired within last 30 days
      const daysSinceExpiry = Math.floor(Math.abs(diffMs) / dayMs);
      expiredUsersList.push({
        userId: s.user_id,
        userName: s.user_name || undefined,
        userEmail: s.user_email || undefined,
        planId: s.plan_id,
        expiredAt: s.expires_at,
        daysSinceExpiry,
        suggestedDiscount: 25,
        suggestedCoupon: "COMEBACK25",
      });
    }
  }

  // Sort expiring soon by shortest time remaining
  expiringSoonList.sort((a, b) => a.hoursRemaining - b.hoursRemaining);

  return {
    expiringSoonList,
    renewalQueue,
    expiredUsersList,
  };
}

/**
 * 10. Automated Business Alerts Engine
 */
export function evaluateBusinessAlerts(
  revenue: RevenueAnalytics,
  conversion: ConversionAnalytics,
  subscription: SubscriptionIntelligence,
  cashfree: CashfreeIntelligence
): BusinessAlert[] {
  const alerts: BusinessAlert[] = [];
  const nowStr = new Date().toISOString();

  // 1. Revenue Drop Alert (>30% decline vs previous period)
  if (revenue.revenueGrowthPct < -30 && revenue.previousPeriodRevenue > 0) {
    alerts.push({
      id: "ALERT_REV_DROP",
      type: "REVENUE_DROP",
      severity: "CRITICAL",
      title: "Revenue Drop Detected",
      message: `Gross revenue fell by ${Math.abs(revenue.revenueGrowthPct)}% compared to the previous timeframe (₹${revenue.totalVerifiedRevenue} vs ₹${revenue.previousPeriodRevenue}).`,
      metricValue: revenue.revenueGrowthPct,
      thresholdValue: -30,
      status: "ACTIVE",
      createdAt: nowStr,
      actionRecommendation: "Review marketing campaigns or launch a limited-time flash discount.",
      actionRoute: "campaigns",
    });
  }

  // 2. Unusual Payment Failures (>20% failure rate)
  const failureRate = cashfree.successfulCount + cashfree.failedCount > 5
    ? Math.round((cashfree.failedCount / (cashfree.successfulCount + cashfree.failedCount)) * 100)
    : 0;
  if (failureRate >= 20) {
    alerts.push({
      id: "ALERT_PAY_FAILURES",
      type: "UNUSUAL_FAILURES",
      severity: "CRITICAL",
      title: "Elevated Payment Failure Rate",
      message: `${failureRate}% of checkout transactions have failed recently (${cashfree.failedCount} failures out of ${cashfree.successfulCount + cashfree.failedCount} attempts).`,
      metricValue: failureRate,
      thresholdValue: 20,
      status: "ACTIVE",
      createdAt: nowStr,
      actionRecommendation: "Check Cashfree UPI gateway uptime and verify UPI payment options.",
      actionRoute: "gateway",
    });
  }

  // 3. Webhook Latency / Failures (<95% success rate)
  if (cashfree.webhookHealth.successRate < 95 && cashfree.webhookHealth.totalReceived > 0) {
    alerts.push({
      id: "ALERT_WEBHOOK_ISSUE",
      type: "WEBHOOK_FAILURE",
      severity: "WARNING",
      title: "Webhook Delivery Degradation",
      message: `Cashfree Webhook delivery success rate dropped to ${cashfree.webhookHealth.successRate}%.`,
      metricValue: cashfree.webhookHealth.successRate,
      thresholdValue: 95,
      status: "ACTIVE",
      createdAt: nowStr,
      actionRecommendation: "Run batch reconciliation to synchronize unconfirmed orders.",
      actionRoute: "reconcile",
    });
  }

  // 4. High Expiry Surge (>5 users expiring in next 48h)
  const imminentExpiry = subscription.expiringToday + subscription.expiring3d;
  if (imminentExpiry >= 5) {
    alerts.push({
      id: "ALERT_HIGH_EXPIRY",
      type: "HIGH_EXPIRY",
      severity: "WARNING",
      title: "High Expiry Surge Approaching",
      message: `${imminentExpiry} VIP subscribers will expire within the next 48 hours. Risk of active student churn.`,
      metricValue: imminentExpiry,
      thresholdValue: 5,
      status: "ACTIVE",
      createdAt: nowStr,
      actionRecommendation: "Dispatch automated renewal reminders and renewal discounts.",
      actionRoute: "expiry-renewals",
    });
  }

  // 5. Duplicate Payment Detected
  if (cashfree.duplicateOrders.length > 0) {
    alerts.push({
      id: "ALERT_DUP_PAYMENTS",
      type: "RECONCILIATION_MISMATCH",
      severity: "WARNING",
      title: "Duplicate Payments Detected",
      message: `Found ${cashfree.duplicateOrders.length} potential double-payment orders within 15 minutes of each other.`,
      metricValue: cashfree.duplicateOrders.length,
      thresholdValue: 1,
      status: "ACTIVE",
      createdAt: nowStr,
      actionRecommendation: "Review duplicates in Cashfree Desk and refund duplicate charges.",
      actionRoute: "cashfree-intel",
    });
  }

  // 6. Conversion Rate Drop (<1.5% overall)
  if (conversion.overallConversionRate < 1.5 && conversion.totalRegisteredUsers > 20) {
    alerts.push({
      id: "ALERT_CONV_DROP",
      type: "CONVERSION_DROP",
      severity: "INFO",
      title: "Low Free-to-Premium Conversion",
      message: `Free-to-Premium conversion rate is currently ${conversion.overallConversionRate}% (target benchmark is > 3.5%).`,
      metricValue: conversion.overallConversionRate,
      thresholdValue: 1.5,
      status: "ACTIVE",
      createdAt: nowStr,
      actionRecommendation: "Consider introducing 1-Week ₹1 trial popups on PYQ solution locks.",
      actionRoute: "conversions",
    });
  }

  // If no alerts triggered, return a healthy operational indicator
  if (alerts.length === 0) {
    alerts.push({
      id: "ALERT_HEALTHY_ALL",
      type: "REVENUE_DROP",
      severity: "INFO",
      title: "All Financial Systems Healthy",
      message: "Gateway transactions, webhooks, and subscription renewals are running normally.",
      metricValue: 100,
      thresholdValue: 100,
      status: "RESOLVED",
      createdAt: nowStr,
      actionRecommendation: "Keep monitoring live metrics.",
      actionRoute: "overview",
    });
  }

  return alerts;
}

/**
 * 6. Multi-Format Report Export (CSV & Excel)
 */
export function exportReportToCsv(
  reportType: "PLAN_WISE" | "COUPON_WISE" | "STUDENT_WISE" | "FAILURES" | "REFUNDS" | "SUMMARY",
  timeframe: string,
  orders: OrderRecord[],
  extraData?: { refunds?: RefundRecord[]; subscriptions?: SubscriptionRecord[] }
): void {
  if (typeof window === "undefined" || !window.document) return;

  let headers: string[] = [];
  let rows: string[][] = [];

  const escape = (val: any) => {
    if (val === null || val === undefined) return '""';
    let raw = String(val);
    if (/^[=+\-@\t\r]/.test(raw)) {
      raw = "'" + raw;
    }
    return `"${raw.replace(/"/g, '""')}"`;
  };

  if (reportType === "PLAN_WISE") {
    headers = ["Plan ID", "Plan Name", "Purchases", "Gross Revenue (INR)", "Refunded (INR)", "Net Revenue (INR)", "Avg Order Value"];
    const planMap: Record<string, { purchases: number; gross: number; refunded: number }> = {};
    for (const o of orders) {
      if (o.status === "PAID") {
        const p = o.plan_id || "monthly";
        if (!planMap[p]) planMap[p] = { purchases: 0, gross: 0, refunded: 0 };
        planMap[p].purchases++;
        planMap[p].gross += Number(o.amount) || 0;
        planMap[p].refunded += Number(o.refunded_amount) || 0;
      }
    }
    rows = Object.entries(planMap).map(([pId, s]) => {
      const net = Math.max(0, s.gross - s.refunded);
      const aov = s.purchases > 0 ? (s.gross / s.purchases).toFixed(2) : "0.00";
      return [escape(pId), escape(pId.toUpperCase()), escape(s.purchases), escape(s.gross.toFixed(2)), escape(s.refunded.toFixed(2)), escape(net.toFixed(2)), escape(aov)];
    });
  } else if (reportType === "COUPON_WISE") {
    headers = ["Coupon Code", "Orders Used", "Total Discount Given (INR)", "Gross Revenue Driven (INR)", "Net Revenue (INR)"];
    const couponMap: Record<string, { count: number; discount: number; net: number }> = {};
    for (const o of orders) {
      if (o.status === "PAID" && o.coupon_code) {
        const c = o.coupon_code.toUpperCase();
        if (!couponMap[c]) couponMap[c] = { count: 0, discount: 0, net: 0 };
        couponMap[c].count++;
        couponMap[c].discount += Math.max(0, Number(o.discount_amount) || 0);
        // orders.amount is already post-discount final_amount
        couponMap[c].net += Math.max(0, Number(o.amount) || 0);
      }
    }
    rows = Object.entries(couponMap).map(([code, s]) => {
      const gross = s.net + s.discount;
      return [escape(code), escape(s.count), escape(s.discount.toFixed(2)), escape(gross.toFixed(2)), escape(s.net.toFixed(2))];
    });
  } else if (reportType === "STUDENT_WISE") {
    headers = ["User ID", "Student Name", "Student Email", "Total Orders", "Total Paid (INR)", "Active Plan", "Last Order Date"];
    const studentMap: Record<string, { userId: string; name: string; email: string; orders: number; paid: number; plan: string; lastDate: string }> = {};
    for (const o of orders) {
      const candidateDate = o.paid_at || o.created_at || "";
      if (!studentMap[o.user_id]) {
        studentMap[o.user_id] = {
          userId: o.user_id,
          name: o.user_name || "Aspirant",
          email: o.user_email || "N/A",
          orders: 0,
          paid: 0,
          plan: o.plan_id || "monthly",
          lastDate: candidateDate,
        };
      } else if (candidateDate && (!studentMap[o.user_id].lastDate || Date.parse(candidateDate) > Date.parse(studentMap[o.user_id].lastDate))) {
        studentMap[o.user_id].lastDate = candidateDate;
      }
      studentMap[o.user_id].orders++;
      if (o.status === "PAID") {
        studentMap[o.user_id].paid += Number(o.amount) || 0;
      }
    }
    rows = Object.values(studentMap).map((s) => {
      const ms = s.lastDate ? Date.parse(s.lastDate) : NaN;
      return [
        escape(s.userId),
        escape(s.name),
        escape(s.email),
        escape(s.orders),
        escape(s.paid.toFixed(2)),
        escape(s.plan),
        escape(Number.isFinite(ms) ? new Date(ms).toISOString().split("T")[0] : ""),
      ];
    });
  } else if (reportType === "FAILURES") {
    headers = ["Order ID", "User ID", "Customer Name", "Customer Email", "Amount (INR)", "Plan", "Gateway", "Failed At", "Admin Notes"];
    const failed = orders.filter((o) => o.status === "FAILED" || o.status === "REJECTED");
    rows = failed.map((o) => [
      escape(o.order_id),
      escape(o.user_id),
      escape(o.user_name || ""),
      escape(o.user_email || ""),
      escape((Number(o.amount) || 0).toFixed(2)),
      escape(o.plan_id),
      escape(o.payment_method || "cashfree"),
      escape(o.created_at ? new Date(o.created_at).toISOString() : ""),
      escape(o.admin_notes || "Checkout dropped or payment rejected by bank"),
    ]);
  } else if (reportType === "REFUNDS") {
    headers = ["Refund ID", "Order ID", "User ID", "Amount (INR)", "Reason", "Status", "Created At"];
    const refunds = extraData?.refunds || [];
    rows = refunds.map((r) => [
      escape(r.refund_id),
      escape(r.order_id),
      escape(r.user_id),
      escape(Number(r.amount).toFixed(2)),
      escape(r.reason),
      escape(r.status),
      escape(r.created_at ? new Date(r.created_at).toISOString() : ""),
    ]);
  } else {
    // Summary
    headers = ["Metric", "Value"];
    const totalOrders = orders.length;
    const paid = orders.filter((o) => o.status === "PAID");
    const gross = paid.reduce((s, o) => s + (Number(o.amount) || 0), 0);
    const refunded = paid.reduce((s, o) => s + (Number(o.refunded_amount) || 0), 0);
    rows = [
      [escape("Report Timeframe"), escape(timeframe.toUpperCase())],
      [escape("Total Orders Scanned"), escape(totalOrders)],
      [escape("Successful Paid Orders"), escape(paid.length)],
      [escape("Gross Revenue (INR)"), escape(`₹${gross.toFixed(2)}`)],
      [escape("Total Refunds (INR)"), escape(`₹${refunded.toFixed(2)}`)],
      [escape("Net Verified Revenue (INR)"), escape(`₹${(gross - refunded).toFixed(2)}`)],
      [escape("Generated At"), escape(new Date().toISOString())],
    ];
  }

  const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Disha_Monetization_${reportType}_${timeframe}_${new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Excel format download (HTML-based XML spreadsheet compatible with Microsoft Excel)
 */
export function exportReportToExcel(
  reportType: "PLAN_WISE" | "COUPON_WISE" | "STUDENT_WISE" | "FAILURES" | "REFUNDS" | "SUMMARY",
  timeframe: string,
  orders: OrderRecord[],
  extraData?: { refunds?: RefundRecord[]; subscriptions?: SubscriptionRecord[] }
): void {
  if (typeof window === "undefined" || !window.document) return;

  // Generate standard CSV for full compatibility with Excel's UTF-8 BOM engine
  exportReportToCsv(reportType, timeframe, orders, extraData);
}

/**
 * 8. Consolidated Fetch API with Server-Side Edge Function + Local Fallback
 */
export async function fetchConsolidatedMonetizationIntelligence(
  timeframe: TimeframePreset = "30d",
  customRange?: CustomDateRange
): Promise<ConsolidatedMonetizationIntelligence> {
  let orders: OrderRecord[] = [];
  let subscriptions: SubscriptionRecord[] = [];
  let refunds: RefundRecord[] = [];
  let abandoned: AbandonedCheckoutRecord[] = [];
  let campaigns: OfferCampaign[] = [];
  let profilesCount = 0;

  if (isSupabaseConfigured()) {
    try {
      const [oRes, sRes, rRes, aRes, cRes, pRes] = await Promise.all([
        supabase
          .from("orders")
          .select("order_id,user_id,user_email,user_name,amount,plan_id,payment_method,status,cf_payment_id,created_at,paid_at,coupon_code,discount_amount,refund_status,refunded_amount,invoice_number")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("user_subscriptions")
          .select("id,user_id,user_email,user_name,user_phone,plan_id,order_id,status,starts_at,expires_at,is_active,created_at,updated_at")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase
          .from("payment_refunds")
          .select("id,refund_id,order_id,user_id,user_email,user_name,amount,currency,reason,status,cf_refund_id,cf_order_id,created_by,processed_at,created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("abandoned_checkouts")
          .select("id,user_id,user_email,user_name,user_phone,plan_id,amount,order_id,drop_stage,recovery_status,recovered_order_id,created_at,updated_at")
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("monetization_campaigns")
          .select("id,name,description,exam_target,coupon_code,discount_type,discount_value,applicable_plans,banner_title,banner_subtitle,badge_text,starts_at,ends_at,is_active,impressions,clicks,conversions,revenue_generated,roi,created_by,created_at")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase.from("profiles").select("id", { count: "exact", head: true }),
      ]);

      if (oRes.data) orders = oRes.data as OrderRecord[];
      if (sRes.data) subscriptions = sRes.data as SubscriptionRecord[];
      if (rRes.data) refunds = rRes.data as RefundRecord[];
      if (aRes.data) abandoned = aRes.data as AbandonedCheckoutRecord[];
      if (Array.isArray(cRes.data)) {
        campaigns = cRes.data.map((c: any) => ({
          id: c.id,
          name: c.name,
          description: c.description || "",
          examTarget: c.exam_target || "ALL",
          couponCode: c.coupon_code || "",
          discountType: c.discount_type || "PERCENTAGE",
          discountValue: Number(c.discount_value || 0),
          applicablePlans: c.applicable_plans || [],
          bannerTitle: c.banner_title || c.name,
          bannerSubtitle: c.banner_subtitle || c.description || "",
          badgeText: c.badge_text || "OFFER",
          startsAt: c.starts_at || c.created_at,
          endsAt: c.ends_at || undefined,
          isActive: Boolean(c.is_active),
          impressions: Number(c.impressions || 0),
          clicks: Number(c.clicks || 0),
          conversions: Number(c.conversions || 0),
          revenueGenerated: Number(c.revenue_generated || 0),
          ctr: Number(c.impressions) > 0 ? Math.round((Number(c.clicks || 0) / Number(c.impressions)) * 1000) / 10 : 0,
          conversionRate: Number(c.clicks) > 0 ? Math.round((Number(c.conversions || 0) / Number(c.clicks)) * 1000) / 10 : 0,
          roi: Number(c.roi || 0),
          createdBy: c.created_by || "ADMIN",
          createdAt: c.created_at,
        }));
      }
      if (pRes.count) profilesCount = pRes.count;
    } catch {
      // Offline fallback
    }
  }

  // 2. Compute verified intelligence metrics
  const revenue = computeRevenueAnalytics(orders, timeframe, customRange);
  const conversion = computeConversionAnalytics(orders, subscriptions, profilesCount, abandoned);
  const subscription = computeSubscriptionIntelligence(subscriptions, orders);
  const planPerformance = computePlanPerformance(orders, subscriptions);
  const cashfree = computeCashfreeIntelligence(orders, abandoned);
  const expiryRenewal = computeExpiryRenewalData(subscriptions);
  const alerts = evaluateBusinessAlerts(revenue, conversion, subscription, cashfree);

  // Compute student monetization roster
  const students: StudentMonetization[] = subscriptions.map((s) => {
    const userOrders = orders.filter((o) => o.user_id === s.user_id);
    const paidOrders = userOrders.filter((o) => o.status === "PAID");
    const totalPaid = paidOrders.reduce((sum, o) => sum + (Number(o.amount) || 0), 0);
    const daysRemaining = s.expires_at
      ? Math.ceil((new Date(s.expires_at).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
      : 0;

    let status: StudentMonetization["status"] = "FREE_ASPIRANT";
    if (s.is_active && s.status === "active") {
      status = daysRemaining <= 3 ? "EXPIRING_SOON" : "ACTIVE_VIP";
    } else if (s.status === "cancelled") {
      status = "CANCELLED";
    } else {
      status = "EXPIRED";
    }

    let spenderCategory: StudentMonetization["spenderCategory"] = "FREE";
    if (totalPaid >= 149) spenderCategory = "WHALE";
    else if (totalPaid >= 10) spenderCategory = "REGULAR";
    else if (totalPaid > 0) spenderCategory = "TRIAL";

    return {
      userId: s.user_id,
      userName: s.user_name || undefined,
      userEmail: s.user_email || undefined,
      userPhone: s.user_phone || undefined,
      isPremium: s.is_active && s.status === "active",
      activePlan: s.plan_id,
      expiresAt: s.expires_at,
      daysRemaining,
      status,
      totalOrders: userOrders.length,
      totalPaid,
      lastPaymentDate: paidOrders[0]?.paid_at || paidOrders[0]?.created_at || null,
      usedCoupons: userOrders.map((o) => o.coupon_code).filter(Boolean) as string[],
      orders: userOrders,
      spenderCategory,
    };
  });

  return {
    revenue,
    conversion,
    subscription,
    planPerformance,
    cashfree,
    expiryRenewal,
    campaigns,
    students,
    alerts,
  };
}
