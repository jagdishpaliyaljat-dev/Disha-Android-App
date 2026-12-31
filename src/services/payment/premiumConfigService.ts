import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import { UserProfile } from "../../types";

export interface AdminPremiumPlan {
  id: "trial_weekly" | "weekly" | "monthly" | "yearly" | "lifetime" | string;
  name: string;
  hindiName: string;
  amount: number;
  originalAmount: number;
  /** Human readable duration shown to students. */
  duration: string;
  /** Machine duration used by the activation RPC and Cashfree order creation. */
  durationDays?: number;
  tag?: string;
  isPopular?: boolean;
  isAutoPay?: boolean;
  enabled: boolean;
  features: string[];
}

export type PaywallMode = "free" | "vip_only" | "limited_free";

export interface PaywallRuleItem {
  key: string;
  title: string;
  mode?: PaywallMode;
  freeDailyLimit?: number;
  freeDemoTestsCount?: number;
  isVipOnly?: boolean;
  description: string;
}

export interface PaywallRules {
  ai_tutor: PaywallRuleItem & { mode: PaywallMode; freeDailyLimit: number };
  mock_tests: PaywallRuleItem & { mode: PaywallMode; freeDemoTestsCount: number };
  state_merit_rank: PaywallRuleItem & { isVipOnly: boolean };
  detailed_explanations: PaywallRuleItem & { isVipOnly: boolean };
  mistake_bank: PaywallRuleItem & { isVipOnly: boolean };
  live_battle: PaywallRuleItem & { isVipOnly: boolean };
  pdf_export: PaywallRuleItem & { isVipOnly: boolean };
  ad_free: PaywallRuleItem & { isVipOnly: boolean };
  [key: string]: any;
}

export const DEFAULT_PREMIUM_PLANS: AdminPremiumPlan[] = [
  {
    id: "trial_weekly",
    name: "1 Week Trial Auto-Pay",
    hindiName: "7 दिन ट्रायल (₹1 ऑटो-पे)",
    amount: 1,
    originalAmount: 10,
    duration: "7 दिन (1 हफ़्ता)",
    durationDays: 7,
    tag: "⚡ ₹1 स्पेशल ट्रायल",
    isAutoPay: true,
    enabled: true,
    features: [
      "सिर्फ ₹1 में 7 दिन संपूर्ण VIP एक्सेस",
      "सभी RPSC व RSMSSB टेस्ट पेपर्स अनलॉक",
      "Disha AI Tutor 24x7 असीमित उपयोग",
      "UPI ऑटो-पे (किसी भी समय 1-क्लिक में रद्द करें)",
    ],
  },
  {
    id: "monthly",
    name: "1 Month Pass",
    hindiName: "1 माह पास",
    amount: 10,
    originalAmount: 10,
    duration: "30 दिन",
    durationDays: 30,
    tag: "स्टार्टर",
    enabled: true,
    features: [
      "सभी RPSC & RSMSSB Mock Tests अनलॉक",
      "Disha AI Tutor अनलिमिटेड 24/7 उपयोग",
      "असीमित PYQ Vault और टॉपिक वाइज़ प्रैक्टिस",
      "1v1 लाइव बैटल मोड असीमित खेलें",
    ],
  },
  {
    id: "quarterly",
    name: "3 Months Booster Pass",
    hindiName: "3 माह बूस्टर पास",
    amount: 29,
    originalAmount: 49,
    duration: "90 दिन (3 माह)",
    durationDays: 90,
    tag: "🎯 परीक्षा स्पेशल",
    enabled: true,
    features: [
      "90 दिनों के लिए पूर्ण टेस्ट सीरीज़",
      "मिस्टेक बैंक ऑटो-रिवीज़न असीमित",
      "ऑफ़लाइन PDF टेस्ट पेपर एक्सपोर्ट",
      "राज्य-स्तरीय मेरिट रैंकिंग व परसेंटाइल",
    ],
  },
  {
    id: "half_yearly",
    name: "6 Months Semester Pass",
    hindiName: "6 माह सेमेस्टर पास",
    amount: 59,
    originalAmount: 99,
    duration: "180 दिन (6 माह)",
    durationDays: 180,
    tag: "🚀 गहन तैयारी",
    enabled: true,
    features: [
      "6 महीने के लिए सभी आगामी भर्ती परीक्षाओं के टेस्ट",
      "सब्जेक्ट व चैप्टर वाइज फुल-लेंथ टेस्ट्स",
      "Disha AI Tutor द्वारा कठिन प्रश्नों का त्वरित समाधान",
      "100% विज्ञापन-मुक्त अनुभव",
    ],
  },
  {
    id: "yearly",
    name: "1 Year Super Pass",
    hindiName: "1 वर्ष सुपर पास",
    amount: 149,
    originalAmount: 499,
    duration: "365 दिन (1 साल)",
    durationDays: 365,
    tag: "🔥 सबसे लोकप्रिय",
    isPopular: true,
    enabled: true,
    features: [
      "पूरे 1 साल के लिए सभी Mock Tests & पेपर्स",
      "राज्य-स्तरीय मेरिट रैंकिंग और विस्तृत विश्लेषण",
      "Disha AI Tutor द्वारा कठिन प्रश्नों का तुरंत हल",
      "सभी नए टेस्ट पेपर्स तुरंत मुफ्त अपडेट",
      "ऑफ़लाइन टेस्ट डाउनलोड और पूर्ण विज्ञापन-मुक्त",
    ],
  },
  {
    id: "lifetime",
    name: "Lifetime VIP Pass",
    hindiName: "लाइफटाइम VIP पास",
    amount: 249,
    originalAmount: 999,
    duration: "आजीवन (Lifetime)",
    durationDays: 3650,
    tag: "💎 बेस्ट वैल्यू",
    enabled: true,
    features: [
      "आजीवन सभी आगामी परीक्षाओं के पेपर्स अनलॉक",
      "भविष्य में आने वाले सभी नए फ़ीचर्स हमेशा मुफ़्त",
      "गोल्डन VIP प्रोफाइल बैज और प्राथमिकता सहायता",
      "असीमित लाइव टेस्ट सीरीज़ व लीडरबोर्ड एक्सेस",
      "एक बार भुगतान — कभी दोबारा रिन्यूअल नहीं",
    ],
  },
];

