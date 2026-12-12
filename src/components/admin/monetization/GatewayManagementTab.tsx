import React, { useState } from "react";
import {
  CreditCard,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Copy,
  ExternalLink,
  Power,
  Zap,
  Save,
  Check,
} from "lucide-react";
import {
  PaymentGatewayConfig,
  savePaymentGatewayConfigToCloud,
} from "../../../services/payment/premiumConfigService";
import { testCashfreeConnection } from "../../../services/payment/upiPaymentService";
import { generateUpiDeepLink, generateUpiQrUrl } from "../../../services/payment/upiPaymentService";

interface GatewayManagementTabProps {
  gatewayConfig: PaymentGatewayConfig;
  onConfigUpdated: (updated: PaymentGatewayConfig) => void;
  adminEmail: string;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const GatewayManagementTab: React.FC<GatewayManagementTabProps> = ({
  gatewayConfig,
  onConfigUpdated,
  adminEmail,
  showToast,
}) => {
  const [draftConfig, setDraftConfig] = useState<PaymentGatewayConfig>(() =>
    JSON.parse(JSON.stringify(gatewayConfig))
  );
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasCopiedWebhook, setHasCopiedWebhook] = useState(false);

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "https://your-project.supabase.co";
  const webhookUrl = `${supabaseUrl}/functions/v1/cashfree-webhook`;

