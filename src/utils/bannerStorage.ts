import { AppBanner } from "../types";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { withTimeout, ADMIN_FETCH_TIMEOUT_MS } from "./timeoutRace";
import { compressImageToWebP } from "./imageOptimizer";

const LOCAL_BANNERS_KEY = "disha2020_banners_v2";
const LEGACY_LOCAL_BANNERS_KEY = "quizpro_banners_v2";
const DELETED_BANNERS_KEY = "disha2020_deleted_banners_v1";
const LEGACY_DELETED_BANNERS_KEY = "quizpro_deleted_banners_v1";

let inMemoryBanners: AppBanner[] = [];

/** Upgrades legacy (pre-AppBanner) records to the current shape. */
export function normalizeBanner(raw: any, idx = 0): AppBanner {
  const legacy = raw || {};
  const rawAction = legacy.actionTab
    ?? legacy.action_tab
    ?? legacy.actionUrl
    ?? (typeof legacy.actionData === "string" ? legacy.actionData : undefined)
    ?? (legacy.actionType && legacy.actionType !== "none" ? legacy.actionType : undefined);
  const actionTab = typeof rawAction === "string" ? (rawAction.trim() || undefined) : undefined;

  return {
    id: legacy.id || `banner_${Date.now()}_${idx}`,
    title: legacy.title || "",
    subtitle: legacy.subtitle || "",
    badge: legacy.badge || "",
    color: legacy.color || "from-[#800020] to-[#3B0613]",
    iconName: legacy.iconName || "Image",
    actionLabel: legacy.actionLabel || "",
    actionTab,
    imageUrl: legacy.imageUrl || "",
    isActive: legacy.isActive !== undefined ? Boolean(legacy.isActive) : true,
    order: typeof legacy.order === "number"
      ? legacy.order
      : (typeof legacy.priority === "number" ? legacy.priority : (typeof legacy.display_order === "number" ? legacy.display_order : idx)),
    createdAt: legacy.createdAt || legacy.created_at || new Date().toISOString(),
    updatedAt: legacy.updatedAt || legacy.updated_at,
  };
}

export function mapRowToBanner(row: any): AppBanner {
  return normalizeBanner({
    id: row.id,
    title: row.title || "",
    subtitle: row.subtitle || "",
    badge: row.badge || "",
    color: row.color || "from-[#800020] to-[#3B0613]",
    iconName: row.icon_name || "Image",
    actionLabel: row.action_label || "",
    actionTab: row.action_tab || undefined,
    imageUrl: row.image_url || undefined,
    isActive: row.is_active !== undefined ? Boolean(row.is_active) : true,
    order: typeof row.display_order === "number" ? row.display_order : 0,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || undefined,
  });
}

export function mapBannerToRow(banner: AppBanner): any {
  return {
    id: banner.id,
    title: banner.title || "",
    subtitle: banner.subtitle || "",
    badge: banner.badge || "",
    color: banner.color || "from-[#800020] to-[#3B0613]",
    icon_name: banner.iconName || "Image",
    action_label: banner.actionLabel || "",
    action_tab: typeof banner.actionTab === "string" ? (banner.actionTab.trim() || null) : null,
    image_url: banner.imageUrl || null,
    is_active: banner.isActive !== false,
    display_order: typeof banner.order === "number" ? banner.order : 0,
    created_at: banner.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function getLocalBanners(): AppBanner[] {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return inMemoryBanners;
    }
    const raw = localStorage.getItem(LOCAL_BANNERS_KEY) || localStorage.getItem(LEGACY_LOCAL_BANNERS_KEY);
    if (!raw) return inMemoryBanners;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeBanner) : inMemoryBanners;
  } catch {
    return inMemoryBanners;
  }
}

function setLocalBanners(banners: AppBanner[]): void {
  inMemoryBanners = banners;
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return;
    }
    localStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(banners));
  } catch (err) {
    console.warn("Failed to store local banners", err);
  }
}

export function getDeletedBannerIds(): string[] {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return [];
    }
    const raw = localStorage.getItem(DELETED_BANNERS_KEY) || localStorage.getItem(LEGACY_DELETED_BANNERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function addDeletedBannerId(id: string): void {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    const list = getDeletedBannerIds();
    if (!list.includes(id)) {
      list.push(id);
      localStorage.setItem(DELETED_BANNERS_KEY, JSON.stringify(list));
    }
  } catch {}
}

export function clearDeletedBannerIds(): void {
  try {
    if (typeof window === "undefined" || typeof localStorage === "undefined") return;
    localStorage.removeItem(DELETED_BANNERS_KEY);
    localStorage.removeItem(LEGACY_DELETED_BANNERS_KEY);
  } catch {}
}

const BANNER_COLUMNS =
  "id,title,subtitle,badge,color,icon_name,action_label,action_tab,image_url,is_active,display_order,created_at,updated_at";
const BANNER_FETCH_TTL_MS = 15 * 60 * 1000;
const BANNER_LAST_FETCH_KEY = "disha_banners_last_fetch_ts";
let lastBannerFetchTs = 0;
let inFlightActiveBannersFetch: Promise<AppBanner[]> | null = null;

