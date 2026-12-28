import React, { useEffect, useState } from "react";
import { ShieldCheck, Loader2, AlertCircle, RefreshCw, Home, ArrowLeft } from "lucide-react";
import { loadCashfreeSdk, openCashfreeHostedCheckout } from "../../services/payment/cashfreeService";

interface CheckoutBridgeViewProps {
  onNavigateHome: () => void;
}

export const CheckoutBridgeView: React.FC<CheckoutBridgeViewProps> = ({ onNavigateHome }) => {
  const [status, setStatus] = useState<"loading" | "redirecting" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    setErrorMessage("");
    setStatus("loading");
    const params = new URLSearchParams(window.location.search);
    const isAutoPay = params.get("autopay") === "1" || !!params.get("subscription_id");
    const sessionId =
      params.get("subs_session_id") ||
      (isAutoPay ? params.get("session_id") : null) ||
      params.get("payment_session_id") ||
      params.get("session_id");
    const subscriptionId = params.get("subscription_id") || "";
    const rawMode = (params.get("mode") || "production").toLowerCase();
    const mode = rawMode === "sandbox" || rawMode === "test" ? "sandbox" : "production";

    if (!sessionId || (isAutoPay && !subscriptionId)) {
      setStatus("error");
      setErrorMessage("Invalid payment session. Please try again from the app.");
      return;
    }

    const launch = async () => {
      try {
        setStatus("redirecting");
        const cashfree = await loadCashfreeSdk(mode).catch(() => null);

        if (isCancelled) return;

        if (cashfree) {
          if (isAutoPay && typeof cashfree.subscriptionsCheckout === "function") {
            cashfree.subscriptionsCheckout({
              subsSessionId: sessionId,
              redirectTarget: "_self",
            });
            return;
          }
          if (!isAutoPay && typeof cashfree.checkout === "function") {
            cashfree.checkout({
              paymentSessionId: sessionId,
              redirectTarget: "_self",
            });
            return;
          }
        }

        // Direct hosted checkout fallback
        if (!isAutoPay) {
          openCashfreeHostedCheckout(sessionId, mode);
          return;
        }

        throw new Error("Cashfree SDK load nahi ho saka.");
      } catch (err: any) {
        if (!isCancelled) {
          console.warn("[CheckoutBridgeView] Launch error:", err);
          setStatus("error");
          setErrorMessage(err?.message || "Payment gateway open karne mein error aayi.");
        }
      }
    };

    launch();

    return () => {
      isCancelled = true;
    };
  }, [retryCount]);

  const handleRetry = () => {
    setRetryCount((c) => c + 1);
  };

  return (
    <div className="min-h-[80dvh] flex flex-col items-center justify-center px-4 py-12 text-center max-w-md mx-auto">
      <div className="w-full p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-card flex flex-col items-center">
        {/* Security badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-disha-purple/10 dark:bg-disha-purple/20 border border-disha-purple/20 dark:border-disha-purple-light/25 text-disha-purple dark:text-disha-purple-light text-xs font-semibold mb-6">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>256-Bit Bank-Encrypted Payment</span>
        </div>

        {status === "error" ? (
          <>
            <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 mb-4">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mb-2">Payment Start Nahi Ho Saka</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">{errorMessage}</p>
            <div className="flex flex-col gap-3 w-full">
              <button
                type="button"
                onClick={handleRetry}
                className="w-full min-h-[44px] py-3 px-6 rounded-full bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white font-bold text-sm tracking-wide transition-ui flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry</span>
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
        ) : (
          <>
            <div className="relative w-16 h-16 flex items-center justify-center mb-6">
              <div className="w-16 h-16 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
              <Loader2 className="w-6 h-6 text-purple-400 absolute animate-pulse" />
            </div>
            <h2 className="text-lg font-bold text-slate-100 mb-2">
              Official Cashfree gateway open ho raha hai...
            </h2>
            <p className="text-xs text-slate-400 mb-6 leading-relaxed max-w-xs">
              Google Pay, PhonePe, Paytm, cards & netbanking load ho rahe hain. Please wait.
            </p>
            <p className="text-[12px] text-slate-500">
              Page ko refresh ya close na karein.
            </p>
          </>
        )}
      </div>
    </div>
  );
};
