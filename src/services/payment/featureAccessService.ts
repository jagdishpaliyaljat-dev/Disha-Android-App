import { supabase, isSupabaseConfigured, isRealUserId } from "../../lib/supabase";
import { hasSupabaseSession, sameTimestamp } from "../../lib/supabaseGuards";
import { UserProfile } from "../../types";
import { loadUserProfile } from "../../utils/userProfileStorage";
import {
  DEFAULT_FEATURE_MATRIX,
  DEFAULT_FREE_PLAN_CONFIG,
  getLocalFeatureMatrix,
  getLocalFreePlanConfig,
  getLocalSubscriptionPlans,
  saveFeatureMatrixRule,
  fetchFreePlanConfig,
  markFreePlanConfigSynced,
  syncFreePlanToFeatureMatrix,
  updateLocalMatrixRuleSync,
} from "./planManagementService";
import type { FeatureMatrixRule, FreePlanConfig } from "../../types/planManagement";
import { getLocalMonetizationConfig } from "./premiumConfigService";

export interface FeatureAccessRule {
  feature_key: string;
  category?: string;
  title_hi: string;
  title_en: string;
  access_level: "free" | "premium" | "both" | "disabled";
  free_daily_limit: number | null;
  daily_limit?: number | null;
  monthly_limit?: number | null;
  upgrade_required?: boolean;
  custom_lock_message?: string | null;
  is_enabled: boolean;
  sort_order: number;
}

export const DEFAULT_FEATURE_RULES: Record<string, FeatureAccessRule> = DEFAULT_FEATURE_MATRIX.reduce(
  (acc, item) => {
    acc[item.featureKey] = {
      feature_key: item.featureKey,
      category: item.category,
      title_hi: item.titleHi,
      title_en: item.titleEn,
      access_level: item.accessLevel as any,
      free_daily_limit: item.dailyLimit,
      daily_limit: item.dailyLimit,
      monthly_limit: item.monthlyLimit,
      upgrade_required: item.upgradeRequired,
      custom_lock_message: item.customLockMessage,
      is_enabled: item.isEnabled,
      sort_order: item.sortOrder,
    };
    return acc;
  },
  {} as Record<string, FeatureAccessRule>
);

const STORAGE_KEY_FEATURES = "disha_feature_access_rules_v1";
const STORAGE_KEY_USAGE_PREFIX = "disha_usage_";
const STORAGE_KEY_MONTHLY_PREFIX = "disha_m_usage_";

let inMemoryRules: Record<string, FeatureAccessRule> = { ...DEFAULT_FEATURE_RULES };
const inMemoryUsage: Record<string, number> = {};
const processedIdempotencyKeys = new Set<string>();
let serverBookmarkCountCache: number | null = null;

function isTestEnvironment(): boolean {
  return typeof process !== "undefined" && Boolean(process.env.VITEST || process.env.NODE_ENV === "test");
}

export function resetUsageCountersForTesting(): void {
  Object.keys(inMemoryUsage).forEach((k) => delete inMemoryUsage[k]);
  processedIdempotencyKeys.clear();
  serverBookmarkCountCache = null;
}

/**
 * Compute next daily reset (midnight IST) and monthly reset (1st of next month IST)
 */
export function getQuotaResetBoundaries(nowMs: number = Date.now()): {
  todayKey: string;
  monthKey: string;
  resetDailyAt: string;
  resetMonthlyAt: string;
} {
  // Use Asia/Kolkata (+05:30) consistently with SQL RPCs
  const istOffsetMs = 5.5 * 3600 * 1000;
  const istDate = new Date(nowMs + istOffsetMs);
  const yyyy = istDate.getUTCFullYear();
  const mm = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(istDate.getUTCDate()).padStart(2, "0");

  const nextMidnightUtcMs = Date.UTC(yyyy, istDate.getUTCMonth(), istDate.getUTCDate() + 1) - istOffsetMs;
  const nextMonthUtcMs = Date.UTC(yyyy, istDate.getUTCMonth() + 1, 1) - istOffsetMs;

  return {
    todayKey: `${yyyy}-${mm}-${dd}`,
    monthKey: `${yyyy}-${mm}`,
    resetDailyAt: new Date(nextMidnightUtcMs).toISOString(),
    resetMonthlyAt: new Date(nextMonthUtcMs).toISOString(),
  };
}

export function setLocalFeatureRule(rule: FeatureAccessRule): void {
  inMemoryRules[rule.feature_key] = rule;
  updateLocalMatrixRuleSync({
    featureKey: rule.feature_key,
    accessLevel: rule.access_level,
    isEnabled: rule.is_enabled,
    dailyLimit: rule.daily_limit !== undefined ? rule.daily_limit : rule.free_daily_limit,
    monthlyLimit: rule.monthly_limit ?? null,
    upgradeRequired: rule.upgrade_required ?? rule.access_level === "premium",
    customLockMessage: rule.custom_lock_message ?? null,
  });
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_FEATURES, JSON.stringify(inMemoryRules));
    } catch {}
  }
}

export function getLocalFeatureRules(): Record<string, FeatureAccessRule> {
  const matrix = getLocalFeatureMatrix();
  const matrixMap: Record<string, FeatureAccessRule> = {};
  for (const item of matrix) {
    matrixMap[item.featureKey] = {
      feature_key: item.featureKey,
      category: item.category,
      title_hi: item.titleHi,
      title_en: item.titleEn,
      access_level: item.accessLevel as any,
      free_daily_limit: item.dailyLimit,
      daily_limit: item.dailyLimit,
      monthly_limit: item.monthlyLimit,
      upgrade_required: item.upgradeRequired,
      custom_lock_message: item.customLockMessage,
      is_enabled: item.isEnabled,
      sort_order: item.sortOrder,
    };
  }

  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_FEATURES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          inMemoryRules = { ...DEFAULT_FEATURE_RULES, ...parsed, ...matrixMap };
          return inMemoryRules;
        }
      }
    } catch {}
  }
  inMemoryRules = { ...DEFAULT_FEATURE_RULES, ...inMemoryRules, ...matrixMap };
  return inMemoryRules;
}

