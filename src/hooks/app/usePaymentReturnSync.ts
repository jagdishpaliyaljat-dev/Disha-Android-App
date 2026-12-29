import * as React from "react";
import { ActiveTab, UserProfile } from "../../types";
import { isVipProgramEnabled } from "../../services/payment/premiumConfigService";
import { syncEntitlementSnapshotFromServer, setupFeatureAccessRealtimeSubscription } from "../../services/payment/featureAccessService";
import { loadUserProfile, saveUserProfile } from "../../utils/userProfileStorage";
import { showAppToast } from "../../utils/adminToast";
import { usePremium } from "../usePremium";

export interface UsePaymentReturnSyncParams {
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  isAuthReady: boolean;
  setVipProgramOn: React.Dispatch<React.SetStateAction<boolean>>;
  setActiveTab: (tab: ActiveTab) => void;
  setIsLoginOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setLoginInitialMode: React.Dispatch<React.SetStateAction<"signin" | "signup" | "reset" | "update-password">>;
  setIsPremiumModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPremiumFeatureTrigger: React.Dispatch<
    React.SetStateAction<
      "ai_tutor" | "mock_tests" | "profile" | "general" | "pdf_export" | "live_battle" | "mistake_bank" | "state_merit_rank"
    >
  >;
  premium: ReturnType<typeof usePremium>;
  addToast: (type: "success" | "error" | "info", title: string, message: string) => void;
}

