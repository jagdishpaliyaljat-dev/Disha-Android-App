// @vitest-environment jsdom
// Regression (E2E audit P0-3): migrateGuestDataToCloudOnAuth must
//  - migrate ALL guest attempts (previously sliced to 50, rest deleted)
//  - merge guest progress into the main progress store BEFORE deleting
//    guest keys (previously deleted without writing anywhere)
//  - keep local keys when the cloud insert fails (retry on next login)
import { describe, it, expect, vi, beforeEach } from "vitest";

const insertCalls: Array<{ table: string; rows: any[] }> = [];
let insertError: any = null;

vi.mock("../src/lib/supabase", () => ({
  supabase: {
    from: (table: string) => ({
      insert: async (rows: any[]) => {
        insertCalls.push({ table, rows });
        return { error: insertError };
      },
    }),
  },
  isSupabaseConfigured: () => true,
}));

vi.mock("../src/utils/userProfileStorage", () => ({
  loadUserProfile: () => ({ id: "guest", email: "" }),
}));

import {
  migrateGuestDataToCloudOnAuth,
  saveGuestAttemptLocally,
  saveGuestProgressLocally,
} from "../src/utils/guestManager";

const GUEST_ATTEMPTS_KEY = "disha2020_guest_attempts_v1";
const GUEST_PROGRESS_KEY = "disha2020_guest_progress_v1";
const MAIN_PROGRESS_KEY = "economic_survey_progress_v2";

beforeEach(() => {
  localStorage.clear();
  insertCalls.length = 0;
  insertError = null;
});

describe("guest → account migration (P0-3 regression)", () => {
  it("migrates ALL attempts (no 50-cap) and merges progress into the main store before clearing guest keys", async () => {
    for (let i = 0; i < 120; i++) {
      saveGuestAttemptLocally({
        attemptId: `att_${i}`,
        topicId: "top_1",
        subjectId: "sub_1",
        score: 1,
        totalQuestions: 1,
        isCorrect: true,
      } as any);
    }
    // saveGuestAttemptLocally trims to 100 — seed the remaining 20 directly.
    const existing = JSON.parse(localStorage.getItem(GUEST_ATTEMPTS_KEY) || "[]");
    for (let i = 100; i < 120; i++) {
      existing.push({ attemptId: `att_${i}`, id: `att_${i}`, topicId: "top_1", subjectId: "sub_1", score: 1, totalQuestions: 1, isCorrect: true });
    }
    localStorage.setItem(GUEST_ATTEMPTS_KEY, JSON.stringify(existing));

    saveGuestProgressLocally("q_guest_only", { status: "correct", bookmarked: true, wrongCount: 0 });
    saveGuestProgressLocally("q_shared", { status: "wrong", bookmarked: true, wrongCount: 3 });

    // Main store already has a NEWER entry for q_shared — it must win.
    // (Guest entries get updatedAt = now from saveGuestProgressLocally, so
    // the main entry is seeded in the future to be unambiguously newer.)
    localStorage.setItem(MAIN_PROGRESS_KEY, JSON.stringify({
      q_shared: { status: "correct", wrongCount: 0, bookmarked: false, updatedAt: "2027-01-01T00:00:00.000Z" },
    }));

    const res = await migrateGuestDataToCloudOnAuth("user_real_1");

    expect(res.migratedAttempts).toBe(120);
    const insertedRows = insertCalls.filter((c) => c.table === "attempts").flatMap((c) => c.rows);
    expect(insertedRows).toHaveLength(120);
    expect(insertedRows.every((r) => r.user_id === "user_real_1")).toBe(true);

    // Progress merged into main store, then guest keys cleared.
    expect(res.migratedProgress).toBeGreaterThanOrEqual(1);
    const main = JSON.parse(localStorage.getItem(MAIN_PROGRESS_KEY) || "{}");
    expect(main.q_guest_only.status).toBe("correct");
    expect(main.q_guest_only.bookmarked).toBe(true);
    expect(main.q_shared.status).toBe("correct"); // newer main entry kept
    expect(main.q_shared.wrongCount).toBe(0);
    expect(localStorage.getItem(GUEST_ATTEMPTS_KEY)).toBeNull();
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).toBeNull();
  });

  it("keeps local attempts when the cloud insert fails (no silent loss)", async () => {
    saveGuestAttemptLocally({
      attemptId: "att_fail",
      topicId: "top_1",
      isCorrect: false,
    } as any);
    insertError = { message: "network down" };

    const res = await migrateGuestDataToCloudOnAuth("user_real_2");

    expect(res.migratedAttempts).toBe(0);
    expect(localStorage.getItem(GUEST_ATTEMPTS_KEY)).not.toBeNull();
  });

  it("does nothing for guest/default ids", async () => {
    saveGuestProgressLocally("q1", { status: "correct" });
    expect(await migrateGuestDataToCloudOnAuth("guest")).toEqual({ migratedAttempts: 0, migratedProgress: 0 });
    expect(await migrateGuestDataToCloudOnAuth("student_default")).toEqual({ migratedAttempts: 0, migratedProgress: 0 });
    expect(localStorage.getItem(GUEST_PROGRESS_KEY)).not.toBeNull();
  });
});
