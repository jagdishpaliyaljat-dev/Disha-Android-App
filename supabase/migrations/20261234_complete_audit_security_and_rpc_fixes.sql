-- ============================================================================
-- MIGRATION: 20261234_complete_audit_security_and_rpc_fixes.sql
-- DESCRIPTION: Comprehensive idempotent security, RLS, privilege-escalation,
--              coin wallet, quota, CRM 360, scheduled live battle, coupon
--              concurrency, and leaderboard RPC hardening.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. B-H1: Narrow public.is_admin() to true admins/super_admins ONLY
--    (removes readonly_analyst, sme_teacher, content_reviewer, support_agent,
--     student_support, finance_manager, content_manager while keeping
--     app_settings.admin_emails and bootstrap admins working).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_jwt_role TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
  v_jwt_email TEXT := LOWER(COALESCE(NULLIF(auth.jwt() ->> 'email', ''), ''));
  v_admin_emails JSONB;
BEGIN
  IF v_jwt_role IN ('admin', 'super_admin') THEN
    RETURN true;
  END IF;

  IF v_jwt_email <> '' THEN
    IF v_jwt_email IN (
      'jagdishpaliyaljat@gmail.com',
      'jagdishpaliyaljat2003@gmail.com',
      'zdpaliyal@gmail.com',
      'kamleshchoudhary96022@gmail.com',
      'disha2020prep@gmail.com'
    ) THEN
      RETURN true;
    END IF;

    BEGIN
      SELECT value INTO v_admin_emails
        FROM public.app_settings
       WHERE key = 'admin_emails'
       LIMIT 1;
      IF jsonb_typeof(v_admin_emails) = 'array' AND EXISTS (
        SELECT 1
          FROM jsonb_array_elements_text(v_admin_emails) e
         WHERE LOWER(BTRIM(e)) = v_jwt_email
      ) THEN
        RETURN true;
      END IF;
    EXCEPTION WHEN undefined_table OR invalid_text_representation THEN
      NULL;
    END;
  END IF;

  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
      FROM public.profiles p
     WHERE p.id = v_uid
       AND COALESCE(p.staff_status, 'active') = 'active'
       AND (
         p.role IN ('admin', 'super_admin')
         OR p.staff_role IN ('admin', 'super_admin')
       )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. B-C1: Replace public.protect_profiles_role() as SECURITY INVOKER
--    Guards role, staff_role, staff_status, staff_permissions, assigned_subjects
--    against non-admin self-modification or privilege escalation.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profiles_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_claim_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_auth_role TEXT := '';
  v_app_role TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
BEGIN
  BEGIN
    v_auth_role := COALESCE(auth.role(), '');
  EXCEPTION WHEN OTHERS THEN
    v_auth_role := '';
  END;

  IF v_auth_role = 'service_role'
     OR v_claim_role = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR v_app_role IN ('admin', 'super_admin') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.role, 'student') NOT IN ('student', 'user') THEN
      NEW.role := 'student';
    END IF;
    IF NEW.staff_role IS NOT NULL AND NEW.staff_role NOT IN ('student', 'user') THEN
      NEW.staff_role := 'student';
    END IF;
    IF NEW.staff_status IS NOT NULL AND NEW.staff_status <> 'active' THEN
      NEW.staff_status := 'active';
    END IF;
    IF NEW.staff_permissions IS NOT NULL AND NEW.staff_permissions <> '{}'::jsonb THEN
      NEW.staff_permissions := '{}'::jsonb;
    END IF;
    IF NEW.assigned_subjects IS NOT NULL AND cardinality(NEW.assigned_subjects) > 0 THEN
      NEW.assigned_subjects := '{}'::text[];
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.staff_role IS DISTINCT FROM OLD.staff_role
       OR NEW.staff_status IS DISTINCT FROM OLD.staff_status
       OR NEW.staff_permissions IS DISTINCT FROM OLD.staff_permissions
       OR NEW.assigned_subjects IS DISTINCT FROM OLD.assigned_subjects THEN
      RAISE EXCEPTION 'Role and staff privilege columns can only be modified by an administrator or backend service';
    END IF;
  END IF;

  RETURN NEW;
END;
$fn$;

DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_protect_profiles_role ON public.profiles;
    CREATE TRIGGER trg_protect_profiles_role
      BEFORE INSERT OR UPDATE ON public.profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_profiles_role();
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. B-C5: Tighten INSERT RLS on public.attempts & public.live_test_submissions
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.attempts') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Users insert attempts if not blocked" ON public.attempts;
    CREATE POLICY "Users insert attempts if not blocked"
      ON public.attempts
      FOR INSERT
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND auth.uid() = user_id
        AND NOT public.is_user_blocked()
      );
  END IF;

  IF to_regclass('public.live_test_submissions') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Live test submissions insertable by non-blocked students" ON public.live_test_submissions;
    CREATE POLICY "Live test submissions insertable by non-blocked students"
      ON public.live_test_submissions
      FOR INSERT
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND auth.uid()::text = user_id::text
        AND NOT public.is_user_blocked()
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. B-H9: Restrict UPDATE RLS on public.battle_telemetry to owner or admin
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_has_user_id BOOLEAN := false;
  v_has_host_id BOOLEAN := false;