  const copyWebhookUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    setHasCopiedWebhook(true);
    showToast("Webhook URL क्लिपबोर्ड पर कॉपी हो गया!");
    setTimeout(() => setHasCopiedWebhook(false), 2500);
  };

  const runTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testCashfreeConnection();
    setIsTesting(false);
    if (res.success) {
      setTestResult({
        success: true,
        message: `Cashfree API Connected Successfully (${res.environment || draftConfig.cashfree.environment} mode)`,
      });
      showToast("Cashfree गेटवे कनेक्शन सत्यापित हो गया!");
    } else {
      setTestResult({
        success: false,
        message: res.error || "Cashfree API ने क्रेडेंशियल अस्वीकार कर दिए।",
      });
      showToast("गेटवे टेस्ट विफल रहा", "error");
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    const success = await savePaymentGatewayConfigToCloud(draftConfig, adminEmail);
    setIsSaving(false);
    if (success) {
      onConfigUpdated(draftConfig);
      showToast("गेटवे सेटिंग्स सुरक्षित हो गईं!");
    } else {
      showToast("सेव करने में त्रुटि हुई", "error");
    }
  };

  // Preview UPI QR
  const sampleDeepLink = generateUpiDeepLink(
    draftConfig.upi.upiId || "jagdishpaliyaljat@okhdfcbank",
    draftConfig.upi.payeeName || "Disha PYQ",
    10,
    "Test Pass"
  );
  const sampleQrUrl = generateUpiQrUrl(sampleDeepLink, 180);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#7045D8]" />
            Cashfree Payment Gateway & UPI Architecture
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Configure live Cashfree API settings, webhook endpoints, environment modes, and fallback UPI QR codes.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-5 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSaving ? "Saving..." : "Save Gateway Settings"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cashfree PG Controls */}
        <div className="p-6 bg-white dark:bg-[#1B1536] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2D2355] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] rounded-xl">
                <Zap className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cashfree Payment Gateway</h3>
                <p className="text-[11px] text-slate-500">Official PG Integration for Cards, NetBanking & UPI</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={draftConfig.cashfree.enabled}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    cashfree: { ...draftConfig.cashfree, enabled: e.target.checked },
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-[#7045D8]"></div>
            </label>
          </div>

          <div className="space-y-4 text-xs">
            {/* Environment Switcher */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                Gateway Environment Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraftConfig({
                      ...draftConfig,
                      cashfree: { ...draftConfig.cashfree, environment: "PRODUCTION" },
                    })
                  }
                  className={`py-2 px-3 rounded-xl font-bold border transition-all cursor-pointer ${
                    draftConfig.cashfree.environment === "PRODUCTION"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 shadow-xs"
                      : "bg-slate-50 dark:bg-[#130E26] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#31275E]"
                  }`}
                >
                  PRODUCTION (Live Money)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftConfig({
                      ...draftConfig,
                      cashfree: { ...draftConfig.cashfree, environment: "SANDBOX" },
                    })
                  }
                  className={`py-2 px-3 rounded-xl font-bold border transition-all cursor-pointer ${
                    draftConfig.cashfree.environment === "SANDBOX"
                      ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700 shadow-xs"
                      : "bg-slate-50 dark:bg-[#130E26] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#31275E]"
                  }`}
                >
                  SANDBOX (Test Mode)
                </button>
              </div>
            </div>

            {/* Cashfree App ID */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Cashfree App ID (Client Identifier)
              </label>
              <input
                type="text"
                value={draftConfig.cashfree.appId || ""}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    cashfree: { ...draftConfig.cashfree, appId: e.target.value.trim() },
                  })
                }
                placeholder="e.g. 1184323e0ec01e679c16d514a63234811"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white font-mono"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Note: Secret Key (cfsk_...) is stored strictly in Supabase Edge Function Secrets for security.
              </p>
            </div>

            {/* Test Connection Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={runTestConnection}
                disabled={isTesting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-100 dark:bg-[#251C48] hover:bg-slate-200 dark:hover:bg-[#2e2358] text-slate-800 dark:text-white font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? "animate-spin text-[#7045D8]" : ""}`} />
                {isTesting ? "Testing Gateway Connection..." : "Test Cashfree Credentials"}
              </button>

              {testResult && (
                <div
                  className={`mt-2.5 p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
                    testResult.success
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                  }`}
                >
                  {testResult.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>

            {/* Webhook URL Endpoint */}
            <div className="p-3.5 bg-slate-50 dark:bg-[#130E26] rounded-[20px] border border-slate-200/80 dark:border-[#2D2355] space-y-1.5">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                Cashfree Merchant Webhook URL
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="flex-1 px-2.5 py-1.5 text-[11px] bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-lg font-mono text-slate-600 dark:text-slate-300 select-all"
                />
                <button
                  type="button"
                  onClick={copyWebhookUrl}
                  className="p-1.5 bg-[#7045D8] hover:bg-[#5E37BD] text-white rounded-lg transition-colors cursor-pointer"
                  title="Copy Webhook URL"
                >
                  {hasCopiedWebhook ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                Paste this in Cashfree Merchant Dashboard → Developers → Webhooks → Payment & Subscription events.
              </p>
            </div>
          </div>
        </div>

        {/* UPI QR Direct Fallback Controls */}
        <div className="p-6 bg-white dark:bg-[#1B1536] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#2D2355] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-xl">
                <QrCode className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">UPI QR Direct Mode (Fallback)</h3>
                <p className="text-[11px] text-slate-500">Scan-and-pay fallback for GPay, PhonePe, Paytm</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={draftConfig.upi.enabled}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    upi: { ...draftConfig.upi, enabled: e.target.checked },
                  })
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Merchant UPI ID (VPA)
              </label>
              <input
                type="text"
                value={draftConfig.upi.upiId}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    upi: { ...draftConfig.upi, upiId: e.target.value.trim() },
                  })
                }
                placeholder="e.g. jagdishpaliyaljat@okhdfcbank"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Payee Display Name
              </label>
              <input
                type="text"
                value={draftConfig.upi.payeeName}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    upi: { ...draftConfig.upi, payeeName: e.target.value },
                  })
                }
                placeholder="e.g. Disha PYQ Online"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Instructions for Student
              </label>
              <textarea
                rows={2}
                value={draftConfig.upi.instructions || ""}
                onChange={(e) =>
                  setDraftConfig({
                    ...draftConfig,
                    upi: { ...draftConfig.upi, instructions: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            {/* Generated QR Preview */}
            <div className="flex items-center gap-4 p-3 bg-slate-50 dark:bg-[#130E26] rounded-[20px] border border-slate-200/80 dark:border-[#2D2355]">
              <img
                src={sampleQrUrl}
                alt="UPI Payment Live QR Code Preview"
                width={80}
                height={80}
                decoding="async"
                className="w-20 h-20 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1 shrink-0"
              />
              <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">Live QR Code Preview</div>
                <div>Deep link: <span className="font-mono text-[9px] text-[#7045D8] truncate block max-w-[200px]">{sampleDeepLink}</span></div>
                <div className="text-emerald-600 font-semibold">✓ Compatible with GPay, PhonePe, Paytm, BHIM</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