const FEATURE_RULES_CACHE_TTL_MS = 30 * 60_000;
const FEATURE_RULES_CACHE_TS_KEY = "disha_feature_rules_fetched_at_v1";
let lastFeatureRulesFetchTs = 0;
let featureRulesInFlight: Promise<Record<string, FeatureAccessRule>> | null = null;

export function invalidateFeatureRulesCache(): void {
  lastFeatureRulesFetchTs = 0;
  featureRulesInFlight = null;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(FEATURE_RULES_CACHE_TS_KEY);
    } catch {}
  }
}

export async function fetchFeatureRulesFromCloud(options?: {
  force?: boolean;
}): Promise<Record<string, FeatureAccessRule>> {
  if (!isSupabaseConfigured()) return getLocalFeatureRules();
  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force) {
    let cachedTs = lastFeatureRulesFetchTs;
    if (!cachedTs && typeof localStorage !== "undefined") {
      try {
        const raw = Number(localStorage.getItem(FEATURE_RULES_CACHE_TS_KEY) || 0);
        if (Number.isFinite(raw) && raw > 0) {
          cachedTs = raw;
          lastFeatureRulesFetchTs = raw;
        }
      } catch {}
    }
    if (cachedTs > 0 && now - cachedTs < FEATURE_RULES_CACHE_TTL_MS) {
      return getLocalFeatureRules();
    }
    if (featureRulesInFlight) {
      return featureRulesInFlight;
    }
  }

  const req = (async (): Promise<Record<string, FeatureAccessRule>> => {
    try {
      let data: any[] | null = null;
      let error: any = null;

      if (!force) {
        try {
          const { getR2PublicConfig } = await import("../../utils/r2PublicConfig");
          const bundle = await getR2PublicConfig();
          if (bundle && Array.isArray(bundle.featureAccess) && bundle.featureAccess.length > 0) {
            data = bundle.featureAccess;
          }
        } catch {}
      }

      if (!data) {
        const res = await supabase
          .from("feature_access")
          .select("feature_key,category,title_hi,title_en,access_level,daily_limit,free_daily_limit,monthly_limit,upgrade_required,custom_lock_message,is_enabled,sort_order")
          .order("sort_order", { ascending: true });
        data = res.data as any[] | null;
        error = res.error;
      }

      if (!error && Array.isArray(data) && data.length > 0) {
        const map: Record<string, FeatureAccessRule> = {};
        for (const row of data) {
          map[row.feature_key] = {
            feature_key: row.feature_key,
            category: row.category,
            title_hi: row.title_hi,
            title_en: row.title_en,
            access_level: row.access_level as any,
            free_daily_limit: row.daily_limit !== undefined ? row.daily_limit : row.free_daily_limit,
            daily_limit: row.daily_limit !== undefined ? row.daily_limit : row.free_daily_limit,
            monthly_limit: row.monthly_limit,
            upgrade_required: Boolean(row.upgrade_required),
            custom_lock_message: row.custom_lock_message,
            is_enabled: Boolean(row.is_enabled),
            sort_order: Number(row.sort_order ?? 0),
          };
        }
        inMemoryRules = { ...DEFAULT_FEATURE_RULES, ...map };
        lastFeatureRulesFetchTs = Date.now();
        if (typeof localStorage !== "undefined") {
          try {
            localStorage.setItem(STORAGE_KEY_FEATURES, JSON.stringify(inMemoryRules));
            localStorage.setItem(FEATURE_RULES_CACHE_TS_KEY, String(lastFeatureRulesFetchTs));
          } catch {}
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("disha_features_updated", { detail: inMemoryRules }));
        }
        return inMemoryRules;
      }
    } catch (err) {
      console.warn("[featureAccessService] Cloud fetch error:", err);
    }
    return getLocalFeatureRules();
  })().finally(() => {
    featureRulesInFlight = null;
  });

  featureRulesInFlight = req;
  return req;
}

export async function saveFeatureRuleToCloud(
  rule: FeatureAccessRule
): Promise<{ success: boolean; error?: string }> {
  inMemoryRules[rule.feature_key] = { ...rule };
  lastFeatureRulesFetchTs = Date.now();
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_FEATURES, JSON.stringify(inMemoryRules));
      localStorage.setItem(FEATURE_RULES_CACHE_TS_KEY, String(lastFeatureRulesFetchTs));
    } catch {}
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha_features_updated", { detail: inMemoryRules }));
  }

  saveFeatureMatrixRule(
    {
      featureKey: rule.feature_key,
      category: (rule.category as any) || "general",
      titleHi: rule.title_hi,
      titleEn: rule.title_en,
      accessLevel: rule.access_level,
      dailyLimit: rule.daily_limit !== undefined ? rule.daily_limit : rule.free_daily_limit,
      monthlyLimit: rule.monthly_limit !== undefined ? rule.monthly_limit : null,
      upgradeRequired: Boolean(rule.upgrade_required),
      customLockMessage: rule.custom_lock_message || null,
      isEnabled: rule.is_enabled,
      sortOrder: rule.sort_order,
    },
    "admin"
  ).catch(() => {});

  if (!isSupabaseConfigured()) return { success: true };

  try {
    const { error } = await supabase.from("feature_access").upsert(
      {
        feature_key: rule.feature_key,
        category: rule.category || "general",
        title_hi: rule.title_hi,
        title_en: rule.title_en,
        access_level: rule.access_level,
        daily_limit: rule.daily_limit !== undefined ? rule.daily_limit : rule.free_daily_limit,
        monthly_limit: rule.monthly_limit !== undefined ? rule.monthly_limit : null,
        free_daily_limit: rule.daily_limit !== undefined ? rule.daily_limit : rule.free_daily_limit,
        upgrade_required: Boolean(rule.upgrade_required),
        custom_lock_message: rule.custom_lock_message || null,
        is_enabled: rule.is_enabled,
        sort_order: rule.sort_order,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "feature_key" }
    );

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to update feature access" };
  }
}

/** Check local daily usage */
export function getLocalFeatureUsage(featureKey: string): number {
  const { todayKey } = getQuotaResetBoundaries();
  const key = `${STORAGE_KEY_USAGE_PREFIX}${featureKey}_${todayKey}`;
  if (typeof localStorage !== "undefined") {
    try {
      const val = localStorage.getItem(key);
      if (val !== null && val !== undefined) return Number(val) || 0;
    } catch {}
  }
  return inMemoryUsage[key] || 0;
}

