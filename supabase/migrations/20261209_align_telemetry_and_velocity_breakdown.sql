-- ============================================================================
-- Migration: 20261209_align_telemetry_and_velocity_breakdown.sql
-- Purpose:
--   1. Extend get_admin_live_velocity_metrics with:
--        - questionsAttempted per day in dauHistory (for DAU | Questions 7-day toggle)
--        - todayQuestionBreakdown { practice, test, pyq }
--   2. Align get_admin_telemetry_summary() with IST, admin exclusion, real 24h activity,
--      and deduplicated question counts (matching Overview metrics 100%).
-- ============================================================================

-- 1. Extended Overview Velocity RPC (7-day DAU + Questions history & Practice/Test/PYQ split)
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

  -- A. Student registrations (excluding admins/staff, deduplicated by email/id)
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

  -- B. N-day DAU + Questions history across all non-admin student sources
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
  ),
  att_per_user_day AS (
    SELECT
      (a.created_at AT TIME ZONE v_tz)::date AS day_date,
      a.user_id,
      COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(COALESCE(a.answers, '{}'::jsonb)) AS kv(key, value)
    WHERE a.created_at >= v_history_start
      AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL
      AND a.user_id NOT IN (SELECT id FROM admin_ids)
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
      AND q.user_id NOT IN (SELECT id FROM admin_ids)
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
      AND s.user_id::uuid NOT IN (SELECT id FROM admin_ids)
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

  -- C. Today's breakdown across Practice / Test / PYQ (summing to v_today_questions)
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
  today_att_classified AS (
    SELECT
      a.user_id,
      kv.key AS q_id,
      MAX(
        CASE
          WHEN a.answers->'_student_meta'->>'mode' = 'pyq'
            OR kv.key LIKE 'pyq-%'
            OR kv.key LIKE 'pyq_%'
            THEN 3 -- pyq
          WHEN a.answers->'_student_meta'->>'mode' = 'test'
            THEN 2 -- test
          WHEN a.answers->'_student_meta'->>'mode' = 'practice'
            THEN 1 -- practice
          WHEN EXISTS (
            SELECT 1 FROM public.quiz_attempts qa
            WHERE qa.user_id = a.user_id
              AND qa.created_at >= v_today_start
              AND qa.created_at < v_tomorrow_start
              AND a.topic_id IS NOT NULL
              AND qa.topic_id = a.topic_id
              AND (LOWER(COALESCE(qa.exam_type, '')) = 'pyq' OR LOWER(COALESCE(qa.topic_name, '')) LIKE '%pyq%')
          )
            THEN 3 -- pyq
          WHEN EXISTS (
            SELECT 1 FROM public.quiz_attempts qa
            WHERE qa.user_id = a.user_id
              AND qa.created_at >= v_today_start
              AND qa.created_at < v_tomorrow_start
              AND a.topic_id IS NOT NULL
              AND qa.topic_id = a.topic_id
              AND (LOWER(COALESCE(qa.exam_type, '')) IN ('test', 'live', 'full_exam') OR LOWER(COALESCE(qa.topic_name, '')) ~ '\mtest\M')
          )
            THEN 2 -- test
          ELSE 1 -- practice
        END
      ) AS mode_rank
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(COALESCE(a.answers, '{}'::jsonb)) AS kv(key, value)
    WHERE a.created_at >= v_today_start
      AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL
      AND a.user_id NOT IN (SELECT id FROM admin_ids)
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

  -- Reconcile any residual from quiz_attempts/live_test_submissions fallback into test/practice
  IF (v_today_practice + v_today_test + v_today_pyq) < v_today_questions THEN
    v_today_practice := v_today_practice + (v_today_questions - (v_today_practice + v_today_test + v_today_pyq));
  END IF;

  RETURN jsonb_build_object(
    'todayRegistered', v_today_registered,
    'yesterdayRegistered', v_yesterday_registered,
    'totalRegistered', v_total_registered,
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

REVOKE ALL ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) TO authenticated;

-- 3. Align get_admin_telemetry_summary() with IST, admin exclusion, real 24h activity, and clean question counts
CREATE OR REPLACE FUNCTION public.get_admin_telemetry_summary()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_start TIMESTAMPTZ := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  v_tomorrow_start TIMESTAMPTZ := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + interval '1 day') AT TIME ZONE 'Asia/Kolkata';
  v_since_24h TIMESTAMPTZ := now() - interval '24 hours';
  v_total_students BIGINT := 0;
  v_active_24h BIGINT := 0;
  v_total_attempts BIGINT := 0;
  v_today_attempts BIGINT := 0;
  v_total_questions BIGINT := 0;
  v_total_subjects BIGINT := 0;
  v_total_chapters BIGINT := 0;
  v_total_tests BIGINT := 0;
  v_total_submissions BIGINT := 0;
  v_total_reports BIGINT := 0;
  v_active_broadcasts BIGINT := 0;
  v_exam_breakdown JSONB := '{}'::jsonb;
  v_subject_breakdown JSONB := '{}'::jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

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
  )
  SELECT COUNT(DISTINCT COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
  INTO v_total_students
  FROM public.profiles p
  WHERE p.id NOT IN (SELECT id FROM admin_ids);

  -- Real 24h active non-admin students across activity sources (not profiles.updated_at)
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
  active_24h_union AS (
    SELECT l.user_id FROM public.user_activity_logs l WHERE l.started_at >= v_since_24h AND l.user_id IS NOT NULL
    UNION
    SELECT a.user_id FROM public.attempts a WHERE a.created_at >= v_since_24h AND a.user_id IS NOT NULL
    UNION
    SELECT q.user_id FROM public.quiz_attempts q WHERE q.created_at >= v_since_24h AND q.user_id IS NOT NULL
    UNION
    SELECT s.user_id::uuid FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_since_24h AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    UNION
    SELECT us.user_id FROM public.user_sessions us WHERE us.started_at >= v_since_24h AND us.user_id IS NOT NULL
    UNION
    SELECT p.id FROM public.profiles p WHERE p.last_active_at >= v_since_24h
  )
  SELECT COUNT(DISTINCT user_id)
  INTO v_active_24h
  FROM active_24h_union
  WHERE user_id NOT IN (SELECT id FROM admin_ids);

  -- Clean Today Question count (IST, deduplicated per student, excluding admins & Option E)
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
  att_today AS (
    SELECT a.user_id, COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(COALESCE(a.answers, '{}'::jsonb)) AS kv(key, value)
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4'))
      )
    GROUP BY a.user_id
  ),
  qa_today AS (
    SELECT q.user_id, COALESCE(SUM(GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0))), 0) AS q_cnt
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_today_start AND q.created_at < v_tomorrow_start
      AND q.user_id IS NOT NULL AND q.user_id NOT IN (SELECT id FROM admin_ids)
    GROUP BY q.user_id
  ),
  lts_today AS (
    SELECT s.user_id::uuid AS user_id, COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0) AS q_cnt
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_today_start AND s.submitted_at < v_tomorrow_start
      AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND s.user_id::uuid NOT IN (SELECT id FROM admin_ids)
    GROUP BY s.user_id::uuid
  ),
  combined_today AS (
    SELECT GREATEST(COALESCE(att.q_cnt, 0), COALESCE(qa.q_cnt, 0), COALESCE(lts.q_cnt, 0)) AS q_cnt
    FROM att_today att
    FULL OUTER JOIN qa_today qa ON qa.user_id = att.user_id
    FULL OUTER JOIN lts_today lts ON lts.user_id = COALESCE(att.user_id, qa.user_id)
  )
  SELECT COALESCE(SUM(q_cnt), 0) INTO v_today_attempts FROM combined_today;

  -- Total unique student question attempts across history (deduplicated per student per IST day)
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
  )
  SELECT COUNT(DISTINCT (a.user_id::text || ':' || ((a.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text || ':' || kv.key))
  INTO v_total_attempts
  FROM public.attempts a
  CROSS JOIN LATERAL jsonb_each(COALESCE(a.answers, '{}'::jsonb)) AS kv(key, value)
  WHERE a.user_id IS NOT NULL
    AND a.user_id NOT IN (SELECT id FROM admin_ids)
    AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
    AND NOT (
      kv.value::text IN ('"E"', '"4"')
      OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4'))
    );

  SELECT count(*) INTO v_total_questions FROM public.questions WHERE deleted_at IS NULL;
  SELECT count(*) INTO v_total_subjects FROM public.subjects;
  SELECT count(*) INTO v_total_chapters FROM public.chapters;
  SELECT count(*) INTO v_total_tests FROM public.live_tests;
  SELECT count(*) INTO v_total_submissions FROM public.live_test_submissions;
  SELECT count(*) INTO v_total_reports FROM public.question_reports WHERE status = 'pending' OR status IS NULL;
  SELECT count(*) INTO v_active_broadcasts FROM public.broadcast_notifications WHERE is_active = true;

  SELECT coalesce(jsonb_object_agg(target_exam, cnt), '{}'::jsonb)
  INTO v_exam_breakdown
  FROM (
    SELECT coalesce(nullif(trim(target_exam), ''), 'General') AS target_exam, count(*) AS cnt
    FROM public.profiles
    WHERE LOWER(COALESCE(role, '')) NOT IN ('admin', 'super_admin')
      AND LOWER(COALESCE(staff_role, '')) NOT IN ('admin', 'super_admin')
    GROUP BY 1
    ORDER BY cnt DESC
    LIMIT 8
  ) t;

  SELECT coalesce(jsonb_object_agg(subject_id, cnt), '{}'::jsonb)
  INTO v_subject_breakdown
  FROM (
    SELECT coalesce(nullif(trim(a.subject_id), ''), 'General Practice') AS subject_id, count(*) AS cnt
    FROM public.attempts a
    WHERE a.user_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM jsonb_object_keys(COALESCE(a.answers, '{}'::jsonb)) k
        WHERE k NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      )
    GROUP BY 1
    ORDER BY cnt DESC
    LIMIT 6
  ) s;

  RETURN jsonb_build_object(
    'total_students', v_total_students,
    'active_24h', v_active_24h,
    'total_attempts', v_total_attempts,
    'today_attempts', v_today_attempts,
    'total_questions', v_total_questions,
    'total_subjects', v_total_subjects,
    'total_chapters', v_total_chapters,
    'total_tests', v_total_tests,
    'total_submissions', v_total_submissions,
    'total_reports', v_total_reports,
    'active_broadcasts', v_active_broadcasts,
    'exam_breakdown', v_exam_breakdown,
    'subject_breakdown', v_subject_breakdown,
    'timestamp', now()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_admin_telemetry_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_telemetry_summary() TO authenticated;