export async function fetchActiveBanners(options?: { force?: boolean }): Promise<AppBanner[]> {
  const local = getLocalBanners();
  const deleted = new Set(getDeletedBannerIds());
  const localActive = local
    .filter((b) => b.isActive !== false && !deleted.has(b.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  if (!isSupabaseConfigured()) {
    return localActive;
  }

  const now = Date.now();
  if (!options?.force && localActive.length > 0) {
    let ts = lastBannerFetchTs;
    if (!ts && typeof localStorage !== "undefined") {
      try {
        ts = Number(localStorage.getItem(BANNER_LAST_FETCH_KEY) || 0);
        if (Number.isFinite(ts) && ts > 0) lastBannerFetchTs = ts;
      } catch {}
    }
    if (ts > 0 && now - ts < BANNER_FETCH_TTL_MS) {
      return localActive;
    }
  }

  if (inFlightActiveBannersFetch) {
    return inFlightActiveBannersFetch;
  }

  inFlightActiveBannersFetch = (async () => {
    // Try zero-egress Cloudflare R2 config.json first on non-forced loads
    if (!options?.force) {
      try {
        const { fetchR2ConfigBundle } = await import("./r2CurriculumLoader");
        const bundle = await fetchR2ConfigBundle();
        if (bundle && Array.isArray(bundle.banners)) {
          const cloudBanners = bundle.banners.map(mapRowToBanner).filter((b) => !deleted.has(b.id));
          if (cloudBanners.length > 0 || bundle.banners.length === 0) {
            setLocalBanners(cloudBanners);
            lastBannerFetchTs = Date.now();
            try {
              if (typeof localStorage !== "undefined") {
                localStorage.setItem(BANNER_LAST_FETCH_KEY, String(lastBannerFetchTs));
              }
            } catch {}
            return cloudBanners;
          }
        }
      } catch {}
    }

    try {
      const result: any = await withTimeout(
        supabase
          .from("banners")
          .select(BANNER_COLUMNS)
          .eq("is_active", true)
          .order("display_order", { ascending: true }),
        ADMIN_FETCH_TIMEOUT_MS
      );
      const { data, error } = result ?? { data: null, error: null };

      if (!error && Array.isArray(data)) {
        const cloudBanners = data.map(mapRowToBanner).filter((b) => !deleted.has(b.id));
        if (cloudBanners.length > 0 || data.length === 0) {
          setLocalBanners(cloudBanners);
          lastBannerFetchTs = Date.now();
          try {
            if (typeof localStorage !== "undefined") {
              localStorage.setItem(BANNER_LAST_FETCH_KEY, String(lastBannerFetchTs));
            }
          } catch {}
          return cloudBanners;
        }
      }
    } catch (err) {
      console.warn("[BannerStorage] Error fetching active banners from cloud:", err);
    }

    return localActive;
  })().finally(() => {
    inFlightActiveBannersFetch = null;
  });

  return inFlightActiveBannersFetch;
}

export async function fetchAllBanners(): Promise<AppBanner[]> {
  const local = getLocalBanners();
  const deleted = new Set(getDeletedBannerIds());

  if (isSupabaseConfigured()) {
    try {
      const result: any = await withTimeout(
        supabase
          .from("banners")
          .select(BANNER_COLUMNS)
          .order("display_order", { ascending: true }),
        ADMIN_FETCH_TIMEOUT_MS
      );
      const { data, error } = result ?? { data: null, error: null };

      if (!error && Array.isArray(data)) {
        const cloudBanners = data.map(mapRowToBanner).filter((b) => !deleted.has(b.id));
        setLocalBanners(cloudBanners);
        return cloudBanners;
      }
    } catch (err) {
      console.warn("[BannerStorage] Error fetching all banners from cloud:", err);
    }
  }

  return local
    .filter((b) => !deleted.has(b.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function compressBannerImage(file: File): Promise<string> {
  return compressImageToWebP(file, {
    maxWidth: 1200,
    maxHeight: 600,
    quality: 0.82,
  });
}

export async function saveBanner(banner: Partial<AppBanner>): Promise<string> {
  const current = getLocalBanners();
  const bannerId = banner.id || `banner_${Date.now()}`;
  const existing = current.find((b) => b.id === bannerId);
  const completeBanner: AppBanner = normalizeBanner({
    ...existing,
    ...banner,
    id: bannerId,
    order: typeof banner.order === "number"
      ? banner.order
      : (existing?.order ?? current.length),
    isActive: banner.isActive !== undefined ? banner.isActive : (existing?.isActive ?? true),
    createdAt: banner.createdAt || existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const idx = current.findIndex((b) => b.id === bannerId);
  const updatedList = idx >= 0 ? [...current] : [...current, completeBanner];
  if (idx >= 0) updatedList[idx] = completeBanner;

  setLocalBanners(updatedList);

  if (isSupabaseConfigured()) {
    const row = mapBannerToRow(completeBanner);
    const { error } = await supabase.from("banners").upsert(row);
    if (error) {
      throw new Error(error.message || "Failed to save banner to Supabase");
    }
    import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
  }

  return bannerId;
}

export async function deleteBanner(bannerId: string): Promise<void> {
  const current = getLocalBanners();
  const updated = current.filter((b) => b.id !== bannerId);
  setLocalBanners(updated);
  addDeletedBannerId(bannerId);

  if (isSupabaseConfigured()) {
    const { error } = await supabase.from("banners").delete().eq("id", bannerId);
    if (error) {
      throw new Error(error.message || "Failed to delete banner from Supabase");
    }
    import("./r2PublishTrigger").then(({ scheduleR2Publish }) => scheduleR2Publish()).catch(() => {});
  }
}

export function subscribeToActiveBanners(callback: (banners: AppBanner[]) => void): () => void {
  const local = getLocalBanners();
  const deleted = new Set(getDeletedBannerIds());
  const active = local
    .filter((b) => b.isActive !== false && !deleted.has(b.id))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  callback(active);

  // Fetch fresh from cloud asynchronously
  fetchActiveBanners()
    .then((fresh) => {
      callback(fresh);
    })
    .catch(() => {});

  // Zero-Realtime design (50k MAU): banners load from R2 config.json + 15m TTL cache
  // instead of holding a persistent WebSocket slot against Supabase Free's 200-conn cap.
  return () => {};
}
