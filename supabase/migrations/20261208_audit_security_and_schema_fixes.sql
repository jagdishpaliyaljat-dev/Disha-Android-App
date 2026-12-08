-- Complete Security & Schema Audit Fixes (2026-12-08)
-- 1. Remove user-writable user_metadata.email fallback from is_admin() and get_caller_crm_role()
-- 2. Restrict live_test_submissions SELECT policy to owner or admin (protects user_email & answers) & ensure schema columns
-- 3. Fix user_activity_logs admin RLS policy to use public.is_admin()
-- 4. Revoke anon EXECUTE on SECURITY DEFINER admin/PII/campaign RPCs & harden mask_pii_* search_path
-- 5. Restrict leaderboard_entries (no public email leak, no client-side score tampering)
-- 6. Guarded scheduled_battles question masking if table exists
-- 7. Harden check_effective_feature_access if present (fail-closed unknown keys & non-null future VIP expiry)
-- 8. Add FOR UPDATE row locking to validate_and_apply_coupon + atomic coupon_usages recording in activate_user_subscription
-- 9. Fix queue_renewal_reminder (v_profile.display_name instead of non-existent full_name)
-- 10. Fix plan_audit_logs CHECK constraints & insert columns in record_admob_reward_claim and admin_save_admob_config

-- 1a. Hardened public.is_admin() without user_metadata.email fallback
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role' IN ('admin', 'super_admin'))
    OR (
      LOWER(COALESCE(NULLIF(auth.jwt() ->> 'email', ''), '')) IN (
        'jagdishpaliyaljat@gmail.com',
        'jagdishpaliyaljat2003@gmail.com',
        'zdpaliyal@gmail.com',
        'kamleshchoudhary96022@gmail.com',
        'disha2020prep@gmail.com'
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND (
          profiles.role IN ('admin', 'super_admin')
          OR (
            profiles.staff_role IN (
              'super_admin',
              'admin',
              'student_support',
              'support_agent',
              'finance_manager',
              'content_manager',
              'content_reviewer',
              'sme_teacher',
              'readonly_analyst'
            )
            AND COALESCE(profiles.staff_status, 'active') = 'active'
          )
        )
    ),
    false
  );
$$;

-- 1b. Hardened public.get_caller_crm_role() without user_metadata.email fallback
CREATE OR REPLACE FUNCTION public.get_caller_crm_role()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_jwt_role TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
  v_jwt_email TEXT := LOWER(COALESCE(NULLIF(auth.jwt() ->> 'email', ''), ''));
  v_staff_role TEXT;
  v_role TEXT;
  v_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 'anon';
  END IF;

  IF v_jwt_role IN ('super_admin', 'admin') THEN
    RETURN v_jwt_role;
  END IF;

  IF v_jwt_email IN (
    'jagdishpaliyaljat@gmail.com',
    'jagdishpaliyaljat2003@gmail.com',
    'zdpaliyal@gmail.com',
    'kamleshchoudhary96022@gmail.com',
    'disha2020prep@gmail.com'
  ) THEN
    RETURN 'super_admin';
  END IF;

  SELECT staff_role, role, COALESCE(staff_status, 'active')
    INTO v_staff_role, v_role, v_status
    FROM public.profiles
   WHERE id = v_uid;

  IF v_status <> 'active' THEN
    RETURN 'student';
  END IF;

  IF v_staff_role IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer',
    'sme_teacher', 'readonly_analyst'
  ) THEN
    RETURN v_staff_role;
  END IF;

  IF v_role IN ('super_admin', 'admin') THEN
    RETURN v_role;
  END IF;

  RETURN 'student';
END;
$$;

-- 2. Restrict live_test_submissions SELECT policies & ensure schema compatibility
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'live_test_submissions') THEN
    ALTER TABLE public.live_test_submissions ADD COLUMN IF NOT EXISTS accuracy NUMERIC NOT NULL DEFAULT 0;
    ALTER TABLE public.live_test_submissions ADD COLUMN IF NOT EXISTS time_spent_seconds INTEGER NOT NULL DEFAULT 0;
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