export const DEFAULT_PAYWALL_RULES: PaywallRules = {
  ai_tutor: {
    key: "ai_tutor",
    title: "Disha AI Tutor (24x7 डाउट सॉल्वर)",
    mode: "free",
    freeDailyLimit: 999999,
    description: "कठिन प्रश्नों का तत्काल समाधान व व्याख्या जनरेटर (100% मुफ़्त)",
  },
  mock_tests: {
    key: "mock_tests",
    title: "RPSC व RSMSSB Mock Tests & Live Series",
    mode: "free",
    freeDemoTestsCount: 999999,
    description: "आगामी परीक्षाओं के पूर्ण अभ्यास टेस्ट पेपर्स (100% मुफ़्त)",
  },
  state_merit_rank: {
    key: "state_merit_rank",
    title: "All-Rajasthan Live Merit Ranking",
    isVipOnly: false,
    description: "सैकड़ों अभ्यर्थियों के बीच राज्यस्तरीय रैंक और परसेंटाइल (100% मुफ़्त)",
  },
  detailed_explanations: {
    key: "detailed_explanations",
    title: "विस्तृत उत्तर व्याख्या व शॉर्ट ट्रिक्स",
    isVipOnly: false,
    description: "प्रत्येक प्रश्न की मानक पुस्तकों से प्रामाणिक व्याख्या (100% मुफ़्त)",
  },
  mistake_bank: {
    key: "mistake_bank",
    title: "मिस्टेक बैंक (गलत प्रश्नों का ऑटो-रिवीज़न)",
    isVipOnly: false,
    description: "टेस्ट में गलत हुए प्रश्नों का स्मार्ट रिवीज़न वॉल्ट (100% मुफ़्त)",
  },
  live_battle: {
    key: "live_battle",
    title: "1v1 लाइव क्विज़ मुकाबला",
    isVipOnly: false,
    description: "सहपाठियों के साथ रियल-टाइम क्विज़ बैटल रूम (100% मुफ़्त)",
  },
  pdf_export: {
    key: "pdf_export",
    title: "PDF टेस्ट पेपर डाउनलोड व एक्सपोर्ट",
    isVipOnly: false,
    description: "प्रिंट-योग्य ऑफ़लाइन पीडीएफ टेस्ट पेपर्स (100% मुफ़्त)",
  },
  ad_free: {
    key: "ad_free",
    title: "100% विज्ञापन-मुक्त अनुभव",
    isVipOnly: false,
    description: "बिना किसी रुकावट या विज्ञापन के निर्बाध अध्ययन",
  },
};

const STORAGE_KEY_PLANS = "disha_premium_plans_config_v1";
const STORAGE_KEY_PAYWALL = "disha_paywall_rules_config_v1";
const STORAGE_KEY_MONETIZATION = "disha_monetization_config_v1";

let inMemoryPlans: AdminPremiumPlan[] = [...DEFAULT_PREMIUM_PLANS];
let inMemoryPaywallRules: PaywallRules = { ...DEFAULT_PAYWALL_RULES };

/**
 * Master monetization switch. Launched ON (2026-12-15): the VIP program is
 * live by default. An admin can still switch it OFF from the admin panel —
 * the cloud `monetization_config` row overrides this default whenever present.
 * Default paywall rules stay free, so launch shows VIP upsells/plans without
 * locking any feature.
 */