/** Check local daily bonus granted via rewarded ads */
export function getLocalFeatureBonus(featureKey: string): number {
  const { todayKey } = getQuotaResetBoundaries();
  const key = `disha_feature_bonus_${featureKey}_${todayKey}`;
  if (typeof localStorage !== "undefined") {
    try {
      const val = localStorage.getItem(key);
      if (val !== null && val !== undefined) return Math.max(0, Number(val) || 0);
    } catch {}
  }
  return Math.max(0, inMemoryUsage[key] || 0);
}

/** Credit bonus daily quota (e.g., after watching a rewarded video ad) */
export function grantBonusDailyQuota(
  featureKey: string,
  bonusAmount: number,
  userId?: string | null,
  idempotencyKey?: string
): number {
  const safeBonus = Math.max(0, Math.floor(Number(bonusAmount) || 0));
  if (safeBonus <= 0) return getLocalFeatureBonus(featureKey);
  const { todayKey } = getQuotaResetBoundaries();
  const key = `disha_feature_bonus_${featureKey}_${todayKey}`;
  const nextBonus = getLocalFeatureBonus(featureKey) + safeBonus;
  inMemoryUsage[key] = nextBonus;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(key, String(nextBonus));
    } catch {}
  }
  if (!isTestEnvironment() && isSupabaseConfigured() && isRealUserId(userId)) {
    try {
      Promise.resolve(
        supabase.rpc("grant_daily_feature_bonus", {
          p_feature_key: featureKey,
          p_amount: safeBonus,
          p_idempotency_key: idempotencyKey || `bonus_${featureKey}_${todayKey}_${Date.now()}`,
        })
      ).catch(() => {});
    } catch {}
  }
  return nextBonus;
}

/** Check local monthly usage */
export function getLocalMonthlyUsage(featureKey: string): number {
  const { monthKey } = getQuotaResetBoundaries();
  const key = `${STORAGE_KEY_MONTHLY_PREFIX}${featureKey}_${monthKey}`;
  if (typeof localStorage !== "undefined") {
    try {
      const val = localStorage.getItem(key);
      if (val !== null && val !== undefined) return Number(val) || 0;
    } catch {}
  }
  return inMemoryUsage[key] || 0;
}

function setLocalCounters(featureKey: string, nextDaily: number, nextMonthly: number): void {
  const { todayKey, monthKey } = getQuotaResetBoundaries();
  const dailyKey = `${STORAGE_KEY_USAGE_PREFIX}${featureKey}_${todayKey}`;
  const monthlyKey = `${STORAGE_KEY_MONTHLY_PREFIX}${featureKey}_${monthKey}`;

  inMemoryUsage[dailyKey] = nextDaily;
  inMemoryUsage[monthlyKey] = nextMonthly;

  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(dailyKey, String(nextDaily));
      localStorage.setItem(monthlyKey, String(nextMonthly));
    } catch {}
  }
}

const ENTITLEMENT_RPC_CACHE_TTL_MS = 15 * 60_000;

type EntitlementSyncResult = {
  synced: boolean;
  configVersion?: number;
  isPremium?: boolean;
  planId?: string | null;
};

let entitlementSnapshotInFlight: Promise<EntitlementSyncResult> | null = null;
let entitlementSnapshotCache: { ts: number; result: EntitlementSyncResult } | null = null;

type SubscriptionSummaryRpcResult = { data: any; error: any };
let subscriptionSummaryInFlight: Promise<SubscriptionSummaryRpcResult> | null = null;
let subscriptionSummaryCache: { ts: number; result: SubscriptionSummaryRpcResult } | null = null;

type StudentBootStateResult = {
  authenticated: boolean;
  profileFlags: any | null;
  subscription: any | null;
  entitlement: any | null;
  unreadDirectCount: number;
};

let studentBootInFlight: Promise<StudentBootStateResult | null> | null = null;
let studentBootCache: { ts: number; result: StudentBootStateResult } | null = null;
let rawEntitlementCache: { ts: number; data: any } | null = null;

/** Clears entitlement, subscription & boot RPC caches (call on sign-out or after purchase). */
export function invalidateEntitlementRpcCaches(): void {
  entitlementSnapshotCache = null;
  entitlementSnapshotInFlight = null;
  subscriptionSummaryCache = null;
  subscriptionSummaryInFlight = null;
  studentBootCache = null;
  studentBootInFlight = null;
  rawEntitlementCache = null;
}

/**
 * Consolidated 15m-cached student boot state RPC:
 * Replaces separate profiles + subscription summary + entitlement snapshot + unread count calls with 1 HTTP round-trip.
 */
export async function fetchStudentBootStateShared(options?: {
  force?: boolean;
}): Promise<StudentBootStateResult | null> {
  if (isTestEnvironment() || !isSupabaseConfigured()) return null;
  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force && studentBootCache && now - studentBootCache.ts < ENTITLEMENT_RPC_CACHE_TTL_MS) {
    return studentBootCache.result;
  }
  if (!force && studentBootInFlight) {
    return studentBootInFlight;
  }
  studentBootInFlight = (async (): Promise<StudentBootStateResult | null> => {
    try {
      if (!(await hasSupabaseSession())) return null;
      const { data, error } = await supabase.rpc("get_student_boot_state");
      if (error || !data || typeof data !== "object") return null;
      const d = data as any;
      const ts = Date.now();
      const result: StudentBootStateResult = {
        authenticated: Boolean(d.authenticated),
        profileFlags: d.profile_flags || null,
        subscription: d.subscription || null,
        entitlement: d.entitlement || null,
        unreadDirectCount: Number(d.unread_direct_count || 0),
      };
      studentBootCache = { ts, result };
      if (result.subscription) {
        subscriptionSummaryCache = {
          ts,
          result: { data: result.subscription, error: null },
        };
      }
      if (result.entitlement) {
        rawEntitlementCache = { ts, data: result.entitlement };
      }
      return result;
    } catch {
      return null;
    }
  })().finally(() => {
    studentBootInFlight = null;
  });
  return studentBootInFlight;
}

