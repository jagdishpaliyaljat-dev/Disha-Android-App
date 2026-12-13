import { ProgressStore, AppSettings, QuestionProgress } from '../types';
import { loadProgressFromStorage, saveProgressToStorage, loadSettingsFromStorage, saveSettingsToStorage, loadStudyHistoryFromStorage, saveStudyHistoryToStorage } from './storage';
import { loadUserProfile, saveUserProfile } from './userProfileStorage';

export interface StudentBackupPayload {
  schema: 'disha2020_student_backup_v1';
  exportedAt: string;
  version: string;
  totalBookmarks: number;
  totalProgressCount: number;
  progress: ProgressStore;
  history?: any;
  settings?: Partial<AppSettings>;
  userProfile?: {
    name?: string;
    targetExam?: string;
  };
}

function isPlainObject(v: unknown): v is Record<string, any> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const ALLOWED_PROGRESS_STATUSES = new Set(['correct', 'wrong', 'unattempted']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Validates that an imported JSON object complies with the student backup schema.
 * Structural check only — per-entry cleanliness is handled by
 * sanitizeBackupProgress at restore time (invalid entries are dropped and
 * reported instead of rejecting the whole backup or crashing on null).
 */
export function validateBackupData(data: any): data is StudentBackupPayload {
  if (!isPlainObject(data)) return false;
  if (data.schema !== 'disha2020_student_backup_v1') return false;
  // Audit P1-16: arrays also satisfy `typeof === 'object'` — a backup whose
  // "progress" is an array/null-entry map must be rejected structurally.
  if (!isPlainObject(data.progress)) return false;
  if (data.history !== undefined && !isPlainObject(data.history)) return false;
  if (data.settings !== undefined && !isPlainObject(data.settings)) return false;
  if (data.userProfile !== undefined && !isPlainObject(data.userProfile)) return false;
  return true;
}

/**
 * Keeps only well-formed progress entries from an untrusted backup.
 * Drops (and counts) entries that are null/non-objects or carry corrupt
 * core fields, so restore can never throw or pollute the store
 * (audit P1-16: previously a single null entry crashed restore at
 * `p.bookmarked`, and arbitrary shapes went straight into storage).
 */
export function sanitizeBackupProgress(raw: unknown): { progress: ProgressStore; dropped: number } {
  const clean: Record<string, any> = {};
  let dropped = 0;
  if (!isPlainObject(raw)) return { progress: clean as ProgressStore, dropped: 0 };

  for (const [qid, entry] of Object.entries(raw)) {
    if (DANGEROUS_KEYS.has(qid) || !qid.trim()) { dropped++; continue; }
    if (!isPlainObject(entry)) { dropped++; continue; }

    if (entry.status !== undefined && !ALLOWED_PROGRESS_STATUSES.has(entry.status)) { dropped++; continue; }

    let wrongCount: number | undefined;
    if (entry.wrongCount !== undefined) {
      const n = Number(entry.wrongCount);
      if (!Number.isFinite(n)) { dropped++; continue; }
      wrongCount = Math.max(0, Math.floor(n));
    }

    const out: Record<string, any> = {};
    if (typeof entry.id === 'string') out.id = entry.id;
    if (entry.status !== undefined) out.status = entry.status;
    if (entry.bookmarked !== undefined) out.bookmarked = Boolean(entry.bookmarked);
    if (typeof entry.bookmarkTag === 'string') out.bookmarkTag = entry.bookmarkTag;
    if (wrongCount !== undefined) out.wrongCount = wrongCount;
    if (typeof entry.stage === 'number' && Number.isFinite(entry.stage)) out.stage = entry.stage;
    if (typeof entry.nextReviewAt === 'string') out.nextReviewAt = entry.nextReviewAt;
    if (typeof entry.lastAnsweredAt === 'string' || entry.lastAnsweredAt === null) out.lastAnsweredAt = entry.lastAnsweredAt;
    if (typeof entry.updatedAt === 'string') out.updatedAt = entry.updatedAt;
    clean[qid] = out as QuestionProgress;
  }
  return { progress: clean as ProgressStore, dropped };
}

function sanitizeBackupHistory(raw: unknown): { history: Record<string, any> | null; dropped: number } {
  if (!isPlainObject(raw)) return { history: null, dropped: 0 };
  const clean: Record<string, any> = {};
  let dropped = 0;
  for (const [date, entry] of Object.entries(raw)) {
    if (DANGEROUS_KEYS.has(date) || !isPlainObject(entry)) { dropped++; continue; }
    clean[date] = entry;
  }
  return { history: clean, dropped };
}

/**
 * Generates an exportable JSON payload of all student study data (bookmarks, reason tags, history)
 */
export function generateStudentBackupData(): StudentBackupPayload {
  const progress = loadProgressFromStorage();
  const history = loadStudyHistoryFromStorage();
  const settings = loadSettingsFromStorage();
  const userProfile = loadUserProfile();

  const totalProgressCount = Object.keys(progress).length;
  const totalBookmarks = Object.values(progress).filter((p) => Boolean(p && (p as any).bookmarked)).length;

  return {
    schema: 'disha2020_student_backup_v1',
    exportedAt: new Date().toISOString(),
    version: '1.0.55',
    totalBookmarks,
    totalProgressCount,
    progress,
    history,
    settings: {
      darkMode: settings.darkMode,
      textSize: settings.textSize,
      dailyGoal: settings.dailyGoal,
      selectedExam: settings.selectedExam,
    },
    userProfile: {
      name: userProfile?.name,
      targetExam: userProfile?.targetExam,
    },
  };
}

/**
 * Triggers a browser download of the student's study data as a formatted JSON file
 */
export function exportStudentBackupToFile(): void {
  const data = generateStudentBackupData();
  const jsonString = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `disha2020-study-backup-${dateStr}.json`;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Restores student study data from a JSON backup string with validation
 */
export function restoreStudentBackupFromJSON(jsonString: string): {
  success: boolean;
  restoredBookmarks: number;
  restoredProgressCount: number;
  message: string;
} {
  try {
    const data = JSON.parse(jsonString);

    if (!validateBackupData(data)) {
      return {
        success: false,
        restoredBookmarks: 0,
        restoredProgressCount: 0,
        message: 'अमान्य बैकअप फाइल। कृपया मान्य DishaPYQ बैकअप JSON चुनें।',
      };
    }

    // Sanitize untrusted entries first (audit P1-16): invalid entries are
    // dropped + reported; valid ones merge into the current store.
    const { progress: cleanProgress, dropped: droppedProgress } = sanitizeBackupProgress(data.progress);
    const currentProgress = loadProgressFromStorage();
    const mergedProgress = { ...currentProgress, ...cleanProgress };
    saveProgressToStorage(mergedProgress);
    const notes: string[] = [];
    if (droppedProgress > 0) notes.push(`${droppedProgress} अमान्य रिकॉर्ड छोड़े गए`);

    if (data.history !== undefined) {
      const { history: cleanHistory, dropped: droppedHistory } = sanitizeBackupHistory(data.history);
      if (cleanHistory) {
        saveStudyHistoryToStorage(cleanHistory as any);
        if (droppedHistory > 0) notes.push(`${droppedHistory} अमान्य इतिहास रिकॉर्ड छोड़े गए`);
      } else {
        notes.push("इतिहास फॉर्मेट अमान्य — इतिहास रीस्टोर नहीं किया गया");
      }
    }

    // Settings were exported but previously never restored (lossy). Restore
    // only the safe, typed fields — never arbitrary keys from the file.
    if (isPlainObject(data.settings)) {
      const currentSettings = loadSettingsFromStorage();
      const mergedSettings: AppSettings = { ...currentSettings };
      let appliedSettings = 0;
      if (typeof data.settings.darkMode === 'boolean') { mergedSettings.darkMode = data.settings.darkMode; appliedSettings++; }
      if (data.settings.textSize === 'S' || data.settings.textSize === 'M' || data.settings.textSize === 'L') {
        mergedSettings.textSize = data.settings.textSize; appliedSettings++;
      }
      if (typeof data.settings.dailyGoal === 'number' && Number.isFinite(data.settings.dailyGoal)) {
        mergedSettings.dailyGoal = Math.min(500, Math.max(1, Math.floor(data.settings.dailyGoal))); appliedSettings++;
      }
      if (typeof data.settings.selectedExam === 'string' && data.settings.selectedExam.length <= 100) {
        mergedSettings.selectedExam = data.settings.selectedExam; appliedSettings++;
      }
      if (appliedSettings > 0) {
        saveSettingsToStorage(mergedSettings);
        notes.push("सेटिंग्स रीस्टोर की गईं");
      }
    }

    // Profile: only display name + target exam may come from a backup.
    // Identity fields (id/email/role/premium) are NEVER restored from file.
    if (isPlainObject(data.userProfile)) {
      const currentProfile: any = loadUserProfile();
      if (currentProfile) {
        const nextProfile = { ...currentProfile };
        let appliedProfile = 0;
        if (typeof data.userProfile.name === 'string' && data.userProfile.name.trim() && data.userProfile.name.length <= 100) {
          nextProfile.name = data.userProfile.name; appliedProfile++;
        }
        if (typeof data.userProfile.targetExam === 'string' && data.userProfile.targetExam.length <= 200) {
          nextProfile.targetExam = data.userProfile.targetExam; appliedProfile++;
        }
        if (appliedProfile > 0) {
          saveUserProfile(nextProfile);
          notes.push("प्रोफ़ाइल नाम/लक्ष्य परीक्षा रीस्टोर की गई");
        }
      }
    }

    const restoredBookmarks = Object.values(cleanProgress).filter((p) => Boolean(p && (p as any).bookmarked)).length;
    const restoredProgressCount = Object.keys(cleanProgress).length;

    return {
      success: true,
      restoredBookmarks,
      restoredProgressCount,
      message: `सफलतापूर्वक रीस्टोर किया गया: ${restoredBookmarks} बुकमार्क और ${restoredProgressCount} प्रश्न रिकॉर्ड।` +
        (notes.length > 0 ? ` (${notes.join("; ")})` : ""),
    };
  } catch (err: any) {
    return {
      success: false,
      restoredBookmarks: 0,
      restoredProgressCount: 0,
      message: `रीस्टोर विफल: ${err?.message || 'फाइल पढ़ने में त्रुटि'}`,
    };
  }
}