export interface MonetizationConfig {
  vip_enabled: boolean;
  /** Optional note shown to students on the upgrade screen. */
  announcement?: string;
  updated_at?: string;
  updated_by?: string;
}

export const DEFAULT_MONETIZATION_CONFIG: MonetizationConfig = {
  vip_enabled: true,
  announcement: "",
};

let inMemoryMonetization: MonetizationConfig = { ...DEFAULT_MONETIZATION_CONFIG };
let vipProgramEnabled = DEFAULT_MONETIZATION_CONFIG.vip_enabled;

/** True when the VIP program is ON (launch default, unless admin/cloud turned it OFF). */
export function isVipProgramEnabled(): boolean {
  return vipProgramEnabled;
}

export function getLocalMonetizationConfig(): MonetizationConfig {
  if (typeof window === "undefined") return { ...DEFAULT_MONETIZATION_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MONETIZATION);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const merged = { ...DEFAULT_MONETIZATION_CONFIG, ...parsed, vip_enabled: parsed.vip_enabled === true };
        inMemoryMonetization = merged;
        vipProgramEnabled = merged.vip_enabled;
        return merged;
      }
    }
  } catch (e) {
    console.warn("[premiumConfig] Failed to read monetization config:", e);
  }
  return { ...inMemoryMonetization };
}

export async function fetchMonetizationConfigFromCloud(): Promise<MonetizationConfig> {
  if (!isSupabaseConfigured()) return getLocalMonetizationConfig();
  try {
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "monetization_config")
      .maybeSingle();

    if (!error && data?.value) {
      const merged: MonetizationConfig = {
        ...DEFAULT_MONETIZATION_CONFIG,
        ...data.value,
        vip_enabled: data.value.vip_enabled === true,
      };
      inMemoryMonetization = merged;
      vipProgramEnabled = merged.vip_enabled;
      if (typeof window !== "undefined") {
        localStorage.setItem(STORAGE_KEY_MONETIZATION, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent("disha_monetization_updated", { detail: merged }));
      }
      return merged;
    }
  } catch (err) {
    console.warn("[premiumConfig] Monetization load note:", err);
  }
  return getLocalMonetizationConfig();
}

export async function saveMonetizationConfigToCloud(
  config: MonetizationConfig,
  adminEmail: string = "admin"
): Promise<{ success: boolean; error?: string }> {
  try {
    const valueToSave: MonetizationConfig = {
      ...config,
      vip_enabled: config.vip_enabled === true,
      updated_at: new Date().toISOString(),
      updated_by: adminEmail,
    };

    inMemoryMonetization = valueToSave;
    vipProgramEnabled = valueToSave.vip_enabled;
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_MONETIZATION, JSON.stringify(valueToSave));
      window.dispatchEvent(new CustomEvent("disha_monetization_updated", { detail: valueToSave }));
    }

    if (!isSupabaseConfigured()) return { success: true };

    const { error } = await supabase.from("app_settings").upsert({
      key: "monetization_config",
      value: valueToSave,
      description: "Master VIP / payment program switch controlled by the admin panel",
      updated_at: new Date().toISOString(),
      updated_by: adminEmail,
    }, { onConflict: "key" });

    if (error) return { success: false, error: error.message };
    import("../../utils/r2PublishTrigger")
      .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
      .catch(() => {});
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save monetization config" };
  }
}

/**
 * Get synchronously cached plans
 */
function mapSubscriptionRowToAdminPlan(row: any): AdminPremiumPlan {
  const days = Number(row.durationDays ?? row.duration_days ?? 30);
  return {
    id: row.id,
    name: row.name,
    hindiName: row.hindiName || row.hindi_name || row.name,
    amount: Number(row.amount),
    originalAmount: row.originalAmount !== undefined ? Number(row.originalAmount) : (row.original_amount !== undefined ? Number(row.original_amount) : Number(row.amount)),
    durationDays: days,
    duration: row.duration || (days >= 3650 ? "Lifetime" : `${days} Days`),
    isAutoPay: Boolean(row.isAutoPay ?? row.is_autopay),
    isPopular: Boolean(row.isPopular ?? row.is_popular),
    enabled: row.isActive !== undefined ? (Boolean(row.isActive) && !row.isArchived) : (row.is_active !== undefined ? (Boolean(row.is_active) && !row.is_archived) : row.enabled !== false),
    tag: row.tag || undefined,
    features: Array.isArray(row.features) ? row.features : (Array.isArray(row.benefits) ? row.benefits : []),
  };
}

