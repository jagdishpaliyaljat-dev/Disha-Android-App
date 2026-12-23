# DISHA PYQ — Test Execution Report

Date: 2026-12-01

## 1. Live Database Integration Verification (`eaidivceejkdqsshlraj`)
- **RLS & Data Integrity Check**: `tables_without_rls = 0`, `dup_orders = 0`, `users_with_multi_active_subs = 0`.
- **Stale Premium Reconciliation**: Executed `admin_reconcile_subscriptions()` -> `remaining_stale_premium_profiles = 0` (down from `22`).
- **Realtime Publication Check**: `app_settings` verified in `supabase_realtime` (`true`).
- **E2E SQL Simulation (`BEGIN ... ROLLBACK`)**:
  - `admin_save_and_publish_free_plan` -> `true`
  - `admin_save_subscription_plan` -> `true`
  - Free student `check_feature_access('pdf_export')` -> `allowed: false` (`locked_premium_only`)
  - Free student `check_feature_access('mock_tests')` -> `allowed: false`
  - Free student `get_my_entitlement_snapshot()` -> `bookmarksMax: "10"`

## 2. Automated Vitest Suites (Local + Supabase Read/Auth Integration)
- **Monetization, Cashfree, Free Plan & Dynamic Plan Suites (6 files)**: **86/86 passed** (`tests/monetization-e2e-repair.test.ts`, `tests/free-plan-enforcement.test.ts`, `tests/dynamic-plan-and-feature-access.test.ts`, `tests/payment-gateway.test.ts`, `tests/monetization-system.test.ts`, `tests/premium-plans-config.test.ts`).
- **Phase 11 Regression Run (8 files)**: **102/103 passed**; 1 failed (`tests/app-config-center-and-crm.test.ts:158` — `rasOnlyFeature` uses `mock_tests` with `accessLevel: 'free'` while `DEFAULT_FEATURE_RULES['mock_tests'].access_level` is `'premium'`).
- **Admin Panel Content & Features (`tests/admin-panel-content.test.ts`, `tests/admin-panel-features.test.ts`)**: **67/70 passed** (3 failed: `ADM-WIRE-02` checks legacy `activeGroup` instead of `activePillar`, `ADM-ACL-04` expects `'admin'` instead of `'super_admin'`, `ADM-EXAM-01` timed out at 5000ms).
- **Full 108-File Suite (`./node_modules/.bin/vitest run`)**: `75 passed | 33 failed` (`977 passed | 74 failed`), where most failures were 5000ms timeouts under 108-worker Termux CPU contention.

## 3. TypeScript & Production Build
- `./node_modules/.bin/tsc --noEmit`: `0` errors in all modified files; `38` pre-existing errors remain in `admobService.ts`, `AdminAdMobControlSection.tsx`, `admob/*`, `entitlementEngine.ts`, `featureAccessService.ts`, `premiumConfigService.ts`, and `PremiumUpgradeModal.tsx`.
- `pnpm run build`: Production Vite build verified clean prior to final Edge Function / exam-engine round (re-running after `re-reviewer` approval).
- GitHub Actions Android APK Build (`d3939d3`, Run `#46588962190`): `success` in `1m21s` (final APK build for `BUG-012`/`BUG-013` pending commit & push).

## 4. Unexecuted / External Verification
- Real-device Android Cashfree Sandbox end-to-end checkout UI test has NOT been executed on a physical phone yet.
