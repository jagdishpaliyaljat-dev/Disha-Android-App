import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { AppNotification } from "../types";
import {
  addNotification,
  isDemoOrTestNotification,
  loadNotifications,
  saveNotifications,
  NOTIFICATIONS_UPDATED_EVENT,
} from "./notificationsStorage";

export interface BroadcastNotification {
  id: string;
  title: string;
  hindiTitle: string;
  message: string;
  hindiMessage: string;
  category: "exam" | "test" | "update" | "streak" | "general";
  priority: "low" | "normal" | "high" | "urgent";
  targetExam: string; // 'all' or specific exam like 'RAS', 'CET', etc.
  actionType: "none" | "open_link" | "open_tab" | "start_test" | "open_practice";
  actionUrl?: string;
  actionPayload?: Record<string, any>;
  sentBy?: string;
  createdAt: string;
  isActive: boolean;
}

const LOCAL_BROADCASTS_KEY = "disha2020_admin_broadcasts_v2";
const SEEN_BROADCAST_IDS_KEY = "disha2020_seen_broadcast_ids_v1";

/**
 * Normalizes and validates HTTP/HTTPS URLs.
 * Prepend https:// if protocol is omitted. Rejects javascript:, data:, and invalid schemes to prevent XSS.
 */
export function normalizeAndValidateHttpUrl(raw?: string): { valid: boolean; normalized?: string; error?: string } {
  if (!raw || !raw.trim()) {
    return { valid: false, error: "कृपया वैध वेब URL दर्ज करें।" };
  }
  let trimmed = raw.trim();
  // Auto-prepend https:// if missing scheme
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: "केवल HTTP या HTTPS URL मान्य हैं।" };
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return { valid: false, error: "कृपया मान्य डोमेन नाम (जैसे rpsc.rajasthan.gov.in) दर्ज करें।" };
    }
    return { valid: true, normalized: parsed.href };
  } catch {
    return { valid: false, error: "अमान्य URL प्रारूप दर्ज किया गया है।" };
  }
}

/**
 * Send a new broadcast notification from Admin (persists to Supabase & local cache)
 */