export function getLocalPremiumPlans(): AdminPremiumPlan[] {
  if (typeof window === "undefined") return DEFAULT_PREMIUM_PLANS;
  try {
    // Prefer unified v2 subscription_plans cache so legacy & new UIs always show identical plans
    const rawV2 = localStorage.getItem("disha_subscription_plans_v2");
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2);
      if (Array.isArray(parsedV2) && parsedV2.length > 0) {
        const paidV2 = parsedV2
          .filter((p: any) => p && p.id !== "free" && p.type !== "free" && Number(p.amount) > 0)
          .map(mapSubscriptionRowToAdminPlan);
        if (paidV2.length > 0) {
          inMemoryPlans = paidV2;
          return paidV2;
        }
      }
    }
    const raw = localStorage.getItem(STORAGE_KEY_PLANS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        inMemoryPlans = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn("[premiumConfig] Failed to read plans from storage:", e);
  }
  return inMemoryPlans;
}

/**
 * Get plans that students may actually buy right now.
 * Returns [] while the master VIP switch is OFF, so the app stays free.
 */
export function getActivePremiumPlans(): AdminPremiumPlan[] {
  if (!vipProgramEnabled) return [];
  return getLocalPremiumPlans().filter((plan) => plan.enabled !== false && Number(plan.amount) > 0);
}

/** Premium check that also respects an expiry date stored on the profile. */
function hasActivePremium(userProfile?: UserProfile | null): boolean {
  if (!userProfile?.isPremium) return false;
  const pRec = userProfile as { premiumPlan?: string; planId?: string };
  const planId = String(pRec.premiumPlan || pRec.planId || "").toLowerCase();
  if (planId === "lifetime") return true;
  if (!userProfile.premiumUntil) return false;
  const until = new Date(userProfile.premiumUntil).getTime();
  return Number.isFinite(until) && until > Date.now();
}

/**
 * Get synchronously cached paywall rules
 */
export function getLocalPaywallRules(): PaywallRules {
  if (typeof window === "undefined") return DEFAULT_PAYWALL_RULES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PAYWALL);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const merged = { ...DEFAULT_PAYWALL_RULES, ...parsed };
        inMemoryPaywallRules = merged;
        return merged;
      }
    }
  } catch (e) {
    console.warn("[premiumConfig] Failed to read paywall rules from storage:", e);
  }
  return inMemoryPaywallRules;
}

/**
 * Check if a feature is locked for this user.
 * - Master VIP switch OFF  -> nothing is locked (app is 100% free).
 * - Active VIP subscription -> nothing is locked.
 * - Otherwise the admin-configured paywall rule decides.
 */
export function isFeatureVipLocked(
  featureKey: keyof PaywallRules | string,
  userProfile?: UserProfile | null,
  context?: { dailyAttemptsCount?: number; testIndex?: number }
): boolean {
  if (!vipProgramEnabled) return false;
  if (hasActivePremium(userProfile)) return false;

  const rules = getLocalPaywallRules();
  const rule: PaywallRuleItem | undefined = rules[featureKey];
  if (!rule) return false;

  if (rule.mode === "free") return false;
  if (rule.mode === "vip_only") return true;

  if (rule.mode === "limited_free") {
    if (featureKey === "ai_tutor") {
      const limit = Number(rule.freeDailyLimit ?? 0);
      if (!Number.isFinite(limit) || limit <= 0) return true;
      return Number(context?.dailyAttemptsCount ?? 0) >= limit;
    }
    if (featureKey === "mock_tests") {
      const limit = Number(rule.freeDemoTestsCount ?? 0);
      if (!Number.isFinite(limit) || limit <= 0) return true;
      return Number(context?.testIndex ?? 0) >= limit;
    }
  }

  return rule.isVipOnly === true;
}

const PREMIUM_CONFIG_CACHE_TTL_MS = 2 * 60_000;
const PREMIUM_CONFIG_CACHE_TS_KEY = "disha_premium_config_fetched_at_v1";
let lastPremiumConfigFetchTs = 0;
let premiumConfigInFlight: Promise<{
  plans: AdminPremiumPlan[];
  paywallRules: PaywallRules;
}> | null = null;

/**
 * Fetch latest plans and paywall rules from Supabase Cloud
 */