/** Shared in-flight deduplicated + 15m cached wrapper for get_student_subscription_summary RPC. */
export async function fetchStudentSubscriptionSummaryShared(options?: {
  force?: boolean;
}): Promise<SubscriptionSummaryRpcResult> {
  const force = Boolean(options?.force);
  const now = Date.now();
  if (
    !force &&
    subscriptionSummaryCache &&
    now - subscriptionSummaryCache.ts < ENTITLEMENT_RPC_CACHE_TTL_MS
  ) {
    return subscriptionSummaryCache.result;
  }
  if (!force && subscriptionSummaryInFlight) {
    return subscriptionSummaryInFlight;
  }
  // Prefer consolidated boot RPC (populates subscription + entitlement + profile flags in 1 call)
  const boot = await fetchStudentBootStateShared(force ? { force: true } : undefined);
  if (boot?.subscription) {
    return { data: boot.subscription, error: null };
  }
  const req = Promise.resolve(supabase.rpc("get_student_subscription_summary"))
    .then((res) => {
      const normalized = { data: res?.data ?? null, error: res?.error ?? null };
      if (!normalized.error && normalized.data) {
        subscriptionSummaryCache = { ts: Date.now(), result: normalized };
      }
      return normalized;
    })
    .catch((err) => ({ data: null, error: err }))
    .finally(() => {
      if (subscriptionSummaryInFlight === req) {
        subscriptionSummaryInFlight = null;
      }
    });
  subscriptionSummaryInFlight = req;
  return req;
}

/** Sync server entitlement & usage snapshot into local cache (prevents stale offline override) */
export async function syncEntitlementSnapshotFromServer(options?: {
  force?: boolean;
}): Promise<EntitlementSyncResult> {
  if (isTestEnvironment() || !isSupabaseConfigured()) {
    return { synced: false };
  }
  const force = Boolean(options?.force);
  const now = Date.now();
  if (
    !force &&
    entitlementSnapshotCache &&
    now - entitlementSnapshotCache.ts < ENTITLEMENT_RPC_CACHE_TTL_MS
  ) {
    return entitlementSnapshotCache.result;
  }
  if (!force && entitlementSnapshotInFlight) {
    return entitlementSnapshotInFlight;
  }

  const run = (async (): Promise<EntitlementSyncResult> => {
    try {
      // Snapshot is per-user; without a session it can only return anonymous
      // data, so skip the round-trip entirely (startup/expired-token races).
      if (!(await hasSupabaseSession())) {
        return { synced: false };
      }
      let data: any = null;
      let error: any = null;
      if (!force && rawEntitlementCache && Date.now() - rawEntitlementCache.ts < ENTITLEMENT_RPC_CACHE_TTL_MS) {
        data = rawEntitlementCache.data;
      } else {
        const boot = await fetchStudentBootStateShared(force ? { force: true } : undefined);
        if (boot?.entitlement) {
          data = boot.entitlement;
        } else {
          const rpcRes = await supabase.rpc("get_my_entitlement_snapshot");
          data = rpcRes.data;
          error = rpcRes.error;
        }
      }
      if (error || !data) return { synced: false };

      const snap = data as any;
      if (snap.authenticated) {
        try {
          const currentProfile = loadUserProfile();
          if (currentProfile && currentProfile.id) {
            const nextIsPremium = Boolean(snap.is_premium);
            const nextPlanId = snap.plan_id ?? undefined;
            const nextUntil = snap.premium_until ?? undefined;
            if (
              Boolean(currentProfile.isPremium) !== nextIsPremium ||
              (currentProfile.premiumPlan || undefined) !== nextPlanId ||
              !sameTimestamp(currentProfile.premiumUntil, nextUntil)
            ) {
              const { saveUserProfile } = await import("../../utils/userProfileStorage");
              saveUserProfile({
                ...currentProfile,
                isPremium: nextIsPremium,
                premiumPlan: nextPlanId,
                premiumUntil: nextUntil,
              });
            }
          }
        } catch {}
      }
      if (snap.free_plan_config && typeof snap.free_plan_config === "object") {
        const cfg: FreePlanConfig = {
          ...DEFAULT_FREE_PLAN_CONFIG,
          ...snap.free_plan_config,
          syncSource: "cloud",
        };
        markFreePlanConfigSynced(cfg);
        syncFreePlanToFeatureMatrix(cfg);
        if (typeof localStorage !== "undefined") {
          try {
            localStorage.setItem("disha_free_plan_config_v2", JSON.stringify(cfg));
          } catch {}
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("disha_free_config_updated", { detail: cfg }));
        }
      }

      if (snap.global_usage_limit_config && typeof snap.global_usage_limit_config === "object") {
        if (typeof localStorage !== "undefined") {
          try {
            localStorage.setItem("disha_global_usage_limit_config", JSON.stringify(snap.global_usage_limit_config));
          } catch {}
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("disha_global_usage_config_updated", { detail: snap.global_usage_limit_config }));
        }
      }

      const usageToday = snap.usage_today || {};
      const usageMonth = snap.usage_month || {};
      const allKeys = new Set([...Object.keys(usageToday), ...Object.keys(usageMonth)]);
      allKeys.forEach((fk) => {
        setLocalCounters(fk, Number(usageToday[fk] || 0), Number(usageMonth[fk] || 0));
      });

      if (typeof snap.bookmark_count === "number") {
        serverBookmarkCountCache = snap.bookmark_count;
      }

      const result: EntitlementSyncResult = {
        synced: true,
        configVersion: Number(snap.config_version || 1),
        isPremium: Boolean(snap.is_premium),
        planId: snap.plan_id ?? null,
      };
      entitlementSnapshotCache = { ts: Date.now(), result };
      return result;
    } catch {
      return { synced: false };
    }
  })().finally(() => {
    if (entitlementSnapshotInFlight === run) {
      entitlementSnapshotInFlight = null;
    }
  });

  entitlementSnapshotInFlight = run;
  return run;
}

