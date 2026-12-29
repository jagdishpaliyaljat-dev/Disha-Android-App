-- ============================================================================
-- DISHA PYQ: Disha AI Quota Bonus, Refund RPC & Feedback Persistence
-- Date: 2026-12-29
-- Fixes:
--   1. Server-side bonus daily quota (rewarded video ads) honored by
--      check_feature_access() and consume_feature_quota().
--   2. service_role-only refund_feature_quota() so failed ai-gateway calls
--      never permanently consume a student's free quota.
--   3. public.ai_feedback table for persisting Disha AI thumbs up/down.
-- ============================================================================

-- 1. Daily Bonus Quota table (rewarded ads / grants)
CREATE TABLE IF NOT EXISTS public.daily_feature_bonus (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL,
  usage_date DATE NOT NULL,
  bonus_count INTEGER NOT NULL DEFAULT 0 CHECK (bonus_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, feature_key, usage_date)
);

ALTER TABLE public.daily_feature_bonus ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own daily feature bonus" ON public.daily_feature_bonus;
CREATE POLICY "Users can read own daily feature bonus"
  ON public.daily_feature_bonus FOR SELECT TO authenticated
  USING (public.is_admin() OR auth.uid() = user_id);

-- Restrict direct writes to SECURITY DEFINER RPCs only
REVOKE INSERT, UPDATE, DELETE ON public.daily_feature_bonus FROM anon, authenticated;
GRANT SELECT ON public.daily_feature_bonus TO authenticated;
GRANT ALL ON public.daily_feature_bonus TO service_role;

-- 2. Grant rewarded-ad daily bonus (strictly bounded per grant & per day)
CREATE OR REPLACE FUNCTION public.grant_daily_feature_bonus(
  p_feature_key TEXT,
  p_amount INTEGER,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_today DATE := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_amount INTEGER := LEAST(GREATEST(COALESCE(p_amount, 0), 1), 10);
  v_daily_bonus_cap INTEGER := 50;
  v_current_bonus INTEGER := 0;
  v_new_bonus INTEGER := 0;
  v_existing JSONB;
  v_result JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'authentication_required');
  END IF;

  -- Restrict bonus self-grants to rewarded-ad-backed features only
  IF p_feature_key NOT IN ('ai_tutor') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'feature_not_eligible');
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;

  IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
    SELECT response_payload INTO v_existing
      FROM public.quota_consumption_idempotency
     WHERE user_id = v_uid
       AND feature_key = ('bonus:' || p_feature_key)
       AND idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN v_existing || jsonb_build_object('idempotent_replay', true);
    END IF;
  END IF;

  SELECT COALESCE(bonus_count, 0)
    INTO v_current_bonus
    FROM public.daily_feature_bonus
   WHERE user_id = v_uid AND feature_key = p_feature_key AND usage_date = v_today;

  IF v_current_bonus >= v_daily_bonus_cap THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'daily_bonus_cap_reached',
      'bonus_today', v_current_bonus
    );
  END IF;

  v_new_bonus := LEAST(v_daily_bonus_cap, v_current_bonus + v_amount);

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

  IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
    INSERT INTO public.quota_consumption_idempotency (user_id, feature_key, idempotency_key, amount, response_payload)
    VALUES (v_uid, 'bonus:' || p_feature_key, p_idempotency_key, v_amount, v_result)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) TO authenticated, service_role;

-- 3. Update check_feature_access() so daily/monthly limits include rewarded-ad bonuses
CREATE OR REPLACE FUNCTION public.check_feature_access(
  p_feature_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  -- 1. FAIL-CLOSED for unknown/invalid feature keys!
  SELECT * INTO v_feature FROM public.feature_access WHERE feature_key = p_feature_key;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'unknown_feature_denied',
      'upgrade_required', true,
      'message', 'अज्ञात या अप्रमाणित फ़ीचर एक्सेस अवरुद्ध है।'
    );
  END IF;

  -- 2. Global disable applies even to Premium members!
  IF NOT v_feature.is_enabled OR v_feature.access_level = 'disabled' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'feature_disabled_globally',
      'upgrade_required', false,
      'message', COALESCE(v_feature.maintenance_message, 'यह सुविधा वर्तमान में व्यवस्थापक द्वारा अस्थायी रूप से बंद है।')
    );
  END IF;

  -- 3. Authenticated user entitlement & active subscription check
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

    -- Expired Premium automatically falls back to Free Plan
    IF COALESCE(v_is_vip, false) AND (v_vip_expiry IS NULL OR v_vip_expiry > now()) THEN
      RETURN jsonb_build_object(
        'allowed', true,
        'is_premium', true,
        'reason', 'premium_entitlement'
      );
    END IF;
  END IF;

  -- 4. Evaluate Authoritative Free Plan Configuration (app_settings.free_plan_config)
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

  -- 5. Resolve Effective Free Limits (respecting Unlimited flag cleanly!)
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

  -- Special handling for bookmark count cap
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

  -- 6. Daily & Monthly usage cap check (for authenticated student, including rewarded-ad bonuses)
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

-- 4. Server-only quota refund RPC (called by ai-gateway when LLM fails after charging)
CREATE OR REPLACE FUNCTION public.refund_feature_quota(
  p_user_id UUID,
  p_feature_key TEXT,
  p_amount INTEGER DEFAULT 1,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_amount INTEGER := LEAST(GREATEST(COALESCE(p_amount, 1), 1), 10);
  v_new_count INTEGER := 0;
BEGIN
  IF p_user_id IS NULL OR p_feature_key IS NULL OR trim(p_feature_key) = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_args');
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;

  UPDATE public.feature_usage
     SET usage_count = GREATEST(0, usage_count - v_amount),
         updated_at = now()
   WHERE user_id = p_user_id
     AND feature_key = p_feature_key
     AND usage_date = v_today
  RETURNING usage_count INTO v_new_count;

  IF p_idempotency_key IS NOT NULL AND trim(p_idempotency_key) <> '' THEN
    DELETE FROM public.quota_consumption_idempotency
     WHERE user_id = p_user_id
       AND feature_key = p_feature_key
       AND idempotency_key = p_idempotency_key;
  END IF;

  RETURN jsonb_build_object('ok', true, 'used_today', COALESCE(v_new_count, 0));
END;
$$;

REVOKE ALL ON FUNCTION public.refund_feature_quota(UUID, TEXT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_feature_quota(UUID, TEXT, INTEGER, TEXT) TO service_role;

-- 5. Disha AI answer feedback table (persists thumbs up/down ratings)
CREATE TABLE IF NOT EXISTS public.ai_feedback (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  surface TEXT NOT NULL CHECK (surface IN ('ai_tutor', 'video_notes')),
  target_id TEXT NOT NULL,
  rating TEXT NOT NULL CHECK (rating IN ('up', 'down')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, surface, target_id)
);

ALTER TABLE public.ai_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own AI feedback" ON public.ai_feedback;
CREATE POLICY "Users can manage own AI feedback"
  ON public.ai_feedback FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can read all AI feedback" ON public.ai_feedback;
CREATE POLICY "Admins can read all AI feedback"
  ON public.ai_feedback FOR SELECT TO authenticated
  USING (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_feedback TO authenticated;
GRANT ALL ON public.ai_feedback TO service_role;
