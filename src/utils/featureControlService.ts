import { useCallback, useSyncExternalStore } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

export type FeatureKey =
  | "disha_ai"
  | "live_battle"
  | "live_tests"
  | "pyq_vault"
  | "custom_test"
  | "news_articles"
  | "omr_scanner"
  | "pdf_export"
  | "guest_mode"
  | "ai_video_notes";

export type FeatureCategory = "ai" | "battle" | "exam" | "practice" | "general";

export interface AppFeatureItem {
  key: FeatureKey;
  name: string;
  hindiName: string;
  description: string;
  category: FeatureCategory;
  enabled: boolean;
  maintenanceMessage?: string;
  iconName?: string;
}

export const DEFAULT_APP_FEATURES: Record<FeatureKey, AppFeatureItem> = {
  disha_ai: {
    key: "disha_ai",
    name: "Disha AI Companion",
    hindiName: "Disha AI Companion & Doubt Solver",
    description: "Floating AI button, voice chatbot and explanation generator",
    category: "ai",
    enabled: true,
    iconName: "Sparkles",
  },
  live_battle: {
    key: "live_battle",
    name: "1v1 Quiz Battle",
    hindiName: "1v1 Live Quiz Battle",
    description: "Real-time multiplayer quiz battles with peers",
    category: "battle",
    enabled: true,
    iconName: "Swords",
  },
  live_tests: {
    key: "live_tests",
    name: "Live Mock Tests",
    hindiName: "Live Mock Tests & All-Rajasthan Rank",
    description: "Scheduled live mock tests and state-level rank list",
    category: "exam",
    enabled: true,
    iconName: "Trophy",
  },
  pyq_vault: {
    key: "pyq_vault",
    name: "PYQ Vault",
    hindiName: "Previous Year Question Papers",
    description: "Official previous year examination papers",
    category: "practice",
    enabled: true,
    iconName: "FileText",
  },
  custom_test: {
    key: "custom_test",
    name: "20-20 Custom Test Builder",
    hindiName: "20-20 Smart Custom Test",
    description: "Create custom tests by choosing subjects and question count",
    category: "practice",
    enabled: true,
    iconName: "Compass",
  },
  news_articles: {
    key: "news_articles",
    name: "Exam News & Current Affairs",
    hindiName: "Exam News & Official Circulars",
    description: "Latest exam notifications, announcements, and current affairs",
    category: "general",
    enabled: true,
    iconName: "Newspaper",
  },
  omr_scanner: {
    key: "omr_scanner",
    name: "Paper & OMR Scanner",
    hindiName: "Paper & OMR Scanner",
    description: "Camera and gallery question paper and OMR sheet scanning",
    category: "ai",
    enabled: true,
    iconName: "Scan",
  },
  pdf_export: {
    key: "pdf_export",
    name: "PDF Download & Export",
    hindiName: "PDF Download & Export",
    description: "Print-friendly PDF downloads of question banks and tests",
    category: "general",
    enabled: true,
    iconName: "Download",
  },
  guest_mode: {
    key: "guest_mode",
    name: "Guest Practice Mode",
    hindiName: "Guest Practice Mode",
    description: "Guest mode has been disabled; sign-in is required",
    category: "general",
    enabled: false,
    iconName: "UserCheck",
  },
  ai_video_notes: {
    key: "ai_video_notes",
    name: "AI Video Notes",
    hindiName: "Video Notes AI — YouTube से Notes, MCQ aur PDF",
    description: "Paste a YouTube lecture link to generate topper-style notes, MCQ practice and a printable PDF. Notes stay on the student device; generation uses the Admin AI key pool via ai-gateway.",
    category: "ai",
    enabled: false,
    iconName: "Sparkles",
  },
};

const FEATURE_FLAGS_STORAGE_KEY = "disha_app_feature_flags_v1";
const REALTIME_CHANNEL_NAME = "app_features_channel";

// In-memory cache for ultra-fast sync
let inMemoryFeatures: Record<FeatureKey, AppFeatureItem> = { ...DEFAULT_APP_FEATURES };

/**
 * Get synchronously from local storage or memory cache (0ms latency)
 */
