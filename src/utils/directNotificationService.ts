import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { ActiveTab, AppNotification } from "../types";
import { addNotification, loadNotifications, saveNotifications, NOTIFICATIONS_UPDATED_EVENT } from "./notificationsStorage";

export interface DirectNotificationRecord {
  id: string;
  user_id: string;
  sent_by: string | null;
  title: string;
  message: string;
  type: "info" | "reminder" | "reward" | "warning" | "promo";
  action_url?: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

const DEEP_LINK_TO_TAB: Record<string, ActiveTab> = {
  home: "home",
  revision: "wrong",
  live_tests: "live_tests",
  pyq_vault: "pyq_vault",
  topics: "topics",
  analytics: "analytics",
  merit_rank: "analytics",
  membership: "profile",
  profile: "profile",
  news: "news",
};

/**
 * Maps a raw user_direct_notifications row into an AppNotification for the student feed
 */
export function mapDirectNotificationToAppNotification(row: DirectNotificationRecord): AppNotification {
  const rawActionUrl = (row.action_url || "").trim();
  const isHttpLink = /^https?:\/\//i.test(rawActionUrl);
  const deepLinkMatch = rawActionUrl.match(/^disha:\/\/tab\/([a-z0-9_]+)/i);
  const mappedTab = deepLinkMatch ? DEEP_LINK_TO_TAB[deepLinkMatch[1].toLowerCase()] : undefined;

  return {
    id: `direct_${row.id}`,
    title: row.title,
    hindiTitle: row.title,
    message: row.message,
    hindiMessage: row.message,
    category: (row.type === "reward" ? "study" : row.type === "warning" ? "exam" : "study") as any,
    priority: (row.type === "warning" ? "urgent" : row.type === "reward" || row.type === "promo" ? "high" : "normal") as any,
    timestamp: row.created_at || new Date().toISOString(),
    read: Boolean(row.is_read),
    actionType: isHttpLink ? "open_link" : mappedTab ? "open_tab" : "none",
    actionData: isHttpLink ? { url: rawActionUrl } : mappedTab ? { tab: mappedTab } : undefined,
  };
}

/**
 * Fetch all direct notifications targeted at a specific student
 */
export async function fetchUserDirectNotifications(userId?: string): Promise<AppNotification[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  let targetId = userId;
  if (!targetId) {
    try {
      const { data } = await supabase.auth.getUser();
      targetId = data?.user?.id;
    } catch {}
  }

  if (!targetId) {
    return [];
  }

  try {
    let { data, error } = await supabase
      .from("user_direct_notifications")
      .select("id, user_id, sent_by, title, message, type, action_url, is_read, read_at, created_at")
      .eq("user_id", targetId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error && /abort|timed?\s*out/i.test(error.message || "")) {
      const retry = await supabase
        .from("user_direct_notifications")
        .select("id, user_id, sent_by, title, message, type, action_url, is_read, read_at, created_at")
        .eq("user_id", targetId)
        .order("created_at", { ascending: false })
        .limit(50);
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.warn("[DirectNotification] Fetch note:", error.message);
      return [];
    }

    if (Array.isArray(data)) {
      return data.map((row: any) => mapDirectNotificationToAppNotification(row));
    }
  } catch (err) {
    console.warn("[DirectNotification] Network fetch note:", err);
  }

  return [];
}

/**
 * Real-time Supabase subscription for direct student notifications
 */
export function subscribeToUserDirectNotifications(
  userId: string,
  onReceived: (notif: AppNotification) => void
): () => void {
  if (!isSupabaseConfigured() || !userId) {
    return () => {};
  }

  try {
    const channelName = `public:user_direct_notifications:${userId}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "user_direct_notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload: any) => {
          if (payload.new) {
            const notif = mapDirectNotificationToAppNotification(payload.new);
            onReceived(notif);
          }
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {}
    };
  } catch (err) {
    console.warn("[DirectNotification] Realtime subscription note:", err);
    return () => {};
  }
}

/**
 * Mark direct notification as read in Supabase so Admin sees "✓✓ Seen"
 */
export async function markDirectNotificationAsRead(notifId: string): Promise<boolean> {
  const cleanId = notifId.startsWith("direct_") ? notifId.replace(/^direct_/, "") : notifId;

  // Also update local store
  try {
    const current = loadNotifications();
    const updated = current.map((n) => (n.id === notifId ? { ...n, read: true } : n));
    saveNotifications(updated);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    }
  } catch {}

  if (!isSupabaseConfigured()) {
    return true;
  }

  try {
    const { error } = await supabase
      .from("user_direct_notifications")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq("id", cleanId);

    return !error;
  } catch {
    return false;
  }
}

/**
 * Merge direct notifications into existing user notifications without duplicates
 */
export function mergeDirectNotificationsIntoUserNotifications(
  currentNotifications: AppNotification[],
  directNotifications: AppNotification[]
): { updatedNotifications: AppNotification[]; newCount: number } {
  if (!directNotifications || directNotifications.length === 0) {
    return { updatedNotifications: currentNotifications, newCount: 0 };
  }

  const existingMap = new Map(currentNotifications.map((n) => [n.id, n]));
  const toAdd: AppNotification[] = [];

  directNotifications.forEach((d) => {
    if (!existingMap.has(d.id)) {
      toAdd.push(d);
    }
  });

  if (toAdd.length === 0) {
    return { updatedNotifications: currentNotifications, newCount: 0 };
  }

  const merged = [...toAdd, ...currentNotifications];
  const newCount = toAdd.filter((n) => !n.read).length;
  return { updatedNotifications: merged, newCount };
}
