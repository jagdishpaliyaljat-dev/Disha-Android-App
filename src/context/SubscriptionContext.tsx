import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, isSupabaseConfigured, isRealUserId } from "../lib/supabase";
import { hasSupabaseSession, sameTimestamp } from "../lib/supabaseGuards";
import { UserProfile } from "../types";
import { loadUserProfile, saveUserProfile } from "../utils/userProfileStorage";
import {
  syncEntitlementSnapshotFromServer,
  fetchStudentSubscriptionSummaryShared,
  invalidateEntitlementRpcCaches,
} from "../services/payment/featureAccessService";

export type SubscriptionLifecycleState =
  | "FREE"
  | "PENDING"
  | "ACTIVE"
  | "EXPIRING"
  | "EXPIRED"
  | "CANCELLED"
  | "REFUNDED"
  | "PAYMENT_FAILED"
  | "SUSPENDED";

export interface SubscriptionOrderSummary {
  order_id: string;
  plan_id: string;
  amount: number;
  currency: string;
  status: string;
  cf_payment_id?: string | null;
  payment_method?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface SubscriptionSnapshot {
  state: SubscriptionLifecycleState;
  isPremium: boolean;
  planId: string | null;
  planName: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  daysLeft: number;
  isInRenewalWindow: boolean;
  renewalWindowDays: number;
  orders: SubscriptionOrderSummary[];
  isLoading: boolean;
  lastChecked: number;
  refresh: () => Promise<void>;
}

const DEFAULT_RENEWAL_WINDOW_DAYS = 7;
const CACHE_KEY_SUBSCRIPTION = "disha_active_subscription_v1";

function calculateDaysLeft(expiresAtStr: string | null): number {
  if (!expiresAtStr) return 0;
  const exp = new Date(expiresAtStr).getTime();
  if (!Number.isFinite(exp)) return 0;
  const diff = exp - Date.now();
  return diff > 0 ? Math.ceil(diff / (1000 * 60 * 60 * 24)) : 0;
}

function formatPlanName(planId: string | null, explicitName?: string | null): string | null {
  if (explicitName) return explicitName;
  switch (planId) {
    case "trial_weekly":
    case "weekly":
      return "1 Week Trial Auto-Pay";
    case "monthly":
      return "1 Month Pass";
    case "quarterly":
      return "3 Months Booster Pass";
    case "half_yearly":
      return "6 Months Semester Pass";
    case "yearly":
      return "1 Year Super Pass";
    case "lifetime":
      return "Lifetime VIP Pass";
    default:
      return planId ? "VIP Pass" : null;
  }
}

export const SubscriptionContext = createContext<SubscriptionSnapshot | null>(null);

export const SubscriptionProvider: React.FC<{
  userProfile?: UserProfile | null;
  children: React.ReactNode;
}> = ({ userProfile, children }) => {
  const rawProfileId = userProfile?.id || (userProfile as any)?.uid || null;
  // Guests carry the sentinel id "guest" — never query Supabase with it
  // (user_id=eq.guest returns 400, the summary RPC 401s as anon).
  const profileId = isRealUserId(rawProfileId) ? rawProfileId : null;
  const isMounted = useRef(true);
  const skipSelfDispatchRef = useRef(false);
  const fetchInFlightRef = useRef(false);
  const fetchPendingRef = useRef(false);
  const expiresAtRef = useRef<string | null>(null);

  const [state, setState] = useState<Omit<SubscriptionSnapshot, "refresh">>(() => {
    const hasValidLocalExpiry = userProfile?.premiumUntil
      ? Date.parse(userProfile.premiumUntil) > Date.now()
      : userProfile?.premiumPlan === "lifetime";
    const initialIsPremium = Boolean(userProfile?.isPremium && hasValidLocalExpiry);
    return {
      state: initialIsPremium ? "ACTIVE" : "FREE",
      isPremium: initialIsPremium,
      planId: initialIsPremium ? userProfile?.premiumPlan || null : null,
      planName: initialIsPremium ? formatPlanName(userProfile?.premiumPlan || null) : null,
      startsAt: null,
      expiresAt: initialIsPremium ? userProfile?.premiumUntil || null : null,
      daysLeft: initialIsPremium ? calculateDaysLeft(userProfile?.premiumUntil || null) : 0,
      isInRenewalWindow: false,
      renewalWindowDays: DEFAULT_RENEWAL_WINDOW_DAYS,
      orders: [],
      isLoading: Boolean(profileId),
      lastChecked: Date.now(),
    };
  });

  useEffect(() => {
    expiresAtRef.current = state.expiresAt;
  }, [state.expiresAt]);

  const syncLocalProfileMirror = useCallback(
    (next: Omit<SubscriptionSnapshot, "refresh">) => {
      const currentProf = loadUserProfile();
      if (!currentProf) return;

      const changed =
        Boolean(currentProf.isPremium) !== next.isPremium ||
        (currentProf.premiumPlan || null) !== (next.planId || null) ||
        !sameTimestamp(currentProf.premiumUntil, next.expiresAt);

      if (changed) {
        const patched: UserProfile = {
          ...currentProf,
          isPremium: next.isPremium,
          premiumPlan: next.isPremium ? next.planId || undefined : undefined,
          premiumUntil: next.isPremium ? next.expiresAt || undefined : undefined,
        };
        saveUserProfile(patched);
        skipSelfDispatchRef.current = true;
        try {
          window.dispatchEvent(new CustomEvent("disha_subscription_updated", { detail: next }));
        } finally {
          skipSelfDispatchRef.current = false;
        }
      }
    },
    []
  );

  const fetchSubscriptionOnce = useCallback(async () => {
    if (!isMounted.current) return;

    if (!profileId) {
      const guestState: Omit<SubscriptionSnapshot, "refresh"> = {
        state: "FREE",
        isPremium: false,
        planId: null,
        planName: null,
        startsAt: null,
        expiresAt: null,
        daysLeft: 0,
        isInRenewalWindow: false,
        renewalWindowDays: DEFAULT_RENEWAL_WINDOW_DAYS,
        orders: [],
        isLoading: false,
        lastChecked: Date.now(),
      };
      setState(guestState);
      try {
        localStorage.removeItem(CACHE_KEY_SUBSCRIPTION);
      } catch {}
      invalidateEntitlementRpcCaches();
      return;
    }

    if (!isSupabaseConfigured()) {
      setState((prev) => ({ ...prev, isLoading: false, lastChecked: Date.now() }));
      return;
    }

    // Authenticated-only RPCs must never be called with the anon key
    // (session not restored / expired) — that surfaces as permission denied
    // and cascades into fallback queries. The auth-state listener re-runs
    // this once a real session exists.
    if (!(await hasSupabaseSession())) {
      setState((prev) => ({ ...prev, isLoading: false }));
      return;
    }

    try {
      // 1. Primary Single-Source-of-Truth RPC (shared in-flight + 15s TTL cache)
      const { data: rpcData, error: rpcErr } = await fetchStudentSubscriptionSummaryShared();
      if (!rpcErr && rpcData && typeof rpcData === "object") {
        const d = rpcData as any;
        const isPremium = Boolean(d.is_premium);
        const expiresAt = d.expires_at || null;
        const planId = d.plan_id || null;
        const renewalDays = Number(d.renewal_window_days || DEFAULT_RENEWAL_WINDOW_DAYS);
        const daysLeft = Number(d.days_left ?? calculateDaysLeft(expiresAt));

        const next: Omit<SubscriptionSnapshot, "refresh"> = {
          state: (d.state as SubscriptionLifecycleState) || (isPremium ? "ACTIVE" : "FREE"),
          isPremium,
          planId,
          planName: formatPlanName(planId, d.plan_name),
          startsAt: d.starts_at || null,
          expiresAt,
          daysLeft,
          isInRenewalWindow: Boolean(d.is_in_renewal_window),
          renewalWindowDays: renewalDays,
          orders: Array.isArray(d.orders) ? d.orders : [],
          isLoading: false,
          lastChecked: Date.now(),
        };

        if (isMounted.current) {
          setState((prev) => {
            if (
              !prev.isLoading &&
              prev.state === next.state &&
              prev.isPremium === next.isPremium &&
              prev.planId === next.planId &&
              prev.planName === next.planName &&
              prev.startsAt === next.startsAt &&
              prev.expiresAt === next.expiresAt &&
              prev.daysLeft === next.daysLeft &&
              prev.isInRenewalWindow === next.isInRenewalWindow &&
              prev.renewalWindowDays === next.renewalWindowDays &&
              prev.orders.length === next.orders.length &&
              prev.orders.every((o, i) => {
                const n = next.orders[i];
                if (!o || !n) return o === n;
                return (
                  o.order_id === n.order_id &&
                  o.plan_id === n.plan_id &&
                  o.amount === n.amount &&
                  o.currency === n.currency &&
                  o.status === n.status &&
                  o.cf_payment_id === n.cf_payment_id &&
                  o.payment_method === n.payment_method &&
                  o.paid_at === n.paid_at &&
                  o.created_at === n.created_at
                );
              })
            ) {
              return prev;
            }
            return next;
          });
          try {
            if (isPremium) {
              localStorage.setItem(CACHE_KEY_SUBSCRIPTION, JSON.stringify(next));
            } else {
              localStorage.removeItem(CACHE_KEY_SUBSCRIPTION);
            }
          } catch {}
          syncLocalProfileMirror(next);
          syncEntitlementSnapshotFromServer().catch(() => {});
        }
        return;
      }

      // 2. Fallback direct query if RPC not yet deployed (cached 1h to avoid repeated app_settings reads)
      let renewalDays = DEFAULT_RENEWAL_WINDOW_DAYS;
      let hasCachedRenewal = false;
      if (typeof localStorage !== "undefined") {
        try {
          const cachedRaw = localStorage.getItem("disha_renewal_window_cache_v1");
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed && Number.isFinite(Number(parsed.days)) && Date.now() - Number(parsed.ts || 0) < 60 * 60 * 1000) {
              renewalDays = Number(parsed.days);
              hasCachedRenewal = true;
            }
          }
        } catch {}
      }
      if (!hasCachedRenewal) {
        const { data: setRow } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "subscription_renewal_window_days")
          .maybeSingle();
        if (setRow?.value && Number.isFinite(Number(setRow.value))) {
          renewalDays = Number(setRow.value);
        }
        if (typeof localStorage !== "undefined") {
          try {
            localStorage.setItem("disha_renewal_window_cache_v1", JSON.stringify({ days: renewalDays, ts: Date.now() }));
          } catch {}
        }
      }

      const { data: sub, error: subErr } = await supabase
        .from("user_subscriptions")
        .select("id, plan_id, status, starts_at, expires_at")
        .eq("user_id", profileId)
        .eq("status", "active")
        .gt("expires_at", new Date().toISOString())
        .order("expires_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!subErr && sub) {
        const daysLeft = calculateDaysLeft(sub.expires_at);
        const next: Omit<SubscriptionSnapshot, "refresh"> = {
          state: daysLeft <= renewalDays ? "EXPIRING" : "ACTIVE",
          isPremium: true,
          planId: sub.plan_id,
          planName: formatPlanName(sub.plan_id),
          startsAt: sub.starts_at || null,
          expiresAt: sub.expires_at,
          daysLeft,
          isInRenewalWindow: daysLeft <= renewalDays,
          renewalWindowDays: renewalDays,
          orders: [],
          isLoading: false,
          lastChecked: Date.now(),
        };
        if (isMounted.current) {
          setState((prev) =>
            !prev.isLoading &&
            prev.state === next.state &&
            prev.isPremium === next.isPremium &&
            prev.planId === next.planId &&
            prev.expiresAt === next.expiresAt &&
            prev.daysLeft === next.daysLeft &&
            prev.isInRenewalWindow === next.isInRenewalWindow &&
            prev.renewalWindowDays === next.renewalWindowDays
              ? prev
              : next
          );
          try {
            localStorage.setItem(CACHE_KEY_SUBSCRIPTION, JSON.stringify(next));
          } catch {}
          syncLocalProfileMirror(next);
          syncEntitlementSnapshotFromServer().catch(() => {});
        }
        return;
      }

      const { data: prof } = await supabase
        .from("profiles")
        .select("is_premium, premium_plan, premium_until, vip_expiry")
        .eq("id", profileId)
        .maybeSingle();

      const expiryStr = prof?.premium_until || prof?.vip_expiry || null;
      const isValidFutureExpiry = expiryStr ? new Date(expiryStr).getTime() > Date.now() : false;

      if (prof?.is_premium && isValidFutureExpiry) {
        const daysLeft = calculateDaysLeft(expiryStr);
        const next: Omit<SubscriptionSnapshot, "refresh"> = {
          state: daysLeft <= renewalDays ? "EXPIRING" : "ACTIVE",
          isPremium: true,
          planId: prof.premium_plan || "vip",
          planName: formatPlanName(prof.premium_plan || "vip"),
          startsAt: null,
          expiresAt: expiryStr,
          daysLeft,
          isInRenewalWindow: daysLeft <= renewalDays,
          renewalWindowDays: renewalDays,
          orders: [],
          isLoading: false,
          lastChecked: Date.now(),
        };
        if (isMounted.current) {
          setState((prev) =>
            !prev.isLoading &&
            prev.state === next.state &&
            prev.isPremium === next.isPremium &&
            prev.planId === next.planId &&
            prev.expiresAt === next.expiresAt &&
            prev.daysLeft === next.daysLeft &&
            prev.isInRenewalWindow === next.isInRenewalWindow &&
            prev.renewalWindowDays === next.renewalWindowDays
              ? prev
              : next
          );
          try {
            localStorage.setItem(CACHE_KEY_SUBSCRIPTION, JSON.stringify(next));
          } catch {}
          syncLocalProfileMirror(next);
          syncEntitlementSnapshotFromServer().catch(() => {});
        }
        return;
      }

      const freeNext: Omit<SubscriptionSnapshot, "refresh"> = {
        state: "FREE",
        isPremium: false,
        planId: null,
        planName: null,
        startsAt: null,
        expiresAt: null,
        daysLeft: 0,
        isInRenewalWindow: false,
        renewalWindowDays: renewalDays,
        orders: [],
        isLoading: false,
        lastChecked: Date.now(),
      };
      if (isMounted.current) {
        setState((prev) =>
          !prev.isLoading &&
          prev.state === "FREE" &&
          !prev.isPremium &&
          prev.planId === null &&
          prev.expiresAt === null &&
          prev.renewalWindowDays === renewalDays &&
          prev.orders.length === 0
            ? prev
            : freeNext
        );
        try {
          localStorage.removeItem(CACHE_KEY_SUBSCRIPTION);
        } catch {}
        syncLocalProfileMirror(freeNext);
      }
    } catch (err) {
      console.warn("[SubscriptionContext] Check error:", err);
      if (isMounted.current) {
        setState((prev) => ({ ...prev, isLoading: false }));
      }
    }
  }, [profileId, syncLocalProfileMirror]);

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
    isMounted.current = true;
    fetchSubscription();

    // Zero-Realtime design (10k MAU on Supabase Free 200-socket cap):
    // Do not hold a persistent subscription WebSocket per student.
    // PremiumUpgradeModal opens a short-lived socket while checkout is active;
    // purchases also dispatch disha_subscription_updated to refresh immediately.
    const channel: any = null;

    let lastFocusRefreshTs = 0;
    const onExternalRefresh = (e?: Event) => {
      if (skipSelfDispatchRef.current) return;
      const detail = (e as CustomEvent | undefined)?.detail;
      if (detail?.source === "entitlement_engine") return;
      invalidateEntitlementRpcCaches();
      fetchSubscription();
    };
    const onFocusRefresh = () => {
      if (skipSelfDispatchRef.current) return;
      const now = Date.now();
      if (now - lastFocusRefreshTs < 5 * 60_000) return;
      lastFocusRefreshTs = now;
      fetchSubscription();
    };
    window.addEventListener("disha_subscription_updated", onExternalRefresh);
    window.addEventListener("disha2020-user-tier-updated", onExternalRefresh);
    window.addEventListener("focus", onFocusRefresh);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (expiresAtRef.current && new Date(expiresAtRef.current).getTime() <= Date.now()) {
        fetchSubscription();
      }
    }, 30000);

    return () => {
      isMounted.current = false;
      if (channel && typeof (supabase as any)?.removeChannel === "function") {
        Promise.resolve((supabase as any).removeChannel(channel)).catch(() => {});
      }
      window.removeEventListener("disha_subscription_updated", onExternalRefresh);
      window.removeEventListener("disha2020-user-tier-updated", onExternalRefresh);
      window.removeEventListener("focus", onFocusRefresh);
      clearInterval(interval);
    };
  }, [profileId, fetchSubscription]);

  const providerValue = useMemo<SubscriptionSnapshot>(
    () => ({ ...state, refresh: fetchSubscription }),
    [state, fetchSubscription]
  );

  return (
    <SubscriptionContext.Provider value={providerValue}>
      {children}
    </SubscriptionContext.Provider>
  );
};

export function useSubscriptionContext(): SubscriptionSnapshot | null {
  return useContext(SubscriptionContext);
}
