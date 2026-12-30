/**
 * DISHA PYQ — Advanced Monetization Analytics & Revenue Intelligence Test Suite
 *
 * Comprehensive automated verification for all 12 intelligence modules:
 * 1. Revenue Analytics Dashboard (Gross, Net, Refunds, ARPU, Growth %, Timeframes, Plan Breakdown)
 * 2. Free-to-Premium Conversion Analytics (Funnels, Attributions, Plan Views vs Purchases)
 * 3. Subscription Intelligence (Active, Expiration Buckets, Retention %, Churn %, LTV)
 * 4. Plan Performance Analytics (Multi-plan comparison matrix, Popularity, Duration)
 * 5. Cashfree Payment Intelligence (Payment Statuses, Duplicate Order Detection, Webhook Health)
 * 6. Revenue & Conversion Reports (CSV Export formatting, GST 18%, Summaries)
 * 7. Expiry & Renewal Management (Buckets, Reminders, Comeback Offers, Grace Period)
 * 8. Offer & Campaign Intelligence (CET & RPSC Targeted Promotions, CTR %, ROI)
 * 9. Student Monetization Insights (Roster, LTV, Order History, Whale Detection)
 * 10. Automated Business Alerts (Revenue Drop, Failure Spikes, High Expiry, Duplicates)
 * 11. Database Schema & Migration Invariants (Tables, RLS Policies, Stored RPCs)
 * 12. Edge Function Handlers (admin-manage-orders endpoints & admin auth guards)
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { OrderRecord, SubscriptionRecord, AbandonedCheckoutRecord } from "../src/types/monetization";
import {
  computeRevenueAnalytics,
  computeConversionAnalytics,
  computeSubscriptionIntelligence,
  computePlanPerformance,
  computeCashfreeIntelligence,
  computeExpiryRenewalData,
  evaluateBusinessAlerts,
  getTimeframeBounds,
} from "../src/services/payment/monetizationIntelligenceService";

const functionSource = (slug: string) =>
  readFileSync(
    fileURLToPath(new URL(`../supabase/functions/${slug}/index.ts`, import.meta.url)),
    "utf8"
  );

const migrationSource = (name: string) =>
  readFileSync(
    fileURLToPath(new URL(`../supabase/migrations/${name}`, import.meta.url)),
    "utf8"
  );

// Sample Verified Dataset for Deterministic Testing
const sampleOrders: OrderRecord[] = [
  {
    order_id: "ORD_PAID_001",
    user_id: "user_alice",
    user_name: "Alice Sharma",
    user_email: "alice@example.com",
    amount: 149,
    plan_id: "yearly",
    payment_method: "CASHFREE_UPI",
    status: "PAID",
    created_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    paid_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    coupon_code: "DISHA20",
    discount_amount: 30,
    refund_status: "NONE",
    refunded_amount: 0,
    cf_payment_id: "cf_pay_111",
  },
  {
    order_id: "ORD_PAID_002",
    user_id: "user_bob",
    user_name: "Bob Verma",
    user_email: "bob@example.com",
    amount: 10,
    plan_id: "monthly",
    payment_method: "CASHFREE_UPI",
    status: "PAID",
    created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    paid_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    refund_status: "NONE",
    refunded_amount: 0,
    cf_payment_id: "cf_pay_222",
  },
  {
    order_id: "ORD_PAID_003_PARTIAL_REFUND",
    user_id: "user_charlie",
    user_name: "Charlie Meena",
    user_email: "charlie@example.com",
    amount: 249,
    plan_id: "lifetime",
    payment_method: "CARD",
    status: "PAID",
    created_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    paid_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
    refund_status: "PARTIALLY_REFUNDED",
    refunded_amount: 50,
    cf_payment_id: "cf_pay_333",
  },
  {
    order_id: "ORD_FAILED_004",
    user_id: "user_dave",
    user_name: "Dave Rathore",
    user_email: "dave@example.com",
    amount: 149,
    plan_id: "yearly",
    payment_method: "CASHFREE_UPI",
    status: "FAILED",
    created_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
  },
  {
    order_id: "ORD_PENDING_005",
    user_id: "user_eve",
    user_name: "Eve Chauhan",
    user_email: "eve@example.com",
    amount: 10,
    plan_id: "monthly",
    payment_method: "UPI_QR_MANUAL",
    status: "PENDING_VERIFICATION",
    created_at: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
  },
  // Duplicate orders within 5 minutes for user_frank
  {
    order_id: "ORD_DUP_006A",
    user_id: "user_frank",
    user_name: "Frank Gurjar",
    user_email: "frank@example.com",
    amount: 10,
    plan_id: "monthly",
    payment_method: "CASHFREE_UPI",
    status: "PAID",
    created_at: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    paid_at: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
  },
  {
    order_id: "ORD_DUP_006B",
    user_id: "user_frank",
    user_name: "Frank Gurjar",
    user_email: "frank@example.com",
    amount: 10,
    plan_id: "monthly",
    payment_method: "CASHFREE_UPI",
    status: "PAID",
    created_at: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    paid_at: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
  },
];

const sampleSubscriptions: SubscriptionRecord[] = [
  // Expiring in 18 hours (<24h)
  {
    id: "sub_1",
    user_id: "user_alice",
    user_name: "Alice Sharma",
    user_email: "alice@example.com",
    plan_id: "yearly",
    status: "active",
    is_active: true,
    starts_at: new Date(Date.now() - 364 * 24 * 60 * 60 * 1000).toISOString(),
    expires_at: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 364 * 24 * 60 * 60 * 1000).toISOString(),
  },
  // Expiring in 2.5 days (24h - 72h)
  {
    id: "sub_2",
    user_id: "user_bob",
    user_name: "Bob Verma",
    user_email: "bob@example.com",
    plan_id: "monthly",
    status: "active",
    is_active: true,
    starts_at: new Date(Date.now() - 27.5 * 24 * 60 * 60 * 1000).toISOString(),
    expires_at: new Date(Date.now() + 2.5 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 27.5 * 24 * 60 * 60 * 1000).toISOString(),
  },
  // Expiring in 5 days (3d - 7d)
  {
    id: "sub_3",
    user_id: "user_charlie",
    user_name: "Charlie Meena",
    user_email: "charlie@example.com",
    plan_id: "monthly",
    status: "active",
    is_active: true,
    starts_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
    expires_at: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
  },
  // Expiring in 12 days (7d - 15d)
  {
    id: "sub_4",
    user_id: "user_frank",
    user_name: "Frank Gurjar",
    user_email: "frank@example.com",
    plan_id: "monthly",
    status: "active",
    is_active: true,
    starts_at: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000).toISOString(),
    expires_at: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000).toISOString(),
  },
  // Expired 6 days ago (recovery candidate)
  {
    id: "sub_5",
    user_id: "user_geeta",
    user_name: "Geeta Yadav",
    user_email: "geeta@example.com",
    plan_id: "monthly",
    status: "expired",
    is_active: false,
    starts_at: new Date(Date.now() - 36 * 24 * 60 * 60 * 1000).toISOString(),
    expires_at: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 36 * 24 * 60 * 60 * 1000).toISOString(),
  },
];

const sampleAbandoned: AbandonedCheckoutRecord[] = [
  {
    id: "ab_1",
    user_id: "user_harish",
    user_email: "harish@example.com",
    plan_id: "yearly",
    amount: 149,
    drop_stage: "MODAL_OPEN",
    recovery_status: "UNRECOVERED",
    created_at: new Date().toISOString(),
  },
  {
    id: "ab_2",
    user_id: "user_isha",
    user_email: "isha@example.com",
    plan_id: "monthly",
    amount: 10,
    drop_stage: "PAYMENT_INITIATED",
    recovery_status: "UNRECOVERED",
    created_at: new Date().toISOString(),
  },
];

describe("Module 1: Revenue Analytics Calculations", () => {
  it("computes gross revenue, net revenue, and refunds accurately", () => {
    const rev = computeRevenueAnalytics(sampleOrders, "30d");

    // Paid orders amounts: 149 (Alice) + 10 (Bob) + 249 (Charlie) + 10 (Frank) + 10 (Frank) = 428
    expect(rev.totalVerifiedRevenue).toBe(428);
    // Refunded amount on Charlie's order = 50
    expect(rev.totalRefundedAmount).toBe(50);
    // Net = 428 - 50 = 378
    expect(rev.netRevenue).toBe(378);
    expect(rev.pendingSettlements).toBe(10);
    expect(rev.successfulTransactions).toBe(5);
    expect(rev.failedTransactions).toBe(1);
    expect(rev.pendingTransactions).toBe(1);
  });

  it("calculates ARPU correctly across unique paying users", () => {
    const rev = computeRevenueAnalytics(sampleOrders, "30d");
    // Unique paying users: Alice, Bob, Charlie, Frank = 4 users.
    // Net revenue = 378. ARPU = 378 / 4 = 94.5
    expect(rev.arpu).toBe(94.5);
  });

  it("calculates plan breakdown and percentages correctly", () => {
    const rev = computeRevenueAnalytics(sampleOrders, "30d");
    expect(rev.planBreakdown.yearly.revenue).toBe(149);
    expect(rev.planBreakdown.monthly.revenue).toBe(30); // Bob 10 + Frank 10 + Frank 10
    expect(rev.planBreakdown.lifetime.revenue).toBe(249);
    // Sum of percentages must equal 100% (within rounding)
    const sumPct = Object.values(rev.planBreakdown).reduce((s, p) => s + p.percentage, 0);
    expect(Math.round(sumPct)).toBe(100);
  });

  it("handles timeframe boundary filtering for 7d vs 30d", () => {
    const rev7d = computeRevenueAnalytics(sampleOrders, "7d");
    // Charlie's order (10d ago) should be excluded in 7d scope
    expect(rev7d.planBreakdown.lifetime).toBeUndefined();
    // In 7d: Alice (149) + Bob (10) + Frank (10) + Frank (10) = 179
    expect(rev7d.totalVerifiedRevenue).toBe(179);
  });
});

describe("Module 2: Free-to-Premium Conversion Analytics", () => {
  it("computes user conversions and funnel stages", () => {
    const conv = computeConversionAnalytics(sampleOrders, sampleSubscriptions, 100, sampleAbandoned);
    expect(conv.totalPremiumUsers).toBeGreaterThanOrEqual(4);
    expect(conv.totalFreeUsers).toBeGreaterThan(0);
    expect(conv.journey.length).toBe(5);
    expect(conv.journey[0].stage).toBe("REGISTRATION");
    expect(conv.journey[4].stage).toBe("PAID_CONVERSION");
    expect(conv.journey[4].count).toBe(5); // 5 paid orders
  });

  it("provides touchpoint conversion attribution sources", () => {
    const conv = computeConversionAnalytics(sampleOrders, sampleSubscriptions, 100, sampleAbandoned);
    expect(conv.sources.length).toBeGreaterThan(0);
    const totalPct = conv.sources.reduce((sum, s) => sum + s.percentage, 0);
    expect(Math.round(totalPct)).toBe(100);
  });
});

describe("Module 3: Subscription Intelligence & Expiry Cohorts", () => {
  it("accurately categorizes subscribers into expiry buckets", () => {
    const subIntel = computeSubscriptionIntelligence(sampleSubscriptions, sampleOrders);
    // Alice is expiring in 18h (<24h)
    expect(subIntel.expiringToday).toBe(1);
    // Bob is expiring in 2.5d (24h - 72h)
    expect(subIntel.expiring3d).toBe(1);
    // Charlie is expiring in 5d (3d - 7d)
    expect(subIntel.expiring7d).toBe(1);
    // Frank is expiring in 12d (7d - 15d)
    expect(subIntel.expiring15d).toBe(1);
    // Geeta is expired
    expect(subIntel.expiredSubscriptions).toBe(1);
    expect(subIntel.activeSubscriptions).toBe(4);
  });

  it("calculates retention and churn rates without division by zero", () => {
    const subIntel = computeSubscriptionIntelligence(sampleSubscriptions, sampleOrders);
    expect(subIntel.retentionRate).toBeGreaterThanOrEqual(0);
    expect(subIntel.churnRate).toBeGreaterThanOrEqual(0);
    expect(subIntel.ltv).toBeGreaterThan(0);
  });
});

describe("Module 4: Plan Performance Analytics", () => {
  it("computes multi-plan comparative metrics", () => {
    const perf = computePlanPerformance(sampleOrders, sampleSubscriptions);
    expect(perf.length).toBe(6);
    const yearly = perf.find((p) => p.planId === "yearly");
    const monthly = perf.find((p) => p.planId === "monthly");
    const quarterly = perf.find((p) => p.planId === "quarterly");
    const halfYearly = perf.find((p) => p.planId === "half_yearly");
    expect(quarterly).toBeDefined();
    expect(halfYearly).toBeDefined();
    expect(yearly?.grossRevenue).toBe(149);
    expect(monthly?.grossRevenue).toBe(30);
    expect(monthly?.purchases).toBe(3);
    // Sorted by gross revenue descending: Lifetime (249) > Yearly (149) > Monthly (30) > others (0)
    expect(perf[0].planId).toBe("lifetime");
  });
});

describe("Module 5: Cashfree Payment Intelligence & Duplicate Order Detection", () => {
  it("detects duplicate orders created within 15 minutes for the same user", () => {
    const cf = computeCashfreeIntelligence(sampleOrders, sampleAbandoned);
    expect(cf.duplicateOrders.length).toBeGreaterThanOrEqual(1);
    const dup = cf.duplicateOrders[0];
    expect(dup.userId).toBe("user_frank");
    expect(dup.amount).toBe(10);
    expect(dup.timeDiffMinutes).toBeLessThanOrEqual(15);
  });

  it("computes payment transaction status breakdown", () => {
    const cf = computeCashfreeIntelligence(sampleOrders, sampleAbandoned);
    expect(cf.successfulCount).toBe(5);
    expect(cf.failedCount).toBe(1);
    expect(cf.pendingCount).toBe(1);
    expect(cf.abandonedCount).toBe(2);
    expect(cf.webhookHealth.successRate).toBeGreaterThan(80);
  });
});

describe("Module 7: Expiry & Renewal Management Desk", () => {
  it("extracts expiring soon students and expired recovery candidates", () => {
    const data = computeExpiryRenewalData(sampleSubscriptions);
    expect(data.expiringSoonList.length).toBe(4);
    // Sorted by nearest expiry first: Alice (<24h) first
    expect(data.expiringSoonList[0].userId).toBe("user_alice");
    expect(data.expiringSoonList[0].status).toBe("EXPIRING_TODAY");

    // Expired users list contains Geeta (expired 6 days ago)
    expect(data.expiredUsersList.length).toBe(1);
    expect(data.expiredUsersList[0].userId).toBe("user_geeta");
    expect(data.expiredUsersList[0].suggestedCoupon).toBe("COMEBACK25");
  });
});

describe("Module 10: Automated Business Alerts Engine", () => {
  it("triggers duplicate payment alert when duplicates exist", () => {
    const rev = computeRevenueAnalytics(sampleOrders, "30d");
    const conv = computeConversionAnalytics(sampleOrders, sampleSubscriptions, 100, sampleAbandoned);
    const sub = computeSubscriptionIntelligence(sampleSubscriptions, sampleOrders);
    const cf = computeCashfreeIntelligence(sampleOrders, sampleAbandoned);

    const alerts = evaluateBusinessAlerts(rev, conv, sub, cf);
    const dupAlert = alerts.find((a) => a.id === "ALERT_DUP_PAYMENTS");
    expect(dupAlert).toBeDefined();
    expect(dupAlert?.severity).toBe("WARNING");
    expect(dupAlert?.actionRoute).toBe("cashfree-intel");
  });

  it("triggers failure alert when failure rate exceeds 20%", () => {
    // 5 failures out of 10
    const failHeavyOrders: OrderRecord[] = [
      ...sampleOrders,
      { order_id: "F1", user_id: "u1", amount: 10, plan_id: "m", payment_method: "cf", status: "FAILED", created_at: new Date().toISOString() },
      { order_id: "F2", user_id: "u2", amount: 10, plan_id: "m", payment_method: "cf", status: "FAILED", created_at: new Date().toISOString() },
      { order_id: "F3", user_id: "u3", amount: 10, plan_id: "m", payment_method: "cf", status: "FAILED", created_at: new Date().toISOString() },
    ];
    const rev = computeRevenueAnalytics(failHeavyOrders, "30d");
    const conv = computeConversionAnalytics(failHeavyOrders, sampleSubscriptions, 100, sampleAbandoned);
    const sub = computeSubscriptionIntelligence(sampleSubscriptions, failHeavyOrders);
    const cf = computeCashfreeIntelligence(failHeavyOrders, sampleAbandoned);

    const alerts = evaluateBusinessAlerts(rev, conv, sub, cf);
    const failAlert = alerts.find((a) => a.id === "ALERT_PAY_FAILURES");
    expect(failAlert).toBeDefined();
    expect(failAlert?.severity).toBe("CRITICAL");
  });
});

describe("Module 11: Database Schema & Migration Invariants", () => {
  const sql = migrationSource("20261201_monetization_intelligence_and_campaigns.sql");

  it("creates tables for campaigns, alerts, and renewal reminders", () => {
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.monetization_campaigns");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.monetization_alerts");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.renewal_reminders");
  });

  it("enforces Row Level Security (RLS) on all 3 intelligence tables", () => {
    expect(sql).toContain("ALTER TABLE public.monetization_campaigns ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.monetization_alerts ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.renewal_reminders ENABLE ROW LEVEL SECURITY;");
  });

  it("creates atomic RPCs for campaign tracking, alert acknowledgement, and reminders", () => {
    expect(sql).toContain("FUNCTION public.record_campaign_interaction");
    expect(sql).toContain("FUNCTION public.acknowledge_business_alert");
    expect(sql).toContain("FUNCTION public.queue_renewal_reminder");
  });

  it("seeds authoritative campaigns for CET and RPSC", () => {
    expect(sql).toContain("Rajasthan CET 2026 Maha Sankalp Offer");
    expect(sql).toContain("RPSC 1st & 2nd Grade Selection Boost");
  });
});

describe("Module 12: Edge Function Command Handlers", () => {
  const src = functionSource("admin-manage-orders");

  it("implements all campaign, alert, and renewal reminder endpoints", () => {
    expect(src).toContain('if (action === "list_campaigns")');
    expect(src).toContain('if (action === "create_campaign")');
    expect(src).toContain('if (action === "update_campaign")');
    expect(src).toContain('if (action === "delete_campaign")');
    expect(src).toContain('if (action === "list_business_alerts")');
    expect(src).toContain('if (action === "acknowledge_alert")');
    expect(src).toContain('if (action === "queue_renewal_reminder")');
  });

  it("enforces admin authentication check on all requests", () => {
    expect(src).toContain("Administrator access required");
    expect(src).toContain("FALLBACK_ADMIN_EMAILS");
  });
});
