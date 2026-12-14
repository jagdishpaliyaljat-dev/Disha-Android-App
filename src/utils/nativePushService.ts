import { isNativePlatform } from "./mobileAuthService";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { openExternalNotificationLink } from "./notificationsStorage";

const FCM_TOKEN_STORAGE_KEY = "disha_fcm_token_v1";

let isInitialized = false;
let latestUserId: string | null = null;

async function upsertFcmToken(token: string, userId: string | null): Promise<void> {
  if (!token || !isSupabaseConfigured()) return;
  try {
    await supabase.from("fcm_tokens").upsert(
      {
        token,
        user_id: userId || null,
        platform: "android",
        is_active: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "token" }
    );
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
  onNotificationTap?: () => void;
}): Promise<() => void> {
  latestUserId = options?.userId ?? null;
  if (!isNativePlatform() || isInitialized) {
    return () => {};
  }

  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");

    let permStatus = await PushNotifications.checkPermissions();
    if (permStatus.receive === "prompt") {
      permStatus = await PushNotifications.requestPermissions();
    }
    if (permStatus.receive !== "granted") {
      return () => {};
    }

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
      const actionUrl = typeof data.actionUrl === "string" ? data.actionUrl.trim() : "";
      if (actionUrl && /^https?:\/\//i.test(actionUrl)) {
        await openExternalNotificationLink(actionUrl);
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
    console.warn("[NativePush] Init skipped:", err);
    return () => {};
  }
}
