-- ============================================================================
-- Migration: 20261229_optimize_velocity_and_fcm_rpc.sql
-- Purpose:
--   1. Optimize `public.get_admin_live_velocity_metrics` to eliminate statement
--      timeouts on /admin:
--      - Compute `v_admin_ids UUID[]` once instead of repeating 3 CTEs.
--      - Replace `NOT IN (SELECT id FROM admin_ids)` with `NOT (col = ANY(v_admin_ids))`.
--      - Replace correlated `EXISTS` subqueries on `quiz_attempts` inside
--        `today_att_classified` with a single pre-aggregated `today_qa_modes` LEFT JOIN.
--      - Skip empty/non-object `answers` before calling `jsonb_each`.
--   2. Add `public.register_fcm_token` and `public.unregister_fcm_token`
--      SECURITY DEFINER RPCs so switching accounts on a shared Android device
--      cleanly rebinds the physical FCM token to `auth.uid()` without 403 RLS errors.
-- ============================================================================

-- 1. Optimized Admin Live Velocity Metrics RPC
CREATE OR REPLACE FUNCTION public.get_admin_live_velocity_metrics(
  p_tz TEXT DEFAULT 'Asia/Kolkata',
  p_days INT DEFAULT 7
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz TEXT := 'Asia/Kolkata';
  v_days INT := LEAST(GREATEST(COALESCE(p_days, 7), 2), 30);
  v_today_local TIMESTAMP;
  v_today_start TIMESTAMPTZ;
  v_yesterday_start TIMESTAMPTZ;
  v_tomorrow_start TIMESTAMPTZ;
  v_history_start TIMESTAMPTZ;
  v_admin_ids UUID[] := ARRAY[]::uuid[];
  v_today_registered BIGINT := 0;
  v_yesterday_registered BIGINT := 0;
  v_total_registered BIGINT := 0;
  v_today_reg_android BIGINT := 0;
  v_today_reg_web BIGINT := 0;
  v_today_reg_unknown BIGINT := 0;
  v_yest_reg_android BIGINT := 0;
  v_yest_reg_web BIGINT := 0;
  v_yest_reg_unknown BIGINT := 0;
  v_total_reg_android BIGINT := 0;
  v_total_reg_web BIGINT := 0;
  v_total_reg_unknown BIGINT := 0;
  v_today_active BIGINT := 0;
  v_yesterday_active BIGINT := 0;
  v_today_questions BIGINT := 0;
  v_yesterday_questions BIGINT := 0;
  v_today_practice BIGINT := 0;
  v_today_test BIGINT := 0;
  v_today_pyq BIGINT := 0;
  v_dau_history JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

  IF p_tz IS NOT NULL AND EXISTS (
    SELECT 1 FROM pg_timezone_names WHERE name = p_tz
  ) THEN
    v_tz := p_tz;
  END IF;

  v_today_local := date_trunc('day', now() AT TIME ZONE v_tz);
  v_today_start := v_today_local AT TIME ZONE v_tz;
  v_yesterday_start := (v_today_local - interval '1 day') AT TIME ZONE v_tz;
  v_tomorrow_start := (v_today_local + interval '1 day') AT TIME ZONE v_tz;
  v_history_start := (v_today_local - ((v_days - 1) || ' days')::interval) AT TIME ZONE v_tz;

  -- Compute excluded admin/staff UUIDs once
  SELECT COALESCE(array_agg(p.id), ARRAY[]::uuid[])
  INTO v_admin_ids
  FROM public.profiles p
  WHERE LOWER(COALESCE(p.role, '')) IN (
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
    OR p.id IN (
      '9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,
      '62971883-2873-4134-852d-8fe17b22c0a7'::uuid
    );

  -- A. Student registrations (excluding admins/staff, deduplicated by email/id)
  WITH dedup_student_profiles AS (
    SELECT DISTINCT ON (COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
      p.created_at,
      CASE
        WHEN LOWER(COALESCE(p.signup_platform, '')) = 'android' THEN 'android'
        WHEN LOWER(COALESCE(p.signup_platform, '')) = 'web' THEN 'web'
        ELSE 'unknown'
      END AS platform
    FROM public.profiles p
    WHERE NOT (p.id = ANY(v_admin_ids))
    ORDER BY COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text), p.created_at ASC
  )
  SELECT
    COUNT(*) FILTER (WHERE created_at >= v_today_start AND created_at < v_tomorrow_start),
    COUNT(*) FILTER (WHERE created_at >= v_yesterday_start AND created_at < v_today_start),
    COUNT(*),
    COUNT(*) FILTER (WHERE created_at >= v_today_start AND created_at < v_tomorrow_start AND platform = 'android'),
    COUNT(*) FILTER (WHERE created_at >= v_today_start AND created_at < v_tomorrow_start AND platform = 'web'),
    COUNT(*) FILTER (WHERE created_at >= v_today_start AND created_at < v_tomorrow_start AND platform = 'unknown'),
    COUNT(*) FILTER (WHERE created_at >= v_yesterday_start AND created_at < v_today_start AND platform = 'android'),
    COUNT(*) FILTER (WHERE created_at >= v_yesterday_start AND created_at < v_today_start AND platform = 'web'),
    COUNT(*) FILTER (WHERE created_at >= v_yesterday_start AND created_at < v_today_start AND platform = 'unknown'),
    COUNT(*) FILTER (WHERE platform = 'android'),
    COUNT(*) FILTER (WHERE platform = 'web'),
    COUNT(*) FILTER (WHERE platform = 'unknown')
  INTO
    v_today_registered,
    v_yesterday_registered,
    v_total_registered,
    v_today_reg_android,
    v_today_reg_web,
    v_today_reg_unknown,
    v_yest_reg_android,
    v_yest_reg_web,
    v_yest_reg_unknown,
    v_total_reg_android,
    v_total_reg_web,
    v_total_reg_unknown
  FROM dedup_student_profiles;

  -- B. N-day DAU + Questions history across all non-admin student sources
  WITH days AS (
    SELECT gs::date AS day_date
    FROM generate_series(
      (v_today_local - ((v_days - 1) || ' days')::interval)::date,
      v_today_local::date,
      interval '1 day'
    ) AS gs
  ),
  activity_union AS (
    SELECT (l.started_at AT TIME ZONE v_tz)::date AS day_date, l.user_id
    FROM public.user_activity_logs l
    WHERE l.started_at >= v_history_start AND l.started_at < v_tomorrow_start
      AND l.user_id IS NOT NULL AND NOT (l.user_id = ANY(v_admin_ids))
    UNION
    SELECT (a.created_at AT TIME ZONE v_tz)::date AS day_date, a.user_id
    FROM public.attempts a
    WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
    UNION
    SELECT (q.created_at AT TIME ZONE v_tz)::date AS day_date, q.user_id
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_history_start AND q.created_at < v_tomorrow_start
      AND q.user_id IS NOT NULL AND NOT (q.user_id = ANY(v_admin_ids))
    UNION
    SELECT (s.submitted_at AT TIME ZONE v_tz)::date AS day_date, s.user_id::uuid AS user_id
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_history_start AND s.submitted_at < v_tomorrow_start
      AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND NOT (s.user_id::uuid = ANY(v_admin_ids))
    UNION
    SELECT (us.started_at AT TIME ZONE v_tz)::date AS day_date, us.user_id
    FROM public.user_sessions us
    WHERE us.started_at >= v_history_start AND us.started_at < v_tomorrow_start
      AND us.user_id IS NOT NULL AND NOT (us.user_id = ANY(v_admin_ids))
    UNION
    SELECT (p.last_active_at AT TIME ZONE v_tz)::date AS day_date, p.id AS user_id
    FROM public.profiles p
    WHERE p.last_active_at >= v_history_start AND p.last_active_at < v_tomorrow_start
      AND NOT (p.id = ANY(v_admin_ids))
  ),
  dau_by_day AS (
    SELECT
      d.day_date,
      COUNT(DISTINCT au.user_id) AS active_students
    FROM days d
    LEFT JOIN activity_union au ON au.day_date = d.day_date
    GROUP BY d.day_date
  ),
  att_per_user_day AS (
    SELECT
      (a.created_at AT TIME ZONE v_tz)::date AS day_date,
      a.user_id,
      COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_history_start
      AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL
      AND NOT (a.user_id = ANY(v_admin_ids))
      AND jsonb_typeof(a.answers) = 'object'
      AND a.answers <> '{}'::jsonb
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4'))
      )
    GROUP BY (a.created_at AT TIME ZONE v_tz)::date, a.user_id
  ),
  qa_per_user_day AS (
    SELECT
      (q.created_at AT TIME ZONE v_tz)::date AS day_date,
      q.user_id,
      COALESCE(SUM(GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0))), 0) AS q_cnt
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_history_start
      AND q.created_at < v_tomorrow_start
      AND q.user_id IS NOT NULL
      AND NOT (q.user_id = ANY(v_admin_ids))
    GROUP BY (q.created_at AT TIME ZONE v_tz)::date, q.user_id
  ),
  lts_per_user_day AS (
    SELECT
      (s.submitted_at AT TIME ZONE v_tz)::date AS day_date,
      s.user_id::uuid AS user_id,
      COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0) AS q_cnt
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_history_start
      AND s.submitted_at < v_tomorrow_start
      AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND NOT (s.user_id::uuid = ANY(v_admin_ids))
    GROUP BY (s.submitted_at AT TIME ZONE v_tz)::date, s.user_id::uuid
  ),
  combined_user_day AS (
    SELECT
      COALESCE(att.day_date, qa.day_date, lts.day_date) AS day_date,
      COALESCE(att.user_id, qa.user_id, lts.user_id) AS user_id,
      GREATEST(
        COALESCE(att.q_cnt, 0),
        COALESCE(qa.q_cnt, 0),
        COALESCE(lts.q_cnt, 0)
      ) AS q_cnt
    FROM att_per_user_day att
    FULL OUTER JOIN qa_per_user_day qa
      ON qa.day_date = att.day_date AND qa.user_id = att.user_id
    FULL OUTER JOIN lts_per_user_day lts
      ON lts.day_date = COALESCE(att.day_date, qa.day_date)
     AND lts.user_id = COALESCE(att.user_id, qa.user_id)
  ),
  q_by_day AS (
    SELECT
      d.day_date,
      COALESCE(SUM(cud.q_cnt), 0) AS questions_attempted
    FROM days d
    LEFT JOIN combined_user_day cud ON cud.day_date = d.day_date
    GROUP BY d.day_date
  )
  SELECT
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'date', to_char(dbd.day_date, 'YYYY-MM-DD'),
          'activeStudents', dbd.active_students,
          'questionsAttempted', qbd.questions_attempted
        )
        ORDER BY dbd.day_date
      ),
      '[]'::jsonb
    ),
    COALESCE(MAX(dbd.active_students) FILTER (WHERE dbd.day_date = v_today_local::date), 0),
    COALESCE(MAX(dbd.active_students) FILTER (WHERE dbd.day_date = (v_today_local - interval '1 day')::date), 0),
    COALESCE(MAX(qbd.questions_attempted) FILTER (WHERE qbd.day_date = v_today_local::date), 0),
    COALESCE(MAX(qbd.questions_attempted) FILTER (WHERE qbd.day_date = (v_today_local - interval '1 day')::date), 0)
  INTO v_dau_history, v_today_active, v_yesterday_active, v_today_questions, v_yesterday_questions
  FROM dau_by_day dbd
  JOIN q_by_day qbd ON qbd.day_date = dbd.day_date;

  -- C. Today's breakdown across Practice / Test / PYQ (using pre-aggregated join)
  WITH today_qa_modes AS (
    SELECT
      qa.user_id,
      qa.topic_id,
      MAX(
        CASE
          WHEN LOWER(COALESCE(qa.exam_type, '')) = 'pyq'
            OR LOWER(COALESCE(qa.topic_name, '')) LIKE '%pyq%'
            THEN 3
          WHEN LOWER(COALESCE(qa.exam_type, '')) IN ('test', 'live', 'full_exam')
            OR LOWER(COALESCE(qa.topic_name, '')) ~ '\mtest\M'
            THEN 2
          ELSE 1
        END
      ) AS mode_rank
    FROM public.quiz_attempts qa
    WHERE qa.created_at >= v_today_start
      AND qa.created_at < v_tomorrow_start
      AND qa.user_id IS NOT NULL
      AND qa.topic_id IS NOT NULL
      AND NOT (qa.user_id = ANY(v_admin_ids))
    GROUP BY qa.user_id, qa.topic_id
  ),
  today_att_classified AS (
    SELECT
      a.user_id,
      kv.key AS q_id,
      MAX(
        CASE
          WHEN a.answers->'_student_meta'->>'mode' = 'pyq'
            OR kv.key LIKE 'pyq-%'
            OR kv.key LIKE 'pyq_%'
            THEN 3
          WHEN a.answers->'_student_meta'->>'mode' = 'test'
            THEN 2
          WHEN a.answers->'_student_meta'->>'mode' = 'practice'
            THEN 1
          ELSE COALESCE(qm.mode_rank, 1)
        END
      ) AS mode_rank
    FROM public.attempts a
    LEFT JOIN today_qa_modes qm
      ON qm.user_id = a.user_id
     AND a.topic_id IS NOT NULL
     AND qm.topic_id = a.topic_id
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_today_start
      AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL
      AND NOT (a.user_id = ANY(v_admin_ids))
      AND jsonb_typeof(a.answers) = 'object'
      AND a.answers <> '{}'::jsonb
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4'))
      )
    GROUP BY a.user_id, kv.key
  )
  SELECT
    COUNT(*) FILTER (WHERE mode_rank = 1),
    COUNT(*) FILTER (WHERE mode_rank = 2),
    COUNT(*) FILTER (WHERE mode_rank = 3)
  INTO v_today_practice, v_today_test, v_today_pyq
  FROM today_att_classified;

  IF (v_today_practice + v_today_test + v_today_pyq) < v_today_questions THEN
    v_today_practice := v_today_practice + (v_today_questions - (v_today_practice + v_today_test + v_today_pyq));
  END IF;

  RETURN jsonb_build_object(
    'todayRegistered', v_today_registered,
    'yesterdayRegistered', v_yesterday_registered,
    'totalRegistered', v_total_registered,
    'registrationBreakdown', jsonb_build_object(
      'today', jsonb_build_object(
        'android', v_today_reg_android,
        'web', v_today_reg_web,
        'unknown', v_today_reg_unknown
      ),
      'yesterday', jsonb_build_object(
        'android', v_yest_reg_android,
        'web', v_yest_reg_web,
        'unknown', v_yest_reg_unknown
      ),
      'total', jsonb_build_object(
        'android', v_total_reg_android,
        'web', v_total_reg_web,
        'unknown', v_total_reg_unknown
      )
    ),
    'todayActive', v_today_active,
    'yesterdayActive', v_yesterday_active,
    'todayQuestionsAttempted', v_today_questions,
    'yesterdayQuestionsAttempted', v_yesterday_questions,
    'todayQuestionBreakdown', jsonb_build_object(
      'practice', v_today_practice,
      'test', v_today_test,
      'pyq', v_today_pyq
    ),
    'dauHistory', v_dau_history
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) TO authenticated, service_role;

