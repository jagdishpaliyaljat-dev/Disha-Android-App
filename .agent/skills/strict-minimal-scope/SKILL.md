---
name: strict-minimal-scope
description: Use before making ANY code, config, or SQL edit in Disha to prevent fixing one bug from breaking unrelated features or overwriting shared core logic.
---

# Strict Minimal-Scope Rule

**Core Principle:** Fix ONLY what was asked, in the smallest possible diff, without altering unrelated behavior or weakening existing shared contracts.

## Mandatory Pre-Edit Rules
1. **Lock File Scope First:** List the exact files required for the request before touching code. Never modify unrelated files, formatting, comments, or UI copy outside scope.
2. **No Opportunistic Refactors:** Do not rewrite working surrounding functions or rename symbols/routes unless directly required by the task.
3. **Protect Shared Core Contracts:** When touching shared auth/RLS/admin/storage code (`is_admin()`, `profiles` policies, `App.tsx`, `studentCrmService.ts`, `userManagementStorage.ts`, payment/coupon services), read the full existing conditions first and never drop existing role checks, email fallbacks, or safety guards.
4. **DB & App Parity:** Any new or updated `supabase/migrations/*.sql` rule must preserve prior admin/staff permissions (`staff_role`, admin emails, `app_metadata.role`) and must be applied/verified against live Supabase before claiming the feature works end-to-end.

## Mandatory Post-Edit Verification
1. **Audit Your Own Diff:** Run `git diff --stat` (and `git diff` on shared files) to confirm **zero** unintended files or lines were changed. Revert anything out of scope immediately.
2. **Verify Without Breaking Existing Behavior:** Run targeted tests and/or TypeScript syntax checks covering both the fixed bug and adjacent shared flows.
3. **Report Exact Scope:** Always list the exact modified files in the final response.
