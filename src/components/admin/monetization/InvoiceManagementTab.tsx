import React, { useState } from "react";
import {
  FileText,
  Search,
  Download,
  Printer,
  Eye,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { InvoiceRecord } from "../../../types/monetization";
import { printInvoice, downloadInvoiceHtml } from "../../../services/payment/invoiceService";

interface InvoiceManagementTabProps {
  invoices: InvoiceRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const InvoiceManagementTab: React.FC<InvoiceManagementTabProps> = ({
  invoices,
  isLoading,
  onRefresh,
  showToast,
}) => {
  const [search, setSearch] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);

  const filteredInvoices = invoices.filter((inv) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      inv.invoice_number.toLowerCase().includes(term) ||
      inv.order_id.toLowerCase().includes(term) ||
      inv.student_name.toLowerCase().includes(term) ||
      inv.student_email.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#7045D8]" />
            Formal Invoices & Billing History
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compliant computer-generated billing receipts for paid student subscriptions with itemized breakdowns.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-xl hover:bg-slate-50 dark:hover:bg-[#241D48] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Invoice Table */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#31275E]">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by invoice #, order ID, or student..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Plan</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Payment Method</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#241D48]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#7045D8] mb-2" />
                    Loading invoices...
                  </td>
                </tr>
              ) : filteredInvoices.length > 0 ? (
                filteredInvoices.map((inv) => (
                  <tr key={inv.invoice_number} className="hover:bg-slate-50/50 dark:hover:bg-[#1B1536]">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                      {inv.invoice_number}
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{inv.order_id}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-800 dark:text-slate-200">{inv.student_name}</div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[150px]">{inv.student_email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold uppercase text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {inv.plan_id.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-black text-slate-900 dark:text-white text-sm">₹{inv.net_amount}</div>
                      {inv.discount > 0 && (
                        <div className="text-[10px] text-emerald-600">Saved ₹{inv.discount}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-[11px]">
                      {inv.payment_method}
                    </td>
                    <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                      {new Date(inv.date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => printInvoice(inv)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
                          title="Print / PDF Invoice"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => downloadInvoiceHtml(inv)}
                          className="p-1.5 text-[#7045D8] hover:bg-[#7045D8]/10 rounded-lg cursor-pointer"
                          title="Download HTML Receipt"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">
                    No paid invoices found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
