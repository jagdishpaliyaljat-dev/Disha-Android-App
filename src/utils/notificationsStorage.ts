import { AppNotification } from "../types";
import { classifyExternalUrl, openExternalUrl } from "./externalLink";

const STORAGE_KEY = "rajprep_notifications_v1";
const SETTINGS_KEY = "rajprep_notification_settings_v1";

export interface NotificationSettings {
  studyReminders: boolean;
  revisionReminders: boolean;
  reminderTime: string; // e.g. "08:00"
  examUpdates: boolean;
  testNotifications: boolean;
  membershipAlerts: boolean;
  promotionalOffers: boolean;
  performanceMilestones: boolean;
  soundEnabled: boolean;
  optedOutAll: boolean;
}

export const defaultNotificationSettings: NotificationSettings = {
  studyReminders: true,
  revisionReminders: true,
  reminderTime: "08:30",
  examUpdates: true,
  testNotifications: true,
  membershipAlerts: true,
  promotionalOffers: true,
  performanceMilestones: true,
  soundEnabled: true,
  optedOutAll: false,
};

export const defaultNotifications: AppNotification[] = [];

/**
 * Identifies leftover test, demo, or sample notifications so they never appear
 * in the student notification feed or local cache.
 */
export function isDemoOrTestNotification(n: {
  id?: string;
  title?: string;
  hindiTitle?: string;
  message?: string;
  hindiMessage?: string;
}): boolean {
  if (!n) return true;
  const id = String(n.id || "").trim();
  const title = String(n.title || "").trim();
  const hindiTitle = String(n.hindiTitle || "").trim();
  const message = String(n.message || "").trim();

  if (/^(?:notif_obj_rep_|demo_|sample_|test_)/i.test(id) || /(?:demo|sample|dummy|test_notif)/i.test(id)) return true;
  if (
    id === "bcast_1795901566519_hgauc" ||
    id === "bcast_1795900350810_e1ngo" ||
    id === "bcast_1795903949642_8ihd1" ||
    id === "bcast_1795901512271_xmk7c" ||
    id === "bcast_1795901455123_8j9si"
  ) {
    return true;
  }
  if (/^(?:⚠️\s*⚠️|🔴\s*📢)$/i.test(title) || /^(?:yy|x)$/i.test(message)) return true;
  if (
    /\b(?:demo|sample|dummy)\b/i.test(title) ||
    /\b(?:demo|sample|dummy)\b/i.test(hindiTitle) ||
    /\b(?:demo|sample|dummy)\b/i.test(message) ||
    /^test(?:\s+(?:notification|alert|message|push))?$/i.test(title)
  ) {
    return true;
  }

  return false;
}

export const BROADCAST_MAX_AGE_DAYS = 7;
export const DIRECT_NOTIFICATION_MAX_AGE_DAYS = 14;
export const LOCAL_NOTIFICATION_MAX_AGE_DAYS = 14;

/**
 * Returns true if a notification is older than its retention window.
 * Broadcasts (`bcast_*`) expire after 7 days; all other notifications after 14 days.
 */
export function isNotificationExpired(
  n: { id?: string; timestamp?: string; createdAt?: string },
  nowMs: number = Date.now()
): boolean {
  const rawTs = n.timestamp || n.createdAt;
  if (!rawTs) return false;
  const ts = Date.parse(rawTs);
  if (!Number.isFinite(ts)) return false;
  const id = String(n.id || "");
  const maxDays = id.startsWith("bcast_")
    ? BROADCAST_MAX_AGE_DAYS
    : LOCAL_NOTIFICATION_MAX_AGE_DAYS;
  return nowMs - ts > maxDays * 86_400_000;
}

export function sortNotificationsNewestFirst(list: AppNotification[]): AppNotification[] {
  return [...list].sort((a, b) => {
    const tsA = Date.parse(a.timestamp || "") || 0;
    const tsB = Date.parse(b.timestamp || "") || 0;
    return tsB - tsA;
  });
}

export function loadNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const nowMs = Date.now();
      const cleaned = sortNotificationsNewestFirst(
        parsed.filter((item) => !isDemoOrTestNotification(item) && !isNotificationExpired(item, nowMs))
      );
      if (cleaned.length !== parsed.length) {
        saveNotifications(cleaned);
      }
      return cleaned;
    }
    return [];
  } catch (e) {
    console.warn("Failed to load notifications", e);
    return [];
  }
}

export function saveNotifications(notifications: AppNotification[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications));
  } catch (e) {
    console.error("Failed to save notifications to localStorage", e);
  }
}

export function clearNotificationsStorage(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem("disha_broadcast_notifications_v1");
    localStorage.removeItem("disha_direct_notifications_v1");
    localStorage.removeItem("disha2020_seen_broadcast_ids_v1");
    localStorage.removeItem("disha2020_admin_broadcasts_v2");
  } catch (e) {
    console.warn("Failed to clear notifications storage", e);
  }
}

