import React, { useEffect, useState } from "react";
import { AppIcon } from "../ui/AppIcon";
import { CheckCircle2, Loader2, AlertCircle, Home, Smartphone } from "lucide-react";
import {
  verifyCashfreeOrder,
  verifyCashfreeSubscription,
  triggerSuccessCelebration,
} from "../../services/payment/cashfreeService";

interface PaymentReturnViewProps {
  onNavigateHome: () => void;
}

export const PaymentReturnView: React.FC<PaymentReturnViewProps> = ({ onNavigateHome }) => {
  const [status, setStatus] = useState<"verifying" | "success" | "pending" | "error">("verifying");
  const [message, setMessage] = useState("Payment verify ho raha hai...");
  const [orderId, setOrderId] = useState("");

  useEffect(() => {
    let isCancelled = false;
    let redirectTimer: number | null = null;
    const params = new URLSearchParams(window.location.search);
    const ordId = params.get("order_id") || "";
    const subId = params.get("subscription_id") || "";
    const isAutoPay = params.get("autopay") === "1" || !!subId;

    setOrderId(ordId || subId);

    if (!ordId && !subId) {
      setStatus("error");
      setMessage("Order details nahi mili.");
      return;
    }

    const verify = async () => {
      try {
        const result = isAutoPay
          ? await verifyCashfreeSubscription(subId)
          : await verifyCashfreeOrder(ordId);

        if (isCancelled) return;

        if (result.success || result.isPremium) {
          setStatus("success");
          setMessage("Aapka VIP Pass activate ho gaya hai!");
          triggerSuccessCelebration();

          // Try redirecting back into the mobile app if on Android/iOS
          const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
          if (isMobile) {
            const qs = new URLSearchParams();
            if (ordId) qs.set("order_id", ordId);
            if (subId) qs.set("subscription_id", subId);
            if (isAutoPay) qs.set("autopay", "1");
            const customSchemeUrl = `disha2020://payment-callback?${qs.toString()}`;
            redirectTimer = window.setTimeout(() => {
              if (isCancelled) return;
              try {
                window.location.replace(customSchemeUrl);
              } catch (_) {}
            }, 800);
          }
        } else {
          setStatus("pending");
          setMessage("Payment abhi process ho raha hai. Thodi der baad app open karke check karein.");
        }
      } catch (err: any) {
        if (!isCancelled) {
          setStatus("error");
          setMessage(err?.message || "Payment verification mein problem aayi.");
        }
      }
    };

    verify();

    return () => {
      isCancelled = true;
      if (redirectTimer !== null) {
        window.clearTimeout(redirectTimer);
      }
    };
  }, []);

  const openAppDirectly = () => {
    const params = new URLSearchParams(window.location.search);
    const qs = params.toString();
    const customSchemeUrl = `disha2020://payment-callback?${qs}`;
    window.location.href = customSchemeUrl;
  };

  return (
    <div className="min-h-[80dvh] flex flex-col items-center justify-center px-4 py-12 text-center max-w-md mx-auto">
      <div className="w-full p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-card flex flex-col items-center">
        {status === "verifying" && (
          <>
            <div className="relative w-16 h-16 flex items-center justify-center mb-6">
              <div className="w-16 h-16 rounded-full border-4 border-disha-purple/20 border-t-disha-purple animate-spin" />
              <Loader2 className="w-6 h-6 text-disha-purple dark:text-disha-purple-light absolute" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-2">Verifying Payment...</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
          </>
        )}

        {status === "success" && (
          <>
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-6">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold mb-4">
              <AppIcon name="check-circle" size={14} />
              <span>VIP Pass Unlocked</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-2">Payment Successful!</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">{message}</p>
            {orderId && (
              <p className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mb-6">
                Order ID: {orderId}
              </p>
            )}
            <div className="flex flex-col gap-3 w-full">
              <button
                type="button"
                onClick={openAppDirectly}
                className="w-full min-h-[44px] py-3 px-6 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-sm tracking-wide transition-ui flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Back to Disha PYQ App</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="w-full min-h-[44px] py-3 px-6 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-ink-700 dark:hover:bg-ink-600 active:scale-95 text-slate-800 dark:text-slate-200 font-semibold text-sm transition-ui flex items-center justify-center gap-2 cursor-pointer border border-slate-200 dark:border-ink-600"
              >
                <Home className="w-4 h-4" />
                <span>Go to Home</span>
              </button>
            </div>
          </>
        )}

        {(status === "pending" || status === "error") && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-4">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-2">Payment Status</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">{message}</p>
            <div className="flex flex-col gap-3 w-full">
              <button
                type="button"
                onClick={openAppDirectly}
                className="w-full min-h-[44px] py-3 px-6 rounded-full bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white font-bold text-sm tracking-wide transition-ui flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Open Disha PYQ App</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="w-full min-h-[44px] py-3 px-6 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-ink-700 dark:hover:bg-ink-600 active:scale-95 text-slate-800 dark:text-slate-200 font-semibold text-sm transition-ui flex items-center justify-center gap-2 cursor-pointer border border-slate-200 dark:border-ink-600"
              >
                <Home className="w-4 h-4" />
                <span>Go to Home</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
