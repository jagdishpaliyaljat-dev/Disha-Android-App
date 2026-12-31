/**
 * Debounced Admin-to-R2 auto-publish trigger.
 *
 * Calls `/api/publish-r2` in the background after Admin cloud mutations
 * (MCQ import/edit/delete, Live Test save, PYQ upload, Banner update) so
 * students receive verified updates within minutes instead of waiting for
 * the daily cron job.
 */

let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let lastTriggerTs = 0;
let pendingForce = false;
let pendingConfigOnly = true;
let hasPendingMode = false;

const DEBOUNCE_MS = 6_000;
const MIN_INTERVAL_MS = 35_000;

async function dispatchPublishNow(force: boolean, configOnly: boolean): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const { supabase, isSupabaseConfigured } = await import("../lib/supabase");
    if (!isSupabaseConfigured()) return false;
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    if (!token) return false;

    const isNative = (window as any).Capacitor?.isNativePlatform?.() === true;
    const endpoint = isNative
      ? "https://app.dishapyq.online/api/publish-r2"
      : "/api/publish-r2";

    lastTriggerTs = Date.now();
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ force, configOnly }),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.error) detail = String(body.error);
      } catch {}
      console.warn(`[R2PublishTrigger] Failed to dispatch R2 publish: ${detail}`);
      if (typeof window.dispatchEvent === "function") {
        window.dispatchEvent(
          new CustomEvent("disha_r2_publish_status", {
            detail: { ok: false, status: res.status, error: detail, configOnly },
          })
        );
      }
      return false;
    }
    if (typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent("disha_r2_publish_status", {
          detail: { ok: true, status: res.status, configOnly },
        })
      );
    }
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    console.warn("[R2PublishTrigger] Dispatch error:", msg);
    if (typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent("disha_r2_publish_status", {
          detail: { ok: false, status: 0, error: msg, configOnly },
        })
      );
    }
    return false;
  }
}

export function scheduleR2Publish(options?: { force?: boolean; configOnly?: boolean }): void {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (options?.force) pendingForce = true;
  const reqConfigOnly = Boolean(options?.configOnly);
  if (!hasPendingMode) {
    pendingConfigOnly = reqConfigOnly;
    hasPendingMode = true;
  } else if (!reqConfigOnly) {
    // Any full publish supersedes a queued config-only publish.
    pendingConfigOnly = false;
  }
  if (pendingTimer) return;

  const elapsed = Date.now() - lastTriggerTs;
  const waitMs = Math.max(DEBOUNCE_MS, lastTriggerTs > 0 ? MIN_INTERVAL_MS - elapsed : 0);

  pendingTimer = setTimeout(() => {
    const force = pendingForce;
    const configOnly = pendingConfigOnly && !force;
    pendingForce = false;
    pendingConfigOnly = true;
    hasPendingMode = false;
    pendingTimer = null;
    void dispatchPublishNow(force, configOnly);
  }, waitMs);
}

export function __resetR2PublishTriggerForTests(): void {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  lastTriggerTs = 0;
  pendingForce = false;
  pendingConfigOnly = true;
  hasPendingMode = false;
}