/** Increment daily and monthly usage (only call after entitlement confirmed) */
export async function trackFeatureUsage(
  featureKey: string,
  userId?: string | null,
  amount: number = 1,
  idempotencyKey?: string,
  options?: { skipServerRpc?: boolean }
): Promise<number> {
  if (idempotencyKey && processedIdempotencyKeys.has(`${featureKey}:${idempotencyKey}`)) {
    return getLocalFeatureUsage(featureKey);
  }
  if (idempotencyKey) {
    processedIdempotencyKeys.add(`${featureKey}:${idempotencyKey}`);
  }

  const safeAmount = Number.isFinite(amount) ? amount : 1;
  const step = Math.max(1, Math.floor(safeAmount));
  const nextDaily = getLocalFeatureUsage(featureKey) + step;
  const nextMonthly = getLocalMonthlyUsage(featureKey) + step;
  setLocalCounters(featureKey, nextDaily, nextMonthly);

  if (!options?.skipServerRpc && !isTestEnvironment() && isSupabaseConfigured() && isRealUserId(userId)) {
    try {
      Promise.resolve(
        supabase.rpc("consume_feature_quota", {
          p_feature_key: featureKey,
          p_amount: step,
          p_idempotency_key: idempotencyKey || null,
        })
      ).catch(() => {});
    } catch {}
  }

  return nextDaily;
}

export interface AccessCheckResult {
  allowed: boolean;
  reason?:
    | "premium"
    | "free_unlimited"
    | "daily_limit_available"
    | "daily_limit_exceeded"
    | "monthly_limit_exceeded"
    | "bookmark_limit_exceeded"
    | "locked_premium_only"
    | "locked_free_plan_unchecked"
    | "unknown_feature_denied"
    | "config_unavailable_fail_closed"
    | "disabled"
    | "active_session_protected"
    | "premium_program_off";
  freeDailyLimit?: number | null;
  dailyLimit?: number | null;
  monthlyLimit?: number | null;
  usedToday?: number;
  usedMonth?: number;
  remainingToday?: number | null;
  remainingMonth?: number | null;
  resetDailyAt?: string;
  resetMonthlyAt?: string;
  isUnlimited?: boolean;
  configVersion?: number;
  message?: string;
  rule?: FeatureAccessRule;
}

export interface AccessCheckOptions {
  isInActiveSession?: boolean;
  currentBookmarkCount?: number;
  freePlanOverride?: FreePlanConfig | null;
  failClosedOnMissingConfig?: boolean;
  requestedAmount?: number;
}

function getLocalStoredBookmarkCount(): number {
  if (serverBookmarkCountCache !== null) return serverBookmarkCountCache;
  if (typeof localStorage === "undefined") return 0;
  try {
    const raw = localStorage.getItem("disha_user_progress_v2") || localStorage.getItem("disha2020_progress");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return Object.values(parsed).filter((v: any) => Boolean(v?.bookmarked)).length;
      }
    }
  } catch {}
  return 0;
}

export function isUserActivePremium(profile?: UserProfile | null): boolean {
  if (!profile?.isPremium) return false;
  if (!profile?.premiumUntil) {
    // Only allow missing expiry if explicitly lifetime; otherwise fail closed against stale local flags
    return profile?.premiumPlan === "lifetime" || (profile as any)?.planId === "lifetime";
  }
  const ts = Date.parse(profile.premiumUntil);
  return Number.isFinite(ts) && ts > Date.now();
}

/**
 * Resolve authoritative Free Plan limits for a given feature key, obeying:
 * 1. Unlimited toggle (`unlimited: true` or `null` limit -> ignores numeric cap)
 * 2. Global Free Plan caps (`questionLimitDaily/Monthly`, `mockTestLimitDaily/Monthly`, `bookmarksMax`)
 * 3. Per-feature limits (`featureLimits[featureKey]`)
 */
function resolveFreeLimitsForFeature(
  featureKey: string,
  freeCfg: FreePlanConfig,
  rule: FeatureAccessRule
): { isUnlimited: boolean; dailyLimit: number | null; monthlyLimit: number | null } {
  const featLimit = freeCfg.featureLimits?.[featureKey];
  if (featLimit?.unlimited) {
    return { isUnlimited: true, dailyLimit: null, monthlyLimit: null };
  }

  let dailyLimit: number | null =
    featLimit?.daily !== undefined ? featLimit.daily : (rule.daily_limit !== undefined ? rule.daily_limit : rule.free_daily_limit);
  let monthlyLimit: number | null =
    featLimit?.monthly !== undefined ? featLimit.monthly : (rule.monthly_limit ?? null);

  if (featureKey === "pyq_practice" || featureKey === "mcq_practice") {
    dailyLimit = featLimit?.daily !== undefined ? featLimit.daily : freeCfg.questionLimitDaily;
    monthlyLimit = featLimit?.monthly !== undefined ? featLimit.monthly : freeCfg.questionLimitMonthly;
  } else if (featureKey === "mock_tests" || featureKey === "full_length_tests") {
    dailyLimit = featLimit?.daily !== undefined ? featLimit.daily : freeCfg.mockTestLimitDaily;
    monthlyLimit = featLimit?.monthly !== undefined ? featLimit.monthly : freeCfg.mockTestLimitMonthly;
  } else if (featureKey === "bookmarks") {
    dailyLimit = freeCfg.bookmarksMax;
    monthlyLimit = null;
  }

  const isUnlimited = dailyLimit === null && monthlyLimit === null;
  return { isUnlimited, dailyLimit, monthlyLimit };
}

/**
 * Central Single Source of Truth entitlement evaluator (FAIL-CLOSED).
 * Combines global feature rules + active Premium check (expiry-safe) + Dedicated Free Plan config.
 */
