# DISHA PYQ — Release Readiness Assessment

> [!NOTE]
> **Archived (2026-12-23):** यह `2026-12-01` का ऐतिहासिक स्नैपशॉट है। `android/app/src/main/AndroidManifest.xml` में अब live production AdMob App ID (`ca-app-pub-8710848389757066~5967246078`) लग चुका है (`src/utils/admobService.ts` में केवल dev-safe `GOOGLE_TEST_AD_UNITS` fallback मौजूद हैं)। नवीनतम जानकारी के लिए रूट [README.md](../../README.md) देखें।

Date: 2026-12-01  
Overall Status: **CONDITIONAL GO (Pending Edge Function Redeploy, Final APK Build & Live Device Cashfree Sandbox Test)**

## Ready & Verified in Production
- Live Supabase (`eaidivceejkdqsshlraj`) schema, RLS (`0` unprotected tables), Realtime (`app_settings`, `feature_access`, `subscription_plans`), `admin_save_and_publish_free_plan`, `get_my_entitlement_snapshot` (`plan_id` + `global_usage_limit_config`), `check_feature_access` (`global_usage_limit_config` + `tier_overrides`), and `admin_reconcile_subscriptions` (`0` stale premium profiles).
- Unified Admin -> User App plan & feature synchronization across all 6 paid plans and 21 Free Plan toggles.
- Core monetization & entitlement automated suite (`86/86` passing).

## Required Before Full Play Store Production Release
1. **Deploy Updated Edge Functions**: Redeploy `verify-cashfree-order`, `create-cashfree-order`, `cashfree-webhook`, and `admin-manage-orders` to Supabase `eaidivceejkdqsshlraj` after `re-reviewer` approval.
2. **Real Device Cashfree Sandbox E2E**: Execute live checkout on an Android device using the latest APK to confirm UPI/intent return and automatic subscription unlock.
3. ~~**Production AdMob App ID**~~ ✅ **Resolved:** `android/app/src/main/AndroidManifest.xml` now uses the production AdMob App ID (`ca-app-pub-8710848389757066~5967246078`). Verify Supabase `app_settings` also has live Ad Unit IDs with `testMode: false`.
4. **Optional Cleanup**: Resolve the 38 pre-existing AdMob/payment TS errors and update the 2 stale legacy assertions in `admin-panel-content.test.ts` / `admin-panel-features.test.ts`.
