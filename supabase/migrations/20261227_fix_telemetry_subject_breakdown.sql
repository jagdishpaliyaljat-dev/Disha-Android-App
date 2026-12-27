-- ============================================================================
-- Migration: 20261227_fix_telemetry_subject_breakdown.sql
-- Purpose:
--   Align v_subject_breakdown inside get_admin_telemetry_summary() with
--   v_total_attempts so "Most practiced subjects" counts deduplicated
--   non-admin student question attempts (excluding _student_meta/Option E)
--   instead of raw session rows in public.attempts.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_admin_telemetry_summary()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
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
  v_today_local TIMESTAMP := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata');
  v_today_start TIMESTAMPTZ := v_today_local AT TIME ZONE 'Asia/Kolkata';
  v_tomorrow_start TIMESTAMPTZ := (v_today_local + interval '1 day') AT TIME ZONE 'Asia/Kolkata';
  v_since_24h TIMESTAMPTZ := now() - interval '24 hours';
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

  -- Non-admin students (deduplicated by email/id)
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

  -- Real 24h active non-admin students across activity sources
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

  -- Total unique student question attempts across history + aligned subject breakdown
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
  dedup_attempts AS (
    SELECT DISTINCT
      a.user_id::text || ':' || ((a.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text || ':' || kv.key AS attempt_key,
      COALESCE(NULLIF(TRIM(a.subject_id), ''), 'General Practice') AS subject_id
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(COALESCE(a.answers, '{}'::jsonb)) AS kv(key, value)
    WHERE a.user_id IS NOT NULL
      AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4'))
      )
  )
  SELECT
    (SELECT COUNT(DISTINCT attempt_key) FROM dedup_attempts),
    COALESCE(
      (
        SELECT jsonb_object_agg(subject_id, cnt)
        FROM (
          SELECT subject_id, COUNT(DISTINCT attempt_key) AS cnt
          FROM dedup_attempts
          GROUP BY subject_id
          ORDER BY cnt DESC
          LIMIT 6
        ) s
      ),
      '{}'::jsonb
    )
  INTO v_total_attempts, v_subject_breakdown;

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
