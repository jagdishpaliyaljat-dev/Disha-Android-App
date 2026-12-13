// Regression (E2E audit P1-1/P1-2): the final profiles UPDATE policy must
// be owner-or-admin (never USING(true)), and live_test_submissions must not
// have a public read policy. Verified across the whole migration chain in
// filename order — the LAST profiles-update policy created must be the
// strict one from 20261213, with no later migration reopening it.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase/migrations");

function migrationChain() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => ({ name: f, sql: readFileSync(join(MIGRATIONS_DIR, f), "utf8") }));
}

describe("profiles UPDATE RLS (P1-1)", () => {
  const chain = migrationChain();
  const fix = chain.find((m) => m.name.startsWith("20261213_profiles_update_rls_owner_only"));

  it("20261213 migration exists and drops both historical policy names", () => {
    expect(fix, "migration file").toBeTruthy();
    expect(fix!.sql).toContain('DROP POLICY IF EXISTS "Profiles updateable" ON public.profiles');
    expect(fix!.sql).toContain('DROP POLICY IF EXISTS "Profiles updateable by owner" ON public.profiles');
  });

  it("creates an owner-or-admin UPDATE policy (no USING(true))", () => {
    const sql = fix!.sql;
    const created = sql.slice(sql.indexOf('CREATE POLICY "Profiles updateable by owner"'));
    expect(created).toContain("FOR UPDATE");
    expect(created).toContain("(SELECT auth.uid()) = id OR public.is_admin()");
    expect(created).not.toContain("USING (true)");
  });

  it("is the LAST profiles-update policy in migration order (nothing reopens it later)", () => {
    const updaters = chain.filter((m) => /CREATE POLICY[^;]*ON public\.profiles FOR UPDATE/s.test(m.sql));
    const last = updaters[updaters.length - 1];
    expect(last?.name).toBe(fix!.name);
  });
});

describe("live_test_submissions read policy (P1-2)", () => {
  it("no migration after 20261208 leaves a public-read policy as the final word", () => {
    const chain = migrationChain();
    const idx20261208 = chain.findIndex((m) => m.name.startsWith("20261208_audit_security_and_schema_fixes"));
    expect(idx20261208).toBeGreaterThan(-1);
    // From 20261208 onwards, every live_test_submissions SELECT policy
    // creation must be owner-or-admin scoped.
    for (const m of chain.slice(idx20261208)) {
      const creates = m.sql.match(/CREATE POLICY[^;]*live_test_submissions[^;]*FOR SELECT[^;]*;/gs) || [];
      for (const c of creates) {
        expect(c, `${m.name} must not create a public LTS read policy`).not.toContain("USING (true)");
      }
    }
    const fix = chain.find((m) => m.name.startsWith("20261213_profiles_update_rls_owner_only"));
    expect(fix!.sql).toContain('DROP POLICY IF EXISTS "Public read live_test_submissions" ON public.live_test_submissions');
  });
});
