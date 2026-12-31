import { fetchR2ConfigBundle, type R2ConfigBundle } from "./r2CurriculumLoader";

/**
 * Strictly allow-listed public app_settings keys eligible for Cloudflare R2 CDN.
 * Never add private/secret keys (e.g. payment_gateway_config, admin_emails).
 */
export const PUBLIC_APP_SETTING_KEYS = [
  "admob_config",
  "app_global_configuration_live",
  "feature_flags",
  "free_plan_config",
  "monetization_config",
  "paywall_rules",
  "pdf_export_config",
  "premium_plans_config",
  "subscription_renewal_window_days",
  "payment_gateway_public_config",
  "users_app_control_v2",
] as const;

export type AllowedPublicSettingKey = (typeof PUBLIC_APP_SETTING_KEYS)[number];

const PUBLIC_KEY_SET = new Set<string>(PUBLIC_APP_SETTING_KEYS);
const LOCAL_CONFIG_CACHE_KEY = "disha_r2_public_config_v1";
const PUBLIC_CONFIG_TTL_MS = 2 * 60_000;

let memCache: { ts: number; configHash?: string; data: R2ConfigBundle } | null = null;
let inFlight: Promise<R2ConfigBundle | null> | null = null;

export function clearR2PublicConfigCache(): void {
  memCache = null;
  inFlight = null;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(LOCAL_CONFIG_CACHE_KEY);
    } catch {}
  }
}

export async function getR2PublicConfig(options?: {
  force?: boolean;
  expectedHash?: string;
}): Promise<R2ConfigBundle | null> {
  const force = Boolean(options?.force);
  const expectedHash = options?.expectedHash;
  const now = Date.now();
  if (!force) {
    if (
      memCache &&
      now - memCache.ts < PUBLIC_CONFIG_TTL_MS &&
      (!expectedHash || memCache.configHash === expectedHash)
    ) {
      return memCache.data;
    }
    if (typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem(LOCAL_CONFIG_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            parsed?.data &&
            typeof parsed.ts === "number" &&
            now - parsed.ts < PUBLIC_CONFIG_TTL_MS &&
            (!expectedHash || parsed.configHash === expectedHash)
          ) {
            memCache = { ts: parsed.ts, configHash: parsed.configHash, data: parsed.data };
            return parsed.data;
          }
        }
      } catch {}
    }
    if (inFlight) return inFlight;
  }

  inFlight = (async (): Promise<R2ConfigBundle | null> => {
    try {
      const bundle = await fetchR2ConfigBundle(force ? { force: true } : undefined);
      if (bundle && typeof bundle === "object") {
        // Strip any unexpected non-allowlisted setting keys defensively
        const safeSettings: Record<string, any> = {};
        if (bundle.appSettings && typeof bundle.appSettings === "object") {
          for (const [k, v] of Object.entries(bundle.appSettings)) {
            if (PUBLIC_KEY_SET.has(k)) {
              safeSettings[k] = v;
            }
          }
        }
        const safeBundle: R2ConfigBundle = {
          ...bundle,
          appSettings: safeSettings,
        };
        const ts = Date.now();
        const savedHash = expectedHash || (bundle as any)?.configHash || undefined;
        memCache = { ts, configHash: savedHash, data: safeBundle };
        if (typeof localStorage !== "undefined") {
          try {
            localStorage.setItem(LOCAL_CONFIG_CACHE_KEY, JSON.stringify({ ts, configHash: savedHash, data: safeBundle }));
          } catch {}
        }
        return safeBundle;
      }
    } catch {}
    return null;
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}

export async function getR2PublicSetting<T = any>(
  key: AllowedPublicSettingKey,
  options?: { force?: boolean }
): Promise<T | null> {
  if (!PUBLIC_KEY_SET.has(key)) return null;
  const bundle = await getR2PublicConfig(options);
  const entry = bundle?.appSettings?.[key];
  return entry && entry.value !== undefined ? (entry.value as T) : null;
}