export async function fetchPremiumConfigFromCloud(options?: {
  force?: boolean;
}): Promise<{
  plans: AdminPremiumPlan[];
  paywallRules: PaywallRules;
}> {
  if (!isSupabaseConfigured()) {
    return {
      plans: getLocalPremiumPlans(),
      paywallRules: getLocalPaywallRules(),
    };
  }

  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force) {
    let cachedTs = lastPremiumConfigFetchTs;
    if (!cachedTs && typeof localStorage !== "undefined") {
      try {
        const raw = Number(localStorage.getItem(PREMIUM_CONFIG_CACHE_TS_KEY) || 0);
        if (Number.isFinite(raw) && raw > 0) {
          cachedTs = raw;
          lastPremiumConfigFetchTs = raw;
        }
      } catch {}
    }
    if (cachedTs > 0 && now - cachedTs < PREMIUM_CONFIG_CACHE_TTL_MS) {
      return {
        plans: getLocalPremiumPlans(),
        paywallRules: getLocalPaywallRules(),
      };
    }
    if (premiumConfigInFlight) {
      return premiumConfigInFlight;
    }
  }

  premiumConfigInFlight = (async () => {
    try {
      let data: any[] | null = null;
      let subPlanRows: any[] | null = null;
      let error: any = null;

      if (!force) {
        try {
          const { getR2PublicConfig } = await import("../../utils/r2PublicConfig");
          const bundle = await getR2PublicConfig();
          const s = bundle?.appSettings;
          if (s && (s.premium_plans_config || s.paywall_rules || s.monetization_config || Array.isArray(bundle?.subscriptionPlans))) {
            data = [];
            for (const k of ["premium_plans_config", "paywall_rules", "monetization_config"] as const) {
              if (s[k]) data.push({ key: k, value: s[k].value });
            }
            subPlanRows = Array.isArray(bundle?.subscriptionPlans) ? bundle.subscriptionPlans : null;
          }
        } catch {}
      }

      if (!data && !subPlanRows) {
        const [settingsRes, plansRes] = await Promise.all([
          supabase
            .from("app_settings")
            .select("key, value")
            .in("key", ["premium_plans_config", "paywall_rules", "monetization_config"]),
          supabase
            .from("subscription_plans")
            .select("id,type,name,hindi_name,amount,original_amount,duration_days,duration_type,tag,benefits,feature_permissions,is_popular,is_autopay,is_active,is_archived,display_order,created_at,updated_at,updated_by")
            .order("display_order", { ascending: true }),
        ]);
        data = settingsRes.data as any[] | null;
        error = settingsRes.error;
        subPlanRows = plansRes.data as any[] | null;
      }

      if (error && !Array.isArray(subPlanRows)) {
        console.warn("[premiumConfig] Failed to fetch settings:", error.message);
        return {
          plans: getLocalPremiumPlans(),
          paywallRules: getLocalPaywallRules(),
        };
      }

      let loadedPlans = inMemoryPlans;
      let loadedRules = inMemoryPaywallRules;

      for (const row of data || []) {
        if (row.key === "premium_plans_config" && Array.isArray(row.value)) {
          loadedPlans = row.value;
        }
        if (row.key === "paywall_rules" && row.value && typeof row.value === "object") {
          loadedRules = { ...DEFAULT_PAYWALL_RULES, ...row.value };
          inMemoryPaywallRules = loadedRules;
          if (typeof window !== "undefined") {
            localStorage.setItem(STORAGE_KEY_PAYWALL, JSON.stringify(loadedRules));
          }
        }
        if (row.key === "monetization_config" && row.value && typeof row.value === "object") {
          const merged: MonetizationConfig = {
            ...DEFAULT_MONETIZATION_CONFIG,
            ...row.value,
            vip_enabled: row.value.vip_enabled === true,
          };
          inMemoryMonetization = merged;
          vipProgramEnabled = merged.vip_enabled;
          if (typeof window !== "undefined") {
            localStorage.setItem(STORAGE_KEY_MONETIZATION, JSON.stringify(merged));
            window.dispatchEvent(new CustomEvent("disha_monetization_updated", { detail: merged }));
          }
        }
      }

      // Authoritative override: always use live `subscription_plans` table when available
      if (Array.isArray(subPlanRows) && subPlanRows.length > 0) {
        const mapped = subPlanRows
          .filter((r: any) => r && r.id !== "free" && r.type !== "free" && Number(r.amount) > 0)
          .map(mapSubscriptionRowToAdminPlan);
        if (mapped.length > 0) {
          loadedPlans = mapped;
        }
      }

      inMemoryPlans = loadedPlans;
      lastPremiumConfigFetchTs = Date.now();
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(STORAGE_KEY_PLANS, JSON.stringify(loadedPlans));
          localStorage.setItem(PREMIUM_CONFIG_CACHE_TS_KEY, String(lastPremiumConfigFetchTs));
        } catch {}
        window.dispatchEvent(
          new CustomEvent("disha_premium_config_updated", {
            detail: { plans: loadedPlans, paywallRules: loadedRules },
          })
        );
      }

      return { plans: loadedPlans, paywallRules: loadedRules };
    } catch (err) {
      console.warn("[premiumConfig] Fetch error:", err);
      return {
        plans: getLocalPremiumPlans(),
        paywallRules: getLocalPaywallRules(),
      };
    }
  })().finally(() => {
    premiumConfigInFlight = null;
  });

  return premiumConfigInFlight;
}

/**
 * Admin: Save Premium Plans Configuration to Supabase Cloud
 */
