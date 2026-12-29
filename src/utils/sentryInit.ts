/**
 * DISHA 20-20 — Sentry Crash Reporting
 *
 * Initializes Sentry only in production builds.
 * DSN is read from VITE_SENTRY_DSN env variable.
 * Zero PII — user IDs are anonymized, no raw email/name sent.
 */

import type { SeverityLevel } from "@sentry/react";

type SentryModule = typeof import("@sentry/react");
let sentryMod: SentryModule | null = null;
let sentryLoadPromise: Promise<SentryModule | null> | null = null;
let pendingUserId: string | null | undefined = undefined;

const IS_PROD = import.meta.env.PROD;
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? "1.0.173";

interface QueuedBootError {
  error: unknown;
  source: "window.onerror" | "unhandledrejection";
}
const bootErrorQueue: QueuedBootError[] = [];
let bootListenersAttached = false;

function handleBootError(event: ErrorEvent): void {
  if (bootErrorQueue.length < 10) {
    bootErrorQueue.push({
      error: event.error ?? new Error(event.message || "Boot window error"),
      source: "window.onerror",
    });
  }
}

function handleBootRejection(event: PromiseRejectionEvent): void {
  if (bootErrorQueue.length < 10) {
    bootErrorQueue.push({
      error: event.reason ?? new Error("Boot unhandled rejection"),
      source: "unhandledrejection",
    });
  }
}

function detachBootListeners(): void {
  if (!bootListenersAttached || typeof window === "undefined") return;
  window.removeEventListener("error", handleBootError);
  window.removeEventListener("unhandledrejection", handleBootRejection);
  bootListenersAttached = false;
}

function loadAndInitSentry(): Promise<SentryModule | null> {
  if (!IS_PROD || !SENTRY_DSN) return Promise.resolve(null);
  if (sentryMod) return Promise.resolve(sentryMod);
  if (sentryLoadPromise) return sentryLoadPromise;

  sentryLoadPromise = import("@sentry/react")
    .then((Sentry) => {
      sentryMod = Sentry;
      const isLowEnd =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("disha-low-end");
      const isNativeAndroid =
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("native-android");
      const disableReplay = isLowEnd || isNativeAndroid;

      Sentry.init({
        dsn: SENTRY_DSN,
        release: `disha-2020@${APP_VERSION}`,
        environment: "production",

        // Keep trace sampling lightweight on mobile WebViews
        tracesSampleRate: disableReplay ? 0.02 : 0.1,

        // Avoid running a second rrweb DOM recorder alongside PostHog / inside Android WebView
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,

        // Integrations
        integrations: [
          Sentry.browserTracingIntegration(),
          Sentry.extraErrorDataIntegration({ depth: 3 }),
        ],

        // Strip PII before sending
        beforeSend(event) {
          if (event.user) {
            delete event.user.email;
            delete event.user.username;
            delete event.user.ip_address;
          }
          if (Array.isArray(event.breadcrumbs)) {
            event.breadcrumbs = event.breadcrumbs.map((b) => ({
              ...b,
              data: b.data
                ? Object.fromEntries(
                    Object.entries(b.data).map(([k, v]) => [
                      k,
                      typeof v === "string" && /key|token|secret|password/i.test(k)
                        ? "[REDACTED]"
                        : v,
                    ])
                  )
                : b.data,
            }));
          }
          return event;
        },

        // Don't send errors from known benign sources
        ignoreErrors: [
          "ResizeObserver loop limit exceeded",
          "ResizeObserver loop completed with undelivered notifications",
          "Non-Error promise rejection captured with value: undefined",
          "Object captured as promise rejection with keys: message",
          "IndexedDB is not supported in this runtime environment",
          "Network request failed",
          "Failed to fetch",
          "Load failed",
        ],

        // Don't report from these URL patterns
        denyUrls: [
          /extensions\//i,
          /^chrome:\/\//i,
          /^chrome-extension:\/\//i,
        ],
      });

      if (pendingUserId !== undefined) {
        Sentry.setUser(pendingUserId ? { id: pendingUserId } : null);
      }

      // Flush any boot-time errors captured before lazy Sentry init completed
      detachBootListeners();
      while (bootErrorQueue.length > 0) {
        const queued = bootErrorQueue.shift();
        if (!queued) continue;
        Sentry.withScope((scope) => {
          scope.setExtra("bootErrorSource", queued.source);
          Sentry.captureException(queued.error);
        });
      }

      console.info(`[Sentry] Initialized — Disha PYQ v${APP_VERSION}`);
      return Sentry;
    })
    .catch(() => null);

  return sentryLoadPromise;
}

/**
 * Schedule Sentry initialization after first paint so @sentry/react stays off
 * the critical boot bundle. Safe no-op if VITE_SENTRY_DSN is not configured.
 */
export function initSentry(): void {
  if (!IS_PROD || !SENTRY_DSN) {
    if (!IS_PROD) {
      console.info("[Sentry] Skipped — not in production mode.");
    } else {
      console.warn("[Sentry] VITE_SENTRY_DSN not configured. Crash reporting disabled.");
    }
    return;
  }

  // Buffer early boot-time crashes until lazy Sentry.init() finishes
  if (typeof window !== "undefined" && !bootListenersAttached) {
    window.addEventListener("error", handleBootError);
    window.addEventListener("unhandledrejection", handleBootRejection);
    bootListenersAttached = true;
  }

  if (typeof window !== "undefined" && typeof (window as any).requestIdleCallback === "function") {
    (window as any).requestIdleCallback(() => {
      void loadAndInitSentry();
    }, { timeout: 2500 });
  } else {
    setTimeout(() => {
      void loadAndInitSentry();
    }, 2500);
  }
}

/**
 * Set an anonymous user context (no PII).
 * Call after user logs in.
 */
export function setSentryUser(userId: string): void {
  if (!IS_PROD || !SENTRY_DSN) return;
  pendingUserId = userId;
  if (sentryMod) {
    sentryMod.setUser({ id: userId });
  }
}

/**
 * Clear user context on logout.
 */
export function clearSentryUser(): void {
  if (!IS_PROD || !SENTRY_DSN) return;
  pendingUserId = null;
  if (sentryMod) {
    sentryMod.setUser(null);
  }
}

/**
 * Manually capture a non-fatal error with context.
 * Use in catch blocks for important operations.
 */
export function captureSentryError(
  error: unknown,
  context?: Record<string, unknown>
): void {
  if (!IS_PROD || !SENTRY_DSN) return;
  void loadAndInitSentry().then((Sentry) => {
    if (!Sentry) return;
    Sentry.withScope((scope) => {
      if (context) {
        scope.setExtras(context);
      }
      Sentry.captureException(error);
    });
  });
}

/**
 * Add a breadcrumb for custom tracking.
 */
export function addSentryBreadcrumb(
  message: string,
  category: string,
  level: SeverityLevel = "info"
): void {
  if (!IS_PROD || !SENTRY_DSN || !sentryMod) return;
  sentryMod.addBreadcrumb({ message, category, level });
}
