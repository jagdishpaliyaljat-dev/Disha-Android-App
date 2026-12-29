import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { getDeviceCategory, getVisitorId } from "./analytics";
import { loadUserProfile, isUserAdmin } from "./userProfileStorage";
import type { RealtimeChannel } from "@supabase/supabase-js";

export interface LivePresenceUser {
  visitorId: string;
  userId?: string;
  device: "mobile" | "desktop";
  platform?: "app" | "web";
  page: string;
  onlineAt: string;
  isLoggedIn: boolean;
  isAdmin?: boolean;
  targetExam?: string;
  userName?: string;
}

export interface LivePresenceSummary {
  onlineCount: number;
  mobileCount: number;
  desktopCount: number;
  appCount: number;
  webCount: number;
  pageBreakdown: Record<string, number>;
  activeUsers: LivePresenceUser[];
}

function isNativeAppRuntime(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean((window as any).Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function isTabVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

const PRESENCE_CHANNEL_NAME = "disha_live_presence_pulse";

// Singleton channel & listener pool
let sharedPresenceChannel: RealtimeChannel | null = null;
let currentTrackedPayload: LivePresenceUser | null = null;
const adminListeners = new Set<(summary: LivePresenceSummary) => void>();

/**
 * Pure presence summarizer: counts only authenticated, non-admin students.
 * Exported so the Live Student Pulse rules can be unit-tested without a
 * realtime channel.
 */
export function summarizePresenceState(
  state: Record<string, any>
): LivePresenceSummary {
  const users: LivePresenceUser[] = [];
  const seenStudentKeys = new Set<string>();
  let mobile = 0;
  let desktop = 0;
  let app = 0;
  let web = 0;
  const pages: Record<string, number> = {};

  Object.values(state).forEach((presences: any) => {
    if (Array.isArray(presences) && presences.length > 0) {
      // Only authenticated, non-admin students belong in the Live Student Pulse.
      // The admin's own device also joins this channel, so it must be excluded.
      const user = presences.find(
        (entry: any) => entry?.isLoggedIn === true && entry?.isAdmin !== true
      ) as LivePresenceUser | undefined;
      if (!user) return;

      // Deduplicate multi-tab sessions for the same student account
      const dedupeKey = (user.userId || user.visitorId || "").trim();
      if (dedupeKey) {
        if (seenStudentKeys.has(dedupeKey)) return;
        seenStudentKeys.add(dedupeKey);
      }

      users.push(user);
      if (user.device === "desktop") desktop++;
      else mobile++;

      if (user.platform === "app") app++;
      else if (user.platform === "web") web++;
      else if (user.device === "desktop") web++;
      else app++;

      const readablePage = user.page || "Home";
      pages[readablePage] = (pages[readablePage] || 0) + 1;
    }
  });

  return {
    onlineCount: users.length,
    mobileCount: mobile,
    desktopCount: desktop,
    appCount: app,
    webCount: web,
    pageBreakdown: pages,
    activeUsers: users,
  };
}

function calculatePresenceSummary(channel: RealtimeChannel): LivePresenceSummary {
  try {
    return summarizePresenceState(channel.presenceState() as Record<string, any>);
  } catch (err) {
    console.warn("[Presence] Calculate error:", err);
    return {
      onlineCount: 0,
      mobileCount: 0,
      desktopCount: 0,
      appCount: 0,
      webCount: 0,
      pageBreakdown: {},
      activeUsers: [],
    };
  }
}

function notifyAdminListeners() {
  if (!sharedPresenceChannel || adminListeners.size === 0) return;
  const summary = calculatePresenceSummary(sharedPresenceChannel);
  adminListeners.forEach((listener) => {
    try {
      listener(summary);
    } catch (e) {
      console.warn("[Presence] Listener notify error:", e);
    }
  });
}

function getOrCreatePresenceChannel(): RealtimeChannel | null {
  if (!isSupabaseConfigured() || typeof window === "undefined") {
    return null;
  }

  if (sharedPresenceChannel) {
    return sharedPresenceChannel;
  }

  const visitorId = getVisitorId();

  try {
    const channel = supabase.channel(PRESENCE_CHANNEL_NAME, {
      config: {
        presence: {
          key: visitorId,
        },
      },
    });

    // CRITICAL: Attach .on("presence", ...) BEFORE calling .subscribe()
    channel
      .on("presence", { event: "sync" }, () => notifyAdminListeners())
      .on("presence", { event: "join" }, () => notifyAdminListeners())
      .on("presence", { event: "leave" }, () => notifyAdminListeners());

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED" && currentTrackedPayload && isTabVisible()) {
        try {
          await channel.track(currentTrackedPayload);
        } catch (err) {
          console.warn("[Presence] Track error on subscribe:", err);
        }
        notifyAdminListeners();
      }
    });

    sharedPresenceChannel = channel;
    return channel;
  } catch (err) {
    console.warn("[Presence] Channel creation error:", err);
    return null;
  }
}