export async function savePremiumPlansToCloud(
  plans: AdminPremiumPlan[],
  adminEmail: string = "admin"
): Promise<{ success: boolean; error?: string }> {
  try {
    inMemoryPlans = [...plans];
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_PLANS, JSON.stringify(plans));
      window.dispatchEvent(
        new CustomEvent("disha_premium_config_updated", {
          detail: { plans, paywallRules: inMemoryPaywallRules },
        })
      );
    }

    if (!isSupabaseConfigured()) {
      return { success: true };
    }

    const upsertPromise = supabase
      .from("app_settings")
      .upsert({
        key: "premium_plans_config",
        value: plans,
        description: "Configurable VIP pricing tiers and features list",
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      }, { onConflict: "key" });

    const timeoutPromise = new Promise<{ error: { message: string } }>((resolve) =>
      setTimeout(() => resolve({ error: { message: "Cloud save timed out. Please try again." } }), 12000)
    );

    const { error } = await Promise.race([upsertPromise, timeoutPromise]);

    if (error) {
      return { success: false, error: error.message };
    }

    // Best-effort sync to subscription_plans table so dynamic checkout & PlanManagementDashboard stay in sync
    try {
      const nowIso = new Date().toISOString();
      const rows = plans.map((p, idx) => ({
        id: p.id,
        type: p.id === "trial_weekly" || p.isAutoPay ? "trial" : p.id === "lifetime" ? "lifetime" : p.id === "yearly" ? "yearly" : p.id === "half_yearly" ? "half_yearly" : p.id === "quarterly" ? "quarterly" : p.id === "monthly" ? "monthly" : "custom",
        name: p.name,
        hindi_name: p.hindiName || p.name,
        amount: Number(p.amount),
        original_amount: Number(p.originalAmount || p.amount),
        duration_days: Number(p.durationDays || 30),
        duration_type: p.id === "lifetime" ? "lifetime" : "days",
        tag: p.tag || null,
        benefits: Array.isArray(p.features) ? p.features : [],
        is_popular: Boolean(p.isPopular),
        is_autopay: Boolean(p.isAutoPay),
        is_active: p.enabled !== false,
        display_order: idx + 1,
        updated_at: nowIso,
        updated_by: adminEmail,
      }));
      await Promise.race([
        supabase.from("subscription_plans").upsert(rows, { onConflict: "id" }),
        new Promise((resolve) => setTimeout(resolve, 6000)),
      ]);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha_plans_updated"));
      }
    } catch {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save plans" };
  }
}

/**
 * Admin: Save Paywall Rules to Supabase Cloud
 */
export async function savePaywallRulesToCloud(
  rules: PaywallRules,
  adminEmail: string = "admin"
): Promise<{ success: boolean; error?: string }> {
  try {
    inMemoryPaywallRules = { ...rules };
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_PAYWALL, JSON.stringify(rules));
      window.dispatchEvent(
        new CustomEvent("disha_premium_config_updated", {
          detail: { plans: inMemoryPlans, paywallRules: rules },
        })
      );
    }

    if (!isSupabaseConfigured()) {
      return { success: true };
    }

    const { error } = await supabase
      .from("app_settings")
      .upsert({
        key: "paywall_rules",
        value: rules,
        description: "Configurable paywall rules controlling which features require VIP pass",
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      }, { onConflict: "key" });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save paywall rules" };
  }
}

export interface PaymentGatewayConfig {
  cashfree: {
    enabled: boolean;
    appId?: string;
    environment: "SANDBOX" | "PRODUCTION";
  };
  upi: {
    enabled: boolean;
    upiId: string;
    payeeName: string;
    instructions?: string;
  };
}

export const DEFAULT_GATEWAY_CONFIG: PaymentGatewayConfig = {
  cashfree: {
    enabled: false,
    appId: "",
    environment: "SANDBOX",
  },
  upi: {
    enabled: true,
    upiId: "jagdishpaliyaljat@okhdfcbank",
    payeeName: "Disha PYQ Online",
    instructions: "Google Pay, PhonePe, Paytm या किसी भी UPI ऐप से QR कोड स्कैन करें या UPI ID पर भुगतान करें। भुगतान के बाद 12 अंकों का UTR / Transaction ID दर्ज करें।",
  },
};

const STORAGE_KEY_GATEWAY = "disha_payment_gateway_config_v1";
/** Public-safe mirror of the gateway settings (never contains the secret). */
const PUBLIC_GATEWAY_SETTINGS_KEY = "payment_gateway_public_config";
let inMemoryGatewayConfig: PaymentGatewayConfig = stripGatewaySecret(DEFAULT_GATEWAY_CONFIG);

/** Deep-merge gateway settings so partial public rows keep their defaults. */
function mergeGatewayConfig(raw: any): PaymentGatewayConfig {
  return {
    ...DEFAULT_GATEWAY_CONFIG,
    ...(raw || {}),
    cashfree: { ...DEFAULT_GATEWAY_CONFIG.cashfree, ...(raw?.cashfree || {}) },
    upi: { ...DEFAULT_GATEWAY_CONFIG.upi, ...(raw?.upi || {}) },
  };
}

/**
 * The Cashfree secret must never reach localStorage, global events, or
 * non-admin screens. Only the Edge Functions (service role) and the admin
 * panel's explicit admin-only loader may see it.
 */
