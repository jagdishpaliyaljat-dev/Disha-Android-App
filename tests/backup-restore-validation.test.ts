// @vitest-environment jsdom
// Regression (E2E audit P1-16): backup restore previously accepted any
// object as "progress" — a null/corrupt entry crashed restore at
// `p.bookmarked`, arrays passed validation, and exported settings/profile
// were silently ignored. Restore must sanitize entries, report drops, and
// actually restore the safe settings/profile fields.
import { describe, it, expect, beforeEach } from "vitest";
import {
  restoreStudentBackupFromJSON,
  validateBackupData,
  sanitizeBackupProgress,
} from "../src/utils/studentBackupService";

const PROGRESS_KEY = "economic_survey_progress_v2";
const SETTINGS_KEY = "economic_survey_settings_v2";
const HISTORY_KEY = "economic_survey_study_history_v2";
const PROFILE_KEY = "economic_survey_user_profile_v1";

const payload = (over: any = {}) => JSON.stringify({
  schema: "disha2020_student_backup_v1",
  exportedAt: "2026-12-01T00:00:00.000Z",
  progress: {
    q_ok: { id: "q_ok", status: "correct", bookmarked: true, wrongCount: 0 },
    q_null: null,
    q_string: "junk",
    q_badstatus: { status: "banana" },
    q_badcount: { status: "wrong", wrongCount: "not-a-number" },
    __proto__: { status: "correct", bookmarked: true },
  },
  ...over,
});

beforeEach(() => {
  localStorage.clear();
});

describe("backup validation (P1-16 regression)", () => {
  it("rejects array progress and non-object entries structurally where required", () => {
    expect(validateBackupData({ schema: "disha2020_student_backup_v1", progress: [] })).toBe(false);
    expect(validateBackupData({ schema: "disha2020_student_backup_v1", progress: {} })).toBe(true);
    expect(validateBackupData({ schema: "wrong", progress: {} })).toBe(false);
  });

  it("sanitizer drops corrupt entries and dangerous keys, keeps valid ones", () => {
    const raw = JSON.parse(payload()).progress;
    const { progress, dropped } = sanitizeBackupProgress(raw);
    expect(Object.keys(progress)).toEqual(["q_ok"]);
    expect(progress.q_ok.status).toBe("correct");
    // q_null, q_string, q_badstatus, q_badcount dropped. (__proto__ in the
    // JS literal above never survives JSON.stringify — the sanitizer also
    // guards it explicitly for direct calls.)
    expect(dropped).toBe(4);
    expect(({} as any).polluted).toBeUndefined();
  });

  it("restore survives corrupt entries, reports drops, and writes only clean data", () => {
    const res = restoreStudentBackupFromJSON(payload());
    expect(res.success).toBe(true);
    expect(res.restoredProgressCount).toBe(1);
    expect(res.restoredBookmarks).toBe(1);
    expect(res.message).toContain("छोड़े गए");

    const stored = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    expect(Object.keys(stored)).toEqual(["q_ok"]);
  });

  it("restores safe settings and profile name/target — never identity fields from file", () => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({
      id: "real_user_1", email: "real@example.com", role: "student", name: "Old Name", targetExam: "Old Exam",
    }));
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ darkMode: false, textSize: "M", dailyGoal: 30, lastTopicId: null, todayDate: "2026-12-13", todayAnsweredCount: 0 }));

    const res = restoreStudentBackupFromJSON(payload({
      settings: { darkMode: true, textSize: "L", dailyGoal: 45, geminiApiKey: "should-not-restore" },
      userProfile: { name: "New Name", targetExam: "RAS Pre", role: "super_admin", email: "evil@example.com" },
    }));
    expect(res.success).toBe(true);

    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    expect(settings.darkMode).toBe(true);
    expect(settings.textSize).toBe("L");
    expect(settings.dailyGoal).toBe(45);
    expect(settings.geminiApiKey).not.toBe("should-not-restore");

    const profile = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    expect(profile.name).toBe("New Name");
    expect(profile.targetExam).toBe("RAS Pre");
    expect(profile.role).toBe("student");
    expect(profile.email).toBe("real@example.com");
    expect(profile.id).toBe("real_user_1");
  });

  it("restores sanitized study history and drops junk entries", () => {
    const res = restoreStudentBackupFromJSON(payload({
      history: {
        "2026-12-01": { date: "2026-12-01", correct: 5, wrong: 1, total: 6, accuracy: 83 },
        "2026-12-02": null,
        "2026-12-03": "junk",
      },
    }));
    expect(res.success).toBe(true);
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "{}");
    expect(Object.keys(history)).toEqual(["2026-12-01"]);
  });

  it("fully rejects payloads whose progress is an array", () => {
    const res = restoreStudentBackupFromJSON(JSON.stringify({
      schema: "disha2020_student_backup_v1", progress: [{ status: "correct" }],
    }));
    expect(res.success).toBe(false);
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
  });
});
