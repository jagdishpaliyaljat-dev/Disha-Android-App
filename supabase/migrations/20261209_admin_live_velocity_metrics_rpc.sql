-- ============================================================================
-- Migration: 20261209_admin_live_velocity_metrics_rpc.sql
-- Purpose:
--   Accurate, admin-excluded Overview pulse & velocity metrics RPC:
--   1. New Registrations (today, yesterday, total students) excluding admins/staff
--   2. Real DAU & 7-day DAU history across all student activity sources
--   3. Today & Yesterday Questions Attended across Practice, Tests, PYQ, Live Tests
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_attempts_created_at_user
  ON public.attempts (created_at DESC, user_id);

CREATE INDEX IF NOT EXISTS idx_live_test_submissions_submitted_at_user
  ON public.live_test_submissions (submitted_at DESC, user_id);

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
  v_today_registered BIGINT := 0;
  v_yesterday_registered BIGINT := 0;
  v_total_registered BIGINT := 0;
  v_today_active BIGINT := 0;
  v_yesterday_active BIGINT := 0;
  v_today_questions BIGINT := 0;
  v_yesterday_questions BIGINT := 0;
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

  -- 1. Student registrations (excluding admin/staff accounts, deduplicated by email/id)
  WITH admin_ids AS (
    SELECT p.id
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
      )
  ),
  student_profiles AS (
    SELECT
      p.id,
      COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text) AS user_key,
      p.created_at
    FROM public.profiles p
    WHERE p.id NOT IN (SELECT id FROM admin_ids)
  )
  SELECT
    COUNT(DISTINCT user_key) FILTER (WHERE created_at >= v_today_start AND created_at < v_tomorrow_start),
    COUNT(DISTINCT user_key) FILTER (WHERE created_at >= v_yesterday_start AND created_at < v_today_start),
    COUNT(DISTINCT user_key)
  INTO v_today_registered, v_yesterday_registered, v_total_registered
  FROM student_profiles;

  -- 2. True DAU & N-day history across all student activity sources (excluding admins/staff)
  WITH admin_ids AS (
    SELECT p.id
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
      )
  ),
  days AS (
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
    WHERE l.started_at >= v_history_start AND l.started_at < v_tomorrow_start AND l.user_id IS NOT NULL
    UNION
    SELECT (a.created_at AT TIME ZONE v_tz)::date AS day_date, a.user_id
    FROM public.attempts a
    WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start AND a.user_id IS NOT NULL
    UNION
    SELECT (q.created_at AT TIME ZONE v_tz)::date AS day_date, q.user_id
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_history_start AND q.created_at < v_tomorrow_start AND q.user_id IS NOT NULL
    UNION
    SELECT (s.submitted_at AT TIME ZONE v_tz)::date AS day_date, s.user_id::uuid AS user_id
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_history_start AND s.submitted_at < v_tomorrow_start
      AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    UNION
    SELECT (us.started_at AT TIME ZONE v_tz)::date AS day_date, us.user_id
    FROM public.user_sessions us
    WHERE us.started_at >= v_history_start AND us.started_at < v_tomorrow_start AND us.user_id IS NOT NULL
    UNION
    SELECT (p.last_active_at AT TIME ZONE v_tz)::date AS day_date, p.id AS user_id
    FROM public.profiles p
    WHERE p.last_active_at >= v_history_start AND p.last_active_at < v_tomorrow_start
  ),
  dau_by_day AS (
    SELECT
      d.day_date,
      COUNT(DISTINCT au.user_id) FILTER (WHERE au.user_id NOT IN (SELECT id FROM admin_ids)) AS active_students
    FROM days d
    LEFT JOIN activity_union au ON au.day_date = d.day_date
    GROUP BY d.day_date
    ORDER BY d.day_date
  )
  SELECT
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'date', to_char(day_date, 'YYYY-MM-DD'),
          'activeStudents', active_students
        )
        ORDER BY day_date
      ),
      '[]'::jsonb
    ),
    COALESCE(MAX(active_students) FILTER (WHERE day_date = v_today_local::date), 0),
    COALESCE(MAX(active_students) FILTER (WHERE day_date = (v_today_local - interval '1 day')::date), 0)
  INTO v_dau_history, v_today_active, v_yesterday_active
  FROM dau_by_day;

  -- 3. Questions attended today & yesterday across Practice, Tests, PYQ & Live Tests
  --    Deduplicated per student per day (immune to multi-pipeline sync retries & bogus empty rows)
  WITH admin_ids AS (
    SELECT p.id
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
      )
  ),
  att_per_user_day AS (
    SELECT
      (a.created_at >= v_today_start) AS is_today,
      a.user_id,
      COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(COALESCE(a.answers, '{}'::jsonb)) AS kv(key, value)
    WHERE a.created_at >= v_yesterday_start
      AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL
      AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4'))
      )
    GROUP BY (a.created_at >= v_today_start), a.user_id
  ),
  qa_per_user_day AS (
    SELECT
      (q.created_at >= v_today_start) AS is_today,
      q.user_id,
      COALESCE(SUM(GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0))), 0) AS q_cnt
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_yesterday_start
      AND q.created_at < v_tomorrow_start
      AND q.user_id IS NOT NULL
      AND q.user_id NOT IN (SELECT id FROM admin_ids)
    GROUP BY (q.created_at >= v_today_start), q.user_id
  ),
  lts_per_user_day AS (
    SELECT
      (s.submitted_at >= v_today_start) AS is_today,
      s.user_id::uuid AS user_id,
      COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0) AS q_cnt
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_yesterday_start
      AND s.submitted_at < v_tomorrow_start
      AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND s.user_id::uuid NOT IN (SELECT id FROM admin_ids)
    GROUP BY (s.submitted_at >= v_today_start), s.user_id::uuid
  ),
  combined_user_day AS (
    SELECT
      COALESCE(att.is_today, qa.is_today, lts.is_today) AS is_today,
      COALESCE(att.user_id, qa.user_id, lts.user_id) AS user_id,
      GREATEST(
        COALESCE(att.q_cnt, 0),
        COALESCE(qa.q_cnt, 0),
        COALESCE(lts.q_cnt, 0)
      ) AS q_cnt
    FROM att_per_user_day att
    FULL OUTER JOIN qa_per_user_day qa
      ON qa.is_today = att.is_today AND qa.user_id = att.user_id
    FULL OUTER JOIN lts_per_user_day lts
      ON lts.is_today = COALESCE(att.is_today, qa.is_today)
     AND lts.user_id = COALESCE(att.user_id, qa.user_id)
  )
  SELECT
    COALESCE(SUM(q_cnt) FILTER (WHERE is_today = true), 0),
    COALESCE(SUM(q_cnt) FILTER (WHERE is_today = false), 0)
  INTO v_today_questions, v_yesterday_questions
  FROM combined_user_day;

  RETURN jsonb_build_object(
    'todayRegistered', v_today_registered,
    'yesterdayRegistered', v_yesterday_registered,
    'totalRegistered', v_total_registered,
    'todayActive', v_today_active,
    'yesterdayActive', v_yesterday_active,
    'todayQuestionsAttempted', v_today_questions,
    'yesterdayQuestionsAttempted', v_yesterday_questions,
    'dauHistory', v_dau_history
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) TO authenticated;