BEGIN
  IF to_regclass('public.battle_telemetry') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'battle_telemetry' AND column_name = 'user_id'
    ) INTO v_has_user_id;

    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'battle_telemetry' AND column_name = 'host_id'
    ) INTO v_has_host_id;

    DROP POLICY IF EXISTS "Battle telemetry updateable" ON public.battle_telemetry;

    IF v_has_user_id THEN
      EXECUTE $pol$
        CREATE POLICY "Battle telemetry updateable"
          ON public.battle_telemetry
          FOR UPDATE
          USING (public.is_admin() OR (auth.uid() IS NOT NULL AND user_id::text = auth.uid()::text))
          WITH CHECK (public.is_admin() OR (auth.uid() IS NOT NULL AND user_id::text = auth.uid()::text))
      $pol$;
    ELSIF v_has_host_id THEN
      EXECUTE $pol$
        CREATE POLICY "Battle telemetry updateable"
          ON public.battle_telemetry
          FOR UPDATE
          USING (public.is_admin() OR (auth.uid() IS NOT NULL AND host_id::text = auth.uid()::text))
          WITH CHECK (public.is_admin() OR (auth.uid() IS NOT NULL AND host_id::text = auth.uid()::text))
      $pol$;
    ELSE
      EXECUTE $pol$
        CREATE POLICY "Battle telemetry updateable"
          ON public.battle_telemetry
          FOR UPDATE
          USING (public.is_admin())
          WITH CHECK (public.is_admin())
      $pol$;
    END IF;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. B-M10: Restrict staff_invitations SELECT RLS to super_admin / role='admin'
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.staff_invitations') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Staff invitations readable by staff" ON public.staff_invitations;
    DROP POLICY IF EXISTS "Staff invitations readable by admins" ON public.staff_invitations;
    CREATE POLICY "Staff invitations readable by admins"
      ON public.staff_invitations
      FOR SELECT
      USING (
        public.is_super_admin()
        OR EXISTS (
          SELECT 1
            FROM public.profiles p
           WHERE p.id = (SELECT auth.uid())
             AND p.role IN ('admin', 'super_admin')
             AND COALESCE(p.staff_status, 'active') = 'active'
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. B-H6: Harden public.promote_user_to_admin(uuid, text)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.promote_user_to_admin(target_user_id uuid, target_role text DEFAULT 'admin')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_claim_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_is_service BOOLEAN := (COALESCE(auth.role(), '') = 'service_role' OR v_claim_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin'));
  v_caller_app_role TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
  v_normalized_role TEXT := LOWER(BTRIM(COALESCE(target_role, '')));
  v_target_email TEXT;
BEGIN
  IF NOT v_is_service AND v_caller_app_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Unauthorized: only an admin or super_admin (app_metadata) can change admin rights.';
  END IF;

  IF v_normalized_role NOT IN ('student', 'admin', 'super_admin') THEN
    RAISE EXCEPTION 'Invalid target_role. Allowed values: student, admin, super_admin';
  END IF;

  IF v_normalized_role = 'super_admin' AND NOT v_is_service AND v_caller_app_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Unauthorized: only a super_admin can grant super_admin role.';
  END IF;

  SELECT email INTO v_target_email FROM public.profiles WHERE id = target_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user profile not found.';
  END IF;

  IF LOWER(COALESCE(v_target_email, '')) IN (
    'jagdishpaliyaljat@gmail.com',
    'jagdishpaliyaljat2003@gmail.com',
    'zdpaliyal@gmail.com',
    'kamleshchoudhary96022@gmail.com',
    'disha2020prep@gmail.com'
  ) AND v_normalized_role NOT IN ('admin', 'super_admin') AND NOT v_is_service THEN
    RAISE EXCEPTION 'Super admin accounts cannot be demoted.';
  END IF;

  UPDATE public.profiles
     SET role = CASE WHEN v_normalized_role = 'super_admin' THEN 'admin' ELSE v_normalized_role END,
         staff_role = CASE WHEN v_normalized_role = 'student' THEN 'student' ELSE v_normalized_role END,
         staff_status = 'active',
         updated_at = now()
   WHERE id = target_user_id;

  UPDATE auth.users
     SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', v_normalized_role)
   WHERE id = target_user_id;

  RETURN jsonb_build_object('success', true, 'user_id', target_user_id, 'role', v_normalized_role);
END;
$$;

REVOKE ALL ON FUNCTION public.promote_user_to_admin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.promote_user_to_admin(uuid, text) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. B-C2 / U-C2: Harden Coin Wallet RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_or_init_coin_wallet(
  p_starter_coins INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_starter CONSTANT INTEGER := 10; -- Always ignore client-supplied starter coin amount
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_row_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (v_uid, v_starter, v_starter, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (v_uid, 'starter', v_starter, v_starter, 'starter_' || v_uid::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = v_uid;

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_wallet.balance,
    'lifetime_earned', v_wallet.lifetime_earned,
    'lifetime_spent', v_wallet.lifetime_spent,
    'starter_credited', (v_row_count > 0),
    'updated_at', v_wallet.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.credit_coin_wallet_reward(
  p_amount INTEGER DEFAULT 5,
  p_token TEXT DEFAULT NULL,
  p_ad_unit TEXT DEFAULT NULL,
  p_daily_limit INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_claim_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_is_service BOOLEAN := (COALESCE(auth.role(), '') = 'service_role' OR v_claim_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin'));
  v_amount INTEGER := LEAST(GREATEST(COALESCE(p_amount, 1), 1), 5);
  v_daily_limit INTEGER;
  v_token TEXT := BTRIM(COALESCE(p_token, ''));
  v_today_start TIMESTAMPTZ := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata');
  v_today_count INTEGER;
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_wallet_inserted INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF char_length(v_token) < 8 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Valid reward token (min 8 chars) is required');
  END IF;

  IF v_is_service THEN
    v_daily_limit := GREATEST(0, COALESCE(p_daily_limit, 0));
  ELSE
    -- Never allow authenticated clients to pass 0 (unlimited) or exceed 20 rewards/day
    v_daily_limit := CASE
      WHEN COALESCE(p_daily_limit, 0) > 0 THEN LEAST(p_daily_limit, 20)
      ELSE 20
    END;
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (v_uid, 10, 10, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_wallet_inserted = ROW_COUNT;
  IF v_wallet_inserted > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (v_uid, 'starter', 10, 10, 'starter_' || v_uid::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = v_uid FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.user_coin_transactions WHERE ref_id = v_token) THEN
    RETURN jsonb_build_object('success', false, 'duplicate', true, 'balance', v_wallet.balance, 'error', 'Reward already claimed');
  END IF;

  SELECT COUNT(*) INTO v_today_count
    FROM public.user_coin_transactions
   WHERE user_id = v_uid
     AND tx_type = 'reward_ad'
     AND created_at >= v_today_start;

  IF v_daily_limit > 0 AND v_today_count >= v_daily_limit THEN
    RETURN jsonb_build_object(
      'success', false,
      'limit_reached', true,
      'daily_count', v_today_count,
      'balance', v_wallet.balance,
      'error', 'Daily rewarded ad limit reached'
    );
  END IF;

  UPDATE public.user_coin_wallets
     SET balance = balance + v_amount,
         lifetime_earned = lifetime_earned + v_amount,
         updated_at = now()
   WHERE user_id = v_uid
  RETURNING * INTO v_wallet;

  INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
  VALUES (
    v_uid,
    'reward_ad',
    v_amount,
    v_wallet.balance,
    v_token,
    jsonb_build_object('ad_unit', COALESCE(p_ad_unit, ''))
  );

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_wallet.balance,
    'credited', v_amount,
    'daily_count', v_today_count + 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.spend_coin_wallet(
  p_cost INTEGER DEFAULT 1,
  p_video_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cost INTEGER := LEAST(GREATEST(COALESCE(p_cost, 1), 1), 10);
  v_video_id TEXT := BTRIM(COALESCE(p_video_id, ''));
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_wallet_inserted INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF v_video_id = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'video_id is required');
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (v_uid, 10, 10, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_wallet_inserted = ROW_COUNT;
  IF v_wallet_inserted > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (v_uid, 'starter', 10, 10, 'starter_' || v_uid::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = v_uid FOR UPDATE;

  IF v_wallet.balance < v_cost THEN
    RETURN jsonb_build_object(
      'success', false,
      'insufficient', true,
      'balance', v_wallet.balance,
      'required', v_cost,
      'error', 'Insufficient coins'
    );
  END IF;

  UPDATE public.user_coin_wallets
     SET balance = balance - v_cost,
         lifetime_spent = lifetime_spent + v_cost,
         updated_at = now()
   WHERE user_id = v_uid
  RETURNING * INTO v_wallet;

  INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, meta)
  VALUES (
    v_uid,
    'video_notes_spend',
    -v_cost,
    v_wallet.balance,
    jsonb_build_object('video_id', v_video_id)
  );

  RETURN jsonb_build_object(
    'success', true,
    'spent', v_cost,
    'balance', v_wallet.balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_init_coin_wallet(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_init_coin_wallet(INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 8. B-H2: Harden public.grant_daily_feature_bonus()
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.grant_daily_feature_bonus(
  p_feature_key TEXT,
  p_amount INTEGER,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_claim_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_is_service BOOLEAN := (COALESCE(auth.role(), '') = 'service_role' OR v_claim_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin'));
  v_today DATE := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_amount INTEGER := LEAST(GREATEST(COALESCE(p_amount, 1), 1), 2);
  v_token TEXT := BTRIM(COALESCE(p_idempotency_key, ''));
  v_daily_bonus_cap INTEGER := 10;
  v_current_bonus INTEGER := 0;
  v_new_bonus INTEGER := 0;
  v_existing JSONB;
  v_result JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'authentication_required');
  END IF;

  IF p_feature_key NOT IN ('ai_tutor') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'feature_not_eligible');
  END IF;

  IF v_token = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'idempotency_key_required');
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;

  SELECT response_payload INTO v_existing
    FROM public.quota_consumption_idempotency
   WHERE user_id = v_uid
     AND feature_key = ('bonus:' || p_feature_key)
     AND idempotency_key = v_token;
  IF FOUND THEN
    RETURN v_existing || jsonb_build_object('idempotent_replay', true);
  END IF;

  SELECT COALESCE(bonus_count, 0)
    INTO v_current_bonus
    FROM public.daily_feature_bonus
   WHERE user_id = v_uid AND feature_key = p_feature_key AND usage_date = v_today;

  IF NOT v_is_service AND v_current_bonus >= v_daily_bonus_cap THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'daily_bonus_cap_reached',
      'bonus_today', v_current_bonus
    );
  END IF;

  v_new_bonus := CASE
    WHEN v_is_service THEN v_current_bonus + v_amount
    ELSE LEAST(v_daily_bonus_cap, v_current_bonus + v_amount)
  END;

  INSERT INTO public.daily_feature_bonus (user_id, feature_key, usage_date, bonus_count, updated_at)
  VALUES (v_uid, p_feature_key, v_today, v_new_bonus, now())
  ON CONFLICT (user_id, feature_key, usage_date)
  DO UPDATE SET bonus_count = v_new_bonus, updated_at = now();

  v_result := jsonb_build_object(
    'ok', true,
    'feature_key', p_feature_key,
    'granted', v_new_bonus - v_current_bonus,
    'bonus_today', v_new_bonus
  );

  INSERT INTO public.quota_consumption_idempotency (user_id, feature_key, idempotency_key, amount, response_payload)
  VALUES (v_uid, 'bonus:' || p_feature_key, v_token, v_amount, v_result)
  ON CONFLICT DO NOTHING;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 9. B-M1: Fix perpetual VIP check in public.check_feature_access()
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_feature_access(
  p_feature_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_vip BOOLEAN := false;
  v_vip_expiry TIMESTAMPTZ;
  v_feature public.feature_access%ROWTYPE;
  v_free_cfg JSONB;
  v_accessible JSONB;
  v_limits JSONB;
  v_is_checked BOOLEAN := false;
  v_is_unlimited BOOLEAN := false;
  v_daily_limit INTEGER := NULL;
  v_monthly_limit INTEGER := NULL;
  v_bonus_today INTEGER := 0;
  v_bonus_month INTEGER := 0;
  v_used_today INTEGER := 0;
  v_used_month INTEGER := 0;
  v_today DATE := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_first_of_month DATE := date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata'))::DATE;
  v_next_daily_reset TIMESTAMPTZ := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 day') AT TIME ZONE 'Asia/Kolkata';
  v_next_monthly_reset TIMESTAMPTZ := (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') + INTERVAL '1 month') AT TIME ZONE 'Asia/Kolkata';
  v_override public.student_entitlement_overrides%ROWTYPE;
BEGIN
  SELECT * INTO v_feature FROM public.feature_access WHERE feature_key = p_feature_key;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'unknown_feature_denied',
      'upgrade_required', true,
      'message', 'अज्ञात या अप्रमाणित फ़ीचर एक्सेस अवरुद्ध है।'
    );
  END IF;

  IF NOT v_feature.is_enabled OR v_feature.access_level = 'disabled' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'feature_disabled_globally',
      'upgrade_required', false,
      'message', COALESCE(v_feature.maintenance_message, 'यह सुविधा वर्तमान में व्यवस्थापक द्वारा अस्थायी रूप से बंद है।')
    );
  END IF;

  IF v_uid IS NOT NULL THEN
    SELECT * INTO v_override
      FROM public.student_entitlement_overrides
     WHERE user_id = v_uid
       AND feature_key = p_feature_key
       AND is_active = true
       AND (expires_at IS NULL OR expires_at > now())
     ORDER BY created_at DESC LIMIT 1;

    IF FOUND AND v_override.override_type = 'revoke' THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'reason', 'admin_override_revoked',
        'message', 'यह सुविधा आपके खाते के लिए प्रतिबंधित है।'
      );
    END IF;

    IF FOUND AND v_override.override_type = 'grant' THEN
      RETURN jsonb_build_object(
        'allowed', true,
        'reason', 'admin_override_granted'
      );
    END IF;

    SELECT is_premium, COALESCE(premium_until, vip_expiry)
      INTO v_is_vip, v_vip_expiry
      FROM public.profiles
     WHERE id = v_uid;

    -- Require a non-null future expiry so null expiry never grants perpetual VIP
    IF COALESCE(v_is_vip, false) AND (v_vip_expiry IS NOT NULL AND v_vip_expiry > now()) THEN
      RETURN jsonb_build_object(
        'allowed', true,
        'is_premium', true,
        'reason', 'premium_entitlement'
      );
    END IF;
  END IF;

  SELECT value INTO v_free_cfg FROM public.app_settings WHERE key = 'free_plan_config' LIMIT 1;
  IF v_free_cfg IS NULL THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'config_unavailable_fail_closed',
      'upgrade_required', true,
      'message', 'प्लान कॉन्फ़िगरेशन सत्यापित नहीं हो सका। कृपया पुनः प्रयास करें।'
    );
  END IF;

  v_accessible := COALESCE(v_free_cfg -> 'accessibleFeatures', '[]'::jsonb);
  v_limits := COALESCE(v_free_cfg -> 'featureLimits', '{}'::jsonb);

  v_is_checked := EXISTS (SELECT 1 FROM jsonb_array_elements_text(v_accessible) e WHERE e = p_feature_key);

  IF NOT v_is_checked THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'is_premium', false,
      'reason', 'locked_free_plan_unchecked',
      'upgrade_required', true,
      'message', COALESCE(v_feature.custom_lock_message, 'यह सुविधा मुफ़्त प्लान में शामिल नहीं है। अनलॉक करने हेतु VIP पास लें।')
    );
  END IF;

  v_is_unlimited := COALESCE((v_limits -> p_feature_key ->> 'unlimited')::boolean, false);

  IF NOT v_is_unlimited THEN
    v_daily_limit := COALESCE(
      (v_limits -> p_feature_key ->> 'daily')::integer,
      CASE
        WHEN p_feature_key IN ('pyq_practice', 'mcq_practice') THEN (v_free_cfg ->> 'questionLimitDaily')::integer
        WHEN p_feature_key IN ('mock_tests', 'full_length_tests') THEN (v_free_cfg ->> 'mockTestLimitDaily')::integer
        WHEN p_feature_key = 'bookmarks' THEN (v_free_cfg ->> 'bookmarksMax')::integer
        ELSE v_feature.daily_limit
      END
    );
    v_monthly_limit := COALESCE(
      (v_limits -> p_feature_key ->> 'monthly')::integer,
      CASE
        WHEN p_feature_key IN ('pyq_practice', 'mcq_practice') THEN (v_free_cfg ->> 'questionLimitMonthly')::integer
        WHEN p_feature_key IN ('mock_tests', 'full_length_tests') THEN (v_free_cfg ->> 'mockTestLimitMonthly')::integer
        ELSE v_feature.monthly_limit
      END
    );
  END IF;

  IF p_feature_key = 'bookmarks' AND v_uid IS NOT NULL AND NOT v_is_unlimited AND v_daily_limit IS NOT NULL THEN
    SELECT COUNT(*)::integer INTO v_used_today FROM public.bookmarks WHERE user_id = v_uid;
    IF v_used_today >= v_daily_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'is_premium', false,
        'reason', 'bookmark_limit_exceeded',
        'limit', v_daily_limit,
        'used', v_used_today,
        'remaining', 0,
        'upgrade_required', true,
        'message', 'मुफ़्त बुकमार्क सीमा (' || v_used_today || '/' || v_daily_limit || ') पूर्ण। पुराने बुकमार्क सुरक्षित हैं।'
      );
    END IF;
    RETURN jsonb_build_object(
      'allowed', true,
      'is_premium', false,
      'reason', 'free_tier_available',
      'daily_limit', v_daily_limit,
      'used_today', v_used_today,
      'remaining_today', GREATEST(0, v_daily_limit - v_used_today)
    );
  END IF;

  IF v_uid IS NOT NULL THEN
    IF NOT v_is_unlimited THEN
      SELECT COALESCE(SUM(bonus_count), 0)::integer INTO v_bonus_today
        FROM public.daily_feature_bonus
       WHERE user_id = v_uid AND feature_key = p_feature_key AND usage_date = v_today;

      SELECT COALESCE(SUM(bonus_count), 0)::integer INTO v_bonus_month
        FROM public.daily_feature_bonus
       WHERE user_id = v_uid AND feature_key = p_feature_key AND usage_date >= v_first_of_month;

      IF v_daily_limit IS NOT NULL THEN
        v_daily_limit := v_daily_limit + v_bonus_today;
      END IF;
      IF v_monthly_limit IS NOT NULL THEN
        v_monthly_limit := v_monthly_limit + v_bonus_month;
      END IF;
    END IF;

    SELECT COALESCE(SUM(usage_count), 0)::integer INTO v_used_today
      FROM public.feature_usage
     WHERE user_id = v_uid AND feature_key = p_feature_key AND usage_date = v_today;

    IF NOT v_is_unlimited AND v_daily_limit IS NOT NULL AND v_used_today >= v_daily_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'is_premium', false,
        'reason', 'daily_limit_exceeded',
        'limit', v_daily_limit,
        'used', v_used_today,
        'remaining', 0,
        'bonus_today', v_bonus_today,
        'reset_at', v_next_daily_reset,
        'upgrade_required', true,
        'message', COALESCE(v_feature.custom_lock_message, 'दैनिक सीमा पूर्ण हो चुकी है।')
      );
    END IF;

    SELECT COALESCE(SUM(usage_count), 0)::integer INTO v_used_month
      FROM public.feature_usage
     WHERE user_id = v_uid AND feature_key = p_feature_key AND usage_date >= v_first_of_month;

    IF NOT v_is_unlimited AND v_monthly_limit IS NOT NULL AND v_used_month >= v_monthly_limit THEN
      RETURN jsonb_build_object(
        'allowed', false,
        'is_premium', false,
        'reason', 'monthly_limit_exceeded',
        'limit', v_monthly_limit,
        'used', v_used_month,
        'remaining', 0,
        'reset_at', v_next_monthly_reset,
        'upgrade_required', true,
        'message', COALESCE(v_feature.custom_lock_message, 'मासिक सीमा पूर्ण हो चुकी है।')
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'allowed', true,
    'is_premium', false,
    'is_unlimited', v_is_unlimited,
    'reason', CASE WHEN v_is_unlimited THEN 'free_unlimited' ELSE 'free_tier_available' END,
    'daily_limit', v_daily_limit,
    'monthly_limit', v_monthly_limit,
    'bonus_today', v_bonus_today,
    'used_today', v_used_today,
    'used_month', v_used_month,
    'remaining_today', CASE WHEN v_is_unlimited OR v_daily_limit IS NULL THEN NULL ELSE GREATEST(0, v_daily_limit - v_used_today) END,
    'remaining_month', CASE WHEN v_is_unlimited OR v_monthly_limit IS NULL THEN NULL ELSE GREATEST(0, v_monthly_limit - v_used_month) END,
    'reset_daily_at', v_next_daily_reset,
    'reset_monthly_at', v_next_monthly_reset
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. A-C4: Fix UUID/TEXT comparison in public.crm_get_student_360()
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_get_student_360(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role TEXT := public.get_caller_crm_role();
  v_can_view_pii BOOLEAN := v_role IN ('super_admin', 'admin', 'student_support', 'support_agent', 'finance_manager');
  v_can_view_payments BOOLEAN := v_role IN ('super_admin', 'admin', 'finance_manager', 'student_support', 'support_agent');
  v_profile RECORD;
  v_profile_json JSONB;
  v_login_history JSONB := '[]'::jsonb;
  v_activity_logs JSONB := '[]'::jsonb;
  v_practice JSONB := '[]'::jsonb;
  v_mock_tests JSONB := '[]'::jsonb;
  v_bookmarks JSONB := '[]'::jsonb;
  v_subscriptions JSONB := '[]'::jsonb;
  v_payments JSONB := '[]'::jsonb;
  v_tickets JSONB := '[]'::jsonb;
  v_reports JSONB := '[]'::jsonb;
  v_notifications JSONB := '[]'::jsonb;
  v_notes JSONB := '[]'::jsonb;
  v_overrides JSONB := '[]'::jsonb;
  v_admin_actions JSONB := '[]'::jsonb;
  v_attempts_count BIGINT := 0;
  v_correct_sum BIGINT := 0;
  v_total_q_sum BIGINT := 0;
BEGIN
  IF v_role NOT IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer', 'readonly_analyst'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Student profile inspection requires staff role';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student not found';
  END IF;

  v_profile_json := jsonb_build_object(
    'id', v_profile.id,
    'display_name', COALESCE(v_profile.display_name, 'Aspirant'),
    'email', CASE WHEN v_can_view_pii THEN COALESCE(v_profile.email, '') ELSE public.mask_pii_email(v_profile.email) END,
    'phone', CASE WHEN v_can_view_pii THEN v_profile.phone ELSE public.mask_pii_phone(v_profile.phone) END,
    'pii_masked', NOT v_can_view_pii,
    'photo_url', v_profile.photo_url,
    'target_exam', COALESCE(v_profile.target_exam, 'Competitive Exams'),
    'daily_goal_questions', COALESCE(v_profile.daily_goal_questions, 30),
    'streak_days', COALESCE(v_profile.streak_days, 0),
    'status', COALESCE(v_profile.status, 'active'),
    'role', COALESCE(v_profile.role, 'student'),
    'blocked', COALESCE(v_profile.blocked, false),
    'account_restricted_until', v_profile.account_restricted_until,
    'restriction_reason', v_profile.restriction_reason,
    'suspicious_flag', COALESCE(v_profile.suspicious_flag, false),
    'suspicious_reason', v_profile.suspicious_reason,
    'session_revoked_at', v_profile.session_revoked_at,
    'deletion_requested_at', v_profile.deletion_requested_at,
    'deletion_status', COALESCE(v_profile.deletion_status, 'none'),
    'is_premium', COALESCE(v_profile.is_premium, false),
    'premium_plan', COALESCE(v_profile.premium_plan_id, v_profile.premium_plan, 'free'),
    'premium_until', COALESCE(v_profile.premium_until, v_profile.vip_expiry),
    'created_at', v_profile.created_at,
    'last_active_at', COALESCE(v_profile.last_active_at, v_profile.updated_at, v_profile.created_at),
    'last_login_at', COALESCE(v_profile.last_login_at, v_profile.updated_at, v_profile.created_at)
  );

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(s)), '[]'::jsonb) INTO v_login_history
      FROM (
        SELECT id, session_id, platform, app_version, started_at, ended_at, duration_sec, pages_visited, events_count
        FROM public.user_sessions
        WHERE user_id = p_user_id
        ORDER BY started_at DESC
        LIMIT 30
      ) s;
  EXCEPTION WHEN undefined_table THEN
    v_login_history := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(ua)), '[]'::jsonb) INTO v_activity_logs
      FROM (
        SELECT id, screen, action, details, duration_seconds, started_at, ended_at
        FROM public.user_activity_logs
        WHERE user_id = p_user_id
        ORDER BY started_at DESC
        LIMIT 25
      ) ua;
  EXCEPTION WHEN undefined_table THEN
    v_activity_logs := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(q)), '[]'::jsonb) INTO v_practice
      FROM (
        SELECT id::text, COALESCE(topic_name, topic_id, 'Practice') AS title, COALESCE(subject, 'General') AS subject,
               exam_type, COALESCE(total_q, 0) AS total_q, COALESCE(correct_q, 0) AS correct_q,
               COALESCE(wrong_q, 0) AS wrong_q, COALESCE(score_pct, 0) AS score_pct,
               COALESCE(duration_sec, 0) AS duration_sec, COALESCE(platform, 'web') AS platform, created_at
        FROM public.quiz_attempts
        WHERE user_id = p_user_id
        UNION ALL
        SELECT id::text, COALESCE(topic_id, 'Practice Quiz') AS title, COALESCE(subject_id, 'General') AS subject,
               NULL AS exam_type, COALESCE(total_questions, 0) AS total_q, COALESCE(score, 0) AS correct_q,
               GREATEST(0, COALESCE(total_questions, 0) - COALESCE(score, 0)) AS wrong_q,
               ROUND(CASE WHEN COALESCE(total_questions, 0) > 0 THEN (COALESCE(score, 0)::numeric / total_questions) * 100 ELSE 0 END, 1) AS score_pct,
               COALESCE(time_spent_seconds, 0) AS duration_sec, 'web' AS platform, created_at
        FROM public.attempts
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) q;

    SELECT COUNT(*), COALESCE(SUM(correct_q), 0), COALESCE(SUM(total_q), 0)
      INTO v_attempts_count, v_correct_sum, v_total_q_sum
      FROM (
        SELECT correct_q, total_q FROM public.quiz_attempts WHERE user_id = p_user_id
        UNION ALL
        SELECT score AS correct_q, total_questions AS total_q FROM public.attempts WHERE user_id = p_user_id
      ) agg;
  EXCEPTION WHEN undefined_table THEN
    v_practice := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(m)), '[]'::jsonb) INTO v_mock_tests
      FROM (
        SELECT submission_id, test_id, test_title, score, total_marks, accuracy, time_spent_seconds, submitted_at
        FROM public.live_test_submissions
        WHERE user_id::text = p_user_id::text
        ORDER BY submitted_at DESC
        LIMIT 30
      ) m;
  EXCEPTION WHEN undefined_table THEN
    v_mock_tests := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(b)), '[]'::jsonb) INTO v_bookmarks
      FROM (
        SELECT id::text, question_id, created_at
        FROM public.bookmarks
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) b;
  EXCEPTION WHEN undefined_table THEN
    v_bookmarks := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(sub)), '[]'::jsonb) INTO v_subscriptions
      FROM (
        SELECT id, plan_id, order_id, status, starts_at, expires_at, created_at
        FROM public.user_subscriptions
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) sub;
  EXCEPTION WHEN undefined_table THEN
    v_subscriptions := '[]'::jsonb;
  END;

  IF v_can_view_payments THEN
    BEGIN
      SELECT COALESCE(jsonb_agg(row_to_json(pay)), '[]'::jsonb) INTO v_payments
        FROM (
          SELECT o.order_id, o.plan_id, o.amount, o.currency, o.status, o.cf_payment_id,
                 o.payment_method, o.platform, o.paid_at, o.created_at
          FROM public.orders o
          WHERE o.user_id = p_user_id
          ORDER BY o.created_at DESC
          LIMIT 30
        ) pay;
    EXCEPTION WHEN undefined_table THEN
      v_payments := '[]'::jsonb;
    END;
  END IF;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_tickets
      FROM (
        SELECT id, ticket_number, subject, category, priority, status, assigned_to_email,
               first_response_at, resolved_at, created_at, updated_at
        FROM public.student_support_tickets
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) t;
  EXCEPTION WHEN undefined_table THEN
    v_tickets := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_reports
      FROM (
        SELECT id::text, question_id, question_text,
               COALESCE(NULLIF(student_comment, ''), issue_type, 'Reported issue') AS reason,
               status, source_exam, resolved_at, created_at
        FROM public.question_reports
        WHERE student_uid::text = p_user_id::text
           OR (COALESCE(v_profile.email, '') <> '' AND lower(COALESCE(student_email, '')) = lower(v_profile.email))
        ORDER BY created_at DESC
        LIMIT 30
      ) r;
  EXCEPTION WHEN undefined_table THEN
    v_reports := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(n)), '[]'::jsonb) INTO v_notifications
      FROM (
        SELECT id::text, title, message, type, is_read, read_at, created_at, push_status, push_attempted_at
        FROM public.user_direct_notifications
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) n;
  EXCEPTION WHEN undefined_table THEN
    v_notifications := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(nt)), '[]'::jsonb) INTO v_notes
      FROM (
        SELECT id, category, note, false AS is_pinned, author_email, created_at
        FROM public.student_admin_notes
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) nt;
  EXCEPTION WHEN undefined_table THEN
    v_notes := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(ov)), '[]'::jsonb) INTO v_overrides
      FROM (
        SELECT id, feature_key, override_type, custom_daily_limit, custom_monthly_limit,
               expires_at, reason, granted_by_email, is_active, created_at
        FROM public.student_entitlement_overrides
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) ov;
  EXCEPTION WHEN undefined_table THEN
    v_overrides := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(al)), '[]'::jsonb) INTO v_admin_actions
      FROM (
        SELECT id::text, module, action, actor_email, actor_role, reason, details, created_at
        FROM public.admin_audit_logs
        WHERE target_user_id = p_user_id
        UNION ALL
        SELECT id::text, 'membership' AS module, action, COALESCE(performed_by_email, 'admin') AS actor_email,
               'admin' AS actor_role, notes AS reason,
               jsonb_build_object('plan_id', plan_id, 'duration_days', duration_days) AS details, created_at
        FROM public.subscription_audit_logs
        WHERE target_user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) al;
  EXCEPTION WHEN undefined_table THEN
    v_admin_actions := '[]'::jsonb;
  END;

  RETURN jsonb_build_object(
    'profile', v_profile_json,
    'sessions', v_login_history,
    'activity_logs', v_activity_logs,
    'practice_attempts', v_practice,
    'attempt_summary', jsonb_build_object(
      'total_attempts', v_attempts_count,
      'total_correct', v_correct_sum,
      'total_questions', v_total_q_sum,
      'accuracy_pct', CASE WHEN v_total_q_sum > 0 THEN ROUND((v_correct_sum::numeric / v_total_q_sum) * 100, 1) ELSE 0 END
    ),
    'mock_tests', v_mock_tests,
    'bookmarks', v_bookmarks,
    'subscriptions', v_subscriptions,
    'payments', v_payments,
    'can_view_payments', v_can_view_payments,
    'support_tickets', v_tickets,
    'question_reports', v_reports,
    'notifications', v_notifications,
    'admin_notes', v_notes,
    'entitlement_overrides', v_overrides,
    'admin_actions', v_admin_actions
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.crm_get_student_360(UUID) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 11. U-C1 & B-M4: Scheduled Mega Live Battle Anti-Cheat & Concurrency Fixes
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.join_scheduled_battle(
  p_battle_id UUID,
  p_display_name TEXT,
  p_avatar TEXT DEFAULT '',
  p_guest_id TEXT DEFAULT NULL,
  p_guest_secret TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_identity RECORD;
  v_existing public.scheduled_battle_participants%ROWTYPE;
  v_participant public.scheduled_battle_participants%ROWTYPE;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_now_ms BIGINT := (EXTRACT(epoch FROM v_now) * 1000)::bigint;
  v_start_ts TIMESTAMPTZ;
  v_elapsed_sec INTEGER := 0;
  v_q_count INTEGER := 1;
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_total_sec INTEGER := 14;
  v_q_idx INTEGER := 0;
  v_sec_into_slot INTEGER := 0;
  v_in_reveal BOOLEAN := false;
  v_time_remaining INTEGER := 10;
  v_safe_name TEXT := pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_display_name), ''), 'Player'), 40);
  v_safe_avatar TEXT := pg_catalog.left(COALESCE(p_avatar, ''), 500);
  v_inserted_count INTEGER := 0;
  v_is_vip BOOLEAN := false;
  v_is_late BOOLEAN := false;
  v_phase TEXT := 'live';
  v_answered_indices JSONB := '[]'::jsonb;
  v_last_answer JSONB := NULL;
