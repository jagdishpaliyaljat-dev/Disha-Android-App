-- 20261213_profiles_update_rls_owner_only.sql
-- E2E audit fixes (2026-12-13):
--
-- P1-1 (profiles cross-user update): the last historical UPDATE policy on
-- public.profiles (20261119_security_and_cloud_sync.sql) was:
--     USING (true)
--     WITH CHECK ((role = 'student') OR (auth.uid() = id) OR public.is_admin())
-- Because the "old row" side was USING (true), ANY authenticated caller
-- could UPDATE another student's row as long as the row kept
-- role = 'student' in the new version — i.e. mutable name/contact/prefs of
-- other students. (Role-escalation and premium self-grant remain blocked by
-- the protect_profiles_role / protect_profiles_premium triggers; this
-- migration closes the row-ownership hole itself.)
-- Restore the strict owner-or-admin policy shape used by the earlier
-- hardened migrations (20261118_security_fixes / 20261117 rollback).
--
-- P1-2 (live_test_submissions public read): already fixed in-repo by
-- 20261208_audit_security_and_schema_fixes.sql section 2 (owner-or-admin
-- SELECT, public policies dropped). The identical idempotent re-assert is
-- repeated here defensively so the safe state holds even if that migration
-- was never applied to a given environment. Safe to run unconditionally.

-- ── 1. profiles: owner-or-admin UPDATE only ────────────────────────────────
DROP POLICY IF EXISTS "Profiles updateable" ON public.profiles;
DROP POLICY IF EXISTS "Profiles updateable by owner" ON public.profiles;

CREATE POLICY "Profiles updateable by owner"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = id OR public.is_admin());

-- ── 2. live_test_submissions: re-assert owner-or-admin SELECT ──────────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'live_test_submissions'
  ) THEN
    DROP POLICY IF EXISTS "Public read live_test_submissions" ON public.live_test_submissions;
    DROP POLICY IF EXISTS "Live test submissions viewable by all" ON public.live_test_submissions;
    DROP POLICY IF EXISTS "Owner or admin read live_test_submissions" ON public.live_test_submissions;
    CREATE POLICY "Owner or admin read live_test_submissions"
      ON public.live_test_submissions
      FOR SELECT
      TO authenticated
      USING (user_id = (SELECT auth.uid())::text OR public.is_admin());
  END IF;
END $$;