-- 2b. Safe non-PII Live Test Leaderboard RPC (never exposes user_email or answers)
CREATE OR REPLACE FUNCTION public.get_live_test_leaderboard(p_test_id TEXT DEFAULT NULL)
RETURNS TABLE (
  submission_id TEXT,
  test_id TEXT,
  user_id TEXT,
  user_name TEXT,
  test_title TEXT,
  score NUMERIC,
  total_marks NUMERIC,
  correct_count INTEGER,
  wrong_count INTEGER,
  unattempted_count INTEGER,
  unattempted_e_count INTEGER,
  completely_blank_count INTEGER,
  blank_penalty NUMERIC,
  is_rpsc_disqualified BOOLEAN,
  accuracy NUMERIC,
  time_spent_seconds INTEGER,
  submitted_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    s.submission_id,
    s.test_id,
    s.user_id,
    s.user_name,
    s.test_title,
    s.score,
    s.total_marks,
    s.correct_count,
    s.wrong_count,
    s.unattempted_count,
    s.unattempted_e_count,
    s.completely_blank_count,
    s.blank_penalty,
    s.is_rpsc_disqualified,
    s.accuracy,
    s.time_spent_seconds,
    s.submitted_at
  FROM public.live_test_submissions s
  WHERE p_test_id IS NULL OR s.test_id = p_test_id
  ORDER BY s.score DESC, s.time_spent_seconds ASC
  LIMIT 500;
$$;
GRANT EXECUTE ON FUNCTION public.get_live_test_leaderboard(TEXT) TO anon, authenticated;

-- 3. Fix user_activity_logs admin RLS policy to use public.is_admin()
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'user_activity_logs') THEN
    DROP POLICY IF EXISTS "Admins can read all user activity logs" ON public.user_activity_logs;
    DROP POLICY IF EXISTS "Admins can read all activity logs" ON public.user_activity_logs;
    CREATE POLICY "Admins can read all activity logs"
      ON public.user_activity_logs
      FOR SELECT
      TO authenticated
      USING ((SELECT auth.uid()) = user_id OR public.is_admin());
  END IF;
END $$;

-- 4a. Harden mask_pii_email & mask_pii_phone search_path
CREATE OR REPLACE FUNCTION public.mask_pii_email(p_email text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_parts TEXT[];
  v_local TEXT;
  v_domain TEXT;
BEGIN
  IF p_email IS NULL OR length(trim(p_email)) = 0 THEN
    RETURN '';
  END IF;
  v_parts := string_to_array(trim(p_email), '@');
  IF array_length(v_parts, 1) <> 2 THEN
    RETURN '***';
  END IF;
  v_local := v_parts[1];
  v_domain := v_parts[2];
  IF length(v_local) <= 2 THEN
    RETURN left(v_local, 1) || '***@' || v_domain;
  END IF;
  RETURN left(v_local, 2) || '***@' || v_domain;
END;
$$;

CREATE OR REPLACE FUNCTION public.mask_pii_phone(p_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  IF p_phone IS NULL OR length(trim(p_phone)) = 0 THEN
    RETURN NULL;
  END IF;
  IF length(trim(p_phone)) <= 4 THEN
    RETURN '****';
  END IF;
  RETURN repeat('*', GREATEST(4, length(trim(p_phone)) - 4)) || right(trim(p_phone), 4);
END;
$$;

-- 4b. Revoke unauthenticated anon execution on sensitive SECURITY DEFINER RPCs
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'record_campaign_interaction') THEN
    REVOKE EXECUTE ON FUNCTION public.record_campaign_interaction(UUID, TEXT, NUMERIC) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'crm_get_student_360') THEN
    REVOKE EXECUTE ON FUNCTION public.crm_get_student_360(UUID) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'crm_search_students') THEN
    REVOKE EXECUTE ON FUNCTION public.crm_search_students(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'get_staff_role') THEN
    REVOKE EXECUTE ON FUNCTION public.get_staff_role(UUID) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'is_caller_admin') THEN
    REVOKE EXECUTE ON FUNCTION public.is_caller_admin() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'is_super_admin') THEN
    REVOKE EXECUTE ON FUNCTION public.is_super_admin() FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'can_review_questions') THEN
    REVOKE EXECUTE ON FUNCTION public.can_review_questions() FROM anon;
  END IF;
END $$;

