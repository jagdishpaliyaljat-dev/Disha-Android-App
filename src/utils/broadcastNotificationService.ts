import { supabase, isSupabaseConfigured, SUPABASE_URL, SUPABASE_ANON_KEY } from "../lib/supabase";
import { AppNotification } from "../types";
import {
  addNotification,
  BROADCAST_MAX_AGE_DAYS,
  isDemoOrTestNotification,
  isNotificationExpired,
  loadNotifications,
  saveNotifications,
  sortNotificationsNewestFirst,
  NOTIFICATIONS_UPDATED_EVENT,
} from "./notificationsStorage";
import { classifyExternalUrl, normalizeExternalHttpUrl } from "./externalLink";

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

function isAbortLikeError(errOrMsg: unknown): boolean {
  const msg =
    typeof errOrMsg === "string"
      ? errOrMsg
      : (errOrMsg as any)?.message || String(errOrMsg || "");
  const name = (errOrMsg as any)?.name || "";
  return (
    name === "AbortError" ||
    /abort|aborted|signal is aborted|timed?\s*out/i.test(msg)
  );
}

async function resolveAuthBearerToken(): Promise<string> {
  try {
    const sessionRes = await Promise.race([
      supabase.auth.getSession(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000)),
    ]);
    const token = (sessionRes as any)?.data?.session?.access_token;
    if (token) return token;
  } catch {
    // Fall back to localStorage cached Supabase session
  }

  try {
    if (typeof localStorage !== "undefined") {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            const token = parsed?.access_token || parsed?.currentSession?.access_token;
            if (token) return token;
          }
        }
      }
    }
  } catch {
    // Ignore storage parse issues
  }

  return SUPABASE_ANON_KEY;
}

async function directRestBroadcastRequest(
  pathWithQuery: string,
  init: { method: "GET" | "POST"; body?: unknown; timeoutMs?: number }
): Promise<{ ok: boolean; status: number; data?: any; errorMessage?: string }> {
  const token = await resolveAuthBearerToken();
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutMs = init.timeoutMs ?? 30000;
  const timer = controller
    ? setTimeout(() => controller.abort(new Error("Request timed out after 30s")), timeoutMs)
    : null;

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
      method: init.method,
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.method === "POST" ? { Prefer: "return=minimal" } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller?.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let parsedMsg = errText || `HTTP ${res.status}`;
      try {
        const j = JSON.parse(errText);
        parsedMsg = j?.message || j?.error || parsedMsg;
      } catch {}
      return { ok: false, status: res.status, errorMessage: parsedMsg };
    }

    if (init.method === "GET") {
      const data = await res.json().catch(() => []);
      return { ok: true, status: res.status, data };
    }
    return { ok: true, status: res.status };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      errorMessage: isAbortLikeError(err)
        ? "Network request timed out. Please check your internet connection and try again."
        : err?.message || "Network error",
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Normalizes and validates HTTP/HTTPS URLs.
 * Prepend https:// if protocol is omitted. Rejects javascript:, data:, and invalid schemes to prevent XSS.
 */
export function normalizeAndValidateHttpUrl(raw?: string): { valid: boolean; normalized?: string; error?: string } {
  return normalizeExternalHttpUrl(raw);
}

/**
 * Send a new broadcast notification from Admin (persists to Supabase & local cache)
 */
