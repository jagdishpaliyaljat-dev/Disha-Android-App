import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";

const ROOT = path.resolve(__dirname, "..");

describe("SECURITY DEFINER search_path hardening migration", () => {
  it("pins search_path on all unpinned public SECURITY DEFINER functions idempotently", () => {
    const sql = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261223_pin_secdef_search_path.sql"),
      "utf8"
    );

    expect(sql).toContain("FROM pg_proc p");
    expect(sql).toContain("p.prosecdef = true");
    expect(sql).toContain("n.nspname = 'public'");
    expect(sql).toContain("search_path=%");
    expect(sql).toContain("SET search_path = public, pg_temp");
    expect(sql).not.toMatch(/\bDROP\s+FUNCTION\b/i);
  });

  it("includes a read-only pg_proc audit query", () => {
    const auditSql = fs.readFileSync(
      path.join(ROOT, "supabase/sql/audit_secdef_search_path.sql"),
      "utf8"
    );

    expect(auditSql).toContain("SELECT");
    expect(auditSql).toContain("pg_proc");
    expect(auditSql).toContain("prosecdef = true");
    expect(auditSql).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP)\b/i);
  });
});
