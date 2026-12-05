import { supabase, isSupabaseConfigured } from "../lib/supabase";

let currentLogId: string | null = null;
let currentStartedAt: number = 0;
let currentScreen: string = "";

/**
 * Finalizes the previous screen activity with its duration_seconds.
 */
export async function finalizeCurrentActivity(): Promise<void> {
  if (!currentLogId || !currentStartedAt || !isSupabaseConfigured()) return;
  const logId = currentLogId;
  const durationSeconds = Math.max(1, Math.round((Date.now() - currentStartedAt) / 1000));
  currentLogId = null;
  currentStartedAt = 0;

  try {
    await supabase
      .from("user_activity_logs")
      .update({
        duration_seconds: durationSeconds,
        ended_at: new Date().toISOString(),
      })
      .eq("id", logId);
  } catch {
    // Non-blocking
  }
}

/**
 * Tracks when a user opens a screen or performs an action inside the app.
 */
export async function trackUserActivity(
  screen: string,
  action: string = "Opened screen",
  details?: string
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  if (screen === currentScreen && action === "Opened screen") return;

  try {
    // Close out previous screen duration first
    if (currentLogId) {
      void finalizeCurrentActivity();
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return;

    currentScreen = screen;
    currentStartedAt = Date.now();

    const { data } = await supabase
      .from("user_activity_logs")
      .insert({
        user_id: userId,
        screen: screen.slice(0, 80),
        action: action.slice(0, 120),
        details: details ? details.slice(0, 200) : null,
        duration_seconds: 0,
        started_at: new Date(currentStartedAt).toISOString(),
      })
      .select("id")
      .single();

    if (data?.id) {
      currentLogId = data.id;
    }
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
