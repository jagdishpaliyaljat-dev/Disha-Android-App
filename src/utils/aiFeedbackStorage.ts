import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { loadUserProfile } from "./userProfileStorage";

/**
 * Lightweight feedback store for AI answers (Disha AI Tutor & Video Notes).
 * Persists thumbs up/down ratings in localStorage, syncs to Supabase for
 * signed-in users, and emits an event for analytics.
 */

export type AIFeedbackRating = "up" | "down";
export type AIFeedbackSurface = "ai_tutor" | "video_notes";
export type AIFeedbackReason = "too_short" | "wrong_fact" | "need_trick" | "need_hindi";

export interface AIFeedbackEntry {
  targetId: string;
  surface: AIFeedbackSurface;
  rating: AIFeedbackRating;
  reason?: AIFeedbackReason;
  intent?: string;
  updatedAt: string;
}

const STORAGE_KEY = "disha_ai_answer_feedback_v1";
const MAX_ENTRIES = 200;

function readMap(): Record<string, AIFeedbackEntry> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, AIFeedbackEntry>): void {
  if (typeof localStorage === "undefined") return;
  try {
    const entries = Object.values(map)
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""))
      .slice(0, MAX_ENTRIES);
    const trimmed: Record<string, AIFeedbackEntry> = {};
    for (const item of entries) {
      trimmed[`${item.surface}:${item.targetId}`] = item;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota issues
  }
}

function syncFeedbackToCloud(
  surface: AIFeedbackSurface,
  targetId: string,
  rating: AIFeedbackRating | null,
  updatedAt?: string
): void {
  if (!isSupabaseConfigured()) return;
  try {
    const profile = loadUserProfile();
    const userId = profile?.id || (profile as any)?.uid;
    if (!userId || userId === "guest") return;
    if (rating === null) {
      Promise.resolve(
        supabase
          .from("ai_feedback")
          .delete()
          .eq("user_id", userId)
          .eq("surface", surface)
          .eq("target_id", targetId)
      ).catch(() => {});
    } else {
      Promise.resolve(
        supabase.from("ai_feedback").upsert(
          {
            user_id: userId,
            surface,
            target_id: targetId,
            rating,
            updated_at: updatedAt || new Date().toISOString(),
          },
          { onConflict: "user_id,surface,target_id" }
        )
      ).catch(() => {});
    }
  } catch {
    // Best-effort background sync
  }
}

export function getAIFeedback(
  surface: AIFeedbackSurface,
  targetId: string
): AIFeedbackRating | null {
  const map = readMap();
  return map[`${surface}:${targetId}`]?.rating ?? null;
}

export function getAIFeedbackEntry(
  surface: AIFeedbackSurface,
  targetId: string
): AIFeedbackEntry | null {
  const map = readMap();
  return map[`${surface}:${targetId}`] ?? null;
}

export function setAIFeedback(
  surface: AIFeedbackSurface,
  targetId: string,
  rating: AIFeedbackRating | null,
  meta?: { reason?: AIFeedbackReason; intent?: string }
): AIFeedbackRating | null {
  const map = readMap();
  const key = `${surface}:${targetId}`;
  if (rating === null) {
    delete map[key];
    writeMap(map);
    syncFeedbackToCloud(surface, targetId, null);
    return null;
  }
  const existing = map[key];
  const entry: AIFeedbackEntry = {
    targetId,
    surface,
    rating,
    ...(rating === "down" && (meta?.reason || existing?.reason)
      ? { reason: meta?.reason ?? existing?.reason }
      : {}),
    ...(meta?.intent || existing?.intent
      ? { intent: meta?.intent ?? existing?.intent }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  map[key] = entry;
  writeMap(map);
  syncFeedbackToCloud(surface, targetId, rating, entry.updatedAt);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha_ai_feedback_recorded", { detail: entry }));
  }
  return rating;
}
