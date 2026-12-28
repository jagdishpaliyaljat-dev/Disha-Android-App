/**
 * DISHA PYQ — Invoice Generation Service
 * Produces clean, professional, printable HTML tax/billing receipts.
 */

import { InvoiceRecord } from "../../types/monetization";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface TaxInvoiceDetails {
  invoiceNumber: string;
  invoiceDate: string;
  customerName: string;
  customerEmail: string;
  planName: string;
  planDurationDays?: number;
  grossAmount: number;
  discountAmount?: number;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  totalTax?: number;
  finalAmount: number;
  paymentMethod: string;
  gatewayOrderId?: string;
  paidAt?: string;
  userId?: string;
}

export function generateTaxInvoiceHtml(details: TaxInvoiceDetails): string {
  const gross = details.grossAmount || 0;
  const discount = details.discountAmount || 0;
  const finalAmt = details.finalAmount ?? Math.max(0, gross - discount);

  // 18% inclusive GST standard breakdown if not pre-calculated
  const taxable = details.taxableAmount ?? (finalAmt > 0 ? Number((finalAmt / 1.18).toFixed(2)) : 0);
  const totalTax = details.totalTax ?? Number((finalAmt - taxable).toFixed(2));
  const cgst = details.cgstAmount ?? Number((totalTax / 2).toFixed(2));
  const sgst = details.sgstAmount ?? Number((totalTax / 2).toFixed(2));

  const safeInvoiceNumber = escapeHtml(details.invoiceNumber);
  const safeInvoiceDate = escapeHtml(details.invoiceDate);
  const safeCustomerName = escapeHtml(details.customerName);
  const safeCustomerEmail = escapeHtml(details.customerEmail);
  const safePlanName = escapeHtml(details.planName);
  const safePaymentMethod = escapeHtml(details.paymentMethod);
  const safeGatewayOrderId = details.gatewayOrderId ? escapeHtml(details.gatewayOrderId) : "";
  const safePaidAt = details.paidAt ? escapeHtml(details.paidAt) : "";
  const safeUserId = details.userId ? escapeHtml(details.userId) : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Invoice #${safeInvoiceNumber} - Disha PYQ</title>
  <style>
    body { font-family: 'IBM Plex Sans', 'IBM Plex Sans Devanagari', system-ui, -apple-system, sans-serif; background: #f4f2fa; color: #110d24; padding: 30px; margin: 0; }
    .invoice-card { max-width: 680px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #ddd6ee; box-shadow: 0 4px 16px rgba(76, 29, 149, 0.08); padding: 40px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #6D28D9; padding-bottom: 24px; margin-bottom: 30px; }
    .brand-title { font-size: 24px; font-weight: 700; color: #6D28D9; margin: 0; }
    .brand-subtitle { font-size: 14px; color: #5b547a; margin-top: 4px; }
    .invoice-tag { text-align: right; }
    .invoice-tag h2 { margin: 0; font-size: 20px; color: #110d24; }
    .invoice-tag p { margin: 4px 0 0; font-size: 14px; color: #5b547a; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; font-size: 14px; }
    .section-title { font-weight: 700; color: #3d365c; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
    th { text-align: left; padding: 12px 14px; background: #ede9f7; color: #3d365c; font-size: 12px; font-weight: 600; }
    td { padding: 14px; border-bottom: 1px solid #ede9f7; font-size: 14px; }
    .amount-col { text-align: right; }
    .totals { margin-left: auto; width: 280px; font-size: 14px; }
    .total-row { display: flex; justify-content: space-between; padding: 6px 0; color: #5b547a; }
    .total-row.grand { font-size: 18px; font-weight: 700; color: #110d24; border-top: 2px solid #ddd6ee; margin-top: 8px; padding-top: 10px; }
    .badge-paid { display: inline-block; background: rgba(5, 150, 105, 0.12); color: #047857; font-weight: 700; font-size: 12px; padding: 4px 10px; border-radius: 9999px; }
    .footer { text-align: center; margin-top: 40px; padding-top: 20px; border-top: 1px solid #ddd6ee; font-size: 12px; color: #5b547a; }
    @media print {
      body { background: #fff; padding: 0; }
      .invoice-card { border: none; box-shadow: none; padding: 0; max-width: 100%; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div class="header">
      <div>
        <h1 class="brand-title">DISHA PYQ</h1>
        <div class="brand-subtitle">Rajasthan & National Exam Prep Platform</div>
        <div style="font-size: 12px; color: #5b547a; margin-top: 6px;">Support: support@disha-pyq.app | Web: dishapyq.online</div>
        <div style="font-size: 12px; color: #5b547a;">SAC Code: 998439 (Online Education & Testing Service)</div>
      </div>
      <div class="invoice-tag">
        <h2>TAX INVOICE</h2>
        <p><strong>#${safeInvoiceNumber}</strong></p>
        <p>${safeInvoiceDate}</p>
        <div style="margin-top: 8px;"><span class="badge-paid">PAID IN FULL</span></div>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="section-title">Billed To</div>
        <div style="font-weight: 600; font-size: 16px; color: #110d24;">${safeCustomerName}</div>
        <div style="color: #5b547a;">${safeCustomerEmail}</div>
        ${safeUserId ? `<div style="font-size: 12px; color: #5b547a; margin-top: 4px;">User ID: ${safeUserId}</div>` : ""}
      </div>
      <div>
        <div class="section-title">Payment Details</div>
        <div><strong>Method:</strong> ${safePaymentMethod}</div>
        ${safeGatewayOrderId ? `<div><strong>Gateway Txn ID:</strong> ${safeGatewayOrderId}</div>` : ""}
        ${safePaidAt ? `<div><strong>Paid At:</strong> ${safePaidAt}</div>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th style="width: 80px; text-align: center;">Qty</th>
          <th class="amount-col" style="width: 120px;">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${safePlanName}</strong>
            <div style="font-size: 12px; color: #5b547a; margin-top: 2px;">
              Full unlock of 20,000+ PYQs, AI Doubt Resolution, Mock Tests & State Merit Rankings. (SAC 998439)
            </div>
          </td>
          <td style="text-align: center;">1</td>
          <td class="amount-col">₹${gross.toFixed(2)}</td>
        </tr>
      </tbody>
    </table>

    <div class="totals">
      <div class="total-row">
        <span>Gross Amount</span>
        <span>₹${gross.toFixed(2)}</span>
      </div>
      ${discount > 0 ? `
      <div class="total-row" style="color: #047857;">
        <span>Discount Applied</span>
        <span>-₹${discount.toFixed(2)}</span>
      </div>` : ""}
      <div class="total-row">
        <span>Taxable Value</span>
        <span>₹${taxable.toFixed(2)}</span>
      </div>
      <div class="total-row">
        <span>CGST (9%)</span>
        <span>₹${cgst.toFixed(2)}</span>
      </div>
      <div class="total-row">
        <span>SGST (9%)</span>
        <span>₹${sgst.toFixed(2)}</span>
      </div>
      <div class="total-row grand">
        <span>Total Paid</span>
        <span>₹${finalAmt.toFixed(2)}</span>
      </div>
    </div>

    <div class="footer">
      <p>This is a computer-generated tax invoice and requires no physical signature.</p>
      <p>Thank you for choosing Disha PYQ for your competitive exam preparation!</p>
    </div>
  </div>
  <script>
    if (typeof window !== "undefined" && window.location.search.includes("print=1")) {
      window.print();
    }
  </script>
</body>
</html>`;
}

export function generateInvoiceHtml(inv: InvoiceRecord): string {
  const dateFormatted = new Date(inv.date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return generateTaxInvoiceHtml({
    invoiceNumber: inv.invoice_number,
    invoiceDate: dateFormatted,
    customerName: inv.student_name,
    customerEmail: inv.student_email,
    planName: `Disha VIP Pass (${inv.plan_id.toUpperCase()})`,
    grossAmount: inv.amount,
    discountAmount: inv.discount,
    finalAmount: inv.net_amount,
    paymentMethod: inv.payment_method,
    gatewayOrderId: inv.cf_payment_id || undefined,
    userId: inv.user_id,
  });
}

export function printInvoice(inv: InvoiceRecord): void {
  if (typeof window === "undefined") return;
  const html = generateInvoiceHtml(inv);
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Please allow pop-ups to print this invoice.");
    return;
  }
  // Sever the opener while keeping the handle we need for document.write
  // (the "noopener" window feature would null the handle in Chrome).
  try { printWindow.opener = null; } catch { /* noopener-equivalent best effort */ }
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 250);
}

export function downloadInvoiceHtml(inv: InvoiceRecord): void {
  if (typeof window === "undefined") return;
  const html = generateInvoiceHtml(inv);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Invoice_${inv.invoice_number}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
