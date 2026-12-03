-- ============================================================================
-- DISHA PYQ: Security Audit Hardening Migration
-- Date: 2026-12-03
-- Fixes:
--   1. Fail-closed auth checks + SET search_path = public + REVOKE anon on
--      SECURITY DEFINER RPCs (AdMob config/rollback/rewards/telemetry &
--      notification segmentation/events).
--   2. Align is_caller_active_premium() with non-null future expiry check.
--   3. Restrict admob_daily_metrics SELECT policy to admin/analyst roles only.
-- ============================================================================

-- 1. Restrict admob_daily_metrics SELECT to admin/analyst roles (no anon/student read)
DROP POLICY IF EXISTS "Admins and public read daily metrics" ON public.admob_daily_metrics;
DROP POLICY IF EXISTS "Admins and analysts can read daily metrics" ON public.admob_daily_metrics;
CREATE POLICY "Admins and analysts can read daily metrics"
  ON public.admob_daily_metrics
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND (
          role IN ('admin', 'super_admin')
          OR staff_role IN ('admin', 'super_admin', 'monetization_manager', 'analyst', 'readonly_analyst')
        )
    )
  );

-- 2. Align is_caller_active_premium() with non-null future expiry check
CREATE OR REPLACE FUNCTION public.is_caller_active_premium()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT (
      is_premium = true
      AND COALESCE(premium_until, vip_expiry) IS NOT NULL
      AND COALESCE(premium_until, vip_expiry) > now()
    )
    FROM public.profiles
    WHERE id = auth.uid()
  ), false);
$$;

