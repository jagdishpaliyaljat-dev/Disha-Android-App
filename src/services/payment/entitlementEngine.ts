import { supabase, isSupabaseConfigured, isRealUserId } from "../../lib/supabase";
import { hasSupabaseSession } from "../../lib/supabaseGuards";
import { UserProfile } from "../../types";
import { loadUserProfile } from "../../utils/userProfileStorage";
import {
  canAccess,
  isUserActivePremium,
  getLocalFeatureRules,
  fetchFeatureRulesFromCloud,
  syncEntitlementSnapshotFromServer,
  fetchStudentSubscriptionSummaryShared,
  AccessCheckResult,
  AccessCheckOptions,
  FeatureAccessRule,
} from "./featureAccessService";
import {
  fetchFreePlanConfig,
  fetchSubscriptionPlans,
  getLocalFreePlanConfig,
  getLocalSubscriptionPlans,
  getLocalFeatureMatrix,
} from "./planManagementService";
import { verifyCashfreeOrder, verifyCashfreeSubscription } from "./cashfreeService";
import type { SubscriptionLifecycleState } from "../../contexts/SubscriptionContext";

export interface UserSubscriptionInfo {
  state: SubscriptionLifecycleState;
  isPremium: boolean;
  planId: string | null;
  expiresAt: string | null;
  daysLeft: number;
}

/**
 * 1. Returns the authoritative subscription status for the current user.
 */
export async function getUserSubscription(
  userProfile?: UserProfile | null
): Promise<UserSubscriptionInfo> {
  const profile = userProfile !== undefined ? userProfile : loadUserProfile();
  if (isSupabaseConfigured() && isRealUserId(profile?.id) && (await hasSupabaseSession())) {
    try {
      const { data, error } = await fetchStudentSubscriptionSummaryShared();
      if (!error && data && typeof data === "object") {
        const d = data as any;
        return {
          state: (d.state as SubscriptionLifecycleState) || (d.is_premium ? "ACTIVE" : "FREE"),
          isPremium: Boolean(d.is_premium),
          planId: d.plan_id || null,
          expiresAt: d.expires_at || null,
          daysLeft: Number(d.days_left || 0),
        };
      }
    } catch {}
  }
  const active = isUserActivePremium(profile);
  const exp = profile?.premiumUntil || null;
  const daysLeft = exp ? Math.max(0, Math.ceil((Date.parse(exp) - Date.now()) / 86400_000)) : 0;
  return {
    state: active ? (daysLeft > 0 && daysLeft <= 7 ? "EXPIRING" : "ACTIVE") : "FREE",
    isPremium: active,
    planId: active ? profile?.premiumPlan || null : null,
    expiresAt: active ? exp : null,
    daysLeft,
  };
}

/**
 * 2. Computes effective entitlement map across all configured features.
 */
export function getUserEntitlements(
  userProfile?: UserProfile | null,
  options?: AccessCheckOptions
): Record<string, AccessCheckResult> {
  const rules = getLocalFeatureRules();
  const result: Record<string, AccessCheckResult> = {};
  for (const key of Object.keys(rules)) {
    result[key] = canAccess(key, userProfile, options);
  }
  return result;
}

/**
 * 3. Evaluates whether a user can access a specific feature (fail-closed).
 */
export function canAccessFeature(
  featureKey: string,
  userProfile?: UserProfile | null,
  options?: AccessCheckOptions
): AccessCheckResult {
  return canAccess(featureKey, userProfile, options);
}

/**
 * 4. Returns effective daily/monthly usage limits and remaining quota for a feature.
 */
export function getFeatureUsageLimit(
  featureKey: string,
  userProfile?: UserProfile | null
): {
  isUnlimited: boolean;
  dailyLimit: number | null;
  monthlyLimit: number | null;
  usedToday: number;
  usedMonth: number;
  remainingToday: number | null;
  remainingMonth: number | null;
} {
  const access = canAccess(featureKey, userProfile);
  return {
    isUnlimited: Boolean(access.isUnlimited),
    dailyLimit: access.dailyLimit ?? null,
    monthlyLimit: access.monthlyLimit ?? null,
    usedToday: access.usedToday ?? 0,
    usedMonth: access.usedMonth ?? 0,
    remainingToday: access.remainingToday ?? null,
    remainingMonth: access.remainingMonth ?? null,
  };
}

/**
 * 5. Checks whether a subscription has expired and returns remaining days.
 */
