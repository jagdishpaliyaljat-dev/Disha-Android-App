/**
 * DISHA 20-20 — PostHog Product Analytics & Session Replay
 *
 * Lazy-loads posthog-js after first paint so it never blocks startup.
 * Configured via VITE_POSTHOG_KEY and VITE_POSTHOG_HOST env variables.
 * Safe no-op if VITE_POSTHOG_KEY is not configured or user is an admin.
 */

import type { PostHog } from "posthog-js";
import { isNativePlatform } from "./mobileAuthService";

let posthogMod: PostHog | null = null;
let posthogLoadPromise: Promise<PostHog | null> | null = null;
let isOptedOut = false;

interface PendingIdentify {
  userId: string;
  properties?: Record<string, unknown>;
}

interface PendingEvent {
  name: string;
  properties?: Record<string, unknown>;
}

let pendingIdentify: PendingIdentify | null | undefined = undefined;
const pendingEvents: PendingEvent[] = [];
const MAX_PENDING_EVENTS = 25;

const IS_PROD = import.meta.env.PROD;
const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const POSTHOG_HOST =
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined)?.trim() ||
  "https://us.i.posthog.com";
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? "1.0.173";

function isPostHogEnabled(): boolean {
  return Boolean(IS_PROD && POSTHOG_KEY && POSTHOG_KEY.trim() && !isOptedOut);
}

function loadAndInitPostHog(): Promise<PostHog | null> {
  if (!isPostHogEnabled()) return Promise.resolve(null);
  if (posthogMod) return Promise.resolve(posthogMod);
  if (posthogLoadPromise) return posthogLoadPromise;

  posthogLoadPromise = import("posthog-js")
    .then((mod) => {
      const ph = mod.default;
      const native = isNativePlatform();
      const isLowEnd =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("disha-low-end");
      const disableHeavyObservers = isLowEnd || native;

      ph.init(POSTHOG_KEY!.trim(), {
        api_host: POSTHOG_HOST,
        // SPA routes are tracked explicitly via trackPageView() in analytics.ts
        capture_pageview: false,
        capture_pageleave: true,
        // Avoid continuous DOM MutationObserver / autocapture overhead on Android WebView & low-end devices
        autocapture: !disableHeavyObservers,
        disable_session_recording: disableHeavyObservers || isOptedOut,
        person_profiles: "identified_only",
        // Capacitor WebView restarts can drop cookies; localStorage keeps identity intact
        persistence: native ? "localStorage" : "localStorage+cookie",
        ...(disableHeavyObservers
          ? {}
          : {
              session_recording: {
                maskAllInputs: true,
              },
            }),
        loaded: (instance) => {
          instance.register({
            app_version: APP_VERSION,
            platform: native ? "android_app" : "web",
          });
          if (isOptedOut) {
            instance.opt_out_capturing();
            instance.stopSessionRecording?.();
          }
        },
      });

      posthogMod = ph;

      if (pendingIdentify === null) {
        ph.reset();
      } else if (pendingIdentify) {
        ph.identify(pendingIdentify.userId, pendingIdentify.properties);
      }

      while (pendingEvents.length > 0) {
        const evt = pendingEvents.shift();
        if (evt) {
          ph.capture(evt.name, evt.properties);
        }
      }

      return ph;
    })
    .catch(() => null);

  return posthogLoadPromise;
}

/**
 * Schedule PostHog initialization after first paint.
 */
export function initPostHog(): void {
  if (!IS_PROD || !POSTHOG_KEY) {
    if (!IS_PROD) {
      console.info("[PostHog] Skipped — not in production mode.");
    } else {
      console.info("[PostHog] VITE_POSTHOG_KEY not configured. Analytics disabled.");
    }
    return;
  }

  if (typeof window !== "undefined" && typeof (window as any).requestIdleCallback === "function") {
    (window as any).requestIdleCallback(
      () => {
        void loadAndInitPostHog();
      },
      { timeout: 2500 }
    );
  } else {
    setTimeout(() => {
      void loadAndInitPostHog();
    }, 2500);
  }
}

/**
 * Identify an authenticated non-admin user (no raw PII like email/phone).
 */
export function identifyPostHogUser(
  userId: string,
  properties?: Record<string, unknown>
): void {
  if (!isPostHogEnabled() || !userId) return;
  pendingIdentify = { userId, properties };
  if (posthogMod) {
    posthogMod.identify(userId, properties);
  }
}

/**
 * Reset PostHog identity on logout.
 */
export function resetPostHogUser(): void {
  if (!IS_PROD || !POSTHOG_KEY) return;
  pendingIdentify = null;
  if (posthogMod) {
    posthogMod.reset();
  }
}

/**
 * Opt out admin users so admin activity never pollutes student metrics.
 */
export function setPostHogAdminOptOut(isAdmin: boolean): void {
  isOptedOut = isAdmin;
  if (isAdmin && posthogMod) {
    posthogMod.opt_out_capturing();
    posthogMod.stopSessionRecording?.();
  }
}

/**
 * Capture a PostHog event (queued safely if SDK is still lazy-loading).
 */
export function capturePostHogEvent(
  eventName: string,
  properties?: Record<string, unknown>
): void {
  if (!isPostHogEnabled()) return;
  if (posthogMod) {
    posthogMod.capture(eventName, properties);
    return;
  }
  if (pendingEvents.length < MAX_PENDING_EVENTS) {
    pendingEvents.push({ name: eventName, properties });
  }
}
