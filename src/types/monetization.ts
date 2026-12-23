/**
 * DISHA PYQ — Comprehensive Monetization Management Types
 * Production financial, subscription, and payment gateway models.
 */

export interface MonetizationAnalytics {
  totalOrders: number;
  paidOrders: number;
  pendingOrders: number;
  failedOrders: number;
  refundedOrders: number;
  activeSubscriptions: number;
  abandonedCheckouts: number;
  grossRevenue: number;
  netRevenue: number;
  totalRefundedAmount: number;
  revenueToday: number;
  revenue7d: number;
  revenue30d: number;
  mrr: number;
  arr: number;
  aov: number;
  conversionRate: number;
  planBreakdown: Record<string, { count: number; revenue: number }>;
  methodBreakdown: Record<string, { count: number; revenue: number }>;
  dailyTrend: Array<{ date: string; gross: number; orders: number }>;
}

export interface SubscriptionRecord {
  id: string;
  user_id: string;
  user_email?: string | null;
  user_name?: string | null;
  user_phone?: string | null;
  plan_id: string;
  order_id?: string | null;
  status: "active" | "expired" | "cancelled" | "refunded" | string;
  starts_at: string;
  expires_at?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface OrderRecord {
  order_id: string;
  user_id: string;
  user_email?: string | null;
  user_name?: string | null;
  amount: number;
  plan_id: string;
  payment_method: string;
  status: "PENDING" | "PENDING_VERIFICATION" | "PAID" | "REJECTED" | "FAILED" | "USER_DROPPED" | "REFUNDED" | string;
  utr_number?: string | null;
  admin_notes?: string | null;
  cf_payment_id?: string | null;
  created_at: string;
  paid_at?: string | null;
  coupon_code?: string | null;
  discount_amount?: number;
  refund_status?: "NONE" | "PARTIALLY_REFUNDED" | "REFUNDED" | string;
  refunded_amount?: number;
  invoice_number?: string | null;
}

export interface RefundRecord {
  id: string;
  refund_id: string;
  order_id: string;
  user_id: string;
  user_email?: string | null;
  user_name?: string | null;
  amount: number;
  currency: string;
  reason: string;
  status: "PENDING" | "SUCCESS" | "FAILED" | "CANCELLED";
  cf_refund_id?: string | null;
  cf_order_id?: string | null;
  created_by: string;
  processed_at?: string | null;
  created_at: string;
}

export interface CouponRecord {
  id: string;
  code: string;
  description?: string;
  discount_type: "PERCENTAGE" | "FLAT";
  discount_value: number;
  min_order_amount: number;
  max_discount_amount?: number | null;
  valid_from: string;
  valid_until?: string | null;
  usage_limit?: number | null;
  times_used: number;
  user_limit: number;
  applicable_plans: string[];
  is_active: boolean;
  created_by?: string;
  created_at: string;
  updated_at?: string;
}

export interface CouponValidationResult {
  valid: boolean;
  error?: string;
  coupon_id?: string;
  code?: string;
  discount_type?: "PERCENTAGE" | "FLAT";
  discount_value?: number;
  discount_amount?: number;
  original_amount?: number;
  final_amount?: number;
}

export interface ReferralRecord {
  id: string;
  referrer_id: string;
  referrer_email?: string;
  referrer_name?: string;
  referee_id?: string | null;
  referee_email?: string;
  referee_name?: string;
  referral_code: string;
  order_id?: string | null;
  status: "PENDING" | "CONVERTED" | "REWARDED" | "EXPIRED";
  reward_type: "VIP_DAYS" | "DISCOUNT_PERCENT" | "WALLET_CASH";
  reward_value: number;
  reward_status: "PENDING" | "GRANTED" | "REJECTED";
  notes?: string;
  created_at: string;
  converted_at?: string | null;
}

export interface AbandonedCheckoutRecord {
  id: string;
  user_id: string;
  user_email?: string | null;
  user_name?: string | null;
  user_phone?: string | null;
  plan_id: string;
  amount: number;
  order_id?: string | null;
  drop_stage: "PLAN_SELECTED" | "MODAL_OPEN" | "PAYMENT_INITIATED" | "GATEWAY_REDIRECTED" | "DISMISSED";
  recovery_status: "UNRECOVERED" | "NOTIFICATION_SENT" | "CONVERTED" | "EXPIRED";
  recovered_order_id?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export interface InvoiceRecord {
  invoice_number: string;
  order_id: string;
  user_id: string;
  student_name: string;
  student_email: string;
  plan_id: string;
  amount: number;
  discount: number;
  net_amount: number;
  currency: string;
  payment_method: string;
  cf_payment_id?: string | null;
  date: string;
}

export interface PaymentAuditRecord {
  id: string;
  event_type: string;
  order_id?: string | null;
  user_id?: string | null;
  previous_status?: string | null;
  new_status?: string | null;
  source: string;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export interface BatchReconcileSummary {
  scanned: number;
  activated: number;
  pending: number;
  failed: number;
  errors: number;
}
