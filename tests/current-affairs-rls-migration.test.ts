// Regression (E2E audit P2): current_affairs_mcqs must not be publicly
// readable when its parent subtopic/topic/chapter is unpublished. The
// 20261213 migration narrows the read policy to the published chain
// (plus admins via is_admin()).
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase/migrations");

function chainAfter(datePrefix: string) {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql") && f >= datePrefix)
    .sort()
    .map((f) => ({ name: f, sql: readFileSync(join(MIGRATIONS_DIR, f), "utf8") }));
}

describe("current_affairs_mcqs RLS (P2 regression)", () => {
  const all = chainAfter("20261213_current_affairs_mcq_rls.sql");
  const fix = all.find((m) => m.name.startsWith("20261213_current_affairs_mcq_rls"));

  it("migration exists, drops the USING(true) policy, and scopes reads to the published chain", () => {
    expect(fix, "migration file").toBeTruthy();
    const sql = fix!.sql;
    expect(sql).toContain('DROP POLICY IF EXISTS "Public read ca mcqs" ON public.current_affairs_mcqs');
    const created = sql.slice(sql.indexOf('CREATE POLICY "Public read ca mcqs"'));
    expect(created).toContain("current_affairs_subtopics");
    expect(created).toContain("st.is_published = true");
    expect(created).toContain("t.is_published = true");
    expect(created).toContain("c.is_published = true");
    expect(created).toContain("public.is_admin()");
    expect(created).not.toContain("USING (true)");
    expect(created).not.toContain("USING(true)");
  });

  it("is the last ca_mcqs read policy in migration order", () => {
    const creators = all.filter((m) => /CREATE POLICY[^;]*ON public\.current_affairs_mcqs[^;]*FOR SELECT/s.test(m.sql));
    expect(creators[creators.length - 1]?.name).toBe(fix!.name);
  });
});
