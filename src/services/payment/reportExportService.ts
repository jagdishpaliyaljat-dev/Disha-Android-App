/**
 * DISHA PYQ — Financial Report Exporter
 * Generates verified CSV reports for accounting, auditing, and tax filings.
 */

import { OrderRecord } from "../../types/monetization";

function downloadCsv(content: string, filename: string): void {
  if (typeof window === "undefined" || !window.document) return;
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function safeIsoDate(val: unknown): string {
  if (!val) return "";
  const ms = Date.parse(String(val));
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString();
}

function formatIstMonthYear(val: unknown): string {
  const ms = val ? Date.parse(String(val)) : Date.now();
  const d = Number.isFinite(ms) ? new Date(ms) : new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
    }).formatToParts(d);
    const y = parts.find((p) => p.type === "year")?.value || String(d.getUTCFullYear());
    const m = parts.find((p) => p.type === "month")?.value || String(d.getUTCMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  } catch {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }
}

function escapeCsv(val: any): string {
  if (val === null || val === undefined) return '""';
  let raw = String(val);
  // Neutralize spreadsheet formula injection (CWE-1236)
  if (/^[=+\-@\t\r]/.test(raw)) {
    raw = "'" + raw;
  }
  const str = raw.replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Builds CSV string for complete financial ledger
 */
export function buildFinancialLedgerCsv(orders: any[]): string {
  const headers = [
    "Order ID",
    "Invoice Number",
    "User ID",
    "Customer Name",
    "Customer Email",
    "Plan",
    "Amount (INR)",
    "Coupon Code",
    "Discount (INR)",
    "Net Paid (INR)",
    "Payment Gateway",
    "Status",
    "Gateway Order ID",
    "UTR Number",
    "Refund Status",
    "Refunded Amount (INR)",
    "Created At",
    "Paid At",
  ];

  const rows = orders.map((o) => {
    // orders.amount stores post-discount final_amount (create-cashfree-order/index.ts)
    const net = Math.max(0, Number(o.amount) || 0);
    const discount = Math.max(0, Number(o.discount_amount || o.discount) || 0);
    const gross = net + discount;
    const refundAmt = Number(o.refunded_amount) || 0;
    const orderId = o.order_id || o.id || "";
    const email = o.user_email || o.student_email || "";
    const name = o.user_name || o.student_name || "";
    const gateway = o.payment_gateway || o.payment_method || "cashfree";
    const gwOrderId = o.cf_order_id || o.cf_payment_id || "";

    return [
      escapeCsv(orderId),
      escapeCsv(o.invoice_number || ""),
      escapeCsv(o.user_id || ""),
      escapeCsv(name),
      escapeCsv(email),
      escapeCsv(o.plan_id || ""),
      escapeCsv(gross.toFixed(2)),
      escapeCsv(o.coupon_code || ""),
      escapeCsv(discount.toFixed(2)),
      escapeCsv(net.toFixed(2)),
      escapeCsv(gateway),
      escapeCsv(o.status || "PENDING"),
      escapeCsv(gwOrderId),
      escapeCsv(o.utr_number || ""),
      escapeCsv(o.refund_status || "NONE"),
      escapeCsv(refundAmt.toFixed(2)),
      escapeCsv(safeIsoDate(o.created_at)),
      escapeCsv(safeIsoDate(o.paid_at)),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

export const generateFinancialLedgerCsv = buildFinancialLedgerCsv;

/**
 * 1. Export Complete Financial Ledger (Browser Download)
 */
export function exportFinancialLedgerCsv(orders: OrderRecord[]): void {
  const csv = buildFinancialLedgerCsv(orders);
  const dateStr = new Date().toISOString().split("T")[0];
  downloadCsv(csv, `Disha_PYQ_Financial_Ledger_${dateStr}.csv`);
}

/**
 * Builds CSV string for Tax / GST Reconciliation Report
 */
export function buildGstReportCsv(orders: any[]): string {
  const paid = orders.filter((o) => o.status === "PAID" || o.status === "REFUNDED");
  const headers = [
    "Period",
    "Invoice Number",
    "Order ID",
    "Customer Name",
    "Customer Email",
    "Gross Value (INR)",
    "Taxable Value (INR)",
    "CGST 9% (INR)",
    "SGST 9% (INR)",
    "Total GST 18% (INR)",
    "SAC Code",
    "Refund Adjusted (INR)",
    "Net Taxable (INR)",
  ];

  const rows = paid.map((o) => {
    // orders.amount stores post-discount final_amount (create-cashfree-order/index.ts)
    const netPaid = Math.max(0, Number(o.amount) || 0);
    const discount = Math.max(0, Number(o.discount_amount || o.discount) || 0);
    const gross = netPaid + discount;
    const refund = Number(o.refunded_amount) || 0;
    const netTaxable = Math.max(0, netPaid - refund);

    // 18% inclusive GST calculation: Taxable = Net / 1.18
    const taxable = netTaxable / 1.18;
    const gstTotal = Number((netTaxable - taxable).toFixed(2));
    const cgst = Number((gstTotal / 2).toFixed(2));
    const sgst = Number((gstTotal - cgst).toFixed(2));

    const monthYear = formatIstMonthYear(o.paid_at || o.created_at);
    const orderId = o.order_id || o.id || "";
    const name = o.user_name || o.student_name || "";
    const email = o.user_email || o.student_email || "";

    return [
      escapeCsv(monthYear),
      escapeCsv(o.invoice_number || ""),
      escapeCsv(orderId),
      escapeCsv(name),
      escapeCsv(email),
      escapeCsv(gross.toFixed(2)),
      escapeCsv(taxable.toFixed(2)),
      escapeCsv(cgst.toFixed(2)),
      escapeCsv(sgst.toFixed(2)),
      escapeCsv(gstTotal.toFixed(2)),
      escapeCsv("998439"), // SAC code for online educational portals
      escapeCsv(refund.toFixed(2)),
      escapeCsv(netTaxable.toFixed(2)),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

export const generateGstReportCsv = buildGstReportCsv;

/**
 * 2. Export Tax / GST Reconciliation Report (Browser Download)
 */
export function exportTaxSummaryCsv(orders: OrderRecord[]): void {
  const csv = buildGstReportCsv(orders);
  const dateStr = new Date().toISOString().split("T")[0];
  downloadCsv(csv, `Disha_PYQ_Tax_GST_Report_${dateStr}.csv`);
}
