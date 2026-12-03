/**
 * DISHA PYQ — Monetization Service
 * Authoritative client API for the Monetization Management Module.
 */

import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import {
  MonetizationAnalytics,
  SubscriptionRecord,
  OrderRecord,
  RefundRecord,
  CouponRecord,
  CouponValidationResult,
  ReferralRecord,
  AbandonedCheckoutRecord,
  InvoiceRecord,
  PaymentAuditRecord,
  BatchReconcileSummary,
} from "../../types/monetization";
import { AdminPremiumPlan } from "./premiumConfigService";

async function invokeAdmin(action: string, extra: Record<string, unknown> = {}): Promise<{
  success: boolean;
  error?: string;
  data?: any;
}> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Database not configured." };
  }
  try {
    const invokePromise = supabase.functions.invoke("admin-manage-orders", {
      body: { action, ...extra },
    });
    const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) =>
      setTimeout(() => resolve({ data: null, error: { message: "Admin request timed out (12s)" } }), 12000)
    );
    const { data, error } = await Promise.race([invokePromise, timeoutPromise]);
    if (error) return { success: false, error: error.message || "Request failed" };
    if (data?.error) return { success: false, error: String(data.error) };
    return { success: true, data };
  } catch (err: any) {
    return { success: false, error: err?.message || "Network exception during admin request" };
  }
}

/** 1. Fetch Real-time Verified Financial Analytics */
export async function fetchMonetizationAnalytics(): Promise<MonetizationAnalytics | null> {
  const res = await invokeAdmin("monetization_analytics");
  return res.success ? (res.data?.analytics as MonetizationAnalytics) : null;
}

/** 2. Fetch Orders with Filtering & Search */
export async function fetchMonetizationOrders(
  status: "all" | "pending" | "paid" | "failed" | "refunded" = "all",
  search: string = "",
  limit: number = 100
): Promise<OrderRecord[]> {
  const res = await invokeAdmin("list", { status, search, limit });
  return res.success ? ((res.data?.orders as OrderRecord[]) || []) : [];
}

/** 3. Fetch Subscriptions with Status Filtering & Search */
export async function fetchSubscriptions(
  status: "all" | "active" | "expired" | "cancelled" = "all",
  search: string = "",
  limit: number = 100
): Promise<SubscriptionRecord[]> {
  const res = await invokeAdmin("list_subscriptions", { status, search, limit });
  return res.success ? ((res.data?.subscriptions as SubscriptionRecord[]) || []) : [];
}

/** Extend Subscription Days */
export async function extendSubscription(
  userId: string,
  days: number,
  reason: string
): Promise<{ success: boolean; error?: string; new_expiry?: string }> {
  const res = await invokeAdmin("extend_subscription", { userId, days, reason });
  return { success: res.success, error: res.error, new_expiry: res.data?.new_expiry };
}

/** Cancel Subscription */
export async function cancelSubscription(
  userId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  const res = await invokeAdmin("cancel_subscription", { userId, reason });
  return { success: res.success, error: res.error };
}

/** 4. Refund Management */
export async function fetchRefunds(): Promise<RefundRecord[]> {
  const res = await invokeAdmin("list_refunds");
  return res.success ? ((res.data?.refunds as RefundRecord[]) || []) : [];
}

export async function initiateRefund(
  orderId: string,
  amount: number,
  reason: string
): Promise<{ success: boolean; error?: string; refund_id?: string; cf_refund_id?: string }> {
  const res = await invokeAdmin("initiate_refund", { orderId, amount, reason });
  return {
    success: res.success,
    error: res.error,
    refund_id: res.data?.refund_id,
    cf_refund_id: res.data?.cf_refund_id,
  };
}

export async function syncRefundStatus(
  orderId: string,
  refundId: string
): Promise<{ success: boolean; error?: string; status?: string }> {
  const res = await invokeAdmin("sync_refund_status", { orderId, refundId });
  return { success: res.success, error: res.error, status: res.data?.status };
}

/** 5. Batch Reconciliation */
export async function runBatchReconciliation(): Promise<{
  success: boolean;
  error?: string;
  summary?: BatchReconcileSummary;
}> {
  const res = await invokeAdmin("batch_reconcile");
  return { success: res.success, error: res.error, summary: res.data?.summary };
}

/** 6. Coupon Management */
export async function fetchCoupons(): Promise<CouponRecord[]> {
  const res = await invokeAdmin("list_coupons");
  return res.success ? ((res.data?.coupons as CouponRecord[]) || []) : [];
}

export async function createCoupon(
  coupon: Partial<CouponRecord>
): Promise<{ success: boolean; error?: string; coupon?: CouponRecord }> {
  const res = await invokeAdmin("create_coupon", { coupon });
  return { success: res.success, error: res.error, coupon: res.data?.coupon };
}

export async function updateCoupon(
  id: string,
  updates: Partial<CouponRecord>
): Promise<{ success: boolean; error?: string; coupon?: CouponRecord }> {
  const res = await invokeAdmin("update_coupon", { id, updates });
  return { success: res.success, error: res.error, coupon: res.data?.coupon };
}

export async function deleteCoupon(id: string): Promise<{ success: boolean; error?: string }> {
  const res = await invokeAdmin("delete_coupon", { id });
  return { success: res.success, error: res.error };
}

/** 7. Referrals & Affiliates */
export async function fetchReferrals(): Promise<ReferralRecord[]> {
  const res = await invokeAdmin("list_referrals");
  return res.success ? ((res.data?.referrals as ReferralRecord[]) || []) : [];
}

export async function updateReferralReward(
  referralId: string,
  status: "GRANTED" | "REJECTED"
): Promise<{ success: boolean; error?: string }> {
  const res = await invokeAdmin("update_referral_reward", { referralId, status });
  return { success: res.success, error: res.error };
}

/** 8. Abandoned Checkouts */
export async function fetchAbandonedCheckouts(): Promise<AbandonedCheckoutRecord[]> {
  const res = await invokeAdmin("list_abandoned_checkouts");
  return res.success ? ((res.data?.checkouts as AbandonedCheckoutRecord[]) || []) : [];
}

export async function sendRecoveryAlert(checkoutId: string): Promise<{ success: boolean; error?: string }> {
  const res = await invokeAdmin("send_recovery_alert", { checkoutId });
  return { success: res.success, error: res.error };
}

/** 9. Invoices */
export async function fetchInvoices(): Promise<InvoiceRecord[]> {
  const res = await invokeAdmin("list_invoices");
  return res.success ? ((res.data?.invoices as InvoiceRecord[]) || []) : [];
}

/** 10. Audit Logs */
export async function fetchPaymentAuditLogs(
  filters: { eventType?: string; orderId?: string; userId?: string; source?: string } = {},
  limit: number = 50
): Promise<PaymentAuditRecord[]> {
  const res = await invokeAdmin("list_audit_logs", { limit, ...filters });
  return res.success ? ((res.data?.logs as PaymentAuditRecord[]) || []) : [];
}