-- 3. Harden record_admob_reward_claim (fail closed on anon, enforce caller = p_user_id or admin)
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

  IF auth.uid() <> p_user_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (role = 'admin' OR staff_role = 'super_admin')
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized reward claim');
    END IF;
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
    user_id,
    reward_type,
    reward_amount,
    ad_unit_id,
    transaction_token,
    status
  ) VALUES (
    p_user_id,
    p_reward_type,
    p_amount,
    p_ad_unit,
    v_token,
    'CLAIMED'
  ) RETURNING id INTO v_claimed_id;

  INSERT INTO public.plan_audit_logs (
    entity_type,
    entity_id,
    action,
    changed_by,
    details
  ) VALUES (
    'admob_reward',
    v_claimed_id::text,
    'CLAIM',
    p_user_id::text,
    jsonb_build_object(
      'reward_type', p_reward_type,
      'reward_amount', p_amount,
      'token', v_token
    )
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

-- 4. Harden admin_save_admob_config (fail closed on anon)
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

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (role = 'admin' OR staff_role = 'super_admin')
  ) THEN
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
    entity_type,
    entity_id,
    action,
    changed_by,
    details
  ) VALUES (
    'admob_config',
    'global',
    'UPDATE',
    p_admin_email,
    p_config
  );

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 5. Harden admin_save_admob_config_versioned (fail closed on anon, no super_admin default)
CREATE OR REPLACE FUNCTION public.admin_save_admob_config_versioned(
  p_config JSONB,
  p_summary TEXT DEFAULT 'Configuration updated',
  p_admin_email TEXT DEFAULT 'admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := 'student';
  v_next_version INTEGER;
  v_version_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT COALESCE(NULLIF(staff_role, ''), role, 'student') INTO v_role
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_role NOT IN ('admin', 'super_admin', 'monetization_manager') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Permission denied: Analyst and Support roles cannot modify AdMob configurations.'
    );
  END IF;

  SELECT COALESCE(MAX(version_number), 0) + 1
  INTO v_next_version
  FROM public.admob_config_versions;

  UPDATE public.admob_config_versions
  SET is_active = false
  WHERE is_active = true;

  INSERT INTO public.admob_config_versions (
    version_number,
    config_snapshot,
    change_summary,
    changed_by,
    admin_role,
    is_active
  ) VALUES (
    v_next_version,
    p_config,
    p_summary,
    p_admin_email,
    v_role,
    true
  ) RETURNING id INTO v_version_id;

  INSERT INTO public.app_settings (key, value, description, updated_by)
  VALUES (
    'admob_config',
    p_config,
    'Authoritative Google AdMob remote configuration (v' || v_next_version || ')',
    p_admin_email
  )
  ON CONFLICT (key) DO UPDATE
  SET
    value = EXCLUDED.value,
    description = EXCLUDED.description,
    updated_by = EXCLUDED.updated_by,
    updated_at = timezone('utc'::text, now());

  INSERT INTO public.admin_audit_logs (
    module,
    action,
    target_type,
    target_id,
    actor_email,
    actor_role,
    details
  ) VALUES (
    'app_config',
    'UPDATE_V' || v_next_version,
    'admob_config_version',
    v_version_id::text,
    p_admin_email,
    v_role,
    jsonb_build_object(
      'version', v_next_version,
      'summary', p_summary
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'version_number', v_next_version,
    'version_id', v_version_id
  );
END;
$$;

-- 6. Harden admin_rollback_admob_version (explicit auth + RBAC check)
CREATE OR REPLACE FUNCTION public.admin_rollback_admob_version(
  p_version_id UUID,
  p_admin_email TEXT DEFAULT 'admin'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := 'student';
  v_target RECORD;
  v_res JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT COALESCE(NULLIF(staff_role, ''), role, 'student') INTO v_role
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_role NOT IN ('admin', 'super_admin', 'monetization_manager') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Permission denied: Admin or Monetization Manager role required for rollback.'
    );
  END IF;

  SELECT * INTO v_target
  FROM public.admob_config_versions
  WHERE id = p_version_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Target version not found');
  END IF;

  SELECT public.admin_save_admob_config_versioned(
    v_target.config_snapshot,
    'Rollback to configuration v' || v_target.version_number,
    p_admin_email
  ) INTO v_res;

  RETURN v_res;
END;
$$;

-- 7. Harden record_admob_telemetry_event (require authenticated caller + search_path)
CREATE OR REPLACE FUNCTION public.record_admob_telemetry_event(
  p_format TEXT,
  p_screen_id TEXT,
  p_event TEXT,
  p_latency_ms INTEGER DEFAULT 400
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.admob_request_telemetry (
    metric_date, ad_format, screen_id,
    requests_count, filled_count, shown_count, failed_no_fill, failed_network, failed_timeout, avg_load_latency_ms
  ) VALUES (
    CURRENT_DATE,
    p_format,
    p_screen_id,
    CASE WHEN p_event = 'request' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'filled' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'shown' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'no_fill' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'network_error' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'timeout' THEN 1 ELSE 0 END,
    p_latency_ms
  )
  ON CONFLICT (metric_date, ad_format, screen_id) DO UPDATE
  SET
    requests_count = public.admob_request_telemetry.requests_count + CASE WHEN p_event = 'request' THEN 1 ELSE 0 END,
    filled_count = public.admob_request_telemetry.filled_count + CASE WHEN p_event = 'filled' THEN 1 ELSE 0 END,
    shown_count = public.admob_request_telemetry.shown_count + CASE WHEN p_event = 'shown' THEN 1 ELSE 0 END,
    failed_no_fill = public.admob_request_telemetry.failed_no_fill + CASE WHEN p_event = 'no_fill' THEN 1 ELSE 0 END,
    failed_network = public.admob_request_telemetry.failed_network + CASE WHEN p_event = 'network_error' THEN 1 ELSE 0 END,
    failed_timeout = public.admob_request_telemetry.failed_timeout + CASE WHEN p_event = 'timeout' THEN 1 ELSE 0 END,
    avg_load_latency_ms = ROUND((public.admob_request_telemetry.avg_load_latency_ms + p_latency_ms) / 2.0);
END;
$$;

-- 8. Harden compute_notification_segment (fail closed on anon)
CREATE OR REPLACE FUNCTION public.compute_notification_segment(
  p_filters JSONB DEFAULT '{"segmentType": "all"}'::jsonb,
  p_limit INTEGER DEFAULT 500
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type TEXT := COALESCE(p_filters->>'segmentType', 'all');
  v_exam TEXT := NULLIF(TRIM(COALESCE(p_filters->>'targetExam', '')), '');
  v_inactive_days INTEGER := COALESCE((p_filters->>'inactiveDays')::INTEGER, 7);
  v_count INTEGER := 0;
  v_user_ids UUID[];
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND (
        role IN ('admin', 'super_admin', 'content_manager', 'monetization_manager', 'support')
        OR staff_role IN ('admin', 'super_admin', 'content_manager', 'monetization_manager', 'support')
      )
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized segment access');
  END IF;

  WITH eligible AS (
    SELECT up.id
    FROM public.profiles up
    WHERE
      (v_exam IS NULL OR v_exam = 'all' OR COALESCE(up.target_exam, '') ILIKE '%' || v_exam || '%')
      AND (
        v_type = 'all'
        OR (v_type = 'new_users' AND up.created_at >= now() - INTERVAL '7 days')
        OR (v_type = 'active_users' AND COALESCE(up.updated_at, up.created_at) >= now() - INTERVAL '3 days')
        OR (v_type = 'inactive_users' AND COALESCE(up.updated_at, up.created_at) < now() - (v_inactive_days || ' days')::INTERVAL)
        OR (v_type = 'free_users' AND COALESCE(up.is_premium, false) = false)
        OR (v_type = 'premium_users' AND up.is_premium = true AND up.premium_until IS NOT NULL AND up.premium_until > now())
        OR (v_type = 'expiring_premium' AND up.is_premium = true AND up.premium_until BETWEEN now() AND now() + INTERVAL '5 days')
        OR (v_type = 'expired_premium' AND up.premium_until IS NOT NULL AND up.premium_until < now())
      )
    LIMIT p_limit
  )
  SELECT COUNT(*), ARRAY_AGG(id)
  INTO v_count, v_user_ids
  FROM eligible;

  RETURN jsonb_build_object(
    'success', true,
    'segmentType', v_type,
    'estimatedCount', COALESCE(v_count, 0),
    'userIds', COALESCE(v_user_ids, '{}'::UUID[])
  );
END;
$$;

-- 9. Harden record_notification_event (fail closed on anon, enforce caller = p_user_id or admin)
CREATE OR REPLACE FUNCTION public.record_notification_event(
  p_campaign_id UUID,
  p_user_id UUID,
  p_event_type TEXT,
  p_channel TEXT DEFAULT 'in_app',
  p_variant TEXT DEFAULT 'A'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF auth.uid() <> p_user_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (role = 'admin' OR staff_role = 'super_admin')
    ) THEN
      RETURN false;
    END IF;
  END IF;

  INSERT INTO public.notification_events (campaign_id, user_id, channel, variant_key, event_type)
  VALUES (p_campaign_id, p_user_id, p_channel, p_variant, p_event_type)
  ON CONFLICT (campaign_id, user_id, event_type) DO NOTHING;

  IF FOUND THEN
    IF p_event_type IN ('READ', 'OPENED') THEN
      UPDATE public.notification_campaigns
      SET read_count = read_count + 1
      WHERE id = p_campaign_id;
    ELSIF p_event_type = 'CLICKED' THEN
      UPDATE public.notification_campaigns
      SET click_count = click_count + 1
      WHERE id = p_campaign_id;
    END IF;
  END IF;

  RETURN true;
END;
$$;

-- 10. Revoke PUBLIC / anon execute on sensitive RPCs
REVOKE ALL ON FUNCTION public.record_admob_reward_claim(UUID, TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_admob_reward_claim(UUID, TEXT, INTEGER, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_save_admob_config(JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_admob_config(JSONB, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_save_admob_config_versioned(JSONB, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_admob_config_versioned(JSONB, TEXT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.admin_rollback_admob_version(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_rollback_admob_version(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_admob_telemetry_event(TEXT, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_admob_telemetry_event(TEXT, TEXT, TEXT, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.compute_notification_segment(JSONB, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_notification_segment(JSONB, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.record_notification_event(UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_notification_event(UUID, UUID, TEXT, TEXT, TEXT) TO authenticated, service_role;