export function canAccess(
  featureKey: string,
  userProfile?: UserProfile | null,
  options?: AccessCheckOptions
): AccessCheckResult {
  // Active mid-flight test session protection (never kick out a student already taking a test)
  if (options?.isInActiveSession) {
    return { allowed: true, reason: "active_session_protected" };
  }

  const rules = getLocalFeatureRules();
  const rule = rules[featureKey] || DEFAULT_FEATURE_RULES[featureKey];

  // FAIL CLOSED for unknown or unmapped feature keys!
  if (!rule) {
    return {
      allowed: false,
      reason: "unknown_feature_denied",
      message: "अज्ञात या अप्रमाणित फ़ीचर एक्सेस अवरुद्ध है।",
    };
  }

  // Global disable applies even to Premium & VIP members
  if (!rule.is_enabled || rule.access_level === "disabled") {
    return {
      allowed: false,
      reason: "disabled",
      message: "यह सुविधा वर्तमान में व्यवस्थापक द्वारा अस्थायी रूप से बंद है।",
      rule,
    };
  }

  // Master monetization switch: while premium plans are OFF in the admin
  // panel, every feature (incl. Disha AI) stays completely free for all.
  if (!getLocalMonetizationConfig().vip_enabled) {
    return { allowed: true, reason: "premium_program_off", isUnlimited: true, rule };
  }

  // Global anti-abuse cap (applies across all tiers when enabled by Admin in UsageLimitConfigTab)
  if ((featureKey === "pyq_practice" || featureKey === "mcq_practice") && typeof localStorage !== "undefined") {
    try {
      const rawGlobal = localStorage.getItem("disha_global_usage_limit_config");
      if (rawGlobal) {
        const gCfg = JSON.parse(rawGlobal);
        const burstOn = Boolean(gCfg?.enableBurstProtection);
        const cap = Number(gCfg?.maxDailyQuestions);
        if (burstOn && Number.isFinite(cap) && cap > 0) {
          const usedGlobalToday = getLocalFeatureUsage(featureKey);
          if (usedGlobalToday >= cap) {
            return {
              allowed: false,
              reason: "daily_limit_exceeded",
              dailyLimit: cap,
              usedToday: usedGlobalToday,
              remainingToday: 0,
              message: `आज की अधिकतम वैश्विक सुरक्षा सीमा (${cap}) पूरी हो चुकी है।`,
              rule,
            };
          }
        }
      }
    } catch {}
  }

  const profile = userProfile !== undefined ? userProfile : loadUserProfile();
  const isPremiumActive = isUserActivePremium(profile);

  // Valid non-expired VIP/Premium subscriber: check plan-specific permissions/overrides
  if (isPremiumActive) {
    const activePlanId = profile?.premiumPlan || (profile as any)?.planId || null;
    if (activePlanId) {
      const matrixRule = getLocalFeatureMatrix().find((r) => r.featureKey === featureKey);
      const tierOverride = matrixRule?.tierOverrides?.[activePlanId];
      if (tierOverride && tierOverride.allowed === false) {
        return {
          allowed: false,
          reason: "locked_premium_only",
          message: `यह सुविधा आपके वर्तमान प्लान (${activePlanId}) में शामिल नहीं है। उच्च प्लान में अपग्रेड करें।`,
          rule,
        };
      }
      const activePlanObj = getLocalSubscriptionPlans().find((p) => p.id === activePlanId);
      const planPerm = activePlanObj?.featurePermissions?.[featureKey];
      if (planPerm && planPerm.allowed === false) {
        return {
          allowed: false,
          reason: "locked_premium_only",
          message: `यह सुविधा आपके वर्तमान प्लान (${activePlanObj?.hindiName || activePlanId}) में शामिल नहीं है। उच्च प्लान में अपग्रेड करें।`,
          rule,
        };
      }
    }
    return {
      allowed: true,
      reason: "premium",
      isUnlimited: true,
      rule,
    };
  }

  // Free Tier Evaluation (Authoritative source: FreePlanConfig + Feature Matrix access_level)
  const freeCfg = options?.freePlanOverride !== undefined ? options.freePlanOverride : getLocalFreePlanConfig();

  if (options?.failClosedOnMissingConfig && (!freeCfg || !Array.isArray(freeCfg.accessibleFeatures))) {
    return {
      allowed: false,
      reason: "config_unavailable_fail_closed",
      message: "प्लान नियम लोड नहीं हो सके। कृपया इंटरनेट कनेक्शन जांचें और पुनः प्रयास करें।",
      rule,
    };
  }

  // If Admin marked this feature as Premium-only in the Feature Matrix (and we're not simulating a custom Free draft),
  // fail closed for Free users even if local free_plan_config cache is stale.
  if (options?.freePlanOverride === undefined && rule.access_level === "premium") {
    return {
      allowed: false,
      reason: "locked_premium_only",
      freeDailyLimit: 0,
      dailyLimit: 0,
      monthlyLimit: 0,
      usedToday: 0,
      remainingToday: 0,
      configVersion: Number((freeCfg || DEFAULT_FREE_PLAN_CONFIG).configVersion || 1),
      message:
        rule.custom_lock_message ||
        `${rule.title_hi} केवल VIP पास धारकों के लिए उपलब्ध है। अनलॉक करने हेतु VIP पास लें।`,
      rule,
    };
  }

  const effectiveFreeCfg = freeCfg || DEFAULT_FREE_PLAN_CONFIG;
  const accessibleList = Array.isArray(effectiveFreeCfg.accessibleFeatures)
    ? effectiveFreeCfg.accessibleFeatures
    : [];

  // 1. Admin Checklist Check: Unchecked = DENIED for Free students!
  if (!accessibleList.includes(featureKey)) {
    const isMatrixPremiumOnly = rule.access_level === "premium";
    return {
      allowed: false,
      reason: isMatrixPremiumOnly ? "locked_premium_only" : "locked_free_plan_unchecked",
      freeDailyLimit: 0,
      dailyLimit: 0,
      monthlyLimit: 0,
      usedToday: 0,
      remainingToday: 0,
      configVersion: Number(effectiveFreeCfg.configVersion || 1),
      message:
        rule.custom_lock_message ||
        `${rule.title_hi} मुफ़्त प्लान में शामिल नहीं है। अनलॉक करने हेतु VIP पास लें।`,
      rule,
    };
  }

  // 2. Resolve Unlimited & Numeric Limits cleanly
  const { isUnlimited, dailyLimit, monthlyLimit } = resolveFreeLimitsForFeature(
    featureKey,
    effectiveFreeCfg,
    rule
  );
  const { resetDailyAt, resetMonthlyAt } = getQuotaResetBoundaries();
  const requestedAmount = Math.max(1, options?.requestedAmount ?? 1);

  if (isUnlimited) {
    return {
      allowed: true,
      reason: "free_unlimited",
      isUnlimited: true,
      freeDailyLimit: null,
      dailyLimit: null,
      monthlyLimit: null,
      configVersion: Number(effectiveFreeCfg.configVersion || 1),
      resetDailyAt,
      resetMonthlyAt,
      rule,
    };
  }

  // 3. Special Bookmark Cap Enforcement (Total saved bookmarks <= bookmarksMax)
  if (featureKey === "bookmarks") {
    const usedBookmarks =
      options?.currentBookmarkCount !== undefined ? options.currentBookmarkCount : getLocalStoredBookmarkCount();

    if (dailyLimit !== null && dailyLimit !== undefined) {
      if (dailyLimit === 0 || usedBookmarks >= dailyLimit) {
        return {
          allowed: false,
          reason: "bookmark_limit_exceeded",
          freeDailyLimit: dailyLimit,
          dailyLimit,
          usedToday: usedBookmarks,
          remainingToday: 0,
          configVersion: Number(effectiveFreeCfg.configVersion || 1),
          message:
            dailyLimit === 0
              ? "मुफ़्त प्लान में बुकमार्क सीमा 0 है। असीमित बुकमार्क के लिए VIP पास लें।"
              : `बुकमार्क सीमा (${usedBookmarks}/${dailyLimit}) पूर्ण हो चुकी है। पुराने बुकमार्क सुरक्षित हैं; नए जोड़ने हेतु VIP पास लें।`,
          rule,
        };
      }
      return {
        allowed: true,
        reason: "daily_limit_available",
        freeDailyLimit: dailyLimit,
        dailyLimit,
        usedToday: usedBookmarks,
        remainingToday: dailyLimit - usedBookmarks,
        configVersion: Number(effectiveFreeCfg.configVersion || 1),
        rule,
      };
    }
    return { allowed: true, reason: "free_unlimited", isUnlimited: true, rule };
  }

  // 4. Daily Limit Check
  const usedToday = getLocalFeatureUsage(featureKey);
  const bonusToday = getLocalFeatureBonus(featureKey);
  const effectiveDailyLimit =
    dailyLimit !== null && dailyLimit !== undefined ? dailyLimit + bonusToday : dailyLimit;
  if (effectiveDailyLimit !== null && effectiveDailyLimit !== undefined) {
    if (effectiveDailyLimit === 0) {
      return {
        allowed: false,
        reason: "locked_premium_only",
        freeDailyLimit: 0,
        dailyLimit: 0,
        usedToday,
        remainingToday: 0,
        resetDailyAt,
        configVersion: Number(effectiveFreeCfg.configVersion || 1),
        message: rule.custom_lock_message || "यह सुविधा VIP पास में आरक्षित है।",
        rule,
      };
    }
    if (usedToday + requestedAmount - 1 >= effectiveDailyLimit || usedToday >= effectiveDailyLimit) {
      return {
        allowed: false,
        reason: "daily_limit_exceeded",
        freeDailyLimit: effectiveDailyLimit,
        dailyLimit: effectiveDailyLimit,
        monthlyLimit,
        usedToday,
        remainingToday: 0,
        resetDailyAt,
        resetMonthlyAt,
        configVersion: Number(effectiveFreeCfg.configVersion || 1),
        message:
          rule.custom_lock_message ||
          `दैनिक सीमा (${usedToday}/${effectiveDailyLimit}) पूर्ण हो चुकी है। शेष: 0। अगला रीसेट: ${new Date(resetDailyAt).toLocaleTimeString()}।`,
        rule,
      };
    }
  }

  // 5. Monthly Limit Check
  const usedMonth = getLocalMonthlyUsage(featureKey);
  if (monthlyLimit !== null && monthlyLimit !== undefined) {
    if (monthlyLimit === 0 || usedMonth + requestedAmount - 1 >= monthlyLimit || usedMonth >= monthlyLimit) {
      return {
        allowed: false,
        reason: "monthly_limit_exceeded",
        freeDailyLimit: dailyLimit,
        dailyLimit,
        monthlyLimit,
        usedToday,
        usedMonth,
        remainingToday: dailyLimit !== null ? Math.max(0, dailyLimit - usedToday) : null,
        remainingMonth: 0,
        resetDailyAt,
        resetMonthlyAt,
        configVersion: Number(effectiveFreeCfg.configVersion || 1),
        message:
          rule.custom_lock_message ||
          `मासिक सीमा (${usedMonth}/${monthlyLimit}) पूर्ण हो चुकी है। शेष: 0।`,
        rule,
      };
    }
  }

  return {
    allowed: true,
    reason: effectiveDailyLimit !== null || monthlyLimit !== null ? "daily_limit_available" : "free_unlimited",
    isUnlimited: effectiveDailyLimit === null && monthlyLimit === null,
    freeDailyLimit: effectiveDailyLimit,
    dailyLimit: effectiveDailyLimit,
    monthlyLimit,
    usedToday,
    usedMonth,
    remainingToday:
      effectiveDailyLimit !== null && effectiveDailyLimit !== undefined
        ? Math.max(0, effectiveDailyLimit - usedToday)
        : null,
    remainingMonth: monthlyLimit !== null ? Math.max(0, monthlyLimit - usedMonth) : null,
    resetDailyAt,
    resetMonthlyAt,
    configVersion: Number(effectiveFreeCfg.configVersion || 1),
    rule,
  };
}

