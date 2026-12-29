import { isNativePlatform } from "./mobileAuthService";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { openExternalNotificationLink } from "./notificationsStorage";

const FCM_TOKEN_STORAGE_KEY = "disha_fcm_token_v1";

let isInitialized = false;
let latestUserId: string | null = null;

async function upsertFcmToken(token: string, userId: string | null): Promise<void> {
  if (!token || !isSupabaseConfigured()) return;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const sessionUid = sessionData?.session?.user?.id || null;
    if (!sessionUid) {
      // Skip cloud write while signed out / guest to avoid RLS 401/403 errors;
      // token stays cached in localStorage and registers right after login.
      return;
    }

    if (!userId) {
      const { error } = await (supabase as any).rpc("unregister_fcm_token", {
        p_token: token,
      });
      if (error && error.code !== "PGRST202" && error.code !== "42883") {
        console.warn("[NativePush] Token unregister failed:", error.message);
      }
      return;
    }

    if (userId !== sessionUid) return;

    const { error: rpcError } = await (supabase as any).rpc("register_fcm_token", {
      p_token: token,
      p_platform: "android",
    });

    if (!rpcError) return;

    // Fallback only if RPC is not deployed yet in target environment
    if (rpcError.code === "PGRST202" || rpcError.code === "42883") {
      const { error } = await supabase.from("fcm_tokens").upsert(
        {
          token,
          user_id: sessionUid,
          platform: "android",
          is_active: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "token" }
      );
      if (error) {
        console.warn("[NativePush] Token upsert failed:", error.message);
      }
      return;
    }

    console.warn("[NativePush] Token register RPC failed:", rpcError.message);
  } catch (err) {
    console.warn("[NativePush] Token upsert note:", err);
  }
}

/**
 * Updates the associated user_id for the current device's FCM token (login / logout).
 */
export async function syncFcmTokenUser(userId: string | null): Promise<void> {
  latestUserId = userId;
  if (!isNativePlatform()) return;
  try {
    const cachedToken = localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
    if (cachedToken) {
      await upsertFcmToken(cachedToken, userId);
    }
  } catch {}
}

/**
 * Initializes Firebase Cloud Messaging (FCM) via @capacitor/push-notifications
 * so background/killed Android app instances receive tray notifications.
 */
export async function initNativePushNotifications(options?: {
  userId?: string | null;
  onForegroundNotification?: () => void;
  onNotificationTap?: (target?: string) => void;
}): Promise<() => void> {
  latestUserId = options?.userId ?? null;
  if (!isNativePlatform() || isInitialized) {
    return () => {};
  }
  isInitialized = true;

  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");

    let permStatus = await PushNotifications.checkPermissions();
    if (permStatus.receive === "prompt") {
      permStatus = await PushNotifications.requestPermissions();
    }
    if (permStatus.receive !== "granted") {
      isInitialized = false;
      return () => {};
    }

    // Notification channel required for tray/lock-screen display on Android
    // 8+. Both FCM send paths (send-fcm-push + smart dispatcher) post to
    // "disha_default_channel"; without creating it here Android silently
    // drops those notifications when the app is background/killed.
    // visibility PRIVATE (0): lock screen shows the title, body stays hidden
    // until the user unlocks and taps. Importance 4 = HIGH (heads-up).
    // Channel properties are immutable after first creation on a device.
    try {
      await PushNotifications.createChannel({
        id: "disha_default_channel",
        name: "DishaPYQ Alerts",
        description: "परीक्षा अलर्ट और महत्वपूर्ण सूचनाएँ",
        importance: 4,
        visibility: 0,
        vibration: true,
      });
    } catch {}

    isInitialized = true;

    const regListener = await PushNotifications.addListener("registration", async (token) => {
      try {
        localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token.value);
      } catch {}
      await upsertFcmToken(token.value, latestUserId);
    });

    const errListener = await PushNotifications.addListener("registrationError", (err) => {
      console.warn("[NativePush] Registration error:", err);
    });

    const recvListener = await PushNotifications.addListener("pushNotificationReceived", () => {
      options?.onForegroundNotification?.();
    });

    const actionListener = await PushNotifications.addListener("pushNotificationActionPerformed", async (event) => {
      const data = event?.notification?.data || {};
      // Tray tap = the student saw the card: mark that exact direct
      // notification read so Admin sees ✓✓ Seen (see DirectNotificationAlertModal).
      const directNotificationId = typeof data.directNotificationId === "string" ? data.directNotificationId.trim() : "";
      if (directNotificationId) {
        try {
          const { markDirectNotificationAsRead } = await import("./directNotificationService");
          await markDirectNotificationAsRead(`direct_${directNotificationId}`);
        } catch {}
      }
      const rawAction =
        typeof data.actionUrl === "string" && data.actionUrl.trim()
          ? data.actionUrl.trim()
          : typeof data.deepLink === "string" && data.deepLink.trim()
            ? data.deepLink.trim()
            : "";
      const { parseNotificationDeepLink } = await import("./notificationDestinations");
      const parsed = parseNotificationDeepLink(rawAction);
      if (parsed.kind === "external") {
        await openExternalNotificationLink(parsed.url);
      } else if (parsed.kind === "destination") {
        options?.onNotificationTap?.(parsed.key);
      } else {
        options?.onNotificationTap?.();
      }
    });

    await PushNotifications.register();

    return () => {
      regListener.remove().catch(() => {});
      errListener.remove().catch(() => {});
      recvListener.remove().catch(() => {});
      actionListener.remove().catch(() => {});
      isInitialized = false;
    };
  } catch (err) {
    isInitialized = false;
    console.warn("[NativePush] Init skipped:", err);
    return () => {};
  }
}
