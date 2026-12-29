import { capturePostHogEvent } from "./posthogInit";

let currentStartedAt: number = 0;
let currentScreen: string = "";

/**
 * Finalizes the previous screen activity duration (sent to PostHog, 0 Supabase writes/logs).
 */
export async function finalizeCurrentActivity(): Promise<void> {
  if (!currentStartedAt || !currentScreen) return;
  const screen = currentScreen;
  const durationSeconds = Math.max(1, Math.round((Date.now() - currentStartedAt) / 1000));
  currentStartedAt = 0;

  try {
    capturePostHogEvent("screen_duration", { screen, duration_seconds: durationSeconds });
  } catch {
    // Non-blocking
  }
}

/**
 * Tracks when a user opens a screen or performs an action inside the app.
 * Routed exclusively to PostHog to protect Supabase Free-tier DB size (500 MB) and Log Ingestion (1 GB).
 */
export async function trackUserActivity(
  screen: string,
  action: string = "Opened screen",
  details?: string
): Promise<void> {
  if (screen === currentScreen && action === "Opened screen") return;

  try {
    if (currentStartedAt) {
      void finalizeCurrentActivity();
    }

    currentScreen = screen.slice(0, 80);
    currentStartedAt = Date.now();

    capturePostHogEvent("screen_view_activity", {
      screen: currentScreen,
      action: action.slice(0, 120),
      ...(details ? { details: details.slice(0, 200) } : {}),
    });
  } catch {
    // Never block UI on analytics
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      void finalizeCurrentActivity();
    }
  });
  window.addEventListener("pagehide", () => {
    void finalizeCurrentActivity();
  });
}