function stripGatewaySecret(config: PaymentGatewayConfig): PaymentGatewayConfig {
  return {
    ...config,
    cashfree: {
      enabled: Boolean(config.cashfree?.enabled),
      environment: config.cashfree?.environment || "SANDBOX",
    },
  };
}

export function getLocalPaymentGatewayConfig(): PaymentGatewayConfig {
  if (typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_GATEWAY);
      if (stored) {
        const parsed = { ...DEFAULT_GATEWAY_CONFIG, ...JSON.parse(stored) };
        const safe = stripGatewaySecret(parsed);
        // Self-heal caches written by older versions that stored the secret.
        if ((parsed as any).cashfree?.secretKey) {
          localStorage.setItem(STORAGE_KEY_GATEWAY, JSON.stringify(safe));
        }
        return safe;
      }
    } catch {}
  }
  return stripGatewaySecret(inMemoryGatewayConfig);
}

const GATEWAY_CONFIG_CACHE_TTL_MS = 2 * 60_000;
const GATEWAY_CONFIG_CACHE_TS_KEY = "disha_gateway_config_fetched_at_v1";
let lastGatewayConfigFetchTs = 0;
let gatewayConfigInFlight: Promise<PaymentGatewayConfig> | null = null;

export async function fetchPaymentGatewayConfigFromCloud(options?: {
  force?: boolean;
}): Promise<PaymentGatewayConfig> {
  if (!isSupabaseConfigured()) {
    return getLocalPaymentGatewayConfig();
  }
  const force = Boolean(options?.force);
  const now = Date.now();
  if (!force) {
    let cachedTs = lastGatewayConfigFetchTs;
    if (!cachedTs && typeof localStorage !== "undefined") {
      try {
        const raw = Number(localStorage.getItem(GATEWAY_CONFIG_CACHE_TS_KEY) || 0);
        if (Number.isFinite(raw) && raw > 0) {
          cachedTs = raw;
          lastGatewayConfigFetchTs = raw;
        }
      } catch {}
    }
    if (cachedTs > 0 && now - cachedTs < GATEWAY_CONFIG_CACHE_TTL_MS) {
      return getLocalPaymentGatewayConfig();
    }
    if (gatewayConfigInFlight) {
      return gatewayConfigInFlight;
    }
  }
  gatewayConfigInFlight = (async () => {
    try {
      // Students read the public-safe mirror. The full row is admin-only because
      // it contains the Cashfree secret.
      let raw: any = null;
      const { data: publicRow } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", PUBLIC_GATEWAY_SETTINGS_KEY)
        .maybeSingle();

      if (publicRow?.value) {
        raw = publicRow.value;
      } else {
        // Backward compatibility for projects that have not run the public-config
        // migration yet (only admins can read this row).
        const { data: privateRow } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "payment_gateway_config")
          .maybeSingle();
        if (privateRow?.value) raw = privateRow.value;
      }

      if (raw) {
        const cfg = stripGatewaySecret(mergeGatewayConfig(raw));
        inMemoryGatewayConfig = cfg;
        lastGatewayConfigFetchTs = Date.now();
        if (typeof window !== "undefined") {
          try {
            localStorage.setItem(STORAGE_KEY_GATEWAY, JSON.stringify(cfg));
            localStorage.setItem(GATEWAY_CONFIG_CACHE_TS_KEY, String(lastGatewayConfigFetchTs));
          } catch {}
          window.dispatchEvent(
            new CustomEvent("disha_gateway_config_updated", { detail: cfg })
          );
        }
        return cfg;
      }
    } catch (err) {
      console.warn("[PaymentGateway] Cloud load note:", err);
    }
    return getLocalPaymentGatewayConfig();
  })().finally(() => {
    gatewayConfigInFlight = null;
  });
  return gatewayConfigInFlight;
}

// Bootstrap fallback only. The live allow-list is app_settings.key='admin_emails'
// (same source used by the admin-manage-orders Edge Function).
const FALLBACK_ADMIN_EMAILS = [
  "jagdishpaliyaljat@gmail.com",
  "jagdishpaliyaljat2003@gmail.com",
  "zdpaliyal@gmail.com",
  "kamleshchoudhary96022@gmail.com",
  "disha2020prep@gmail.com",
];

function parseAdminEmails(value: unknown): string[] {
  const raw: unknown[] = Array.isArray(value)
    ? value
    : Array.isArray((value as any)?.emails) ? (value as any).emails : [];
  return raw
    .map((item) => String(item || "").trim().toLowerCase())
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

async function configuredAdminEmails(): Promise<Set<string>> {
  const emails = new Set(FALLBACK_ADMIN_EMAILS.map((e) => e.toLowerCase()));
  if (!isSupabaseConfigured()) return emails;
  try {
    const { data } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "admin_emails")
      .maybeSingle();
    for (const email of parseAdminEmails(data?.value)) emails.add(email);
  } catch {
    // Keep the bootstrap list if the setting cannot be read.
  }
  return emails;
}