export function getLocalAppFeatures(): Record<FeatureKey, AppFeatureItem> {
  if (typeof window === "undefined") return { ...DEFAULT_APP_FEATURES };

  try {
    const raw = localStorage.getItem(FEATURE_FLAGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Merge with defaults in case new keys were added, while preserving extra module keys
      const merged: Record<string, AppFeatureItem> = { ...DEFAULT_APP_FEATURES };
      for (const k of Object.keys(parsed || {})) {
        if (parsed[k] && typeof parsed[k] === "object") {
          merged[k] = merged[k]
            ? { ...merged[k], ...parsed[k] }
            : (parsed[k] as AppFeatureItem);
        }
      }
      inMemoryFeatures = merged as Record<FeatureKey, AppFeatureItem>;
      return merged as Record<FeatureKey, AppFeatureItem>;
    }
  } catch (err) {
    console.warn("[featureControl] Failed to read from localStorage:", err);
  }

  return { ...inMemoryFeatures };
}

/**
 * Check if a specific feature or module key is currently enabled
 */
export function isAppFeatureEnabled(key: FeatureKey | (string & {})): boolean {
  const current = getLocalAppFeatures() as Record<string, AppFeatureItem | undefined>;
  const item = current[key];
  return item && typeof item.enabled === "boolean" ? item.enabled : true;
}

/**
 * Save features locally and dispatch custom event
 */
function saveFeaturesLocally(features: Record<FeatureKey, AppFeatureItem>): void {
  inMemoryFeatures = { ...features };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(FEATURE_FLAGS_STORAGE_KEY, JSON.stringify(features));
      window.dispatchEvent(new CustomEvent("disha_app_feature_flags_updated", { detail: features }));
      window.dispatchEvent(new CustomEvent("disha_features_updated", { detail: features }));
    } catch (err) {
      console.warn("[featureControl] Failed to save to localStorage:", err);
    }
  }
}

let inFlightCloudFetch: Promise<Record<FeatureKey, AppFeatureItem>> | null = null;
let lastCloudFetchAt = 0;
const CLOUD_FETCH_TTL_MS = 2 * 60_000;

/**
 * Fetch latest features from Supabase app_settings table (deduplicated)
 */
export async function fetchAppFeaturesFromCloud(force = false): Promise<Record<FeatureKey, AppFeatureItem>> {
  if (!isSupabaseConfigured()) {
    return getLocalAppFeatures();
  }

  if (!force && lastCloudFetchAt > 0 && Date.now() - lastCloudFetchAt < CLOUD_FETCH_TTL_MS) {
    return getLocalAppFeatures();
  }

  if (inFlightCloudFetch) {
    return inFlightCloudFetch;
  }

  inFlightCloudFetch = (async () => {
    try {
      let cloudData: { value: any } | null = null;
      let error: any = null;

      if (!force) {
        try {
          const { getR2PublicSetting } = await import("./r2PublicConfig");
          const r2Val = await getR2PublicSetting<Record<string, Partial<AppFeatureItem>>>("feature_flags");
          if (r2Val && typeof r2Val === "object") {
            cloudData = { value: r2Val };
          }
        } catch {}
      }

      if (!cloudData) {
        const res = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "feature_flags")
          .maybeSingle();
        cloudData = res.data as any;
        error = res.error;
      }

      const data = cloudData;
      if (error) {
        console.warn("[featureControl] Cloud fetch warning:", error.message);
        return getLocalAppFeatures();
      }

      lastCloudFetchAt = Date.now();
      if (data && data.value && typeof data.value === "object") {
        const cloudValues = data.value as Record<string, Partial<AppFeatureItem>>;
        const merged: Record<string, AppFeatureItem> = { ...DEFAULT_APP_FEATURES };

        for (const k of Object.keys(cloudValues)) {
          const cloudItem = cloudValues[k];
          if (cloudItem && typeof cloudItem === "object") {
            merged[k] = merged[k]
              ? { ...merged[k], ...cloudItem }
              : (cloudItem as AppFeatureItem);
          }
        }

        saveFeaturesLocally(merged as Record<FeatureKey, AppFeatureItem>);
        return merged as Record<FeatureKey, AppFeatureItem>;
      }
    } catch (err) {
      console.warn("[featureControl] Cloud fetch exception:", err);
    } finally {
      inFlightCloudFetch = null;
    }

    return getLocalAppFeatures();
  })();

  return inFlightCloudFetch;
}

/**
 * Save/Update features in Cloud (Supabase) + LocalStorage + Realtime Broadcast
 */
