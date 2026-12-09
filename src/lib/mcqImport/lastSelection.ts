import { safeGetLocalStorageItem, safeSetLocalStorageItem } from "../../utils/safeStorage";

export const LAST_MCQ_IMPORT_SELECTION_KEY = "disha2020_last_mcq_import_selection";

export interface LastMcqImportSelection {
  subjectId: string;
  chapterId: string;
  topicId: string;
  subTopicId: string;
}

/**
 * Loads the last remembered MCQ import curriculum selection (Subject, Chapter, Topic, Sub-Topic).
 */
export function loadLastMcqImportSelection(): LastMcqImportSelection | null {
  try {
    const raw = safeGetLocalStorageItem(LAST_MCQ_IMPORT_SELECTION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const subjectId = typeof parsed.subjectId === "string" ? parsed.subjectId.trim() : "";
    const chapterId = typeof parsed.chapterId === "string" ? parsed.chapterId.trim() : "";
    const topicId = typeof parsed.topicId === "string" ? parsed.topicId.trim() : "";
    const subTopicId = typeof parsed.subTopicId === "string" ? parsed.subTopicId.trim() : "";

    if (!subjectId && !chapterId && !topicId && !subTopicId) return null;
    return { subjectId, chapterId, topicId, subTopicId };
  } catch {
    return null;
  }
}

/**
 * Persists the last used MCQ import curriculum selection so subsequent imports pre-fill it.
 */
export function saveLastMcqImportSelection(selection: Partial<LastMcqImportSelection>): void {
  const normalized: LastMcqImportSelection = {
    subjectId: typeof selection.subjectId === "string" ? selection.subjectId.trim() : "",
    chapterId: typeof selection.chapterId === "string" ? selection.chapterId.trim() : "",
    topicId: typeof selection.topicId === "string" ? selection.topicId.trim() : "",
    subTopicId: typeof selection.subTopicId === "string" ? selection.subTopicId.trim() : "",
  };

  if (!normalized.subjectId && !normalized.chapterId && !normalized.topicId && !normalized.subTopicId) {
    return;
  }

  try {
    safeSetLocalStorageItem(LAST_MCQ_IMPORT_SELECTION_KEY, JSON.stringify(normalized));
  } catch {
    // Best-effort persistence only
  }
}