/**
 * Resolves a validated external URL carried on an AppNotification, regardless of
 * whether it arrived in `actionData.url` (standard) or legacy `actionData.tab` /
 * missing `actionType === "open_link"`.
 */
export function getNotificationExternalUrl(
  notif?: Pick<AppNotification, "actionType" | "actionData"> | null
): string | null {
  if (!notif) return null;
  const candidate = notif.actionData?.url || notif.actionData?.target || notif.actionData?.tab;
  if (typeof candidate !== "string") return null;
  const classified = classifyExternalUrl(candidate);
  return classified ? classified.url : null;
}

/**
 * Safely opens an external/social media link from a notification
 * on both Android Capacitor (native app/system intent handoff) and Webapp.
 */
export function openExternalNotificationLink(rawUrl?: string | null): boolean | Promise<boolean> {
  return openExternalUrl(rawUrl);
}

export const NOTIFICATIONS_UPDATED_EVENT = "disha_notifications_updated";

/**
 * Prepend a new student notification and broadcast event to subscribers.
 */
export function addNotification(
  notifInput: Omit<AppNotification, "id" | "timestamp" | "read"> & Partial<Pick<AppNotification, "id" | "timestamp" | "read">>
): AppNotification {
  const newNotif: AppNotification = {
    id: notifInput.id || `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    title: notifInput.title,
    hindiTitle: notifInput.hindiTitle || notifInput.title,
    message: notifInput.message,
    hindiMessage: notifInput.hindiMessage || notifInput.message,
    category: notifInput.category || "study",
    timestamp: notifInput.timestamp || new Date().toISOString(),
    read: notifInput.read ?? false,
    priority: notifInput.priority || "normal",
    actionType: notifInput.actionType || "none",
    actionData: notifInput.actionData,
  };

  try {
    const current = loadNotifications();
    const updated = [newNotif, ...current.filter((n) => n.id !== newNotif.id)].slice(0, 150);
    saveNotifications(updated);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT, { detail: newNotif }));
    }
  } catch (err) {
    console.warn("[NotificationsStorage] Error adding notification:", err);
  }

  return newNotif;
}

export function loadNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultNotificationSettings;
    return { ...defaultNotificationSettings, ...JSON.parse(raw) };
  } catch {
    return defaultNotificationSettings;
  }
}

export function saveNotificationSettings(settings: NotificationSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (e) {
    console.error("Failed to save notification settings", e);
  }
}

/**
 * Direct-notification (admin → single student) local tracking.
 *
 * Two small per-device sets, both capped FIFO at 200 ids:
 * - Deleted tombstones: a direct notification the student deleted from their
 *   list must not resurrect on the next cloud sync (fetch would otherwise
 *   re-add any row that is not already in the local list). Ids are UUIDs, so a
 *   single global key is collision-safe across users on a shared device.
 * - Popup-shown ids (per user): a fresh direct alert pops up at most once per
 *   device per user. Dismissing it without tapping records the id here, so it
 *   never pops again on later app opens even while still unread in the list.
 */
const DIRECT_DELETED_KEY = "disha_direct_deleted_v1";
const DIRECT_POPUP_SHOWN_KEY_PREFIX = "disha_direct_popup_shown_v1:";
const DIRECT_ID_SET_CAP = 200;

function loadDirectIdSet(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function saveDirectIdSet(key: string, ids: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(ids.slice(-DIRECT_ID_SET_CAP)));
  } catch {}
}

export function loadDirectDeletedIds(): Set<string> {
  return new Set(loadDirectIdSet(DIRECT_DELETED_KEY));
}

export function addDirectDeletedId(notifId: string): void {
  const clean = String(notifId || "").trim();
  if (!clean) return;
  const key = DIRECT_DELETED_KEY;
  const ids = loadDirectIdSet(key);
  if (!ids.includes(clean)) {
    ids.push(clean);
    saveDirectIdSet(key, ids);
  }
}

function directPopupShownKey(userId?: string | null): string {
  return `${DIRECT_POPUP_SHOWN_KEY_PREFIX}${String(userId || "guest").trim() || "guest"}`;
}

export function loadDirectPopupShownIds(userId?: string | null): string[] {
  return loadDirectIdSet(directPopupShownKey(userId));
}

export function markDirectPopupShown(userId: string | null | undefined, notifId: string): string[] {
  const clean = String(notifId || "").trim();
  const key = directPopupShownKey(userId);
  const ids = loadDirectIdSet(key);
  if (clean && !ids.includes(clean)) {
    ids.push(clean);
    saveDirectIdSet(key, ids);
  }
  return ids;
}