/**
 * Initializes live presence tracking for a student/visitor on web or app.
 */
export function initStudentPresence(info?: {
  page?: string;
  isLoggedIn?: boolean;
  targetExam?: string;
  userName?: string;
}): () => void {
  if (!isSupabaseConfigured() || typeof window === "undefined") {
    return () => {};
  }

  const visitorId = getVisitorId();
  const device = getDeviceCategory();
  const platform: "app" | "web" = isNativeAppRuntime() ? "app" : "web";
  const currentProfile = loadUserProfile();
  const isAdminUser = isUserAdmin(currentProfile);
  // Zero-Realtime design for 10k MAU on Supabase Free (200 concurrent socket cap):
  // Normal students do not hold persistent presence WebSockets.
  if (!isAdminUser) {
    return () => {};
  }

  const profileId =
    currentProfile?.id &&
    currentProfile.id !== "student_default" &&
    !String(currentProfile.id).startsWith("guest_")
      ? currentProfile.id
      : undefined;

  currentTrackedPayload = {
    visitorId,
    userId: profileId,
    device,
    platform,
    page: info?.page || window.location.pathname || "Home",
    onlineAt: new Date().toISOString(),
    isLoggedIn: Boolean(info?.isLoggedIn),
    isAdmin: isAdminUser,
    targetExam: info?.targetExam || "General",
    userName: info?.userName,
  };

  const channel = getOrCreatePresenceChannel();
  if (channel && channel.state === "joined" && isTabVisible()) {
    channel.track(currentTrackedPayload).catch(() => {});
  }

  const handleVisibilityChange = () => {
    if (!sharedPresenceChannel || !currentTrackedPayload) return;
    if (document.visibilityState === "visible") {
      sharedPresenceChannel.track(currentTrackedPayload).catch(() => {});
    } else {
      sharedPresenceChannel.untrack().catch(() => {});
    }
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    // Keep shared channel alive for admin or other listeners
  };
}

/**
 * Updates the current student's active page in presence tracking (on SPA route change)
 */
export function updateStudentPresencePage(newPage: string): void {
  const currentProfile = loadUserProfile();
  const profileId =
    currentProfile?.id &&
    currentProfile.id !== "student_default" &&
    !String(currentProfile.id).startsWith("guest_")
      ? currentProfile.id
      : undefined;

  if (!currentTrackedPayload) {
    currentTrackedPayload = {
      visitorId: getVisitorId(),
      userId: profileId,
      device: getDeviceCategory(),
      platform: isNativeAppRuntime() ? "app" : "web",
      page: newPage,
      onlineAt: new Date().toISOString(),
      isLoggedIn: false,
      isAdmin: isUserAdmin(currentProfile),
    };
  } else {
    currentTrackedPayload.page = newPage;
    if (profileId && !currentTrackedPayload.userId) {
      currentTrackedPayload.userId = profileId;
    }
  }

  if (sharedPresenceChannel && sharedPresenceChannel.state === "joined" && isTabVisible()) {
    sharedPresenceChannel.track(currentTrackedPayload).catch(() => {});
  }
}

/**
 * Subscribes to live presence updates for the Admin Analytics Dashboard.
 * Safe from "cannot add presence callbacks after subscribe" error.
 */
export function subscribeToAdminLivePresence(
  onUpdate: (summary: LivePresenceSummary) => void
): () => void {
  // Always register listener
  adminListeners.add(onUpdate);

  const fallbackSummary: LivePresenceSummary = {
    onlineCount: 0,
    mobileCount: 0,
    desktopCount: 0,
    appCount: 0,
    webCount: 0,
    pageBreakdown: {},
    activeUsers: [],
  };

  if (!isSupabaseConfigured() || typeof window === "undefined") {
    onUpdate(fallbackSummary);
    return () => {
      adminListeners.delete(onUpdate);
    };
  }

  try {
    const channel = getOrCreatePresenceChannel();
    if (channel) {
      // Immediately send current presence if available
      const current = calculatePresenceSummary(channel);
      onUpdate(current);
    } else {
      onUpdate(fallbackSummary);
    }
  } catch (err) {
    console.warn("[Presence] subscribeToAdminLivePresence error:", err);
    onUpdate(fallbackSummary);
  }

  return () => {
    adminListeners.delete(onUpdate);
  };
}