export async function sendBroadcastNotification(
  input: Omit<BroadcastNotification, "id" | "createdAt" | "isActive">,
  options?: { skipPush?: boolean }
): Promise<{ success: boolean; id: string; error?: string; pushStatus?: string; pushWarning?: string }> {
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
      const classified = classifyExternalUrl(input.actionUrl);
      if (classified) {
        actionUrl = classified.url;
      } else {
        const urlCheck = normalizeAndValidateHttpUrl(input.actionUrl);
        if (!urlCheck.valid) {
          return { success: false, id: "", error: urlCheck.error };
        }
        actionUrl = urlCheck.normalized;
      }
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

  // 1. Always update local storage cache immediately and invalidate TTL cache
  try {
    const raw = localStorage.getItem(LOCAL_BROADCASTS_KEY);
    const list: BroadcastNotification[] = raw ? JSON.parse(raw) : [];
    const updated = [record, ...list.filter((b) => b.id !== id)].slice(0, 100);
    localStorage.setItem(LOCAL_BROADCASTS_KEY, JSON.stringify(updated));
    inMemoryBroadcasts = null;
    lastBroadcastFetchTs = 0;
    localStorage.removeItem(BROADCAST_LAST_FETCH_KEY);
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

  let pushStatus: string | undefined;
  let pushWarning: string | undefined;

  // 3. Persist to Supabase if configured
  if (isSupabaseConfigured()) {
    const insertPayload = {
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
    };

    try {
      const { error } = await supabase.from("broadcast_notifications").insert(insertPayload);

      if (error) {
        if (isAbortLikeError(error)) {
          const fallbackRes = await directRestBroadcastRequest("broadcast_notifications", {
            method: "POST",
            body: insertPayload,
            timeoutMs: 30000,
          });
          if (!fallbackRes.ok) {
            return {
              success: false,
              id,
              error: `Cloud sync failed: ${fallbackRes.errorMessage || "Request timed out"}`,
            };
          }
          import("./r2PublishTrigger")
            .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
            .catch(() => {});
        } else {
          console.warn("[Broadcast] Supabase insert warning:", error.message);
          return { success: false, id, error: `Cloud sync failed: ${error.message}` };
        }
      } else {
        import("./r2PublishTrigger")
          .then(({ scheduleR2Publish }) => scheduleR2Publish({ configOnly: true }))
          .catch(() => {});
      }

      // Best-effort background FCM/Web push for Android & browser devices (unless caller handles push)
      if (!options?.skipPush && typeof supabase.functions?.invoke === "function") {
        try {
          const pushRes = await supabase.functions.invoke("send-fcm-push", {
            body: {
              mode: "broadcast",
              title: record.hindiTitle || record.title,
              message: record.hindiMessage || record.message,
              actionUrl: record.actionUrl || undefined,
            },
          });
          if (pushRes?.error) {
            pushStatus = "failed";
            pushWarning = pushRes.error.message || "Push service invocation failed.";
          } else if (pushRes?.data) {
            pushStatus = pushRes.data.pushStatus || (pushRes.data.success ? "sent" : "failed");
            if (pushStatus !== "sent") {
              pushWarning =
                pushRes.data.error ||
                (pushStatus === "no_token"
                  ? "No active device push tokens registered yet."
                  : pushStatus === "not_configured"
                    ? "FCM/VAPID push secrets are not configured on server."
                    : "Push delivery failed.");
            }
          }
        } catch (pushErr: any) {
          pushStatus = "failed";
          pushWarning = pushErr?.message || "Push service unreachable.";
        }
      }
    } catch (err: any) {
      if (isAbortLikeError(err)) {
        const fallbackRes = await directRestBroadcastRequest("broadcast_notifications", {
          method: "POST",
          body: insertPayload,
          timeoutMs: 30000,
        });
        if (fallbackRes.ok) {
          return { success: true, id, pushStatus, pushWarning };
        }
        return {
          success: false,
          id,
          error: `Cloud sync failed: ${fallbackRes.errorMessage || "Request timed out"}`,
        };
      }
      console.warn("[Broadcast] Supabase network error:", err?.message);
      return { success: false, id, error: `Network error: ${err?.message || "Could not reach cloud"}` };
    }
  }

  return { success: true, id, pushStatus, pushWarning };
}

const BROADCAST_COLUMNS =
  "id,title,hindi_title,message,hindi_message,category,priority,target_exam,action_type,action_url,action_payload,sent_by,created_at,expires_at,is_active";
const BROADCAST_FETCH_TTL_MS = 60 * 1000;
const BROADCAST_LAST_FETCH_KEY = "disha_broadcasts_last_fetch_ts";
let lastBroadcastFetchTs = 0;
let inFlightBroadcastFetch: Promise<BroadcastNotification[]> | null = null;
let inMemoryBroadcasts: BroadcastNotification[] | null = null;

function readCachedBroadcasts(): BroadcastNotification[] | null {
  if (inMemoryBroadcasts !== null) {
    return inMemoryBroadcasts.filter((b) => !isDemoOrTestNotification(b) && !isNotificationExpired(b));
  }
  try {
    const raw = localStorage.getItem(LOCAL_BROADCASTS_KEY);
    if (raw) {
      const cached = JSON.parse(raw);
      return Array.isArray(cached)
        ? cached.filter((b) => !isDemoOrTestNotification(b) && !isNotificationExpired(b))
        : [];
    }
  } catch {}
  return null;
}

/**
 * Fetch active broadcast notifications (Supabase first with 5-min TTL cache, fallback to local cache)
 */
export async function fetchActiveBroadcasts(options?: { force?: boolean }): Promise<BroadcastNotification[]> {
  const cutoffMs = Date.now() - BROADCAST_MAX_AGE_DAYS * 86_400_000;
  const cutoffIso = new Date(cutoffMs).toISOString();

  if (!isSupabaseConfigured()) {
    return readCachedBroadcasts() || [];
  }

  const now = Date.now();
  if (!options?.force) {
    let ts = lastBroadcastFetchTs;
    if (!ts && typeof localStorage !== "undefined") {
      try {
        ts = Number(localStorage.getItem(BROADCAST_LAST_FETCH_KEY) || 0);
        if (Number.isFinite(ts) && ts > 0) lastBroadcastFetchTs = ts;
      } catch {}
    }
    if (ts > 0 && now - ts < BROADCAST_FETCH_TTL_MS) {
      const cached = readCachedBroadcasts();
      if (cached !== null) return cached;
    }
  }

  if (inFlightBroadcastFetch) {
    return inFlightBroadcastFetch;
  }

  inFlightBroadcastFetch = (async () => {
    try {
      let rows: any[] | null = null;
      let shouldFallbackRest = false;

      // 0. Zero-egress Cloudflare R2 config.json first on non-forced reads
      if (!options?.force) {
        try {
          const { getR2PublicConfig } = await import("./r2PublicConfig");
          const bundle = await getR2PublicConfig();
          if (bundle && Array.isArray(bundle.broadcastNotifications)) {
            rows = bundle.broadcastNotifications.filter(
              (r: any) => r && r.is_active !== false && (!r.created_at || r.created_at >= cutoffIso)
            );
          }
        } catch {}
      }

      if (rows === null) {
        try {
          const { data, error } = await supabase
            .from("broadcast_notifications")
            .select(BROADCAST_COLUMNS)
            .eq("is_active", true)
            .gte("created_at", cutoffIso)
            .order("created_at", { ascending: false })
            .limit(50);

          if (!error && Array.isArray(data)) {
            rows = data;
          } else if (error && isAbortLikeError(error)) {
            shouldFallbackRest = true;
          }
        } catch (innerErr) {
          if (isAbortLikeError(innerErr)) {
            shouldFallbackRest = true;
          } else {
            throw innerErr;
          }
        }
      }

      if (shouldFallbackRest) {
        const fallbackRes = await directRestBroadcastRequest(
          `broadcast_notifications?select=${BROADCAST_COLUMNS}&is_active=eq.true&created_at=gte.${encodeURIComponent(cutoffIso)}&order=created_at.desc&limit=50`,
          { method: "GET", timeoutMs: 25000 }
        );
        if (fallbackRes.ok && Array.isArray(fallbackRes.data)) {
          rows = fallbackRes.data;
        }
      }

      if (rows) {
        const mapped: BroadcastNotification[] = rows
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
          .filter((b) => !isDemoOrTestNotification(b) && !isNotificationExpired(b));

        inMemoryBroadcasts = mapped;
        lastBroadcastFetchTs = Date.now();
        try {
          localStorage.setItem(LOCAL_BROADCASTS_KEY, JSON.stringify(mapped));
          localStorage.setItem(BROADCAST_LAST_FETCH_KEY, String(lastBroadcastFetchTs));
        } catch {}

        return mapped;
      }
    } catch (err) {
      console.warn("[Broadcast] Fetch error, falling back to local cache:", err);
    }

    return readCachedBroadcasts() || [];
  })().finally(() => {
    inFlightBroadcastFetch = null;
  });

  return inFlightBroadcastFetch;
}

/**
 * Delete / deactivate a broadcast notification
 */
export async function deleteBroadcastNotification(id: string): Promise<boolean> {
  // Update local cache and invalidate TTL cache
  try {
    inMemoryBroadcasts = null;
    lastBroadcastFetchTs = 0;
    localStorage.removeItem(BROADCAST_LAST_FETCH_KEY);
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
  userTargetExam?: string,
  userCreatedAt?: string,
  options?: { pruneInactive?: boolean }
): { updatedNotifications: AppNotification[]; newCount: number; changed: boolean } {
  let seenIds: string[] = [];
  try {
    const rawSeen = localStorage.getItem(SEEN_BROADCAST_IDS_KEY);
    if (rawSeen) seenIds = JSON.parse(rawSeen);
  } catch {}

  const seenSet = new Set(seenIds);
  const userCreatedTs = userCreatedAt ? Date.parse(userCreatedAt) : NaN;
  const activeBroadcastIds = new Set(broadcasts.filter((b) => b.isActive).map((b) => b.id));

  // First prune expired notifications (and optionally deactivated broadcasts when
  // reconciling against a full active cloud snapshot).
  const baseNotifications = currentNotifications.filter((n) => {
    if (isNotificationExpired(n)) return false;
    if (options?.pruneInactive && n.id.startsWith("bcast_") && !activeBroadcastIds.has(n.id)) {
      return false;
    }
    return true;
  });
  const prunedAny = baseNotifications.length !== currentNotifications.length;
  const existingNotificationIds = new Set(baseNotifications.map((n) => n.id));

  const eligibleBroadcasts = broadcasts.filter((b) => {
    if (!b.isActive) return false;
    if (isDemoOrTestNotification(b)) return false;
    if (isNotificationExpired(b)) return false;
    // Do not re-show broadcasts the user has already seen
    if (seenSet.has(b.id)) return false;
    // Do not show old broadcasts sent before the user registered (5m clock-skew grace)
    if (Number.isFinite(userCreatedTs) && b.createdAt) {
      const bTs = Date.parse(b.createdAt);
      if (Number.isFinite(bTs) && bTs < userCreatedTs - 5 * 60 * 1000) return false;
    }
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
    if (prunedAny) {
      return {
        updatedNotifications: sortNotificationsNewestFirst(baseNotifications),
        newCount: 0,
        changed: true,
      };
    }
    return { updatedNotifications: currentNotifications, newCount: 0, changed: false };
  }

  const newAppNotifications: AppNotification[] = eligibleBroadcasts.map((b) => {
    // If not in seenSet, mark as unread
    const isUnread = !seenSet.has(b.id);

    const validExternalUrl = b.actionUrl ? classifyExternalUrl(b.actionUrl)?.url : undefined;

    // Resolve proper actionData based on actionType & payload
    let resolvedActionData = validExternalUrl
      ? { url: validExternalUrl }
      : b.actionUrl
        ? { url: b.actionUrl }
        : b.actionPayload;

    if (!resolvedActionData) {
      if (b.actionType === "open_tab" || b.actionType === "start_test") {
        resolvedActionData = { tab: "live_tests" };
      } else if (b.actionType === "open_practice") {
        resolvedActionData = { tab: "topics" };
      }
    }

    const resolvedActionType =
      validExternalUrl && (!b.actionType || b.actionType === "none")
        ? "open_link"
        : b.actionType !== "none"
          ? (b.actionType as any)
          : undefined;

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
      actionType: resolvedActionType,
      actionData: resolvedActionData,
    };
  });

  const merged = sortNotificationsNewestFirst([...newAppNotifications, ...baseNotifications]);

  // Update seen set
  eligibleBroadcasts.forEach((b) => seenSet.add(b.id));
  try {
    localStorage.setItem(SEEN_BROADCAST_IDS_KEY, JSON.stringify(Array.from(seenSet).slice(-200)));
  } catch {}

  const newCount = newAppNotifications.filter((n) => !n.read).length;
  return { updatedNotifications: merged, newCount, changed: true };
}

/**
 * Visibility-aware polling listener for incoming broadcast announcements.
 * Uses 2m TTL polling instead of a persistent Realtime WebSocket so idle
 * students consume 0 slots against Supabase Free's 200 concurrent connection cap.
 */
export function subscribeToBroadcastAnnouncements(
  onBroadcastReceived: (broadcast: BroadcastNotification) => void,
  onBroadcastDeleted?: (id: string) => void
): () => void {
  if (!isSupabaseConfigured() || typeof window === "undefined") {
    return () => {};
  }

  const seenIds = new Set<string>();
  const existing = readCachedBroadcasts() || [];
  for (const b of existing) {
    if (b?.id) seenIds.add(b.id);
  }

  const poll = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    fetchActiveBroadcasts()
      .then((list) => {
        const activeIds = new Set(list.map((b) => b.id).filter(Boolean));
        if (onBroadcastDeleted) {
          for (const prevId of Array.from(seenIds)) {
            if (!activeIds.has(prevId)) {
              seenIds.delete(prevId);
              onBroadcastDeleted(prevId);
            }
          }
        }
        for (const b of list) {
          if (b?.id && !seenIds.has(b.id)) {
            seenIds.add(b.id);
            onBroadcastReceived(b);
          }
        }
      })
      .catch(() => {});
  };

  const timer = window.setInterval(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    poll();
  }, 30 * 60 * 1000);
  return () => {
    window.clearInterval(timer);
  };
}
