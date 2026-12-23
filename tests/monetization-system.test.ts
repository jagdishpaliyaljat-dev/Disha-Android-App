/**
 * Comprehensive Monetization Management System Test Suite
 *
 * Validates:
 * 1. Migration schema & RLS security contracts (20261201_complete_monetization_management.sql)
 * 2. Edge Function contracts (admin-manage-orders, create-cashfree-order, cashfree-webhook)
 * 3. Financial ledger & GST report export service
 * 4. Invoice HTML generation with GST breakdown
 * 5. Coupon validation rules & fallback computations
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generateFinancialLedgerCsv, generateGstReportCsv } from "../src/services/payment/reportExportService";
import { generateTaxInvoiceHtml } from "../src/services/payment/invoiceService";
import { validateCouponCode } from "../src/services/payment/couponService";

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

describe("Phase 1: Database Migration Security & Schema Contract", () => {
  const sql = migrationSource("20261201_complete_monetization_management.sql");

  it("alters public.orders with monetization, coupon and refund tracking fields", () => {
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS coupon_code TEXT");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) DEFAULT 0");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS refund_status TEXT DEFAULT 'NONE'");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(10, 2) DEFAULT 0");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS invoice_number TEXT");
  });

  it("creates all required monetization tables", () => {
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.payment_refunds");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.coupons");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.coupon_usages");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.referrals");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.abandoned_checkouts");
  });

  it("enforces Row Level Security (RLS) on all monetization tables", () => {
    expect(sql).toContain("ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.coupon_usages ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.abandoned_checkouts ENABLE ROW LEVEL SECURITY;");
  });

  it("restricts critical RPC functions from public execution", () => {
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.extend_user_subscription(uuid, integer, text, text) FROM PUBLIC, anon;");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.cancel_user_subscription(uuid, text, text) FROM PUBLIC, anon;");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.initiate_order_refund(text, numeric, text, text, text) FROM PUBLIC, anon;");
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.validate_and_apply_coupon(text, text, numeric, uuid) TO authenticated, service_role;");
  });

  it("includes performance indexes on high-frequency lookup columns", () => {
    expect(sql).toContain("idx_orders_coupon_code");
    expect(sql).toContain("idx_orders_refund_status");
    expect(sql).toContain("idx_orders_invoice_number");
    expect(sql).toContain("idx_coupons_code");
    expect(sql).toContain("idx_payment_refunds_order");
    expect(sql).toContain("idx_abandoned_user_created");
  });
});

describe("Phase 2: Edge Function Invariants & Security Contract", () => {
  it("admin-manage-orders enforces admin authentication on all actions", () => {
    const src = functionSource("admin-manage-orders");
    expect(src).toContain("Administrator access required");
    expect(src).toContain("FALLBACK_ADMIN_EMAILS");
    expect(src).toContain("auth.getUser(token)");
  });

  it("admin-manage-orders implements all required monetization command handlers", () => {
    const src = functionSource("admin-manage-orders");
    const requiredActions = [
      "monetization_analytics",
      "list_subscriptions",
      "extend_subscription",
      "cancel_subscription",
      "list_refunds",
      "initiate_refund",
      "sync_refund_status",
      "batch_reconcile",
      "list_coupons",
      "create_coupon",
      "update_coupon",
      "delete_coupon",
      "list_referrals",
      "update_referral_reward",
      "list_abandoned_checkouts",
      "send_recovery_alert",
      "list_invoices",
      "list_webhook_events",
      "list_audit_logs",
      "reconcile_order",
      "test_gateway",
    ];

    for (const action of requiredActions) {
      expect(src).toContain(`"${action}"`);
    }
  });

  it("create-cashfree-order validates coupon codes server-side before order creation", () => {
    const src = functionSource("create-cashfree-order");
    expect(src).toContain("validate_and_apply_coupon");
    expect(src).toContain("coupon_code");
    expect(src).toContain("discount_amount");
    expect(src).toContain("final_amount");
  });

  it("cashfree-webhook handles refund status webhooks and logs audit records", () => {
    const src = functionSource("cashfree-webhook");
    expect(src).toContain('eventType.includes("REFUND")');
    expect(src).toContain("payment_refunds");
    expect(src).toContain("payment_audit_logs");
  });
});

describe("Phase 3: Financial Ledger & Tax Report Generation", () => {
  const sampleOrders: any[] = [
    {
      order_id: "ord_101",
      user_id: "usr_1",
      user_email: "student1@example.com",
      user_name: "Rahul Sharma",
      plan_id: "yearly",
      amount: 149,
      discount_amount: 30,
      status: "PAID",
      payment_gateway: "cashfree",
      cf_order_id: "CF_101",
      coupon_code: "DISHA20",
      refund_status: "NONE",
      refunded_amount: 0,
      invoice_number: "DISHA-2026-0001",
      created_at: "2026-11-20T10:00:00Z",
      paid_at: "2026-11-20T10:05:00Z",
    },
    {
      order_id: "ord_102",
      user_id: "usr_2",
      user_email: "student2@example.com",
      user_name: "Pooja Verma",
      plan_id: "monthly",
      amount: 10,
      discount_amount: 0,
      status: "REFUNDED",
      payment_gateway: "cashfree",
      cf_order_id: "CF_102",
      coupon_code: undefined,
      refund_status: "COMPLETED",
      refunded_amount: 10,
      invoice_number: "DISHA-2026-0002",
      created_at: "2026-11-21T11:00:00Z",
      paid_at: "2026-11-21T11:02:00Z",
    },
  ];

  it("generates valid CSV format with proper headers and row escaping for financial ledger", () => {
    const csv = generateFinancialLedgerCsv(sampleOrders);
    expect(csv).toContain("Order ID,Invoice Number,User ID,Customer Name,Customer Email,Plan,Amount (INR),Coupon Code,Discount (INR),Net Paid (INR)");
    expect(csv).toContain('"ord_101"');
    expect(csv).toContain('"student1@example.com"');
    expect(csv).toContain('"Rahul Sharma"');
    expect(csv).toContain('"179.00"');
    expect(csv).toContain('"30.00"');
    expect(csv).toContain('"149.00"');
  });

  it("generates tax / GST compliance report with 18% tax breakdown", () => {
    const csv = generateGstReportCsv(sampleOrders);
    expect(csv).toContain("Period,Invoice Number,Order ID,Customer Name,Customer Email,Gross Value (INR),Taxable Value (INR),CGST 9% (INR),SGST 9% (INR),Total GST 18% (INR),SAC Code");
    expect(csv).toContain('"998439"'); // SAC Code for online education / learning portal
    expect(csv).toContain('"DISHA-2026-0001"');
  });
});

describe("Phase 4: Invoice Generation Service", () => {
  it("renders compliant HTML tax invoice with legal disclaimers and breakdown", () => {
    const html = generateTaxInvoiceHtml({
      invoiceNumber: "INV-2026-0099",
      invoiceDate: "2026-12-01",
      customerName: "Vikas Meena",
      customerEmail: "vikas@example.com",
      planName: "12 Months Unlimited VIP Pass",
      planDurationDays: 365,
      grossAmount: 149,
      discountAmount: 20,
      taxableAmount: 109.32,
      cgstAmount: 9.84,
      sgstAmount: 9.84,
      totalTax: 19.68,
      finalAmount: 129,
      paymentMethod: "UPI / Cashfree",
      gatewayOrderId: "CF_ORDER_9988",
      paidAt: "2026-12-01T12:00:00Z",
    });

    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("INV-2026-0099");
    expect(html).toContain("Vikas Meena");
    expect(html).toContain("vikas@example.com");
    expect(html).toContain("12 Months Unlimited VIP Pass");
    expect(html).toContain("998439");
    expect(html).toContain("CGST (9%)");
    expect(html).toContain("SGST (9%)");
    expect(html).toContain("window.print()");
  });
});

describe("Phase 5: Coupon Validation Logic & Fallback Computation", () => {
  it("validates offline fallback coupon DISHA20 accurately", async () => {
    const res = await validateCouponCode("DISHA20", "yearly", 149);
    expect(res.valid).toBe(true);
    expect(res.discount_type).toBe("PERCENTAGE");
    expect(res.discount_value).toBe(20);
    expect(res.discount_amount).toBe(30);
    expect(res.final_amount).toBe(119);
  });

  it("normalizes uppercase and rejects empty codes", async () => {
    const emptyRes = await validateCouponCode("", "yearly", 149);
    expect(emptyRes.valid).toBe(false);
    expect(emptyRes.error).toContain("कृपया कूपन कोड दर्ज करें");

    const lowercaseRes = await validateCouponCode("disha20", "yearly", 149);
    expect(lowercaseRes.valid).toBe(true);
    expect(lowercaseRes.code).toBe("DISHA20");
  });
});
