// tests/subtopics-schema-and-sync.test.ts
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Sub-Topic Schema & Curriculum Sync API", () => {
  it("defines public.subtopics table, RLS policies, and safe ON DELETE SET NULL FK on questions.subtopic_id", () => {
    const sqlPath = path.resolve("supabase/migrations/20261209_add_subtopics_hierarchy.sql");
    const sql = fs.readFileSync(sqlPath, "utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.subtopics");
    expect(sql).toContain("topic_id TEXT NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("public.is_admin()");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS subtopic_id TEXT REFERENCES public.subtopics(id) ON DELETE SET NULL");
    expect(sql).toContain("idx_questions_subtopic_id");
  });

  it("includes subtopic_id in QUESTION_SELECT and subtopics in handleMeta of api/curriculum-sync.js", () => {
    const apiSrc = fs.readFileSync(path.resolve("api/curriculum-sync.js"), "utf8");
    expect(apiSrc).toContain("subtopic_id");
    expect(apiSrc).toContain("subtopics?select=");
    expect(apiSrc).toContain("subtopics,");
  });
});
