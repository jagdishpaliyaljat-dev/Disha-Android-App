// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ALLOWED_PROGRESS_BACKUP_KEYS,
  buildLocalProgressBackup,
  restoreLocalProgressBackupFromText,
} from "../src/utils/localProgressBackup";

const ROOT = path.resolve(__dirname, "..");

describe("Hybrid Local-First: slim attempts + local progress backup", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("recordStudentAttempt sends mode column, clamps integers >= 0, and answers: null", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/utils/supabaseSync/studentSync.ts"), "utf8");
    const start = src.indexOf("export async function recordStudentAttempt(");
    const block = src.slice(start, start + 2400);
    expect(block).toContain("mode: normalizedMode");
    expect(block).toContain("answers: null");
    expect(block).toContain("Math.max(0, Math.round(Number(attempt.score) || 0))");
    expect(block).not.toContain("...(attempt.answers || {})");
  });

  it("syncCoordinator skips guest inserts, clamps integers >= 0, and writes slim mode + answers: null", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/utils/syncCoordinator.ts"), "utf8");
    expect(src).toContain("if (!validUserId)");
    expect(src).toContain("mode: normalizedMode");
    expect(src).toContain("answers: null");
    expect(src).toContain("Math.max(0, Math.round(Number(derivedScore) || 0))");
    expect(src).not.toContain("_student_meta: { mode:");
  });

  it("guestManager migrates slim rows without answers JSON and guards auth-only AdMob RPCs", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/utils/guestManager.ts"), "utf8");
    expect(src).toContain("answers: null");
    expect(src).toContain("mode: att.mode");
    expect(src).toContain("Math.max(0, Math.round(");

    const admob = fs.readFileSync(path.join(ROOT, "src/utils/admobService.ts"), "utf8");
    expect(admob).toContain("if (!(await hasSupabaseSession()))");

    const adOpt = fs.readFileSync(path.join(ROOT, "src/services/payment/adOptimizationService.ts"), "utf8");
    expect(adOpt).toContain("if (!(await hasSupabaseSession()))");

    const lb = fs.readFileSync(path.join(ROOT, "src/utils/leaderboardManagerService.ts"), "utf8");
    expect(lb).toContain("if (!isUserAdmin(loadUserProfile())) return false;");
  });

  it("Admin heatmap and CRM 360 never select answers or '*' on attempts", () => {
    const heatmap = fs.readFileSync(
      path.join(ROOT, "src/components/admin/SubjectTopicAccuracyHeatmap.tsx"),
      "utf8"
    );
    expect(heatmap).toContain('.select("topic_id, subject_id, score, total_questions, time_spent_seconds, created_at")');
    expect(heatmap).not.toContain('.select("*")');
    expect(heatmap).not.toContain("att.answers");

    const crm = fs.readFileSync(path.join(ROOT, "src/services/admin/studentCrmService.ts"), "utf8");
    expect(crm).toContain(
      "from('attempts').select('id,topic_id,subject_id,score,total_questions,time_spent_seconds,mode,created_at')"
    );
    expect(crm).not.toContain("from('attempts').select('*')");
  });

  it("localProgressBackup exports only allow-listed progress keys (zero secrets)", () => {
    localStorage.setItem("economic_survey_progress_v2", JSON.stringify({ t1: { done: true } }));
    localStorage.setItem("economic_survey_attempts_log_v1", JSON.stringify([{ id: "a1" }]));
    localStorage.setItem("sb-eaidivceejkdqsshlraj-auth-token", JSON.stringify({ access_token: "SECRET" }));
    localStorage.setItem("unrelated_secret", "top-secret");

    const backup = buildLocalProgressBackup();
    expect(backup.app).toBe("DishaPYQ");
    expect(backup.schemaVersion).toBe(1);
    expect(backup.keyCount).toBe(2);
    expect(backup.data).toHaveProperty("economic_survey_progress_v2");
    expect(backup.data).toHaveProperty("economic_survey_attempts_log_v1");
    expect(backup.data).not.toHaveProperty("sb-eaidivceejkdqsshlraj-auth-token");
    expect(backup.data).not.toHaveProperty("unrelated_secret");
  });

  it("restoreLocalProgressBackupFromText restores allow-listed keys and ignores unknown/malicious keys", () => {
    const payload = JSON.stringify({
      app: "DishaPYQ",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: {
        economic_survey_question_perf_v1: { q1: { wrong: 2 } },
        "sb-eaidivceejkdqsshlraj-auth-token": { access_token: "EVIL" },
        __proto__: { polluted: true },
      },
    });

    const res = restoreLocalProgressBackupFromText(payload);
    expect(res.ok).toBe(true);
    expect(res.restoredKeys).toEqual(["economic_survey_question_perf_v1"]);
    expect(localStorage.getItem("economic_survey_question_perf_v1")).toBe(JSON.stringify({ q1: { wrong: 2 } }));
    expect(localStorage.getItem("sb-eaidivceejkdqsshlraj-auth-token")).toBeNull();
    expect(ALLOWED_PROGRESS_BACKUP_KEYS.length).toBeGreaterThanOrEqual(5);
  });

  it("restoreLocalProgressBackupFromText rejects invalid files safely", () => {
    expect(restoreLocalProgressBackupFromText("").ok).toBe(false);
    expect(restoreLocalProgressBackupFromText("{bad-json").ok).toBe(false);
    expect(restoreLocalProgressBackupFromText(JSON.stringify({ app: "Other", schemaVersion: 1, data: {} })).ok).toBe(false);
    expect(
      restoreLocalProgressBackupFromText(JSON.stringify({ app: "DishaPYQ", schemaVersion: 99, data: {} })).ok
    ).toBe(false);
  });
});
