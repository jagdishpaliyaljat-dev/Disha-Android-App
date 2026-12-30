-- ============================================================================
-- DISHA PYQ: AdMob Config & Free Plan Ad-Free Hygiene
-- Migration: 20261230_admob_config_hygiene.sql
-- Purpose:
--   1. Remove 'ad_free' from free_plan_config.accessibleFeatures so turning
--      vip_enabled=true never makes every Free student 100% ad-free.
--   2. Mark paywall_rules.ad_free.isVipOnly = true.
--   3. Sync legacy admob_config.pdfRewarded.adUnitId to live Android rewarded
--      unit ID when pdfRewarded still holds Google's sample test ID.
-- Notes: Idempotent; safe to run multiple times. Trigger Publish to R2 after applying.
-- ============================================================================

-- 1. Remove 'ad_free' from free_plan_config.accessibleFeatures
UPDATE public.app_settings
SET
  value = jsonb_set(
    value,
    '{accessibleFeatures}',
    COALESCE(
      (
        SELECT jsonb_agg(elem)
        FROM jsonb_array_elements(value -> 'accessibleFeatures') AS elem
        WHERE elem #>> '{}' <> 'ad_free'
      ),
      '[]'::jsonb
    ),
    true
  ),
  updated_at = timezone('utc'::text, now()),
  updated_by = 'migration_20261230_admob_hygiene'
WHERE key = 'free_plan_config'
  AND jsonb_typeof(value -> 'accessibleFeatures') = 'array'
  AND value -> 'accessibleFeatures' ? 'ad_free';

-- 2. Mark paywall_rules.ad_free.isVipOnly = true
UPDATE public.app_settings
SET
  value = jsonb_set(
    value,
    '{ad_free,isVipOnly}',
    'true'::jsonb,
    true
  ),
  updated_at = timezone('utc'::text, now()),
  updated_by = 'migration_20261230_admob_hygiene'
WHERE key = 'paywall_rules'
  AND value ? 'ad_free'
  AND COALESCE((value -> 'ad_free' ->> 'isVipOnly')::boolean, false) = false;

-- 3. Sync legacy pdfRewarded.adUnitId to adUnits.android.rewarded if still on Google test ID
UPDATE public.app_settings
SET
  value = jsonb_set(
    value,
    '{pdfRewarded,adUnitId}',
    value -> 'adUnits' -> 'android' -> 'rewarded',
    true
  ),
  updated_at = timezone('utc'::text, now()),
  updated_by = 'migration_20261230_admob_hygiene'
WHERE key = 'admob_config'
  AND jsonb_typeof(value -> 'adUnits' -> 'android' -> 'rewarded') = 'string'
  AND (value -> 'adUnits' -> 'android' ->> 'rewarded') <> 'ca-app-pub-3940256099942544/5224354917'
  AND (value -> 'adUnits' -> 'android' ->> 'rewarded') ~ '^ca-app-pub-[0-9]+/[0-9]+$'
  AND COALESCE(value -> 'pdfRewarded' ->> 'adUnitId', '') = 'ca-app-pub-3940256099942544/5224354917';