/**
 * Atomic Authoritative Quota Consumption (Client + Server RPC when online).
 * Prevents exceeding limits under concurrent requests and respects idempotency keys.
 */
export async function consumeFeatureQuota(
  featureKey: string,
  amount: number = 1,
  userProfile?: UserProfile | null,
  idempotencyKey?: string
): Promise<AccessCheckResult> {
  const preCheck = canAccess(featureKey, userProfile, { requestedAmount: amount });
  if (!preCheck.allowed) {
    return preCheck;
  }

  if (idempotencyKey && processedIdempotencyKeys.has(`${featureKey}:${idempotencyKey}`)) {
    return { ...preCheck, allowed: true };
  }

  const safeAmount = Number.isFinite(amount) ? Math.max(1, Math.floor(amount)) : 1;
  const profile = userProfile !== undefined ? userProfile : loadUserProfile();
  let rpcAttempted = false;
  if (!isTestEnvironment() && isSupabaseConfigured() && isRealUserId(profile?.id)) {
    rpcAttempted = true;
    try {
      const { data, error } = await supabase.rpc("consume_feature_quota", {
        p_feature_key: featureKey,
        p_amount: safeAmount,
        p_idempotency_key: idempotencyKey || null,
      });

      if (data && typeof (data as any).allowed === "boolean" && (data as any).allowed === false) {
        const res = data as any;
        return {
          allowed: false,
          reason: res.reason || "daily_limit_exceeded",
          dailyLimit: res.limit ?? preCheck.dailyLimit,
          usedToday: res.used ?? preCheck.usedToday,
          remainingToday: res.remaining ?? 0,
          resetDailyAt: res.reset_at || preCheck.resetDailyAt,
          message: res.message || preCheck.message,
        };
      }

      if (!error && data && (data as any).allowed === true) {
        const res = data as any;
        const nextDaily = typeof res.used_today === "number" ? res.used_today : getLocalFeatureUsage(featureKey) + safeAmount;
        const nextMonthly = typeof res.used_month === "number" ? res.used_month : getLocalMonthlyUsage(featureKey) + safeAmount;
        setLocalCounters(featureKey, nextDaily, nextMonthly);
        if (idempotencyKey) processedIdempotencyKeys.add(`${featureKey}:${idempotencyKey}`);
        return { ...preCheck, allowed: true };
      }
      if (error) {
        console.warn("[featureAccess] consume_feature_quota RPC error:", error.message);
      }
    } catch (err) {
      console.warn("[featureAccess] consume_feature_quota RPC threw:", err);
    }
  }

  if (rpcAttempted) {
    // RPC was already called once; update local counters only to avoid double-charging
    setLocalCounters(featureKey, getLocalFeatureUsage(featureKey) + safeAmount, getLocalMonthlyUsage(featureKey) + safeAmount);
    if (idempotencyKey) processedIdempotencyKeys.add(`${featureKey}:${idempotencyKey}`);
    return preCheck;
  }

  await trackFeatureUsage(featureKey, profile?.id, safeAmount, idempotencyKey);
  return preCheck;
}