-- 5. Harden leaderboard_entries (prevent email PII leak & client-side score tampering)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'leaderboard_entries') THEN
    DROP POLICY IF EXISTS "leaderboard_entries_read_authenticated" ON public.leaderboard_entries;
    DROP POLICY IF EXISTS "leaderboard_entries_upsert_own" ON public.leaderboard_entries;
    DROP POLICY IF EXISTS "leaderboard_entries_read_owner_or_admin" ON public.leaderboard_entries;
    DROP POLICY IF EXISTS "leaderboard_entries_admin_manage" ON public.leaderboard_entries;

    CREATE POLICY "leaderboard_entries_read_owner_or_admin"
      ON public.leaderboard_entries FOR SELECT
      TO authenticated
      USING (user_id = (SELECT auth.uid())::text OR public.is_admin());

    CREATE POLICY "leaderboard_entries_admin_manage"
      ON public.leaderboard_entries FOR ALL
      TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- 6. Guarded scheduled_battles hardening (only when table exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'scheduled_battles') THEN
    DROP POLICY IF EXISTS "Anyone can view scheduled battles" ON public.scheduled_battles;
    DROP POLICY IF EXISTS "Anyone can view active or completed scheduled battles" ON public.scheduled_battles;
    CREATE POLICY "Anyone can view active or completed scheduled battles"
      ON public.scheduled_battles
      FOR SELECT
      TO anon, authenticated
      USING (
        public.is_admin()
        OR status IN ('live', 'completed')
        OR (status = 'scheduled' AND scheduled_at <= now())
      );

    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.sync_and_get_scheduled_battles()
      RETURNS SETOF public.scheduled_battles
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $inner$
      BEGIN
        UPDATE public.scheduled_battles
        SET
          status = 'live',
          started_at = COALESCE(started_at, scheduled_at),
          updated_at = now()
        WHERE status = 'scheduled'
          AND scheduled_at <= now();

        UPDATE public.scheduled_battles
        SET
          status = 'completed',
          ended_at = COALESCE(ended_at, now()),
          updated_at = now()
        WHERE status = 'live'
          AND now() >= COALESCE(started_at, scheduled_at)
            + ((question_count * (time_per_question_sec + 4)) * INTERVAL '1 second');

        RETURN QUERY
        SELECT
          sb.id,
          sb.room_code,
          sb.title,
          sb.category,
          sb.question_source,
          sb.subject_id,
          sb.chapter_id,
          sb.topic_id,
          sb.question_count,
          sb.time_per_question_sec,
          CASE
            WHEN sb.status = 'scheduled' AND sb.scheduled_at > now() AND NOT public.is_admin()
              THEN '[]'::jsonb
            ELSE sb.questions
          END AS questions,
          sb.scheduled_at,
          sb.status,
          sb.allow_late_join,
          sb.created_by,
          sb.created_by_email,
          sb.started_at,
          sb.ended_at,
          sb.created_at,
          sb.updated_at
        FROM public.scheduled_battles sb
        WHERE sb.status IN ('scheduled', 'live', 'completed')
        ORDER BY
          CASE sb.status
            WHEN 'live' THEN 0
            WHEN 'scheduled' THEN 1
            ELSE 2
          END,
          sb.scheduled_at ASC
        LIMIT 50;
      END;
      $inner$;
    $fn$;
  END IF;
END $$;