export async function saveAppFeaturesToCloud(
  updatedFeatures: Record<FeatureKey, AppFeatureItem>,
  adminEmail: string = "admin"
): Promise<{ success: boolean; error?: string }> {
  // 1. Immediately update locally so UI responds with zero lag
  saveFeaturesLocally(updatedFeatures);

  // 2. Persist to Supabase app_settings table
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase
        .from("app_settings")
        .upsert(
          {
            key: "feature_flags",
            value: updatedFeatures,
            description: "Application feature toggles and access control",
            updated_at: new Date().toISOString(),
            updated_by: adminEmail,
          },
          { onConflict: "key" }
        );

      if (error) {
        console.error("[featureControl] Supabase upsert error:", error);
        return { success: false, error: error.message };
      }

      lastCloudFetchAt = Date.now();
      import("./r2PublishTrigger")
        .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
        .catch(() => {});

      // 3. Best-effort broadcast update to live client instances (ensure channel is joined first)
      try {
        const channel = supabase.channel(REALTIME_CHANNEL_NAME);
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 1500);
          channel.subscribe((status: string) => {
            if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
              clearTimeout(timer);
              resolve();
            }
          });
        });
        await channel.send({
          type: "broadcast",
          event: "features_changed",
          payload: { features: updatedFeatures, timestamp: Date.now() },
        });
        try {
          supabase.removeChannel(channel);
        } catch {}
      } catch (broadcastErr) {
        console.warn("[featureControl] Realtime broadcast non-fatal err:", broadcastErr);
      }

      return { success: true };
    } catch (err: any) {
      console.error("[featureControl] Cloud save exception:", err);
      return { success: false, error: err?.message || "Failed to update cloud settings" };
    }
  }

  return { success: true };
}

/**
 * Toggle a single feature and sync
 */
export async function toggleSingleFeature(
  key: FeatureKey,
  enabled: boolean,
  adminEmail: string = "admin",
  maintenanceMessage?: string
): Promise<boolean> {
  const current = getLocalAppFeatures();
  if (!current[key]) return false;

  const updated: Record<FeatureKey, AppFeatureItem> = {
    ...current,
    [key]: {
      ...current[key],
      enabled,
      ...(maintenanceMessage !== undefined ? { maintenanceMessage } : {}),
    },
  };

  const res = await saveAppFeaturesToCloud(updated, adminEmail);
  return res.success;
}

function isValidAppFeatureMap(detail: unknown): detail is Record<FeatureKey, AppFeatureItem> {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return false;
  const candidate = detail as Record<string, any>;
  // AppFeatureItem objects always carry a boolean `enabled` field (unlike FeatureAccessRule which uses `is_enabled`)
  return Object.values(candidate).some((item) => item && typeof item === "object" && typeof item.enabled === "boolean");
}

/**
 * Setup Local + Visibility-aware polling subscription to listen for Admin changes
 */
export function subscribeToAppFeatureUpdates(
  onUpdate: (features: Record<FeatureKey, AppFeatureItem>) => void
): () => void {
  // 1. Listen only for dedicated app feature flag events (never collide with FeatureAccessRule matrix events)
  const handleLocalEvent = (e: Event) => {
    const custom = e as CustomEvent<Record<FeatureKey, AppFeatureItem>>;
    if (isValidAppFeatureMap(custom.detail)) {
      onUpdate(custom.detail);
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === FEATURE_FLAGS_STORAGE_KEY || e.key === "disha_users_app_control_v2") {
      onUpdate(getLocalAppFeatures());
      fetchAppFeaturesFromCloud(true).then(onUpdate).catch(() => {});
    }
  };

  const handleRefreshSignal = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    fetchAppFeaturesFromCloud(false).then(onUpdate).catch(() => {});
  };

  const handleUsersControlUpdated = () => {
    onUpdate(getLocalAppFeatures());
  };

  let pollTimer: number | null = null;
  if (typeof window !== "undefined") {
    window.addEventListener("disha_app_feature_flags_updated", handleLocalEvent);
    window.addEventListener("disha-users-app-control-updated", handleUsersControlUpdated);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("online", handleRefreshSignal);
    pollTimer = window.setInterval(handleRefreshSignal, 30 * 60_000);
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleRefreshSignal);
  }

  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener("disha_app_feature_flags_updated", handleLocalEvent);
      window.removeEventListener("disha-users-app-control-updated", handleUsersControlUpdated);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("online", handleRefreshSignal);
      if (pollTimer !== null) window.clearInterval(pollTimer);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleRefreshSignal);
    }
  };
}

/**
 * Shared module-level store so multiple useAppFeatures() callers (App, BottomNav,
 * HomeTab, StudentNavigationDrawer) share a single cloud fetch, event listener
 * set, and polling timer instead of duplicating them 4x on every mount.
 */
interface AppFeaturesStoreState {
  features: Record<FeatureKey, AppFeatureItem>;
  isLoading: boolean;
}

