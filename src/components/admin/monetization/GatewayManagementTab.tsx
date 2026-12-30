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
  const [draftConfig, setDraftConfigState] = useState<PaymentGatewayConfig>(() =>
    JSON.parse(JSON.stringify(gatewayConfig))
  );
  const isDirtyRef = React.useRef(false);
  const setDraftConfig = (next: PaymentGatewayConfig | ((prev: PaymentGatewayConfig) => PaymentGatewayConfig)) => {
    isDirtyRef.current = true;
    setDraftConfigState(next);
  };
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasCopiedWebhook, setHasCopiedWebhook] = useState(false);

  React.useEffect(() => {
    if (!isDirtyRef.current) {
      setDraftConfigState(JSON.parse(JSON.stringify(gatewayConfig)));
    }
  }, [gatewayConfig]);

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
      isDirtyRef.current = false;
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
        <div>
          <h2 className="text-base font-bold text-[#111110] flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#0E5A46]" />
            Cashfree Payment Gateway & UPI Architecture
          </h2>
          <p className="text-xs text-[#7D7C76] mt-0.5">
            Configure live Cashfree API settings, webhook endpoints, environment modes, and fallback UPI QR codes.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="flex items-center gap-2 px-5 py-2 bg-[#111110] hover:bg-[#111110] text-white text-xs font-bold rounded-xl transition-ui cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {isSaving ? "Saving..." : "Save Gateway Settings"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cashfree PG Controls */}
        <div className="p-6 bg-white rounded-3xl border-[0.75px] border-[#E8E5DF] space-y-5">
          <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-[#EAF2EF] text-[#0E5A46] rounded-xl">
                <Zap className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#111110]">Cashfree Payment Gateway</h3>
                <p className="text-[11px] text-[#7D7C76]">Official PG Integration for Cards, NetBanking & UPI</p>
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
              <div className="w-11 h-6 bg-[#E8E5DF] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E6E3DC] after:border after:rounded-full after:h-5 after:w-5 after:transition-ui peer-checked:bg-[#111110]"></div>
            </label>
          </div>

          <div className="space-y-4 text-xs">
            {/* Environment Switcher */}
            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1.5">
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
                  className={`py-2 px-3 rounded-xl font-bold border transition-ui cursor-pointer ${
 draftConfig.cashfree.environment === "PRODUCTION"
 ? "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]"
 : "bg-[#FAF9F7] text-[#4A4A46] border-[#E8E5DF]"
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
                  className={`py-2 px-3 rounded-xl font-bold border transition-ui cursor-pointer ${
 draftConfig.cashfree.environment === "SANDBOX"
 ? "bg-[#FBF2E1] text-[#9E6312] border-[#E8D5B0]"
 : "bg-[#FAF9F7] text-[#4A4A46] border-[#E8E5DF]"
 }`}
                >
                  SANDBOX (Test Mode)
                </button>
              </div>
            </div>

            {/* Cashfree App ID */}
            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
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
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110] font-mono"
              />
              <p className="text-[10px] text-[#AAA8A1] mt-1">
                Note: Secret Key (cfsk_...) is stored strictly in Supabase Edge Function Secrets for security.
              </p>
            </div>

            {/* Test Connection Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={runTestConnection}
                disabled={isTesting}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#F1EFEA] hover:bg-[#E8E5DF] text-[#111110] font-bold rounded-xl transition-ui cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? "animate-spin text-[#0E5A46]" : ""}`} />
                {isTesting ? "Testing Gateway Connection..." : "Test Cashfree Credentials"}
              </button>

              {testResult && (
                <div
                  className={`mt-2.5 p-3 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
 testResult.success
 ? "bg-[#EAF2EF] text-[#093E30] border-[#C9DDD5]"
 : "bg-[#FCEEEB] text-[#B8422B] border-[#EBC8C0]"
 }`}
                >
                  {testResult.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                  <span>{testResult.message}</span>
                </div>
              )}
            </div>

            {/* Webhook URL Endpoint */}
            <div className="p-3.5 bg-[#FAF9F7] rounded-[20px] border-[0.75px] border-[#E8E5DF]/80 space-y-1.5">
              <span className="text-[11px] font-bold text-[#4A4A46] block">
                Cashfree Merchant Webhook URL
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={webhookUrl}
                  className="flex-1 px-2.5 py-1.5 text-[11px] bg-white border-[0.75px] border-[#E8E5DF] rounded-lg font-mono text-[#4A4A46] select-all"
                />
                <button
                  type="button"
                  onClick={copyWebhookUrl}
                  className="p-1.5 bg-[#111110] hover:bg-[#111110] text-white rounded-lg transition-colors cursor-pointer"
                  title="Copy Webhook URL"
                >
                  {hasCopiedWebhook ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-[#AAA8A1]">
                Paste this in Cashfree Merchant Dashboard → Developers → Webhooks → Payment & Subscription events.
              </p>
            </div>
          </div>
        </div>

        {/* UPI QR Direct Fallback Controls */}
        <div className="p-6 bg-white rounded-3xl border-[0.75px] border-[#E8E5DF] space-y-5">
          <div className="flex items-center justify-between border-b border-[#F1EFEA] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="p-2 bg-[#EAF2EF] text-[#0E5A46] rounded-xl">
                <QrCode className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#111110]">UPI QR Direct Mode (Fallback)</h3>
                <p className="text-[11px] text-[#7D7C76]">Scan-and-pay fallback for GPay, PhonePe, Paytm</p>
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
              <div className="w-11 h-6 bg-[#E8E5DF] peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#E6E3DC] after:border after:rounded-full after:h-5 after:w-5 after:transition-ui peer-checked:bg-[#0E5A46]"></div>
            </label>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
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
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110] font-mono"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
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
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-[#4A4A46] block mb-1">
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
                className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-[#111110]"
              />
            </div>

            {/* Generated QR Preview */}
            <div className="flex items-center gap-4 p-3 bg-[#FAF9F7] rounded-[20px] border-[0.75px] border-[#E8E5DF]/80">
              <img
                src={sampleQrUrl}
                alt="UPI Payment Live QR Code Preview"
                width={80}
                height={80}
                loading="lazy"
                decoding="async"
                className="w-20 h-20 rounded-xl border-[0.75px] border-[#E8E5DF] bg-white p-1 shrink-0"
              />
              <div className="text-[11px] text-[#4A4A46] space-y-1">
                <div className="font-bold text-[#111110]">Live QR Code Preview</div>
                <div>Deep link: <span className="font-mono text-[9px] text-[#0E5A46] truncate block max-w-[200px]">{sampleDeepLink}</span></div>
                <div className="text-[#0E5A46] font-semibold">✓ Compatible with GPay, PhonePe, Paytm, BHIM</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
