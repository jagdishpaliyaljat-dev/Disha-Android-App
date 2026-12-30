import { useState, useEffect, useCallback, useRef, useContext } from "react";
import { supabase, isSupabaseConfigured, isRealUserId } from "../lib/supabase";
import { hasSupabaseSession } from "../lib/supabaseGuards";
import { UserProfile } from "../types";
import { loadUserProfile, saveUserProfile } from "../utils/userProfileStorage";
import {
  SubscriptionContext,
  SubscriptionLifecycleState,
  SubscriptionOrderSummary,
} from "../contexts/SubscriptionContext";

export interface PremiumState {
  state?: SubscriptionLifecycleState;
  isPremium: boolean;
  planId: string | null;
  planName: string | null;
  startsAt?: string | null;
  expiresAt: string | null;
  daysLeft: number;
  isInRenewalWindow: boolean;
  renewalWindowDays: number;
  orders?: SubscriptionOrderSummary[];
  isLoading: boolean;
  lastChecked: number;
  refresh: () => Promise<void>;
}

const DEFAULT_RENEWAL_WINDOW_DAYS = 7;
const CACHE_KEY_SUBSCRIPTION = "disha_active_subscription_v1";

export function usePremium(userProfile?: UserProfile | null): PremiumState {
  const sharedCtx = useContext(SubscriptionContext);

  // Read initial state from cache or local storage
  const [state, setState] = useState<Omit<PremiumState, "refresh">>({
    state: userProfile?.isPremium ? "ACTIVE" : "FREE",
    isPremium: Boolean(userProfile?.isPremium),
    planId: userProfile?.premiumPlan || null,
    planName: userProfile?.premiumPlan || null,
    expiresAt: userProfile?.premiumUntil || null,
    daysLeft: 0,
    isInRenewalWindow: false,
    renewalWindowDays: DEFAULT_RENEWAL_WINDOW_DAYS,
    isLoading: true,
    lastChecked: Date.now(),
  });

  const rawProfileId = userProfile?.id || (userProfile as any)?.uid;
  // Guest sentinel id "guest" must never be used in Supabase queries.
  const profileId = isRealUserId(rawProfileId) ? rawProfileId : undefined;
  const isMounted = useRef(true);
  const skipSelfDispatchRef = useRef(false);
  const fetchInFlightRef = useRef(false);
  const fetchPendingRef = useRef(false);
  const expiresAtRef = useRef<string | null>(null);
  expiresAtRef.current = state.expiresAt;

  const calculateDaysLeft = (expiresAtStr: string | null): number => {
    if (!expiresAtStr) return 0;
    const exp = new Date(expiresAtStr).getTime();
    if (!Number.isFinite(exp)) return 0;
    const diff = exp - Date.now();
    return diff > 0 ? Math.ceil(diff / (1000 * 60 * 60 * 24)) : 0;
  };

  const fetchSubscriptionOnce = useCallback(async () => {
    if (!isMounted.current) return;

    // If no user is logged in, mark as free
    if (!profileId) {
      setState((prev) => ({
        ...prev,
        isPremium: false,
        planId: null,
        planName: null,
        expiresAt: null,
        daysLeft: 0,
        isInRenewalWindow: false,
        isLoading: false,
        lastChecked: Date.now(),
      }));
      return;
    }

    // Never query subscription tables/RPCs with the anon key — the session
    // is restored asynchronously; without a token every call 401s.
    if (isSupabaseConfigured() && !(await hasSupabaseSession())) {
      setState((prev) => ({ ...prev, isLoading: false }));
      return;
    }

    try {
      // 1. Fetch renewal window setting from app_settings
      let renewalDays = DEFAULT_RENEWAL_WINDOW_DAYS;
      if (isSupabaseConfigured()) {
        const { data: setRow } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "subscription_renewal_window_days")
          .maybeSingle();
        if (setRow?.value && Number.isFinite(Number(setRow.value))) {
          renewalDays = Number(setRow.value);
        }
      }

      // 2. Fetch authoritative active subscription from user_subscriptions table
      if (isSupabaseConfigured()) {
        const query = supabase
          .from("user_subscriptions")
          .select("id, plan_id, status, starts_at, expires_at")
          .eq("user_id", profileId)
          .eq("status", "active");

        const filteredQuery = typeof (query as any)?.gt === "function"
          ? (query as any).gt("expires_at", new Date().toISOString())
          : query;

        const { data: sub, error } = await filteredQuery
          .order("expires_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && sub) {
            const daysLeft = calculateDaysLeft(sub.expires_at);
            const isEligibleForRenewal = daysLeft <= renewalDays;

            const updated = {
              isPremium: true,
              planId: sub.plan_id,
              planName:
                sub.plan_id === "trial_weekly" || sub.plan_id === "weekly"
                  ? "1 Week Trial Pass"
                  : sub.plan_id === "monthly"
                  ? "1 Month Pass"
                  : sub.plan_id === "quarterly"
                  ? "3 Months Pass"
                  : sub.plan_id === "half_yearly"
                  ? "6 Months Pass"
                  : sub.plan_id === "yearly"
                  ? "1 Year Super Pass"
                  : sub.plan_id === "lifetime"
                  ? "Lifetime VIP"
                  : "VIP Pass",
              expiresAt: sub.expires_at,
              daysLeft,
              isInRenewalWindow: isEligibleForRenewal,
              renewalWindowDays: renewalDays,
              isLoading: false,
              lastChecked: Date.now(),
            };

            if (isMounted.current) {
              setState(updated);
              localStorage.setItem(CACHE_KEY_SUBSCRIPTION, JSON.stringify(updated));

              // Sync user profile local storage if needed
              const currentProf = loadUserProfile();
              if (currentProf && !currentProf.isPremium) {
              const patched = {
                ...currentProf,
                isPremium: true,
                premiumPlan: sub.plan_id,
                premiumUntil: sub.expires_at,
              };
              saveUserProfile(patched);
              skipSelfDispatchRef.current = true;
              try {
                window.dispatchEvent(new CustomEvent("disha_subscription_updated", { detail: updated }));
              } finally {
                skipSelfDispatchRef.current = false;
              }
            }
          }
          return;
        }

        // Check fallback in profiles table
        const { data: prof } = await supabase
          .from("profiles")
          .select("is_premium, premium_plan, premium_until, vip_expiry")
          .eq("id", profileId)
          .maybeSingle();

        const expiryStr = prof?.premium_until || prof?.vip_expiry;
        const isStillValid = expiryStr ? new Date(expiryStr).getTime() > Date.now() : false;

        if (prof?.is_premium && isStillValid) {
          const daysLeft = calculateDaysLeft(expiryStr);
          const isEligibleForRenewal = daysLeft <= renewalDays;

          const updated = {
            isPremium: true,
            planId: prof.premium_plan || "vip",
            planName: prof.premium_plan || "VIP Pass",
            expiresAt: expiryStr || null,
            daysLeft,
            isInRenewalWindow: isEligibleForRenewal,
            renewalWindowDays: renewalDays,
            isLoading: false,
            lastChecked: Date.now(),
          };

          if (isMounted.current) {
            setState(updated);
            localStorage.setItem(CACHE_KEY_SUBSCRIPTION, JSON.stringify(updated));
          }
          return;
        }
      }

      // No active subscription found or expired -> Free user
      const freeState = {
        isPremium: false,
        planId: null,
        planName: null,
        expiresAt: null,
        daysLeft: 0,
        isInRenewalWindow: false,
        renewalWindowDays: renewalDays,
        isLoading: false,
        lastChecked: Date.now(),
      };

      if (isMounted.current) {
        setState(freeState);
        localStorage.removeItem(CACHE_KEY_SUBSCRIPTION);

        // Auto downgrade local profile if it had expired premium
        const currentProf = loadUserProfile();
        if (currentProf && currentProf.isPremium) {
          const patched = {
            ...currentProf,
            isPremium: false,
            premiumPlan: undefined,
            premiumUntil: undefined,
          };
          saveUserProfile(patched);
          skipSelfDispatchRef.current = true;
          try {
            window.dispatchEvent(new CustomEvent("disha_subscription_updated", { detail: freeState }));
          } finally {
            skipSelfDispatchRef.current = false;
          }
        }
      }
    } catch (err) {
      console.warn("[usePremium] Check error:", err);
      if (isMounted.current) {
        setState((prev) => ({ ...prev, isLoading: false }));
      }
    } finally {
      // no-op: in-flight tracking lives in the coalescing wrapper below
    }
  }, [profileId]);

  // Coalesce overlapping triggers (realtime + focus + event) into one
  // in-flight fetch plus at most one follow-up run — prevents refresh storms.
  const fetchSubscription = useCallback(async () => {
    if (!isMounted.current) return;
    if (fetchInFlightRef.current) {
      fetchPendingRef.current = true;
      return;
    }
    fetchInFlightRef.current = true;
    try {
      do {
        fetchPendingRef.current = false;
        await fetchSubscriptionOnce();
      } while (fetchPendingRef.current && isMounted.current);
    } finally {
      fetchInFlightRef.current = false;
    }
  }, [fetchSubscriptionOnce]);

  useEffect(() => {
    // When SubscriptionProvider is mounted, it owns the single Realtime channel,
    // focus listener, and expiry watchdog — avoid opening duplicate subscriptions.
    if (sharedCtx) {
      return;
    }
    isMounted.current = true;
    fetchSubscription();

    // 1. Supabase Realtime subscription to user_subscriptions and profiles
    let channel: any = null;
    if (isSupabaseConfigured() && profileId && typeof (supabase as any)?.channel === "function") {
      // Use unique channel topic per mount instance to prevent collision
      const channelTopic = `premium_tracker_${profileId}_${Date.now()}`;
      channel = supabase.channel(channelTopic);

      channel
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "user_subscriptions",
            filter: `user_id=eq.${profileId}`,
          },
          () => {
            fetchSubscription();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "profiles",
            filter: `id=eq.${profileId}`,
          },
          () => {
            fetchSubscription();
          }
        );

      channel.subscribe();
    }

    // 2. Window events from in-app checkout / login (throttled focus refresh)
    let lastFocusRefreshTs = 0;
    const handleSubUpdated = (e?: Event) => {
      if (skipSelfDispatchRef.current) return;
      const detail = (e as CustomEvent | undefined)?.detail;
      if (detail?.source === "entitlement_engine") return;
      fetchSubscription();
    };
    const handleFocus = () => {
      if (skipSelfDispatchRef.current) return;
      const now = Date.now();
      if (now - lastFocusRefreshTs < 5 * 60_000) return;
      lastFocusRefreshTs = now;
      fetchSubscription();
    };
    window.addEventListener("disha_subscription_updated", handleSubUpdated);
    window.addEventListener("disha2020-user-tier-updated", handleSubUpdated);
    window.addEventListener("focus", handleFocus);

    // 3. Expiry watchdog interval every 60 seconds
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (expiresAtRef.current && new Date(expiresAtRef.current).getTime() <= Date.now()) {
        fetchSubscription();
      }
    }, 60000);

    return () => {
      isMounted.current = false;
      if (channel && typeof (supabase as any)?.removeChannel === "function") {
        Promise.resolve((supabase as any).removeChannel(channel)).catch(() => {});
      }
      window.removeEventListener("disha_subscription_updated", handleSubUpdated);
      window.removeEventListener("disha2020-user-tier-updated", handleSubUpdated);
      window.removeEventListener("focus", handleFocus);
      clearInterval(interval);
    };
  }, [profileId, sharedCtx, fetchSubscription]);

  if (sharedCtx) {
    return sharedCtx;
  }

  return {
    ...state,
    refresh: fetchSubscription,
  };
}