BEGIN
  -- Lock battle row to serialize max_participants checks cleanly
  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  IF v_battle.status = 'scheduled' AND v_battle.scheduled_at <= v_now THEN
    UPDATE public.scheduled_battles
    SET status = 'live', started_at = COALESCE(started_at, scheduled_at), updated_at = v_now
    WHERE id = p_battle_id
    RETURNING * INTO v_battle;
  END IF;

  IF v_battle.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This battle was cancelled by admin.');
  END IF;

  IF v_battle.access_mode = 'logged_in' AND auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Login required to join this battle.', 'code', 'LOGIN_REQUIRED');
  END IF;

  IF v_battle.access_mode = 'vip' THEN
    IF auth.uid() IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'VIP Pass required to join this battle.', 'code', 'VIP_REQUIRED');
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.user_subscriptions
      WHERE user_id = auth.uid()
        AND status IN ('active', 'trialing')
        AND (expires_at IS NULL OR expires_at > v_now)
    ) INTO v_is_vip;
    IF NOT v_is_vip AND NOT COALESCE(public.is_admin(), false) THEN
      RETURN jsonb_build_object('success', false, 'error', 'VIP Pass required to join this battle.', 'code', 'VIP_REQUIRED');
    END IF;
  END IF;

  SELECT * INTO v_identity FROM public._resolve_battle_participant_id(p_guest_id, p_guest_secret);

  v_q_count := GREATEST(1, COALESCE(pg_catalog.jsonb_array_length(v_battle.questions), v_battle.question_count, 1));
  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_total_sec := v_q_count * v_slot_sec;
  v_start_ts := CASE WHEN v_battle.status = 'live' AND v_battle.started_at IS NOT NULL THEN v_battle.started_at ELSE v_battle.scheduled_at END;

  IF v_battle.status = 'scheduled' AND v_now < v_start_ts THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Battle has not started yet.',
      'code', 'UPCOMING',
      'server_now_ms', v_now_ms,
      'starts_in_sec', GREATEST(1, pg_catalog.ceil(EXTRACT(epoch FROM (v_start_ts - v_now)))::int)
    );
  END IF;

  v_elapsed_sec := GREATEST(0, pg_catalog.floor(EXTRACT(epoch FROM (v_now - v_start_ts)))::int);

  IF v_battle.status = 'completed' OR v_elapsed_sec >= v_total_sec THEN
    IF v_battle.status = 'live' THEN
      UPDATE public.scheduled_battles
      SET status = 'completed', ended_at = COALESCE(ended_at, v_now), updated_at = v_now
      WHERE id = p_battle_id
      RETURNING * INTO v_battle;
    END IF;
    v_phase := 'ended';
    v_q_idx := v_q_count - 1;
    v_time_remaining := 0;
  ELSE
    v_phase := 'live';
    v_q_idx := LEAST(v_q_count - 1, v_elapsed_sec / v_slot_sec);
    v_sec_into_slot := v_elapsed_sec % v_slot_sec;
    v_in_reveal := v_sec_into_slot >= v_q_time;
    v_time_remaining := CASE WHEN v_in_reveal THEN 0 ELSE GREATEST(1, v_q_time - v_sec_into_slot) END;
  END IF;

  SELECT * INTO v_existing
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id;

  IF FOUND THEN
    IF v_identity.is_guest AND v_existing.guest_secret_hash IS DISTINCT FROM v_identity.secret_hash THEN
      RETURN jsonb_build_object('success', false, 'error', 'Guest session mismatch. Please rejoin as a new player.', 'code', 'GUEST_AUTH_FAILED');
    END IF;

    UPDATE public.scheduled_battle_participants
    SET display_name = v_safe_name, avatar = CASE WHEN v_safe_avatar <> '' THEN v_safe_avatar ELSE avatar END, updated_at = v_now
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id
    RETURNING * INTO v_participant;
  ELSE
    IF v_phase = 'ended' THEN
      RETURN jsonb_build_object('success', false, 'error', 'This scheduled battle has already ended.', 'code', 'ENDED', 'server_now_ms', v_now_ms);
    END IF;

    IF NOT v_battle.allow_late_join AND v_elapsed_sec > 15 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Late join is disabled for this battle.', 'code', 'LATE_JOIN_DISABLED');
    END IF;

    IF v_battle.late_join_cutoff_sec IS NOT NULL AND v_elapsed_sec > v_battle.late_join_cutoff_sec THEN
      RETURN jsonb_build_object('success', false, 'error', 'The join window for this battle has closed.', 'code', 'CUTOFF_PASSED');
    END IF;

    IF v_battle.max_participants IS NOT NULL AND v_battle.participant_count >= v_battle.max_participants THEN
      RETURN jsonb_build_object('success', false, 'error', 'This battle room is full.', 'code', 'ROOM_FULL');
    END IF;

    v_is_late := (v_q_idx > 0 OR v_elapsed_sec > v_slot_sec);

    INSERT INTO public.scheduled_battle_participants (
      battle_id, participant_id, auth_user_id, is_guest, guest_secret_hash,
      display_name, avatar, joined_at_question_idx, is_late_join, joined_at, updated_at
    ) VALUES (
      p_battle_id, v_identity.participant_id, v_identity.auth_user_id, v_identity.is_guest, v_identity.secret_hash,
      v_safe_name, v_safe_avatar, v_q_idx, v_is_late, v_now, v_now
    )
    ON CONFLICT (battle_id, participant_id) DO NOTHING;

    GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

    IF v_inserted_count > 0 THEN
      UPDATE public.scheduled_battles
      SET participant_count = participant_count + 1
      WHERE id = p_battle_id
      RETURNING * INTO v_battle;
    END IF;

    SELECT * INTO v_participant
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id;
  END IF;

  SELECT COALESCE(pg_catalog.jsonb_agg(a.question_index ORDER BY a.question_index), '[]'::jsonb)
  INTO v_answered_indices
  FROM public.scheduled_battle_answers a
  WHERE a.battle_id = p_battle_id AND a.participant_id = v_identity.participant_id;

  SELECT jsonb_build_object(
    'questionIndex', a.question_index,
    'selectedOption', a.selected_option,
    'timeTakenMs', a.time_taken_ms,
    'isCorrect', a.is_correct,
    'pointsEarned', a.points_earned
  )
  INTO v_last_answer
  FROM public.scheduled_battle_answers a
  WHERE a.battle_id = p_battle_id
    AND a.participant_id = v_identity.participant_id
    AND a.question_index = v_q_idx;

  RETURN jsonb_build_object(
    'success', true,
    'server_now_ms', v_now_ms,
    'position', jsonb_build_object(
      'phase', v_phase,
      'startsInSec', 0,
      'currentQuestionIndex', v_q_idx,
      'timeRemainingSec', v_time_remaining,
      'isInRevealWindow', v_in_reveal,
      'elapsedSec', v_elapsed_sec,
      'totalDurationSec', v_total_sec
    ),
    'questions', CASE
      WHEN v_phase = 'ended' THEN v_battle.questions
      ELSE public._mask_battle_questions(v_battle.questions)
    END,
    'participant_count', v_battle.participant_count,
    'participant', jsonb_build_object(
      'id', v_participant.participant_id,
      'name', v_participant.display_name,
      'avatar', v_participant.avatar,
      'isGuest', v_participant.is_guest,
      'score', v_participant.score,
      'streak', v_participant.current_streak,
      'bestStreak', v_participant.best_streak,
      'correctCount', v_participant.correct_count,
      'wrongCount', v_participant.wrong_count,
      'answeredCount', v_participant.answered_count,
      'joinedAtQuestionIdx', v_participant.joined_at_question_idx,
      'isLateJoin', v_participant.is_late_join,
      'answeredIndices', v_answered_indices,
      'lastAnswer', v_last_answer
    ),
    'battle', jsonb_build_object(
      'id', v_battle.id,
      'room_code', v_battle.room_code,
      'title', v_battle.title,
      'description', v_battle.description,
      'exam_tag', v_battle.exam_tag,
      'category', v_battle.category,
      'question_source', v_battle.question_source,
      'question_count', v_q_count,
      'time_per_question_sec', v_q_time,
      'reveal_window_sec', v_reveal_sec,
      'scheduled_at', v_battle.scheduled_at,
      'started_at', v_battle.started_at,
      'status', v_battle.status,
      'allow_late_join', v_battle.allow_late_join,
      'access_mode', v_battle.access_mode,
      'late_join_cutoff_sec', v_battle.late_join_cutoff_sec,
      'max_participants', v_battle.max_participants,
      'participant_count', v_battle.participant_count,
      'reward_coins_top1', v_battle.reward_coins_top1,
      'reward_coins_top3', v_battle.reward_coins_top3,
      'reward_coins_participation', v_battle.reward_coins_participation
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_scheduled_battle_answer(
  p_battle_id UUID,
  p_question_index INTEGER,
  p_selected_option INTEGER,
  p_time_taken_ms INTEGER,
  p_guest_id TEXT DEFAULT NULL,
  p_guest_secret TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_identity RECORD;
  v_participant public.scheduled_battle_participants%ROWTYPE;
  v_existing_ans public.scheduled_battle_answers%ROWTYPE;
  v_question JSONB;
  v_opt_count INTEGER := 4;
  v_correct_idx INTEGER := 0;
  v_explanation TEXT := '';
  v_is_correct BOOLEAN := false;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_start_ts TIMESTAMPTZ;
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_max_time_ms INTEGER := 10000;
  v_slot_start_ms BIGINT := 0;
  v_elapsed_ms BIGINT := 0;
  v_clamped_ms INTEGER := 0;
  v_points INTEGER := 0;
  v_speed_bonus INTEGER := 0;
  v_streak_bonus INTEGER := 0;
  v_new_streak INTEGER := 0;
  v_best_streak INTEGER := 0;
  v_row_count INTEGER := 0;
BEGIN
  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  IF v_battle.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This battle was cancelled by admin.');
  END IF;

  SELECT * INTO v_identity FROM public._resolve_battle_participant_id(p_guest_id, p_guest_secret);

  SELECT * INTO v_participant
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Participant not joined');
  END IF;

  IF v_identity.is_guest AND v_participant.guest_secret_hash IS DISTINCT FROM v_identity.secret_hash THEN
    RETURN jsonb_build_object('success', false, 'error', 'Guest session mismatch');
  END IF;

  v_question := v_battle.questions -> p_question_index;
  IF v_question IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  v_opt_count := CASE
    WHEN jsonb_typeof(v_question -> 'options') = 'array' THEN jsonb_array_length(v_question -> 'options')
    ELSE 4
  END;
  IF p_selected_option IS NULL OR p_selected_option < 0 OR p_selected_option >= GREATEST(1, v_opt_count) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid option index');
  END IF;

  v_correct_idx := COALESCE((v_question->>'correctIndex')::int, (v_question->>'correct_index')::int, 0);
  v_explanation := COALESCE(v_question->>'explanation', '');

  SELECT * INTO v_existing_ans
  FROM public.scheduled_battle_answers
  WHERE battle_id = p_battle_id
    AND participant_id = v_identity.participant_id
    AND question_index = p_question_index;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'is_correct', v_existing_ans.is_correct,
      'correct_index', v_correct_idx,
      'explanation', v_explanation,
      'points_earned', v_existing_ans.points_earned,
      'new_score', v_participant.score,
      'new_streak', v_participant.current_streak,
      'correct_count', v_participant.correct_count,
      'wrong_count', v_participant.wrong_count
    );
  END IF;

  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_max_time_ms := GREATEST(5000, v_q_time * 1000);
  v_start_ts := COALESCE(v_battle.started_at, v_battle.scheduled_at);
  v_elapsed_ms := GREATEST(0, (EXTRACT(epoch FROM (v_now - v_start_ts)) * 1000)::bigint);
  v_slot_start_ms := p_question_index::bigint * v_slot_sec::bigint * 1000;

  IF v_elapsed_ms < (v_slot_start_ms - 1500) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Question is not active yet.');
  END IF;

  IF v_elapsed_ms > (v_slot_start_ms + v_max_time_ms + 2500) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Time window expired for this question.',
      'expired', true,
      'correct_index', v_correct_idx,
      'explanation', v_explanation
    );
  END IF;

  v_clamped_ms := GREATEST(300, LEAST(GREATEST(COALESCE(p_time_taken_ms, v_max_time_ms), (v_elapsed_ms - v_slot_start_ms)::int), v_max_time_ms));
  v_is_correct := (p_selected_option = v_correct_idx);

  IF v_is_correct THEN
    v_speed_bonus := pg_catalog.round(((v_max_time_ms - v_clamped_ms)::numeric / v_max_time_ms::numeric) * 50)::int;
    v_streak_bonus := CASE
      WHEN v_participant.current_streak >= 3 THEN 40
      WHEN v_participant.current_streak >= 2 THEN 20
      ELSE 0
    END;
    v_points := 100 + GREATEST(0, v_speed_bonus) + v_streak_bonus;
    v_new_streak := v_participant.current_streak + 1;
  ELSE
    v_points := 0;
    v_new_streak := 0;
  END IF;

  v_best_streak := GREATEST(v_participant.best_streak, v_new_streak);

  INSERT INTO public.scheduled_battle_answers (
    battle_id, participant_id, question_index, selected_option,
    is_correct, time_taken_ms, points_earned, answered_at
  ) VALUES (
    p_battle_id, v_identity.participant_id, p_question_index, p_selected_option,
    v_is_correct, v_clamped_ms, v_points, v_now
  )
  ON CONFLICT (battle_id, participant_id, question_index) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 THEN
    UPDATE public.scheduled_battle_participants
    SET
      score = score + v_points,
      correct_count = correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
      wrong_count = wrong_count + CASE WHEN v_is_correct THEN 0 ELSE 1 END,
      current_streak = v_new_streak,
      best_streak = v_best_streak,
      answered_count = answered_count + 1,
      total_time_ms = total_time_ms + v_clamped_ms,
      updated_at = v_now
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id
    RETURNING * INTO v_participant;
  ELSE
    -- Return the winning persisted row on conflict race
    SELECT * INTO v_existing_ans
    FROM public.scheduled_battle_answers
    WHERE battle_id = p_battle_id
      AND participant_id = v_identity.participant_id
      AND question_index = p_question_index;

    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'is_correct', COALESCE(v_existing_ans.is_correct, false),
      'correct_index', v_correct_idx,
      'explanation', v_explanation,
      'points_earned', COALESCE(v_existing_ans.points_earned, 0),
      'new_score', v_participant.score,
      'new_streak', v_participant.current_streak,
      'best_streak', v_participant.best_streak,
      'correct_count', v_participant.correct_count,
      'wrong_count', v_participant.wrong_count
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'is_correct', v_is_correct,
    'correct_index', v_correct_idx,
    'explanation', v_explanation,
    'points_earned', v_points,
    'new_score', v_participant.score,
    'new_streak', v_participant.current_streak,
    'best_streak', v_participant.best_streak,
    'correct_count', v_participant.correct_count,
    'wrong_count', v_participant.wrong_count
  );
