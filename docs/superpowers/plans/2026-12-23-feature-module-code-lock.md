# Feature-Module Code Lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Partition 100% of Disha PYQ's tracked files into independent feature/subsystem `lockedGroups` in `code-lock.manifest.json`, with per-group verification commands, local pre-commit enforcement, and CI verification.

**Architecture:** Extend `scripts/code_lock.mjs` with group-listing/status support, add a deterministic classifier script (`scripts/assign_lock_groups.mjs`) that preserves `loginSystem` and `dishaAiSystem` while assigning all remaining tracked files into 15 feature/subsystem groups, wire `package.json` scripts and `.github/workflows/build-check.yml` lock verification, and install the local git `pre-commit` hook.

**Architecture Diagram:**

```mermaid
graph TD
    A[Tracked Files in Git] --> B[scripts/assign_lock_groups.mjs]
    B --> C[code-lock.manifest.json]
    C --> D[loginSystem & dishaAiSystem - preserved]
    C --> E[15 Feature & Subsystem Groups]
    E --> F[scripts/code_lock.mjs verify / status --groups]
    F --> G[Local .git/hooks/pre-commit]
    F --> H[.github/workflows/build-check.yml]
```

**Tech Stack:** Node.js (ESM), Git, Vitest, GitHub Actions

**Spec:** [2026-12-23-feature-module-code-lock-design.md](file:///data/user/0/ai.antigem/files/home/DISHA_PYQ/docs/superpowers/specs/2026-12-23-feature-module-code-lock-design.md)

## Global Constraints

- Preserve `loginSystem` (17 files) and `dishaAiSystem` (21 files) in `code-lock.manifest.json` without altering their file lists or hashes.
- Do not modify any runtime application code (`src/`, `functions/`, `api/`, `supabase/`, `android/`).
- Every non-living tracked file in `code-lock.manifest.json` (`files`) must belong to at least one group in `lockedGroups` (zero ungrouped files).
- Follow `.agent/skills/strict-minimal-scope/SKILL.md`: keep edits minimal and verify with `git diff --stat`, `npx vitest run tests/code-lock.test.ts`, and `pnpm run lock:verify`.

## Review Focus

- **Overlap with existing frozen groups:** Files already in `loginSystem` or `dishaAiSystem` must not be accidentally moved or re-tagged by the classifier; `assign_lock_groups.mjs` must skip files already belonging to those two groups.
- **Unsealed new files created during implementation:** Creating `scripts/assign_lock_groups.mjs`, the spec, and the plan adds new tracked files; they must be sealed into `scriptsAndAssets` (or their respective group) so `lock:verify` passes with 0 unsealed files.
- **Self-locking chicken-and-egg on `package.json` and `build-check.yml`:** Editing `package.json` and `.github/workflows/build-check.yml` after locking `buildAndCi` would trigger a violation unless sealed with `--unlock-group buildAndCi` as the final step before `lock:verify`.
- **Living files exclusion:** `STATE.md` and `code-lock.manifest.json` (`LIVING_FILES`) must never be added to `lockedGroups` or `files`.
- **Missing group or empty group:** `assign_lock_groups.mjs` must only call `lockGroup()` for non-empty groups and throw if any non-living tracked file remains ungrouped.

---

### Task 1: Add `listGroups()` and `status --groups` / `list-groups` to `scripts/code_lock.mjs`

**Files:**
- Modify: `scripts/code_lock.mjs`
- Test: `tests/code-lock.test.ts`

**Interfaces:**
- Produces: `export function listGroups({ rootDir = process.cwd() } = {}): Array<{ group: string, fileCount: number, tag: string | null, lockedAt: string | null }>`

- [ ] **Step 1: Write the failing test in `tests/code-lock.test.ts`**

Add a test importing `listGroups` from `../scripts/code_lock.mjs` that initializes a temp repo, locks two groups (`groupA`, `groupB`), and asserts `listGroups({ rootDir: repo })` returns both groups sorted by name with accurate `fileCount` and `tag`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/code-lock.test.ts`
Expected: FAIL with `listGroups is not a function` or syntax/import error.

- [ ] **Step 3: Implement `listGroups` and CLI `--groups` / `list-groups` handling in `scripts/code_lock.mjs`**

Add `export function listGroups({ rootDir = process.cwd() } = {})` reading `loadManifest(rootDir, false).lockedGroups`, returning sorted `{ group, fileCount, tag, lockedAt }` entries. In `parseArgs` and `main()`, support `--groups` flag on `status` (printing each group's name, file count, and `verifyLock({ rootDir, group }).ok` status) and `list-groups` command.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/code-lock.test.ts`
Expected: PASS (all tests in `tests/code-lock.test.ts`).

- [ ] **Step 5: Commit**

```bash
git add scripts/code_lock.mjs tests/code-lock.test.ts
git commit -m "feat(lock): add listGroups and status --groups support"
```

---

### Task 2: Create `scripts/assign_lock_groups.mjs` and Seal All 15 Feature/Subsystem Groups

**Files:**
- Create: `scripts/assign_lock_groups.mjs`
- Modify: `code-lock.manifest.json`
- Test: `tests/code-lock.test.ts`

**Interfaces:**
- Consumes: `loadManifest`, `lockGroup`, `sealFiles`, `verifyLock`, `LIVING_FILES` from `scripts/code_lock.mjs`
- Produces: `export function classifyFile(relPath: string): string` and `export function assignAllLockGroups({ rootDir = process.cwd() } = {}): Record<string, number>`

- [ ] **Step 1: Write the failing test in `tests/code-lock.test.ts`**

Add tests that:
1. Import `classifyFile` from `../scripts/assign_lock_groups.mjs` and verify representative paths map to the expected groups (`src/components/payment/...` -> `paymentSystem`, `src/components/battle/...` -> `battleSystem`, `functions/...` -> `cloudflareBackend`, `supabase/...` -> `supabaseBackend`, `android/...` -> `androidNative`, etc.).
2. Verify in `REPO_ROOT` that `loadManifest(REPO_ROOT, false)` has `loginSystem` (17 files) and `dishaAiSystem` (21 files) intact, zero files in `manifest.files` are ungrouped across `manifest.lockedGroups`, and `verifyLock({ rootDir: REPO_ROOT }).ok === true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/code-lock.test.ts`
Expected: FAIL because `scripts/assign_lock_groups.mjs` does not exist yet.

- [ ] **Step 3: Implement `scripts/assign_lock_groups.mjs` and run it**

Implement `classifyFile(relPath)` with ordered path/prefix rules covering all 15 new groups (`paymentSystem`, `battleSystem`, `analyzerSystem`, `currentAffairsSystem`, `notificationsSystem`, `aiVideoNotesSystem`, `adminPanelSystem`, `adsAndMonetization`, `seoAndContent`, `cloudflareBackend`, `supabaseBackend`, `androidNative`, `buildAndCi`, `coreAppAndQuiz`, `scriptsAndAssets`).
In `assignAllLockGroups({ rootDir })`:
- Load manifest, preserve existing `loginSystem` and `dishaAiSystem` file sets untouched, skip any file already in those two groups.
- Collect all git-tracked non-living files, seal any unsealed files first, classify each remaining file, and call `lockGroup()` for each of the 15 groups.
- Throw if any non-living file has no group.
Run `node scripts/assign_lock_groups.mjs` to populate `code-lock.manifest.json`.

- [ ] **Step 4: Run test and lock status to verify pass**

Run: `npx vitest run tests/code-lock.test.ts && node scripts/code_lock.mjs status --groups`
Expected: PASS; 0 ungrouped files; all 17 groups (`loginSystem`, `dishaAiSystem` + 15 new groups) report `OK`.

- [ ] **Step 5: Commit**

```bash
git add scripts/assign_lock_groups.mjs tests/code-lock.test.ts code-lock.manifest.json
git commit -m "feat(lock): partition entire codebase into 17 feature-module lock groups"
```

---

### Task 3: Wire `package.json` Group Scripts, Git Pre-Commit Hook, and CI Lock Check

**Files:**
- Modify: `package.json`
- Modify: `.github/workflows/build-check.yml`
- Modify: `code-lock.manifest.json` (final re-seal of `buildAndCi`)

**Interfaces:**
- Consumes: `scripts/code_lock.mjs` CLI (`verify --group <name>`, `status --groups`, `seal --unlock-group buildAndCi`, `install-hook`)

- [ ] **Step 1: Add per-group verify scripts to `package.json`**

Add `lock:groups` (`node scripts/code_lock.mjs status --groups`) and `lock:verify-<group>` scripts for `payment`, `battle`, `analyzer`, `ca`, `notifications`, `admin`, `ads`, `seo`, `core`, `cloudflare`, `supabase`, `android`, `build`.

- [ ] **Step 2: Add `Code Lock Verification` step to `.github/workflows/build-check.yml`**

Add a step right after `Install dependencies` (before `Typecheck`):
```yaml
      - name: Code Lock Verification
        run: pnpm run lock:verify
```

- [ ] **Step 3: Re-seal `package.json` and `.github/workflows/build-check.yml` and install pre-commit hook**

Run:
```bash
node scripts/code_lock.mjs seal --unlock-group buildAndCi package.json .github/workflows/build-check.yml
node scripts/code_lock.mjs install-hook
```

- [ ] **Step 4: Double-verify all checks**

Run:
```bash
pnpm run lock:verify && pnpm run lock:groups && npx vitest run tests/code-lock.test.ts
```
Expected: All 17 groups report `OK`, `lock:verify` exits 0, and `tests/code-lock.test.ts` passes.

- [ ] **Step 5: Commit**

```bash
git add package.json .github/workflows/build-check.yml code-lock.manifest.json
git commit -m "chore(lock): wire per-group npm scripts, pre-commit hook, and CI lock gate"
```