/** Defence in depth: RLS is the real gate, but also check the signed session here. */
async function isVerifiedAdmin(): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return false;
  return (
    user.app_metadata?.role === "admin" ||
    (await configuredAdminEmails()).has(String(user.email || "").toLowerCase())
  );
}

/**
 * Admin-only loader: returns the raw config INCLUDING the Cashfree secret key.
 * Never writes to localStorage and never dispatches a global event.
 * Protected by BOTH a verified-session check here and the app_settings RLS
 * policy (admin-only read on this row).
 */
export async function fetchGatewayConfigForAdmin(): Promise<PaymentGatewayConfig> {
  if (!isSupabaseConfigured()) return getLocalPaymentGatewayConfig();
  if (!(await isVerifiedAdmin())) {
    console.warn("[PaymentGateway] Admin config access denied");
    return getLocalPaymentGatewayConfig();
  }
  try {
    const { data, error } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "payment_gateway_config")
      .maybeSingle();

    if (!error && data?.value) {
      return mergeGatewayConfig(data.value);
    }

    // Fallback: the public row is readable even if the private row is missing.
    const { data: publicRow } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", PUBLIC_GATEWAY_SETTINGS_KEY)
      .maybeSingle();
    if (publicRow?.value) return mergeGatewayConfig(publicRow.value);
  } catch (err) {
    console.warn("[PaymentGateway] Admin config load note:", err);
  }
  return getLocalPaymentGatewayConfig();
}

export async function savePaymentGatewayConfigToCloud(
  config: PaymentGatewayConfig,
  adminEmail: string = "admin"
): Promise<{ success: boolean; error?: string }> {
  try {
    const publicConfig = stripGatewaySecret(config);
    inMemoryGatewayConfig = publicConfig;
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_GATEWAY, JSON.stringify(publicConfig));
      window.dispatchEvent(
        new CustomEvent("disha_gateway_config_updated", { detail: publicConfig })
      );
    }

    if (!isSupabaseConfigured()) {
      return { success: true };
    }

    const valueToSave: PaymentGatewayConfig = {
      ...config,
      cashfree: {
        enabled: Boolean(config.cashfree?.enabled),
        environment: config.cashfree?.environment || "SANDBOX",
      },
    };

    const { error } = await supabase
      .from("app_settings")
      .upsert({
        key: "payment_gateway_config",
        value: valueToSave,
        description: "Payment gateway controls (Cashfree switch/environment & UPI QR details)",
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      }, { onConflict: "key" });

    if (error) {
      return { success: false, error: error.message };
    }

    // Keep the public-safe mirror in sync
    const { error: publicError } = await supabase
      .from("app_settings")
      .upsert({
        key: PUBLIC_GATEWAY_SETTINGS_KEY,
        value: valueToSave,
        description: "Public payment gateway settings (gateway ON/OFF, environment, UPI)",
        updated_at: new Date().toISOString(),
        updated_by: adminEmail,
      }, { onConflict: "key" });

    if (publicError) {
      console.warn("[PaymentGateway] Public config sync note:", publicError.message);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to save gateway config" };
  }
}

/**
 * Formats a clean, high-conversion subtitle for a premium plan.
 */
export function formatPlanSubtitle(plan: AdminPremiumPlan): string {
  if (!plan) return "";
  if (plan.id === "trial_weekly" || plan.isAutoPay) {
    return `₹${plan.amount} Auto-Pay (${plan.duration || "7 Days"})`;
  }
  if (plan.id === "monthly") {
    return `₹${plan.amount} / month (30 days)`;
  }
  if (plan.id === "yearly") {
    return `₹${plan.amount} / year (₹12/mo)`;
  }
  if (plan.id === "lifetime") {
    return `₹${plan.amount} one-time (Lifetime)`;
  }
  return `₹${plan.amount} / ${plan.duration || "Plan"}`;
}

/**
 * Returns the recommended plan (Yearly or Popular) from available plans.
 */
export function getRecommendedPlan(plans: AdminPremiumPlan[]): AdminPremiumPlan {
  if (!plans || plans.length === 0) return DEFAULT_PREMIUM_PLANS[0];
  const yearly = plans.find((p) => p.id === "yearly");
  if (yearly) return yearly;
  const popular = plans.find((p) => p.isPopular);
  if (popular) return popular;
  return plans[0];
}

// Auto-fetch on module load in browser
if (typeof window !== "undefined") {
  // Hydrate the master switch synchronously so the first render is not free-mode
  // for an admin who already turned VIP ON.
  getLocalMonetizationConfig();
  setTimeout(() => {
    fetchPremiumConfigFromCloud().catch(() => {});
    fetchPaymentGatewayConfigFromCloud().catch(() => {});
  }, 100);
}