END;
$$;

-- Fix 3.5s anti-cheat leak: unlock ONLY after submit_scheduled_battle_answer's cutoff (+2.5s)
CREATE OR REPLACE FUNCTION public.reveal_scheduled_battle_question(
  p_battle_id UUID,
  p_question_index INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_question JSONB;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_start_ts TIMESTAMPTZ;
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_elapsed_sec INTEGER := 0;
  v_unlock_sec INTEGER := 0;
BEGIN
  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  v_question := v_battle.questions -> p_question_index;
  IF v_question IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_start_ts := COALESCE(v_battle.started_at, v_battle.scheduled_at);
  v_elapsed_sec := GREATEST(0, pg_catalog.floor(EXTRACT(epoch FROM (v_now - v_start_ts)))::int);
  -- Strictly after submit_scheduled_battle_answer's +2500ms grace window
  v_unlock_sec := (p_question_index * v_slot_sec) + v_q_time + 3;

  IF v_battle.status <> 'completed' AND v_elapsed_sec < v_unlock_sec AND NOT COALESCE(public.is_admin(), false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Answer not revealed yet.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'question_index', p_question_index,
    'correct_index', COALESCE((v_question->>'correctIndex')::int, (v_question->>'correct_index')::int, 0),
    'explanation', COALESCE(v_question->>'explanation', '')
  );
END;
$$;

-- Mask u:<uuid> participant IDs for non-admin/anon callers (except caller's own row)
CREATE OR REPLACE FUNCTION public.get_scheduled_battle_leaderboard(
  p_battle_id UUID,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0,
  p_guest_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
  v_offset INTEGER := GREATEST(0, COALESCE(p_offset, 0));
  v_total INTEGER := 0;
  v_me_id TEXT := NULL;
  v_is_admin BOOLEAN := COALESCE(public.is_admin(), false);
  v_top JSONB := '[]'::jsonb;
  v_me JSONB := NULL;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    v_me_id := 'u:' || auth.uid()::text;
  ELSIF p_guest_id IS NOT NULL AND pg_catalog.btrim(p_guest_id) ~ '^[A-Za-z0-9_-]{8,64}$' THEN
    v_me_id := 'g:' || pg_catalog.btrim(p_guest_id);
  END IF;

  SELECT COUNT(*)::int INTO v_total
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id;

  WITH ranked AS (
    SELECT
      participant_id,
      display_name,
      avatar,
      is_guest,
      score,
      correct_count,
      wrong_count,
      current_streak,
      best_streak,
      answered_count,
      total_time_ms,
      is_late_join,
      joined_at_question_idx,
      ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      jsonb_build_object(
        'rank', r.rank,
        'id', CASE
          WHEN v_is_admin OR r.participant_id = v_me_id OR NOT r.participant_id LIKE 'u:%' THEN r.participant_id
          ELSE 'player_' || pg_catalog.left(pg_catalog.md5(r.participant_id || ':' || p_battle_id::text), 8)
        END,
        'name', r.display_name,
        'avatar', r.avatar,
        'isGuest', r.is_guest,
        'score', r.score,
        'correctCount', r.correct_count,
        'wrongCount', r.wrong_count,
        'streak', r.current_streak,
        'bestStreak', r.best_streak,
        'answeredCount', r.answered_count,
        'totalTimeMs', r.total_time_ms,
        'isLateJoin', r.is_late_join,
        'joinedAtQuestionIdx', r.joined_at_question_idx
      )
      ORDER BY r.rank
    ),
    '[]'::jsonb
  )
  INTO v_top
  FROM (SELECT * FROM ranked ORDER BY rank LIMIT v_limit OFFSET v_offset) r;

  IF v_me_id IS NOT NULL THEN
    WITH ranked AS (
      SELECT
        participant_id,
        display_name,
        avatar,
        is_guest,
        score,
        correct_count,
        wrong_count,
        current_streak,
        best_streak,
        answered_count,
        total_time_ms,
        is_late_join,
        joined_at_question_idx,
        ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank
      FROM public.scheduled_battle_participants
      WHERE battle_id = p_battle_id
    )
    SELECT jsonb_build_object(
      'rank', r.rank,
      'id', r.participant_id,
      'name', r.display_name,
      'avatar', r.avatar,
      'isGuest', r.is_guest,
      'score', r.score,
      'correctCount', r.correct_count,
      'wrongCount', r.wrong_count,
      'streak', r.current_streak,
      'bestStreak', r.best_streak,
      'answeredCount', r.answered_count,
      'totalTimeMs', r.total_time_ms,
      'isLateJoin', r.is_late_join,
      'joinedAtQuestionIdx', r.joined_at_question_idx
    )
    INTO v_me
    FROM ranked r
    WHERE r.participant_id = v_me_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'total_participants', v_total,
    'top_players', v_top,
    'my_entry', v_me,
    'server_now_ms', (EXTRACT(epoch FROM pg_catalog.now()) * 1000)::bigint
  );
END;
$$;

-- Record matching 'starter' transaction row when inserting missing coin wallet
CREATE OR REPLACE FUNCTION public.distribute_scheduled_battle_rewards(p_battle_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_rec RECORD;
  v_reward INTEGER;
  v_ref_id TEXT;
  v_credited_count INTEGER := 0;
  v_total_coins INTEGER := 0;
  v_new_balance INTEGER;
  v_wallet_inserted INTEGER := 0;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) AND current_setting('role', true) <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  IF to_regclass('public.user_coin_wallets') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Coin wallet table not installed');
  END IF;

  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  IF v_battle.status <> 'completed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle must be completed before distributing rewards');
  END IF;

  IF v_battle.rewards_distributed_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'already_distributed', true, 'credited_count', 0, 'total_coins', 0);
  END IF;

  IF v_battle.reward_coins_top1 <= 0 AND v_battle.reward_coins_top3 <= 0 AND v_battle.reward_coins_participation <= 0 THEN
    UPDATE public.scheduled_battles SET rewards_distributed_at = pg_catalog.now() WHERE id = p_battle_id;
    RETURN jsonb_build_object('success', true, 'credited_count', 0, 'total_coins', 0);
  END IF;

  FOR v_rec IN
    SELECT
      ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank,
      auth_user_id,
      score,
      answered_count
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id
      AND auth_user_id IS NOT NULL
      AND answered_count > 0
  LOOP
    v_reward := CASE
      WHEN v_rec.rank = 1 THEN GREATEST(v_battle.reward_coins_top1, v_battle.reward_coins_top3, v_battle.reward_coins_participation)
      WHEN v_rec.rank <= 3 THEN GREATEST(v_battle.reward_coins_top3, v_battle.reward_coins_participation)
      ELSE v_battle.reward_coins_participation
    END;

    IF v_reward > 0 THEN
      v_ref_id := 'battle_reward_' || p_battle_id::text || '_' || v_rec.auth_user_id::text;
      IF NOT EXISTS (SELECT 1 FROM public.user_coin_transactions WHERE ref_id = v_ref_id) THEN
        INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
        VALUES (v_rec.auth_user_id, 10, 10, 0, pg_catalog.now())
        ON CONFLICT (user_id) DO NOTHING;

        GET DIAGNOSTICS v_wallet_inserted = ROW_COUNT;
        IF v_wallet_inserted > 0 THEN
          INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
          VALUES (v_rec.auth_user_id, 'starter', 10, 10, 'starter_' || v_rec.auth_user_id::text)
          ON CONFLICT (ref_id) DO NOTHING;
        END IF;

        UPDATE public.user_coin_wallets
        SET
          balance = balance + v_reward,
          lifetime_earned = lifetime_earned + v_reward,
          updated_at = pg_catalog.now()
        WHERE user_id = v_rec.auth_user_id
        RETURNING balance INTO v_new_balance;

        INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
        VALUES (
          v_rec.auth_user_id,
          'battle_reward',
          v_reward,
          v_new_balance,
          v_ref_id,
          jsonb_build_object('battle_id', p_battle_id, 'room_code', v_battle.room_code, 'rank', v_rec.rank, 'score', v_rec.score)
        )
        ON CONFLICT (ref_id) DO NOTHING;

        v_credited_count := v_credited_count + 1;
        v_total_coins := v_total_coins + v_reward;
      END IF;
    END IF;
  END LOOP;

  UPDATE public.scheduled_battles SET rewards_distributed_at = pg_catalog.now() WHERE id = p_battle_id;

  RETURN jsonb_build_object(
    'success', true,
    'credited_count', v_credited_count,
    'total_coins', v_total_coins
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. B-M2: Ensure leaderboard helper functions exist (exact 20261232 signatures)
--     and harden RPC EXECUTE privileges.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public._lb_safe_display_name(text)') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION public._lb_safe_display_name(p_name TEXT)
      RETURNS TEXT
      LANGUAGE sql
      IMMUTABLE
      SET search_path = public, pg_temp
      AS $body$
        SELECT COALESCE(
          NULLIF(BTRIM(regexp_replace(COALESCE(p_name, ''), '@.*$', '')), ''),
          'Aspirant'
        );
      $body$;
    $fn$;
  END IF;

  IF to_regprocedure('public._lb_is_excluded_profile(uuid)') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION public._lb_is_excluded_profile(p_user_id UUID)
      RETURNS BOOLEAN
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public, pg_temp
      AS $body$
        SELECT COALESCE(
          EXISTS (
            SELECT 1
              FROM public.profiles p
             WHERE p.id = p_user_id
               AND (
                 LOWER(COALESCE(p.role, '')) IN (
                   'admin', 'super_admin', 'student_support', 'support_agent',
                   'finance_manager', 'content_manager', 'content_reviewer',
                   'sme_teacher', 'readonly_analyst'
                 )
                 OR LOWER(COALESCE(p.staff_role, '')) IN (
                   'admin', 'super_admin', 'student_support', 'support_agent',
                   'finance_manager', 'content_manager', 'content_reviewer',
                   'sme_teacher', 'readonly_analyst'
                 )
                 OR LOWER(COALESCE(p.email, '')) IN (
                   'jagdishpaliyaljat@gmail.com',
                   'jagdishpaliyaljat2003@gmail.com',
                   'zdpaliyal@gmail.com',
                   'kamleshchoudhary96022@gmail.com',
                   'disha2020prep@gmail.com'
                 )
               )
          ),
          false
        );
      $body$;
    $fn$;
  END IF;

  IF to_regprocedure('public.get_admin_telemetry_summary()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_admin_telemetry_summary() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_admin_telemetry_summary() TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_weekly_leaderboard(date,text,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_weekly_leaderboard(date, text, integer) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard(date, text, integer) TO authenticated, service_role;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 13. Coupon concurrency fix in public.activate_user_subscription()
--     Only increment times_used when usage_limit IS NULL OR times_used < usage_limit
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.activate_user_subscription(
    p_user_id UUID,
    p_order_id TEXT,
    p_plan_id TEXT,
    p_cf_payment_id TEXT DEFAULT NULL,
    p_payment_method TEXT DEFAULT NULL,
    p_paid_amount NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_order          public.orders%ROWTYPE;
    v_plan_row       public.subscription_plans%ROWTYPE;
    v_cfg_plans      JSONB;
    v_cfg_item       JSONB;
    v_days           INTEGER := NULL;
    v_expected       NUMERIC := NULL;
    v_expires_at     TIMESTAMPTZ;
    v_updated        INTEGER := 0;
    v_coupon_updated INTEGER := 0;
    v_existing       public.user_subscriptions%ROWTYPE;
    v_effective_paid NUMERIC;
    v_coupon_row     public.coupons%ROWTYPE;
BEGIN
    SELECT * INTO v_plan_row
      FROM public.subscription_plans
     WHERE id = p_plan_id
     LIMIT 1;

    IF FOUND THEN
        v_days := COALESCE(v_plan_row.duration_days, 30);
        v_expected := COALESCE(v_plan_row.amount, 0);
    ELSE
        SELECT value INTO v_cfg_plans
          FROM public.app_settings
         WHERE key = 'premium_plans_config'
         LIMIT 1;

        IF jsonb_typeof(v_cfg_plans) = 'array' THEN
            SELECT elem INTO v_cfg_item
              FROM jsonb_array_elements(v_cfg_plans) elem
             WHERE elem ->> 'id' = p_plan_id
             LIMIT 1;

            IF v_cfg_item IS NOT NULL THEN
                v_days := COALESCE((v_cfg_item ->> 'durationDays')::integer, 30);
                v_expected := COALESCE((v_cfg_item ->> 'amount')::numeric, 0);
            END IF;
        END IF;
    END IF;

    IF v_days IS NULL OR v_days <= 0 THEN
        CASE p_plan_id
            WHEN 'monthly' THEN v_days := 30; v_expected := COALESCE(v_expected, 10.00);
            WHEN 'quarterly' THEN v_days := 90; v_expected := COALESCE(v_expected, 29.00);
            WHEN 'half_yearly' THEN v_days := 180; v_expected := COALESCE(v_expected, 59.00);
            WHEN 'yearly' THEN v_days := 365; v_expected := COALESCE(v_expected, 149.00);
            WHEN 'lifetime' THEN v_days := 3650; v_expected := COALESCE(v_expected, 249.00);
            WHEN 'trial_weekly', 'weekly' THEN v_days := 7; v_expected := COALESCE(v_expected, 1.00);
            ELSE
                RAISE EXCEPTION 'Invalid plan id: %', p_plan_id;
        END CASE;
    END IF;

    SELECT * INTO v_order
      FROM public.orders
     WHERE order_id = p_order_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found';
    END IF;

    IF v_order.user_id <> p_user_id THEN
        RAISE EXCEPTION 'Order does not belong to this user';
    END IF;

    SELECT * INTO v_existing
      FROM public.user_subscriptions
     WHERE order_id = p_order_id
     LIMIT 1;

    IF v_order.status = 'PAID' AND FOUND THEN
        IF v_existing.status = 'active' AND v_existing.expires_at > now() THEN
            UPDATE public.profiles
               SET is_premium = true,
                   premium_plan = COALESCE(premium_plan, v_existing.plan_id),
                   premium_plan_id = COALESCE(premium_plan_id, v_existing.plan_id),
                   premium_until = GREATEST(COALESCE(premium_until, v_existing.expires_at), v_existing.expires_at),
                   vip_expiry = GREATEST(COALESCE(vip_expiry, v_existing.expires_at), v_existing.expires_at),
                   updated_at = now()
             WHERE id = p_user_id
               AND (is_premium IS DISTINCT FROM true OR premium_until IS NULL OR premium_until < v_existing.expires_at);
        END IF;

        RETURN jsonb_build_object(
            'success', true,
            'already_active', true,
            'user_id', p_user_id,
            'order_id', p_order_id,
            'plan_id', v_existing.plan_id,
            'expires_at', v_existing.expires_at
        );
    END IF;

    IF v_order.status NOT IN ('PENDING', 'PENDING_VERIFICATION', 'ACTIVE') THEN
        RAISE EXCEPTION 'Order is not in an activatable state: %', v_order.status;
    END IF;

    v_effective_paid := COALESCE(v_order.amount, 0) + COALESCE(v_order.discount_amount, 0);
    IF COALESCE(v_expected, 0) > 0 AND v_effective_paid + 1 < v_expected THEN
        RAISE EXCEPTION 'Order total (%) plus discount (%) is below expected price (%)',
            v_order.amount, COALESCE(v_order.discount_amount, 0), v_expected;
    END IF;

    IF p_paid_amount IS NOT NULL AND abs(p_paid_amount - v_order.amount) > 1 THEN
        RAISE EXCEPTION 'Paid amount (%) does not match stored order amount (%)', p_paid_amount, v_order.amount;
    END IF;

    UPDATE public.orders
       SET status = 'PAID',
           cf_order_status = 'PAID',
           cf_payment_id = COALESCE(NULLIF(p_cf_payment_id, ''), cf_payment_id),
           payment_method = COALESCE(NULLIF(p_payment_method, ''), payment_method),
           paid_at = COALESCE(paid_at, now()),
           updated_at = now()
     WHERE order_id = p_order_id
       AND status IN ('PENDING', 'PENDING_VERIFICATION', 'ACTIVE');

    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN
        RAISE EXCEPTION 'Order was already activated by a concurrent request';
    END IF;

    -- Record coupon usage atomically only when usage_limit has headroom
    IF NULLIF(TRIM(COALESCE(v_order.coupon_code, '')), '') IS NOT NULL THEN
        SELECT * INTO v_coupon_row
          FROM public.coupons
         WHERE UPPER(code) = UPPER(TRIM(v_order.coupon_code))
         LIMIT 1
           FOR UPDATE;

        IF FOUND AND NOT EXISTS (SELECT 1 FROM public.coupon_usages WHERE order_id = p_order_id) THEN
            UPDATE public.coupons
               SET times_used = COALESCE(times_used, 0) + 1,
                   updated_at = now()
             WHERE id = v_coupon_row.id
               AND (usage_limit IS NULL OR COALESCE(times_used, 0) < usage_limit);

            GET DIAGNOSTICS v_coupon_updated = ROW_COUNT;
            IF v_coupon_updated > 0 THEN
                INSERT INTO public.coupon_usages (
                    coupon_id, coupon_code, user_id, order_id, discount_applied
                ) VALUES (
                    v_coupon_row.id,
                    v_coupon_row.code,
                    p_user_id,
                    p_order_id,
                    COALESCE(v_order.discount_amount, 0)
                );
            END IF;
        END IF;
    END IF;

    SELECT GREATEST(now(), COALESCE(MAX(expires_at), now())) + make_interval(days => v_days)
      INTO v_expires_at
      FROM public.user_subscriptions
     WHERE user_id = p_user_id
       AND status = 'active'
       AND expires_at > now();

    IF v_expires_at IS NULL THEN
        v_expires_at := now() + make_interval(days => v_days);
    END IF;

    INSERT INTO public.user_subscriptions (
        user_id, plan_id, order_id, status, starts_at, expires_at, created_at, updated_at
    )
    VALUES (
        p_user_id, p_plan_id, p_order_id, 'active', now(), v_expires_at, now(), now()
    )
    ON CONFLICT (order_id) DO UPDATE
    SET status = 'active',
        plan_id = EXCLUDED.plan_id,
        expires_at = EXCLUDED.expires_at,
        updated_at = now();

    UPDATE public.profiles
       SET is_premium = true,
           premium_plan = p_plan_id,
           premium_plan_id = p_plan_id,
           premium_until = v_expires_at,
           vip_expiry = v_expires_at,
           updated_at = now()
     WHERE id = p_user_id;

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_user_id,
        'order_id', p_order_id,
        'plan_id', p_plan_id,
        'expires_at', v_expires_at
    );
END;
$$;

NOTIFY pgrst, 'reload schema';