export async function sendBroadcastNotification(
  input: Omit<BroadcastNotification, "id" | "createdAt" | "isActive">
): Promise<{ success: boolean; id: string; error?: string }> {
  const id = `bcast_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const createdAt = new Date().toISOString();

  // Normalize fallback: if English title/message is empty, duplicate Hindi; vice-versa
  const hindiTitle = (input.hindiTitle || "").trim() || (input.title || "").trim();
  const title = (input.title || "").trim() || hindiTitle;
  const hindiMessage = (input.hindiMessage || "").trim() || (input.message || "").trim();
  const message = (input.message || "").trim() || hindiMessage;

  // Validate & normalize actionUrl if open_link is selected
  let actionUrl: string | undefined = undefined;
  if (input.actionType === "open_link") {
    if (input.actionUrl) {
      const urlCheck = normalizeAndValidateHttpUrl(input.actionUrl);
      if (!urlCheck.valid) {
        return { success: false, id: "", error: urlCheck.error };
      }
      actionUrl = urlCheck.normalized;
    } else {
      return { success: false, id: "", error: "वेबसाइट URL दर्ज करना आवश्यक है।" };
    }
  }

  // Pre-fill actionPayload for tab navigation if not provided
  let actionPayload = input.actionPayload;
  if (!actionPayload) {
    if (input.actionType === "open_tab" || input.actionType === "start_test") {
      actionPayload = { tab: "live_tests" };
    } else if (input.actionType === "open_practice") {
      actionPayload = { tab: "topics" };
    }
  }

  const record: BroadcastNotification = {
    ...input,
    id,
    title,
    hindiTitle,
    message,
    hindiMessage,
    actionUrl,
    actionPayload,
    createdAt,
    isActive: true,
  };

  // 1. Always update local storage cache immediately
  try {
    const raw = localStorage.getItem(LOCAL_BROADCASTS_KEY);
    const list: BroadcastNotification[] = raw ? JSON.parse(raw) : [];
    const updated = [record, ...list.filter((b) => b.id !== id)].slice(0, 100);
    localStorage.setItem(LOCAL_BROADCASTS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn("[Broadcast] Failed to save to local cache:", err);
  }

  // 2. Immediately inject into student notifications store so user side sees it with 0ms delay
  try {
    addNotification({
      id: record.id,
      title: record.title,
      hindiTitle: record.hindiTitle,
      message: record.message,
      hindiMessage: record.hindiMessage,
      category: (record.category === "test" || record.category === "exam" ? "exam" : "study") as any,
      priority: (record.priority === "urgent" ? "high" : record.priority === "high" ? "high" : "normal") as any,
      timestamp: record.createdAt,
      read: false,
      actionType: record.actionType !== "none" ? (record.actionType as any) : undefined,
      actionData: record.actionUrl ? { url: record.actionUrl } : record.actionPayload,
    });
  } catch (err) {
    console.warn("[Broadcast] Failed to add local student notification:", err);
  }

  // 3. Persist to Supabase if configured
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase.from("broadcast_notifications").insert({
        id: record.id,
        title: record.title,
        hindi_title: record.hindiTitle,
        message: record.message,
        hindi_message: record.hindiMessage,
        category: record.category,
        priority: record.priority,
        target_exam: record.targetExam || "all",
        action_type: record.actionType,
        action_url: record.actionUrl || null,
        action_payload: record.actionPayload || null,
        sent_by: record.sentBy || "Admin",
        created_at: record.createdAt,
        is_active: true,
      });

      if (error) {
        console.warn("[Broadcast] Supabase insert warning:", error.message);
        return { success: false, id, error: `क्लाउड सिंक विफल: ${error.message}` };
      }

      // Best-effort background FCM push for Android devices
      supabase.functions.invoke("send-fcm-push", {
        body: {
          mode: "broadcast",
          title: record.hindiTitle || record.title,
          message: record.hindiMessage || record.message,
          actionUrl: record.actionUrl || undefined,
        },
      }).catch(() => {});
    } catch (err: any) {
      console.warn("[Broadcast] Supabase network error:", err?.message);
      return { success: false, id, error: `नेटवर्क त्रुटि: ${err?.message || "क्लाउड से संपर्क नहीं हो सका"}` };
    }
  }

  return { success: true, id };
}

/**
 * Fetch active broadcast notifications (Supabase first, fallback to local cache)
 */
export async function fetchActiveBroadcasts(): Promise<BroadcastNotification[]> {
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await supabase
        .from("broadcast_notifications")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(50);

      if (!error && Array.isArray(data)) {
        const mapped: BroadcastNotification[] = data
          .map((row: any) => {
            const hindiTitle = row.hindi_title || row.title || "";
            const title = row.title || hindiTitle;
            const hindiMessage = row.hindi_message || row.message || "";
            const message = row.message || hindiMessage;
            return {
              id: row.id,
              title,
              hindiTitle,
              message,
              hindiMessage,
              category: row.category || "general",
              priority: row.priority || "normal",
              targetExam: row.target_exam || "all",
              actionType: row.action_type || "none",
              actionUrl: row.action_url || undefined,
              actionPayload: row.action_payload || undefined,
              sentBy: row.sent_by || "Admin",
              createdAt: row.created_at || new Date().toISOString(),
              isActive: row.is_active ?? true,
            };
          })
          .filter((b) => !isDemoOrTestNotification(b));

        try {
          localStorage.setItem(LOCAL_BROADCASTS_KEY, JSON.stringify(mapped));
        } catch {}

        return mapped;
      }
    } catch (err) {
      console.warn("[Broadcast] Fetch error, falling back to local cache:", err);
    }
  }

  // Fallback to local storage
  try {
    const raw = localStorage.getItem(LOCAL_BROADCASTS_KEY);
    if (raw) {
      const cached = JSON.parse(raw);
      return Array.isArray(cached) ? cached.filter((b) => !isDemoOrTestNotification(b)) : [];
    }
  } catch {}

  return [];
}

/**
 * Delete / deactivate a broadcast notification
 */
export async function deleteBroadcastNotification(id: string): Promise<boolean> {
  // Update local cache
  try {
    const raw = localStorage.getItem(LOCAL_BROADCASTS_KEY);
    if (raw) {
      const list: BroadcastNotification[] = JSON.parse(raw);
      const filtered = list.filter((b) => b.id !== id);
      localStorage.setItem(LOCAL_BROADCASTS_KEY, JSON.stringify(filtered));
    }
  } catch {}

  // Also remove from local student notifications store
  try {
    const current = loadNotifications();
    const updated = current.filter((n) => n.id !== id);
    if (updated.length !== current.length) {
      saveNotifications(updated);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
      }
    }
  } catch {}

  // Update Supabase
  if (isSupabaseConfigured()) {
    try {
      const { error } = await supabase
        .from("broadcast_notifications")
        .update({ is_active: false })
        .eq("id", id);
      return !error;
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Merge new broadcasts into student user notifications list
 */
export function mergeBroadcastsIntoUserNotifications(
  currentNotifications: AppNotification[],
  broadcasts: BroadcastNotification[],
  userTargetExam?: string
): { updatedNotifications: AppNotification[]; newCount: number } {
  let seenIds: string[] = [];
  try {
    const rawSeen = localStorage.getItem(SEEN_BROADCAST_IDS_KEY);
    if (rawSeen) seenIds = JSON.parse(rawSeen);
  } catch {}

  const seenSet = new Set(seenIds);
  const existingNotificationIds = new Set(currentNotifications.map((n) => n.id));

  const eligibleBroadcasts = broadcasts.filter((b) => {
    if (!b.isActive) return false;
    if (isDemoOrTestNotification(b)) return false;
    // Target exam match: 'all' or matches student's target exam (fuzzy)
    if (b.targetExam && b.targetExam.trim().toLowerCase() !== "all") {
      if (userTargetExam && userTargetExam.trim().toLowerCase() !== "all") {
        const u = userTargetExam.toLowerCase().replace(/[^a-z0-9]/g, "");
        const t = b.targetExam.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!u.includes(t) && !t.includes(u)) {
          return false;
        }
      }
    }
    return !existingNotificationIds.has(b.id);
  });

  if (eligibleBroadcasts.length === 0) {
    return { updatedNotifications: currentNotifications, newCount: 0 };
  }

  const newAppNotifications: AppNotification[] = eligibleBroadcasts.map((b) => {
    // If not in seenSet, mark as unread
    const isUnread = !seenSet.has(b.id);

    // Resolve proper actionData based on actionType & payload
    let resolvedActionData = b.actionUrl
      ? { url: b.actionUrl }
      : b.actionPayload;

    if (!resolvedActionData) {
      if (b.actionType === "open_tab" || b.actionType === "start_test") {
        resolvedActionData = { tab: "live_tests" };
      } else if (b.actionType === "open_practice") {
        resolvedActionData = { tab: "topics" };
      }
    }

    return {
      id: b.id,
      title: b.title,
      hindiTitle: b.hindiTitle,
      message: b.message,
      hindiMessage: b.hindiMessage,
      category: (b.category === "test" || b.category === "exam" ? "exam" : "study") as any,
      priority: (b.priority === "urgent" ? "high" : b.priority === "high" ? "high" : "normal") as any,
      timestamp: b.createdAt,
      read: !isUnread,
      actionType: b.actionType !== "none" ? (b.actionType as any) : undefined,
      actionData: resolvedActionData,
    };
  });

  const merged = [...newAppNotifications, ...currentNotifications];

  // Update seen set
  eligibleBroadcasts.forEach((b) => seenSet.add(b.id));
  try {
    localStorage.setItem(SEEN_BROADCAST_IDS_KEY, JSON.stringify(Array.from(seenSet).slice(-200)));
  } catch {}

  const newCount = newAppNotifications.filter((n) => !n.read).length;
  return { updatedNotifications: merged, newCount };
}

/**
 * Real-Time listener for incoming Supabase broadcast announcements
 */
export function subscribeToBroadcastAnnouncements(
  onBroadcastReceived: (broadcast: BroadcastNotification) => void,
  onBroadcastDeleted?: (id: string) => void
): () => void {
  if (!isSupabaseConfigured()) {
    return () => {};
  }

  try {
    const channel = supabase
      .channel("public:broadcast_notifications_feed")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "broadcast_notifications",
        },
        (payload: any) => {
          if (payload.eventType === "INSERT" && payload.new && payload.new.is_active) {
            const row = payload.new;
            const hindiTitle = row.hindi_title || row.title || "";
            const title = row.title || hindiTitle;
            const hindiMessage = row.hindi_message || row.message || "";
            const message = row.message || hindiMessage;
            const b: BroadcastNotification = {
              id: row.id,
              title,
              hindiTitle,
              message,
              hindiMessage,
              category: row.category || "general",
              priority: row.priority || "normal",
              targetExam: row.target_exam || "all",
              actionType: row.action_type || "none",
              actionUrl: row.action_url || undefined,
              actionPayload: row.action_payload || undefined,
              sentBy: row.sent_by || "Admin",
              createdAt: row.created_at || new Date().toISOString(),
              isActive: row.is_active ?? true,
            };
            if (!isDemoOrTestNotification(b)) {
              onBroadcastReceived(b);
            }
          } else if (payload.eventType === "UPDATE" && payload.new && payload.new.is_active === false) {
            if (onBroadcastDeleted) {
              onBroadcastDeleted(payload.new.id);
            }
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
    console.warn("[Broadcast] Realtime subscription error:", err);
    return () => {};
  }
}
