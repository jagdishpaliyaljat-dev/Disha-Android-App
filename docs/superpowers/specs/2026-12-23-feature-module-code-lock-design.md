# Feature-Module Code Lock Design

**Date:** 2026-12-23
**Status:** Approved

## Intent & Why
Freeze 100% of the Disha PYQ codebase into independent, feature-level lock groups inside `code-lock.manifest.json` so modifying one feature or subsystem cannot accidentally alter or break unrelated features.

## Goals
- Organize all tracked repository files (~1,266+ files) into named `lockedGroups` in `code-lock.manifest.json`.
- Preserve existing `loginSystem` (17 files) and `dishaAiSystem` (21 files) lock groups without modification.
- Provide per-group verification and summary visibility (`status --groups` / `list-groups`) in `scripts/code_lock.mjs` and `lock:verify-<group>` shortcuts in `package.json`.
- Enforce lock verification both locally (via `.git/hooks/pre-commit`) and in CI (`.github/workflows/build-check.yml`).

## Non-Goals
- Function/AST-level intra-file locking (rejected due to parser complexity and refactor noise in the manifest).
- Changing any runtime application logic, UI, or Supabase/Cloudflare business behavior.

## Approaches Considered
1. **Option A — Feature-Module Lock Groups (Selected):** Group files by feature/subsystem into `lockedGroups` in `code-lock.manifest.json`, extending the existing `scripts/code_lock.mjs` mechanism. Fast, zero false-positives, and directly compatible with existing `lock:verify` / `--unlock-group` workflows.
2. **Option B — AST Function-by-Function Lock:** Hash individual functions inside `.ts`/`.tsx`/`.js` files. Rejected because it requires custom TypeScript AST parsing and creates heavy manifest churn on normal edits.
3. **Option C — Hybrid (Feature Groups + AST on Core Shared Files):** Rejected for the same AST complexity trade-off; feature-level grouping is sufficient and cleaner.

## Lock Group Architecture
1. **Existing (Untouched):**
   - `loginSystem` (17 files)
   - `dishaAiSystem` (21 files)
2. **New Feature & Subsystem Groups (100% remaining tracked files):**
   - `paymentSystem` — Payment UI (`src/components/payment/**`), payment services (`src/services/payment/**`), monetization/coupon utils & payment tests
   - `battleSystem` — Battle UI, realtime/scheduled battle services & battle tests
   - `analyzerSystem` — Analyzer UI, analytics/prescription utils & tests
   - `currentAffairsSystem` — Current Affairs & News UI, services & tests
   - `notificationsSystem` — Notifications UI, services, `public/sw-push-handler.js` & notification tests
   - `aiVideoNotesSystem` — `src/features/aiVideoNotes/**` & related tests
   - `adminPanelSystem` — Admin UI (`src/components/admin/**`), admin services & admin tests
   - `adsAndMonetization` — Ads UI (`src/components/ads/**`), AdMob & ad-optimization utils/tests
   - `seoAndContent` — SEO UI, `seo/**`, `src/` SEO/sitemap/indexnow utils, `public/compare/**`, `public/og/**` & SEO scripts/tests
   - `coreAppAndQuiz` — `src/App.tsx`, core quiz/UI components, `hooks/`, `context/`, `utils/`, `services/`, `lib/`, `types/`, `config/`, `data/`, `styles/`
   - `cloudflareBackend` — `functions/**`, `api/**`, `wrangler.toml`
   - `supabaseBackend` — `supabase/**` (migrations, edge functions including Cashfree/push/notifications, sql)
   - `androidNative` — `android/**`, `capacitor.config.ts`
   - `buildAndCi` — `.github/workflows/**` (including Cashfree/notification scheduled workflows), `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `index.html`, root configs
   - `scriptsAndAssets` — Remaining `scripts/**`, `public/**`, `tests/**`, `e2e/**`, `docs/**`, root docs

## Enforcement
- **Local:** Install `.git/hooks/pre-commit` via `node scripts/code_lock.mjs install-hook` (runs `verify --staged`).
- **CI:** Add `pnpm run lock:verify` step to `.github/workflows/build-check.yml`.
- **Policy:** Every file in a locked group requires explicit `--unlock-group <name>` to seal/modify.