export function usePaymentReturnSync(params: UsePaymentReturnSyncParams) {
  const {
    userProfile,
    setUserProfile,
    isAuthReady,
    setVipProgramOn,
    setActiveTab,
    setIsLoginOpen,
    setLoginInitialMode,
    setIsPremiumModalOpen,
    setPremiumFeatureTrigger,
    premium,
    addToast,
  } = params;

  // Global event listener to sync tier upgrades and VIP subscriptions
  React.useEffect(() => {
    // Loop guards (2026-12-16 flood fix): subscription events can be
    // self-triggered (profile upsert -> realtime -> refresh -> event).
    // Coalesce bursts, enforce a cooldown, and never mint a new profile
    // object when the remote data is unchanged — a fresh object identity
    // re-runs the [userProfile] sync effect and closes the cycle.
    let subscriptionSyncInFlight = false;
    let subscriptionSyncPending = false;
    let lastSubscriptionSyncAt = 0;

    const handleTierUpdated = () => setUserProfile(loadUserProfile());

    const handleOpenPremium = (e: any) => {
      if (!isVipProgramEnabled()) {
        showAppToast(
          e?.detail?.message || "यह सुविधा वर्तमान में उपलब्ध नहीं है।",
          "info",
          e?.detail?.title || "Notice"
        );
        return;
      }
      setPremiumFeatureTrigger(e?.detail?.trigger || "general");
      setIsPremiumModalOpen(true);
    };

    const handleMonetizationSync = () => {
      const enabled = isVipProgramEnabled();
      setVipProgramOn(enabled);
      if (!enabled) {
        setIsPremiumModalOpen(false);
      }
    };

    const handleSubscriptionUpdated = async () => {
      if (subscriptionSyncInFlight) {
        subscriptionSyncPending = true;
        return;
      }
      if (Date.now() - lastSubscriptionSyncAt < 3000) return;
      subscriptionSyncInFlight = true;
      try {
        do {
          subscriptionSyncPending = false;
          lastSubscriptionSyncAt = Date.now();
          await premium.refresh().catch(() => {});
          await syncEntitlementSnapshotFromServer().catch(() => {});
          if (userProfile?.id) {
            try {
              const { fetchUserProfileFromSupabase } = await import('../../utils/supabaseSyncService');
              const remote = await fetchUserProfileFromSupabase(userProfile.id);
              if (remote) {
                const isUnchangedValue = (key: string, a: any, b: any) => {
                  if (key === "premiumUntil") {
                    const na = a ? String(a) : null;
                    const nb = b ? String(b) : null;
                    if (!na && !nb) return true;
                    if (!na || !nb) return false;
                    const ta = Date.parse(na);
                    const tb = Date.parse(nb);
                    return Number.isFinite(ta) && Number.isFinite(tb) ? ta === tb : na === nb;
                  }
                  if (a && b && typeof a === "object" && typeof b === "object") {
                    return JSON.stringify(a) === JSON.stringify(b);
                  }
                  return a === b;
                };
                let mergedChanged = false;
                setUserProfile((prev: any) => {
                  if (!prev) {
                    mergedChanged = true;
                    return remote;
                  }
                  const unchanged = Object.keys(remote).every(
                    (key) => key === "updatedAt" || isUnchangedValue(key, prev[key], remote[key])
                  );
                  if (unchanged) return prev;
                  mergedChanged = true;
                  return { ...prev, ...remote };
                });
                if (mergedChanged) {
                  saveUserProfile(remote);
                }
              }
            } catch {}
          } else {
            setUserProfile(loadUserProfile());
          }
        } while (subscriptionSyncPending);
      } finally {
        subscriptionSyncInFlight = false;
      }
    };

    const handleOpenAiNotes = () => {
      React.startTransition(() => setActiveTab('ai_notes'));
    };

    const handleOpenLogin = () => {
      setLoginInitialMode('signin');
      setIsLoginOpen(true);
    };

    window.addEventListener('disha2020-user-tier-updated', handleTierUpdated);
    window.addEventListener('quizpro-user-tier-updated', handleTierUpdated);
    window.addEventListener('disha_open_premium_modal', handleOpenPremium);
    window.addEventListener('open_premium_modal', handleOpenPremium);
    window.addEventListener('open_ai_notes_tab', handleOpenAiNotes);
    window.addEventListener('open_login_modal', handleOpenLogin);
    window.addEventListener('disha_subscription_updated', handleSubscriptionUpdated);
    window.addEventListener('disha_monetization_updated', handleMonetizationSync);

    const cleanupRealtime = setupFeatureAccessRealtimeSubscription();

    return () => {
      window.removeEventListener('disha2020-user-tier-updated', handleTierUpdated);
      window.removeEventListener('quizpro-user-tier-updated', handleTierUpdated);
      window.removeEventListener('disha_open_premium_modal', handleOpenPremium);
      window.removeEventListener('open_premium_modal', handleOpenPremium);
      window.removeEventListener('open_ai_notes_tab', handleOpenAiNotes);
      window.removeEventListener('open_login_modal', handleOpenLogin);
      window.removeEventListener('disha_subscription_updated', handleSubscriptionUpdated);
      window.removeEventListener('disha_monetization_updated', handleMonetizationSync);
      if (typeof cleanupRealtime === 'function') cleanupRealtime();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [userProfile?.id]);

  // Check for return from Cashfree official hosted payment page or pending local order
  // (?order_id=... for one-time orders, ?subscription_id=... for AutoPay)
  // Wait for isAuthReady so Supabase JWT is restored before Edge Function verification runs.
  React.useEffect(() => {
    if (!isAuthReady) return;
    try {
      if (typeof window === "undefined") return;
      const urlParams = new URLSearchParams(window.location.search);
      const returnedOrderId = urlParams.get("order_id");
      const returnedSubscriptionId = urlParams.get("subscription_id");
      if (returnedOrderId || returnedSubscriptionId) {
        import('../../services/payment/cashfreeService').then(
          async ({ verifyCashfreeOrder, verifyCashfreeSubscription, clearPendingOrder }) => {
            const res = returnedSubscriptionId
              ? await verifyCashfreeSubscription(returnedSubscriptionId)
              : await verifyCashfreeOrder(returnedOrderId || "");
            if (res.success || res.isPremium) {
              clearPendingOrder();
              await premium.refresh().catch(() => {});
              await syncEntitlementSnapshotFromServer().catch(() => {});
              addToast('success', 'VIP पास सक्रिय!', 'बधाई हो! आपका Disha VIP पास आधिकारिक रूप से सक्रिय हो गया है!');
            }
            const deepLinkParams: string[] = [];
            if (returnedOrderId) deepLinkParams.push(`order_id=${encodeURIComponent(returnedOrderId)}`);
            if (returnedSubscriptionId) deepLinkParams.push(`subscription_id=${encodeURIComponent(returnedSubscriptionId)}`);
            const isFromNativeApp = urlParams.get("platform") === "app";
            // Only redirect back to native app if the checkout was initiated from the native app
            if (isFromNativeApp && window.location.hostname !== "localhost" && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) {
              setTimeout(() => {
                try {
                  window.location.href = `disha2020://payment-callback?${deepLinkParams.join("&")}`;
                } catch {}
              }, 1200);
            } else {
              // Clean payment params from browser URL without reloading
              const cleanUrl = new URL(window.location.href);
              cleanUrl.searchParams.delete("order_id");
              cleanUrl.searchParams.delete("subscription_id");
              cleanUrl.searchParams.delete("autopay");
              cleanUrl.searchParams.delete("platform");
              window.history.replaceState({}, document.title, cleanUrl.pathname + (cleanUrl.search ? cleanUrl.search : ""));
            }
          }
        );
      } else {
        // Check for any pending in-app order on startup
        import('../../services/payment/cashfreeService').then(async ({ recoverPendingOrder }) => {
          const recovered = await recoverPendingOrder();
          if (recovered.success) {
            await premium.refresh().catch(() => {});
            await syncEntitlementSnapshotFromServer().catch(() => {});
            addToast('success', 'VIP पास सक्रिय!', 'आपका पिछला भुगतान सत्यापित हो गया और VIP पास सक्रिय कर दिया गया!');
          }
        }).catch(() => {});
      }
    } catch (e) {
      console.warn("[Cashfree Return] Error checking payment return params:", e);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, [isAuthReady]);

  // Check pending order on app resume from background (e.g. returning from UPI app)
  // Also register appUrlOpen listener to handle disha2020://payment-callback deep links
  React.useEffect(() => {
    let stateSub: any = null;
    let urlSub: any = null;

    const cap = typeof window !== "undefined" ? (window as any)?.Capacitor : undefined;
    const canUseAppPlugin =
      Boolean(cap?.isNativePlatform?.()) &&
      (typeof cap?.isPluginAvailable !== "function" || Boolean(cap.isPluginAvailable("App")));
    if (!canUseAppPlugin) {
      return;
    }

    import("@capacitor/app").then(({ App: CapApp }) => {
      // 1. On App Resume
      CapApp.addListener("appStateChange", async (state) => {
        if (state.isActive) {
          const { recoverPendingOrder } = await import('../../services/payment/cashfreeService');
          const recovered = await recoverPendingOrder();
          if (recovered.success) {
            await premium.refresh().catch(() => {});
            await syncEntitlementSnapshotFromServer().catch(() => {});
            addToast('success', 'VIP पास सक्रिय!', 'बधाई हो! आपका Disha VIP पास आधिकारिक रूप से सक्रिय हो गया है!');
          }
        }
      }).then((h) => { stateSub = h; }).catch(() => {});

      // 2. On App Deep Link (disha2020://payment-callback or disha2020://auth-callback)
      CapApp.addListener("appUrlOpen", async (event) => {
        try {
          if (!event?.url) return;
          const parsed = new URL(event.url);
          const orderId = parsed.searchParams.get("order_id");
          const subscriptionId = parsed.searchParams.get("subscription_id");

          if (orderId || subscriptionId) {
            try {
              const { Browser } = await import("@capacitor/browser");
              await Browser.close().catch(() => {});
            } catch {}

            const { verifyCashfreeOrder, verifyCashfreeSubscription, clearPendingOrder } = await import('../../services/payment/cashfreeService');
            const res = subscriptionId
              ? await verifyCashfreeSubscription(subscriptionId)
              : await verifyCashfreeOrder(orderId || "");

            if (res.success || res.isPremium) {
              clearPendingOrder();
              await premium.refresh().catch(() => {});
              await syncEntitlementSnapshotFromServer().catch(() => {});
              addToast('success', 'VIP पास सक्रिय!', 'बधाई हो! आपका Disha VIP पास आधिकारिक रूप से सक्रिय हो गया है!');
            }
          }
        } catch (err) {
          console.warn("[App DeepLink] Error handling deep link payment callback:", err);
        }
      }).then((h) => { urlSub = h; }).catch(() => {});
    }).catch(() => {});

    return () => {
      if (stateSub && typeof stateSub.remove === "function") stateSub.remove();
      if (urlSub && typeof urlSub.remove === "function") urlSub.remove();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- setters/refs passed from App.tsx are stable
  }, []);

}