-- 2. Safe FCM token registration/rebinding RPC (prevents 403 RLS on shared-device account switches)
CREATE OR REPLACE FUNCTION public.register_fcm_token(
  p_token TEXT,
  p_platform TEXT DEFAULT 'android'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_token TEXT := TRIM(COALESCE(p_token, ''));
  v_platform TEXT := LOWER(TRIM(COALESCE(p_platform, 'android')));
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;
  IF LENGTH(v_token) < 20 OR LENGTH(v_token) > 4096 THEN
    RETURN FALSE;
  END IF;
  IF v_platform NOT IN ('android', 'ios', 'web') THEN
    v_platform := 'android';
  END IF;

  INSERT INTO public.fcm_tokens (token, user_id, platform, is_active, updated_at)
  VALUES (v_token, v_uid, v_platform, TRUE, now())
  ON CONFLICT (token) DO UPDATE
  SET user_id = EXCLUDED.user_id,
      platform = EXCLUDED.platform,
      is_active = TRUE,
      updated_at = now();

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.register_fcm_token(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_fcm_token(TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.unregister_fcm_token(
  p_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_token TEXT := TRIM(COALESCE(p_token, ''));
BEGIN
  IF v_uid IS NULL OR LENGTH(v_token) < 20 THEN
    RETURN FALSE;
  END IF;

  UPDATE public.fcm_tokens
  SET user_id = NULL,
      updated_at = now()
  WHERE token = v_token
    AND user_id = v_uid;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.unregister_fcm_token(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unregister_fcm_token(TEXT) TO authenticated, service_role;