const appFeaturesListeners = new Set<() => void>();
let appFeaturesSnapshot: AppFeaturesStoreState | null = null;
let appFeaturesUnsubscribe: (() => void) | null = null;
let appFeaturesInitialFetchStarted = false;
let appFeaturesInFlightFetch: Promise<Record<FeatureKey, AppFeatureItem>> | null = null;

function areAppFeatureMapsEqual(
  a: Record<FeatureKey, AppFeatureItem>,
  b: Record<FeatureKey, AppFeatureItem>
): boolean {
  const keysA = Object.keys(a) as FeatureKey[];
  const keysB = Object.keys(b) as FeatureKey[];
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const itemA = a[k];
    const itemB = b[k];
    if (!itemA || !itemB) return false;
    if (
      itemA.enabled !== itemB.enabled ||
      itemA.maintenanceMessage !== itemB.maintenanceMessage ||
      itemA.name !== itemB.name ||
      itemA.hindiName !== itemB.hindiName ||
      itemA.description !== itemB.description ||
      itemA.category !== itemB.category
    ) {
      return false;
    }
  }
  return true;
}

function getAppFeaturesSnapshot(): AppFeaturesStoreState {
  if (!appFeaturesSnapshot) {
    appFeaturesSnapshot = {
      features: getLocalAppFeatures(),
      isLoading: false,
    };
  }
  return appFeaturesSnapshot;
}

function emitAppFeaturesSnapshot(next: AppFeaturesStoreState) {
  const prev = appFeaturesSnapshot;
  if (
    prev &&
    prev.isLoading === next.isLoading &&
    areAppFeatureMapsEqual(prev.features, next.features)
  ) {
    return;
  }
  appFeaturesSnapshot = next;
  appFeaturesListeners.forEach((listener) => listener());
}

function refreshSharedAppFeatures(force = false): Promise<Record<FeatureKey, AppFeatureItem>> {
  if (appFeaturesInFlightFetch && !force) return appFeaturesInFlightFetch;
  const promise = fetchAppFeaturesFromCloud(force)
    .then((cloud) => {
      emitAppFeaturesSnapshot({ features: cloud, isLoading: false });
      return cloud;
    })
    .finally(() => {
      if (appFeaturesInFlightFetch === promise) {
        appFeaturesInFlightFetch = null;
      }
    });
  appFeaturesInFlightFetch = promise;
  return promise;
}

function subscribeAppFeaturesStore(listener: () => void): () => void {
  appFeaturesListeners.add(listener);

  if (!appFeaturesUnsubscribe) {
    appFeaturesUnsubscribe = subscribeToAppFeatureUpdates((updated) => {
      const current = getAppFeaturesSnapshot();
      emitAppFeaturesSnapshot({ features: updated, isLoading: current.isLoading });
    });
  }

  if (!appFeaturesInitialFetchStarted) {
    appFeaturesInitialFetchStarted = true;
    void refreshSharedAppFeatures(false);
  }

  return () => {
    appFeaturesListeners.delete(listener);
    if (appFeaturesListeners.size === 0 && appFeaturesUnsubscribe) {
      appFeaturesUnsubscribe();
      appFeaturesUnsubscribe = null;
      appFeaturesInitialFetchStarted = false;
    }
  };
}

/**
 * React Hook for User App & Admin to consume and control features dynamically
 */
export function useAppFeatures() {
  const snapshot = useSyncExternalStore(
    subscribeAppFeaturesStore,
    getAppFeaturesSnapshot,
    getAppFeaturesSnapshot
  );

  const features = snapshot.features;
  const isLoading = snapshot.isLoading;

  const isEnabled = useCallback(
    (key: FeatureKey | (string & {})): boolean => {
      const item = (features as Record<string, AppFeatureItem | undefined>)[key];
      return item && typeof item.enabled === "boolean" ? item.enabled : true;
    },
    [features]
  );

  const toggle = useCallback(
    async (key: FeatureKey, enabled: boolean, adminEmail?: string, message?: string) => {
      // Optimistic local update shared across all mounted consumers
      const current = getAppFeaturesSnapshot();
      const nextFeatures: Record<FeatureKey, AppFeatureItem> = {
        ...current.features,
        [key]: {
          ...current.features[key],
          enabled,
          ...(message !== undefined ? { maintenanceMessage: message } : {}),
        },
      };
      emitAppFeaturesSnapshot({ features: nextFeatures, isLoading: current.isLoading });

      return await toggleSingleFeature(key, enabled, adminEmail, message);
    },
    []
  );

  return {
    features,
    isEnabled,
    toggle,
    isLoading,
    refresh: refreshSharedAppFeatures,
  };
}

