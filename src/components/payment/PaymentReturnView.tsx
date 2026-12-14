import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2, AlertCircle, Home, Sparkles, Smartphone } from "lucide-react";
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
  const [message, setMessage] = useState("भुगतान सत्यापित किया जा रहा है...");
  const [orderId, setOrderId] = useState("");

  useEffect(() => {
    let isCancelled = false;
    const params = new URLSearchParams(window.location.search);
    const ordId = params.get("order_id") || "";
    const subId = params.get("subscription_id") || "";
    const isAutoPay = params.get("autopay") === "1" || !!subId;

    setOrderId(ordId || subId);

    if (!ordId && !subId) {
      setStatus("error");
      setMessage("ऑर्डर विवरण नहीं मिला।");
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
          setMessage("बधाई हो! आपका VIP पास सक्रिय हो गया है! 🎉");
          triggerSuccessCelebration();

          // Try redirecting back into the mobile app if on Android/iOS
          const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
          if (isMobile) {
            const qs = new URLSearchParams();
            if (ordId) qs.set("order_id", ordId);
            if (subId) qs.set("subscription_id", subId);
            if (isAutoPay) qs.set("autopay", "1");
            const customSchemeUrl = `disha2020://payment-callback?${qs.toString()}`;
            setTimeout(() => {
              try {
                window.location.replace(customSchemeUrl);
              } catch (_) {}
            }, 800);
          }
        } else {
          setStatus("pending");
          setMessage("पेमेंट अभी प्रोसेस हो रहा है। कृपया कुछ पलों में ऐप खोलकर चेक करें।");
        }
      } catch (err: any) {
        if (!isCancelled) {
          setStatus("error");
          setMessage(err?.message || "भुगतान सत्यापन में समस्या आई।");
        }
      }
    };

    verify();

    return () => {
      isCancelled = true;
    };
  }, []);

  const openAppDirectly = () => {
    const params = new URLSearchParams(window.location.search);
    const qs = params.toString();
    const customSchemeUrl = `disha2020://payment-callback?${qs}`;
    window.location.href = customSchemeUrl;
  };

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-12 text-center max-w-md mx-auto">
      <div className="w-full p-8 rounded-3xl bg-[#171329] border border-purple-500/20 shadow-2xl shadow-purple-950/50 flex flex-col items-center">
        {status === "verifying" && (
          <>
            <div className="relative w-16 h-16 flex items-center justify-center mb-6">
              <div className="w-16 h-16 rounded-full border-4 border-purple-500/20 border-t-purple-500 animate-spin" />
              <Loader2 className="w-6 h-6 text-purple-400 absolute animate-pulse" />
            </div>
            <h2 className="text-xl font-bold text-slate-100 mb-2">सत्यापन किया जा रहा है...</h2>
            <p className="text-sm text-slate-400 leading-relaxed">{message}</p>
          </>
        )}

        {status === "success" && (
          <>
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-6 shadow-lg shadow-emerald-500/20 animate-bounce">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-bold mb-4">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>VIP Pass Unlocked</span>
            </div>
            <h2 className="text-xl font-bold text-slate-100 mb-2">भुगतान सफल रहा!</h2>
            <p className="text-sm text-slate-300 mb-6 leading-relaxed">{message}</p>
            {orderId && (
              <p className="font-mono text-[11px] text-slate-500 mb-6">
                Order ID: {orderId}
              </p>
            )}
            <div className="flex flex-col gap-3 w-full">
              <button
                type="button"
                onClick={openAppDirectly}
                className="w-full py-3.5 px-6 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 active:scale-95 text-white font-bold text-sm tracking-wide transition-ui flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950/40"
              >
                <Smartphone className="w-4 h-4" />
                <span>Disha PYQ ऐप पर वापस जाएं</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="w-full py-3 px-6 rounded-full bg-white/5 hover:bg-white/10 active:scale-95 text-slate-300 font-semibold text-sm transition-ui flex items-center justify-center gap-2 cursor-pointer border border-white/10"
              >
                <Home className="w-4 h-4" />
                <span>वेब होम पेज पर जाएं</span>
              </button>
            </div>
          </>
        )}

        {(status === "pending" || status === "error") && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mb-4">
              <AlertCircle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-100 mb-2">भुगतान स्थिति</h2>
            <p className="text-sm text-slate-400 mb-6 leading-relaxed">{message}</p>
            <div className="flex flex-col gap-3 w-full">
              <button
                type="button"
                onClick={openAppDirectly}
                className="w-full py-3.5 px-6 rounded-full bg-gradient-to-r from-disha-purple to-purple-600 hover:brightness-110 active:scale-95 text-white font-bold text-sm tracking-wide transition-ui flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-purple-900/40"
              >
                <Smartphone className="w-4 h-4" />
                <span>Disha PYQ ऐप खोलें</span>
              </button>
              <button
                type="button"
                onClick={onNavigateHome}
                className="w-full py-3 px-6 rounded-full bg-white/5 hover:bg-white/10 active:scale-95 text-slate-300 font-semibold text-sm transition-ui flex items-center justify-center gap-2 cursor-pointer border border-white/10"
              >
                <Home className="w-4 h-4" />
                <span>होम पेज पर जाएं</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
