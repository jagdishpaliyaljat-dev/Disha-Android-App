---
name: strict-minimal-scope
description: Use before making ANY code, config, or SQL edit in Disha to prevent fixing one bug from breaking unrelated features or overwriting shared core logic.
---

# Strict Minimal-Scope & Complete Double-Verification Rule

**Core Principle:** Fix **ONLY** what the user asked for, trace **all directly connected code/DB parts** so nothing is left half-done, and **double-verify** before claiming fixed.

## 1. Mandatory Pre-Edit Trace (No Half-Done Fixes)
1. **Understand Exact User Request:** Lock the exact bug/feature asked. Never touch unrelated features, UI copy, or surrounding code.
2. **Trace All Directly Related Parts:** Before editing, inspect every caller, consumer, storage layer, and DB policy/RPC directly connected to the bug so no half-fix breaks a linked path.
3. **Lock File Scope First:** List the minimal set of files that must change. Do not refactor unrelated files or remove existing role checks, email fallbacks, or safety guards (`is_admin()`, `profiles` RLS, `App.tsx`, `studentCrmService.ts`, `userManagementStorage.ts`, payment/coupon services).

## 2. Minimal Surgical Edits
1. Use targeted `edit_file` changes — never rewrite whole files for a small fix.
2. **DB & App Parity:** If a fix touches Supabase (`supabase/migrations/*.sql`), verify whether it must be applied to live DB (`apply_migration` / `execute_sql`) and keep prior admin/staff permissions (`staff_role`, admin emails, `app_metadata.role`) intact.

## 3. Mandatory Double Verification (Before Saying "Done")
1. **Check Your Own Diff:** Run `git diff --stat` (and `git diff` on shared files) to prove **zero** unintended files or lines were touched. Revert anything out of scope immediately.
2. **Verify All Connected Flows (Twice):**
   - Run TypeScript check (`npx tsc --noEmit`) or syntax verification (`esbuild`).
   - Run relevant Vitest suites covering both the fix and directly connected modules.
   - For DB/API fixes, run a read-only live probe (`execute_sql` / `curl`) to confirm the live system actually works end-to-end.
3. **Report Proof:** Always list the exact modified files and actual observed command/test results. Never claim "fixed" without double-verified proof.