-- 7. Harden check_effective_feature_access (only if student_entitlement_overrides table exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_entitlement_overrides') THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public.check_effective_feature_access(
        p_feature_key TEXT,
        p_exam_name TEXT DEFAULT NULL
      )
      RETURNS JSONB
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $inner$
      DECLARE
        v_uid UUID := auth.uid();
        v_global JSONB;
        v_maint_enabled BOOLEAN := false;
        v_feature public.feature_access%ROWTYPE;
        v_override public.student_entitlement_overrides%ROWTYPE;
        v_is_vip BOOLEAN := false;
        v_vip_expiry TIMESTAMPTZ;
      BEGIN
        SELECT value INTO v_global FROM public.app_settings WHERE key = 'app_global_configuration_live' LIMIT 1;
        v_maint_enabled := COALESCE((v_global -> 'maintenance' ->> 'enabled')::boolean, false);

        IF v_maint_enabled THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'maintenance_mode',
            'message', COALESCE(v_global -> 'maintenance' ->> 'message', 'Platform under maintenance.')
          );
        END IF;

        SELECT * INTO v_feature FROM public.feature_access WHERE feature_key = p_feature_key;
        IF NOT FOUND THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'unknown_feature_denied',
            'message', 'यह सुविधा उपलब्ध नहीं है।'
          );
        END IF;

        IF NOT v_feature.is_enabled OR v_feature.access_level = 'disabled' THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'globally_disabled',
            'message', COALESCE(v_feature.maintenance_message, 'यह सुविधा व्यवस्थापक द्वारा बंद की गई है।')
          );
        END IF;

        IF v_feature.scheduled_enable_at IS NOT NULL AND now() < v_feature.scheduled_enable_at THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'not_yet_scheduled',
            'message', COALESCE(v_feature.maintenance_message, 'यह सुविधा शीघ्र ही प्रारंभ होगी।')
          );
        END IF;

        IF v_feature.scheduled_disable_at IS NOT NULL AND now() >= v_feature.scheduled_disable_at THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'schedule_expired',
            'message', COALESCE(v_feature.maintenance_message, 'यह सुविधा निर्धारित समयानुसार बंद है।')
          );
        END IF;

        IF p_exam_name IS NOT NULL AND array_length(v_feature.allowed_exams, 1) > 0 THEN
          IF NOT (p_exam_name = ANY(v_feature.allowed_exams)) THEN
            RETURN jsonb_build_object(
              'allowed', false,
              'reason', 'exam_not_enabled',
              'message', 'यह सुविधा चयनित परीक्षा के लिए उपलब्ध नहीं है।'
            );
          END IF;
        END IF;

        IF v_uid IS NOT NULL THEN
          SELECT * INTO v_override
            FROM public.student_entitlement_overrides
           WHERE user_id = v_uid
             AND feature_key = p_feature_key
             AND is_active = true
             AND (expires_at IS NULL OR expires_at > now())
           ORDER BY created_at DESC
           LIMIT 1;

          IF FOUND THEN
            IF v_override.override_type = 'revoke' THEN
              RETURN jsonb_build_object(
                'allowed', false,
                'reason', 'admin_override_revoked',
                'message', 'यह सुविधा आपके खाते के लिए प्रतिबंधित है।'
              );
            ELSIF v_override.override_type = 'grant' THEN
              RETURN jsonb_build_object(
                'allowed', true,
                'reason', 'admin_override_granted',
                'override_expires_at', v_override.expires_at
              );
            END IF;
          END IF;

          SELECT is_premium, COALESCE(premium_until, vip_expiry)
            INTO v_is_vip, v_vip_expiry
            FROM public.profiles
           WHERE id = v_uid;

          IF COALESCE(v_is_vip, false) AND v_vip_expiry IS NOT NULL AND v_vip_expiry > now() THEN
            RETURN jsonb_build_object('allowed', true, 'reason', 'premium');
          END IF;
        END IF;

        IF v_feature.access_level = 'premium' AND COALESCE(v_feature.daily_limit, 0) = 0 THEN
          RETURN jsonb_build_object(
            'allowed', false,
            'reason', 'locked_premium_only',
            'message', COALESCE(v_feature.custom_lock_message, 'यह सुविधा VIP सदस्यों के लिए आरक्षित है।')
          );
        END IF;

        RETURN jsonb_build_object(
          'allowed', true,
          'reason', CASE WHEN v_feature.access_level = 'free' THEN 'free_unlimited' ELSE 'both_eligible' END,
          'daily_limit', v_feature.daily_limit,
          'monthly_limit', v_feature.monthly_limit
        );
      END;
      $inner$;
    $fn$;
  END IF;
END $$;