/**
 * Enforces test_history permission & testHistoryRetentionDays on displayed history
 * WITHOUT deleting underlying historical records.
 */
export function applyTestHistoryRetentionFilter<T extends { date?: string; submittedAt?: string; createdAt?: string; timestamp?: string }>(
  items: T[],
  userProfile?: UserProfile | null,
  freePlanOverride?: FreePlanConfig | null
): { allowed: boolean; retentionDays: number | null; hiddenCount: number; items: T[]; access: AccessCheckResult } {
  const access = canAccess("test_history", userProfile, { freePlanOverride });
  if (!access.allowed) {
    return {
      allowed: false,
      retentionDays: 0,
      hiddenCount: items.length,
      items: [],
      access,
    };
  }

  if (isUserActivePremium(userProfile !== undefined ? userProfile : loadUserProfile())) {
    return { allowed: true, retentionDays: null, hiddenCount: 0, items, access };
  }

  const freeCfg = freePlanOverride || getLocalFreePlanConfig();
  const isUnlimited = Boolean(freeCfg.featureLimits?.test_history?.unlimited);
  const retDays = isUnlimited ? null : freeCfg.testHistoryRetentionDays;

  if (retDays === null || retDays === undefined) {
    return { allowed: true, retentionDays: null, hiddenCount: 0, items, access };
  }

  const cutoffMs = Date.now() - Math.max(1, retDays) * 86400_000;
  const filtered = items.filter((item) => {
    const rawDate = item.submittedAt || item.date || item.createdAt || item.timestamp;
    if (!rawDate) return true;
    const ts = Date.parse(rawDate);
    return !Number.isFinite(ts) || ts >= cutoffMs;
  });

  return {
    allowed: true,
    retentionDays: retDays,
    hiddenCount: Math.max(0, items.length - filtered.length),
    items: filtered,
    access,
  };
}

/** Authoritative Bookmark Cap helper */
export function getEffectiveBookmarkCap(userProfile?: UserProfile | null, freePlanOverride?: FreePlanConfig | null): number | null {
  const profile = userProfile !== undefined ? userProfile : loadUserProfile();
  if (isUserActivePremium(profile)) return null;

  const access = canAccess("bookmarks", profile, { freePlanOverride, currentBookmarkCount: 0 });
  if (!access.allowed) return 0;
  if (access.isUnlimited || access.dailyLimit === null || access.dailyLimit === undefined) return null;
  return access.dailyLimit;
}

export type AdExemptionReason = "vip_active" | "free_plan_ad_free" | "free_user";

/** Explains why a user is exempt from ads (or "free_user" if eligible for ads & Video Notes coins). */
export function getAdExemptionReason(
  userProfile?: UserProfile | null,
  freePlanOverride?: FreePlanConfig | null
): AdExemptionReason {
  const profile = userProfile !== undefined ? userProfile : loadUserProfile();
  if (isUserActivePremium(profile)) {
    const res = canAccess("ad_free", profile, { freePlanOverride });
    if (res.allowed) return "vip_active";
  }
  // Pausing paid VIP subscriptions must NOT turn every free/expired user into an ad-free PRO user.
  if (!getLocalMonetizationConfig().vip_enabled) {
    return "free_user";
  }
  const res = canAccess("ad_free", profile, { freePlanOverride });
  if (res.allowed) return "free_plan_ad_free";
  return "free_user";
}

/** Authoritative Ad-Free entitlement check obeying active VIP + Free Plan (decoupled from vip_enabled=false). */
export function isAdFreeEntitled(userProfile?: UserProfile | null, freePlanOverride?: FreePlanConfig | null): boolean {
  return getAdExemptionReason(userProfile, freePlanOverride) !== "free_user";
}

// ----------------------------------------------------------------------------
// Supabase Realtime Listener Setup
// ----------------------------------------------------------------------------
let realtimeChannelSubscribed = false;

export function setupFeatureAccessRealtimeSubscription(): () => void {
  // Static config tables (feature_access, app_settings, subscription_plans) no longer
  // hold open a Realtime WebSocket per student — refreshes occur on login / focus / 30m poll.
  return () => {};
}
