/**
 * Lightweight local feedback store for AI answers (Disha AI Tutor & Video Notes).
 * Persists thumbs up/down ratings in localStorage and emits an event for analytics.
 */

export type AIFeedbackRating = "up" | "down";
export type AIFeedbackSurface = "ai_tutor" | "video_notes";

export interface AIFeedbackEntry {
  targetId: string;
  surface: AIFeedbackSurface;
  rating: AIFeedbackRating;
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

export function getAIFeedback(
  surface: AIFeedbackSurface,
  targetId: string
): AIFeedbackRating | null {
  const map = readMap();
  return map[`${surface}:${targetId}`]?.rating ?? null;
}

export function setAIFeedback(
  surface: AIFeedbackSurface,
  targetId: string,
  rating: AIFeedbackRating | null
): AIFeedbackRating | null {
  const map = readMap();
  const key = `${surface}:${targetId}`;
  if (rating === null) {
    delete map[key];
    writeMap(map);
    return null;
  }
  const entry: AIFeedbackEntry = {
    targetId,
    surface,
    rating,
    updatedAt: new Date().toISOString(),
  };
  map[key] = entry;
  writeMap(map);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("disha_ai_feedback_recorded", { detail: entry }));
  }
  return rating;
}