-- 8a. Add FOR UPDATE row locking in validate_and_apply_coupon
CREATE OR REPLACE FUNCTION public.validate_and_apply_coupon(
    p_code TEXT,
    p_plan_id TEXT,
    p_amount NUMERIC,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_coupon public.coupons%ROWTYPE;
    v_user_usage_count INTEGER;
    v_discount NUMERIC := 0;
    v_final_amount NUMERIC;
BEGIN
    SELECT * INTO v_coupon
      FROM public.coupons
     WHERE UPPER(code) = UPPER(TRIM(p_code))
     LIMIT 1
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('valid', false, 'error', 'कूपन कोड अमान्य है।');
    END IF;

    IF NOT v_coupon.is_active THEN
        RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन अब सक्रिय नहीं है।');
    END IF;

    IF v_coupon.valid_from > now() THEN
        RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन अभी शुरू नहीं हुआ है।');
    END IF;

    IF v_coupon.valid_until IS NOT NULL AND v_coupon.valid_until < now() THEN
        RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन समाप्त हो चुका है।');
    END IF;

    IF p_amount < v_coupon.min_order_amount THEN
        RETURN jsonb_build_object('valid', false, 'error', 'इस कूपन के लिए न्यूनतम राशि ₹' || v_coupon.min_order_amount || ' होनी चाहिए।');
    END IF;

    IF v_coupon.applicable_plans IS NOT NULL
       AND NOT (v_coupon.applicable_plans @> '["*"]'::jsonb)
       AND NOT (v_coupon.applicable_plans @> to_jsonb(p_plan_id)) THEN
        RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन इस प्लान पर लागू नहीं होता।');
    END IF;

    IF v_coupon.usage_limit IS NOT NULL AND v_coupon.times_used >= v_coupon.usage_limit THEN
        RETURN jsonb_build_object('valid', false, 'error', 'इस कूपन की अधिकतम उपयोग सीमा समाप्त हो चुकी है।');
    END IF;

    IF p_user_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_user_usage_count FROM public.coupon_usages WHERE coupon_id = v_coupon.id AND user_id = p_user_id;
        IF v_user_usage_count >= v_coupon.user_limit THEN
            RETURN jsonb_build_object('valid', false, 'error', 'आप इस कूपन का पहले ही उपयोग कर चुके हैं।');
        END IF;
    END IF;

    IF v_coupon.discount_type = 'PERCENTAGE' THEN
        v_discount := ROUND((p_amount * v_coupon.discount_value / 100.0), 2);
        IF v_coupon.max_discount_amount IS NOT NULL AND v_discount > v_coupon.max_discount_amount THEN
            v_discount := v_coupon.max_discount_amount;
        END IF;
    ELSE
        v_discount := v_coupon.discount_value;
    END IF;

    IF v_discount >= p_amount THEN
        v_discount := p_amount - 1;
    END IF;

    v_final_amount := GREATEST(1.00, p_amount - v_discount);

    RETURN jsonb_build_object(
        'valid', true,
        'coupon_id', v_coupon.id,
        'code', v_coupon.code,
        'discount_type', v_coupon.discount_type,
        'discount_value', v_coupon.discount_value,
        'discount_amount', v_discount,
        'original_amount', p_amount,
        'final_amount', v_final_amount
    );
END;
$$;

-- 8b. Atomic coupon_usages recording inside activate_user_subscription() upon confirmed PAID activation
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
SET search_path = public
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

    -- Record coupon usage atomically only after payment is confirmed PAID
    IF NULLIF(TRIM(COALESCE(v_order.coupon_code, '')), '') IS NOT NULL THEN
        SELECT * INTO v_coupon_row
          FROM public.coupons
         WHERE UPPER(code) = UPPER(TRIM(v_order.coupon_code))
         LIMIT 1
           FOR UPDATE;

        IF FOUND AND NOT EXISTS (SELECT 1 FROM public.coupon_usages WHERE order_id = p_order_id) THEN
            INSERT INTO public.coupon_usages (
                coupon_id, coupon_code, user_id, order_id, discount_applied
            ) VALUES (
                v_coupon_row.id,
                v_coupon_row.code,
                p_user_id,
                p_order_id,
                COALESCE(v_order.discount_amount, 0)
            );
            UPDATE public.coupons
               SET times_used = COALESCE(times_used, 0) + 1,
                   updated_at = now()
             WHERE id = v_coupon_row.id;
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

-- 9. Fix queue_renewal_reminder (profiles uses display_name, not full_name)
CREATE OR REPLACE FUNCTION public.queue_renewal_reminder(
    p_user_id UUID,
    p_plan_id TEXT,
    p_days_remaining INTEGER,
    p_reminder_type TEXT,
    p_coupon_code TEXT DEFAULT 'RENEW20'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_profile public.profiles%ROWTYPE;
    v_reminder_id UUID;
BEGIN
    IF NOT public.is_admin() AND current_user NOT IN ('postgres', 'service_role') THEN
        RAISE EXCEPTION 'Administrator privileges required';
    END IF;

    SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;

    INSERT INTO public.renewal_reminders (
        user_id, plan_id, days_remaining, reminder_type,
        channel, offer_coupon_code, status,
        user_email, user_name
    ) VALUES (
        p_user_id, p_plan_id, p_days_remaining, p_reminder_type,
        'IN_APP', p_coupon_code, 'QUEUED',
        v_profile.email, COALESCE(v_profile.display_name, v_profile.email)
    )
    RETURNING id INTO v_reminder_id;

    RETURN jsonb_build_object('success', true, 'reminder_id', v_reminder_id);
END;
$$;

-- 10. Align plan_audit_logs CHECK constraints & RPC inserts
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'plan_audit_logs') THEN
    ALTER TABLE public.plan_audit_logs DROP CONSTRAINT IF EXISTS plan_audit_logs_action_check;
    ALTER TABLE public.plan_audit_logs ADD CONSTRAINT plan_audit_logs_action_check CHECK (action IN (
      'PLAN_CREATE', 'PLAN_UPDATE', 'PLAN_ARCHIVE', 'PLAN_ACTIVATE',
      'PLAN_DEACTIVATE', 'FEATURE_MATRIX_UPDATE', 'FREE_PLAN_UPDATE',
      'PRICING_CHANGE', 'PLAN_REORDER', 'ADMIN_RECONCILE_SUBSCRIPTIONS',
      'ADMOB_REWARD_CLAIM', 'ADMOB_CONFIG_UPDATE'
    ));
    ALTER TABLE public.plan_audit_logs DROP CONSTRAINT IF EXISTS plan_audit_logs_target_type_check;
    ALTER TABLE public.plan_audit_logs ADD CONSTRAINT plan_audit_logs_target_type_check CHECK (target_type IN (
      'plan', 'feature', 'free_tier', 'pricing', 'system', 'admob_reward', 'admob_config'
    ));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.record_admob_reward_claim(
  p_user_id UUID,
  p_reward_type TEXT,
  p_amount INTEGER DEFAULT 1,
  p_token TEXT DEFAULT NULL,
  p_ad_unit TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_start TIMESTAMPTZ := date_trunc('day', timezone('utc'::text, now()));
  v_daily_count INTEGER;
  v_token TEXT := COALESCE(p_token, encode(gen_random_bytes(16), 'hex'));
  v_claimed_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF auth.uid() <> p_user_id AND NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized reward claim');
  END IF;

  SELECT COUNT(*)
  INTO v_daily_count
  FROM public.admob_reward_logs
  WHERE user_id = p_user_id AND created_at >= v_today_start;

  IF v_daily_count >= 10 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'दैनिक रिवॉर्ड सीमा (10) समाप्त हो चुकी है। कल पुनः प्रयास करें।'
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.admob_reward_logs
    WHERE user_id = p_user_id AND transaction_token = v_token
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'यह रिवॉर्ड पहले ही प्राप्त किया जा चुका है (Duplicate claim prevented).'
    );
  END IF;

  INSERT INTO public.admob_reward_logs (
    user_id, reward_type, reward_amount, ad_unit_id, transaction_token, status
  ) VALUES (
    p_user_id, p_reward_type, p_amount, p_ad_unit, v_token, 'CLAIMED'
  ) RETURNING id INTO v_claimed_id;

  INSERT INTO public.plan_audit_logs (
    action, target_type, target_id, details, performed_by
  ) VALUES (
    'ADMOB_REWARD_CLAIM',
    'admob_reward',
    v_claimed_id::text,
    jsonb_build_object('reward_type', p_reward_type, 'reward_amount', p_amount, 'token', v_token),
    p_user_id
  );

  RETURN jsonb_build_object(
    'success', true,
    'claim_id', v_claimed_id,
    'reward_type', p_reward_type,
    'reward_amount', p_amount,
    'token', v_token,
    'daily_count', v_daily_count + 1
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_admob_config(
  p_config JSONB,
  p_admin_email TEXT DEFAULT 'admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF NOT public.is_admin() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin role required');
  END IF;

  INSERT INTO public.app_settings (key, value, description, updated_by)
  VALUES (
    'admob_config',
    p_config,
    'Authoritative Google AdMob remote configuration',
    p_admin_email
  )
  ON CONFLICT (key) DO UPDATE
  SET
    value = EXCLUDED.value,
    description = EXCLUDED.description,
    updated_by = EXCLUDED.updated_by,
    updated_at = timezone('utc'::text, now());

  INSERT INTO public.plan_audit_logs (
    action, target_type, target_id, details, performed_by, performed_by_email
  ) VALUES (
    'ADMOB_CONFIG_UPDATE',
    'admob_config',
    'global',
    p_config,
    auth.uid(),
    p_admin_email
  );

  RETURN jsonb_build_object('success', true);
END;
$$;
