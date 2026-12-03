import { AppNotification } from "../types";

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

export function loadNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = parsed.filter((item) => !isDemoOrTestNotification(item));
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
  } catch (e) {
    console.warn("Failed to clear notifications storage", e);
  }
}

/**
 * Safely opens an external/social media HTTPS link from a notification
 * on both Android Capacitor (system browser / app deep link) and Webapp.
 */
export async function openExternalNotificationLink(rawUrl?: string | null): Promise<boolean> {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;

  try {
    const cap = typeof window !== "undefined" ? (window as any).Capacitor : null;
    if (cap?.isNativePlatform?.()) {
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: trimmed });
      return true;
    }
  } catch {}

  try {
    if (typeof window !== "undefined") {
      window.open(trimmed, "_blank", "noopener,noreferrer");
      return true;
    }
  } catch {}

  return false;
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