export function checkSubscriptionExpiry(userProfile?: UserProfile | null): {
  isExpired: boolean;
  isActive: boolean;
  expiresAt: string | null;
  daysLeft: number;
} {
  const profile = userProfile !== undefined ? userProfile : loadUserProfile();
  const expiresAt = profile?.premiumUntil || null;
  if (!profile?.isPremium) {
    return { isExpired: false, isActive: false, expiresAt, daysLeft: 0 };
  }
  if (!expiresAt) {
    const isLife = profile.premiumPlan === "lifetime";
    return { isExpired: !isLife, isActive: isLife, expiresAt: null, daysLeft: isLife ? 3650 : 0 };
  }
  const ts = Date.parse(expiresAt);
  const active = Number.isFinite(ts) && ts > Date.now();
  const daysLeft = active ? Math.ceil((ts - Date.now()) / 86400_000) : 0;
  return { isExpired: !active, isActive: active, expiresAt, daysLeft };
}

/**
 * 6. Activates a subscription ONLY via server-side Cashfree verification.
 */
export async function activateSubscription(
  orderOrSubscriptionId: string,
  isAutoPay: boolean = false
): Promise<{ success: boolean; isPremium?: boolean; planId?: string; error?: string }> {
  const res = isAutoPay
    ? await verifyCashfreeSubscription(orderOrSubscriptionId)
    : await verifyCashfreeOrder(orderOrSubscriptionId);

  if (res.success || res.isPremium) {
    await refreshUserEntitlements();
  }
  return res;
}

/**
 * 7. Revokes a student's subscription via authorized Admin RPC.
 */
export async function revokeSubscription(
  targetUserId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: "Supabase not configured" };
  }
  try {
    const { error } = await supabase.rpc("admin_revoke_user_subscription", {
      p_target_user_id: targetUserId,
      p_notes: reason || "Admin revocation",
    });
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Revocation failed" };
  }
}

/**
 * 8. Refreshes all plan configs, feature rules, and user entitlements from Supabase.
 */
export async function refreshUserEntitlements(): Promise<{
  synced: boolean;
  isPremium?: boolean;
}> {
  const [, , , snap] = await Promise.all([
    fetchFreePlanConfig().catch(() => null),
    fetchFeatureRulesFromCloud().catch(() => null),
    fetchSubscriptionPlans().catch(() => null),
    syncEntitlementSnapshotFromServer().catch(() => ({ synced: false })),
  ]);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("disha_subscription_updated", {
        detail: { ...snap, source: "entitlement_engine" },
      })
    );
  }
  return snap;
}

/**
 * 9. Validates whether a given plan ID is permitted to access a specific feature.
 */
export function validatePlanPermissions(
  planId: string | null | undefined,
  featureKey: string
): { allowed: boolean; reason: string } {
  const rules = getLocalFeatureRules();
  const rule = rules[featureKey];
  if (!rule) return { allowed: false, reason: "unknown_feature_denied" };
  if (!rule.is_enabled || rule.access_level === "disabled") {
    return { allowed: false, reason: "feature_disabled_globally" };
  }

  if (!planId || planId === "free") {
    if (rule.access_level === "premium") {
      return { allowed: false, reason: "locked_premium_only" };
    }
    const freeCfg = getLocalFreePlanConfig();
    const checked = Array.isArray(freeCfg.accessibleFeatures) && freeCfg.accessibleFeatures.includes(featureKey);
    return {
      allowed: checked,
      reason: checked ? "free_plan_allowed" : "locked_free_plan_unchecked",
    };
  }

  const matrixRule = getLocalFeatureMatrix().find((r) => r.featureKey === featureKey);
  if (matrixRule?.tierOverrides?.[planId]?.allowed === false) {
    return { allowed: false, reason: "locked_plan_upgrade_required" };
  }
  const plan = getLocalSubscriptionPlans().find((p) => p.id === planId);
  if (plan?.featurePermissions?.[featureKey]?.allowed === false) {
    return { allowed: false, reason: "locked_plan_upgrade_required" };
  }
  return { allowed: true, reason: "plan_allowed" };
}

/**
 * 10. Returns the effective merged configuration for a feature.
 */
export function getEffectiveFeatureConfiguration(
  featureKey: string
): (FeatureAccessRule & { freeIncluded: boolean }) | null {
  const rules = getLocalFeatureRules();
  const rule = rules[featureKey];
  if (!rule) return null;
  const freeCfg = getLocalFreePlanConfig();
  const freeIncluded =
    rule.is_enabled &&
    rule.access_level !== "disabled" &&
    rule.access_level !== "premium" &&
    Array.isArray(freeCfg.accessibleFeatures) &&
    freeCfg.accessibleFeatures.includes(featureKey);
  return {
    ...rule,
    freeIncluded,
  };
}
