-- ============================================================================
-- Migration: 20261236_fix_admin_panel_accuracy_rpcs.sql
-- Purpose:
--   Fix verified Admin Panel data-accuracy bugs across telemetry, velocity,
--   site traffic, and topic accuracy heatmap RPCs:
--   1. get_admin_telemetry_summary():
--      - Fix combined_today to add live_test_submissions (separate write path)
--        instead of GREATEST(att, qa, lts) which undercounted multi-mode days.
--      - Deduplicate & exclude full admin/staff set in v_exam_breakdown.
--   2. get_admin_live_velocity_metrics():
--      - Fix combined_user_day to GREATEST(att, qa) + lts.
--      - Attribute live_test_submissions explicitly to v_today_test instead of
--        dumping the leftover delta into v_today_practice.
--      - Only infer PYQ/Test mode from quiz_attempts when attempts.mode is NULL,
--        avoiding cross-mode reclassification of explicit Practice attempts.
--   3. get_site_traffic_summary(p_days):
--      - Fix off-by-one inclusive date range (7d -> 7 days, 30d -> 30 days).
--   4. get_admin_topic_accuracy_heatmap():
--      - Authoritative server-side cloud topic accuracy aggregate excluding
--        admins/staff, avoiding client-side 500-row truncation and dual-write
--        double counting between attempts and quiz_attempts.
-- ============================================================================

-- 1) Fix get_admin_telemetry_summary()
CREATE OR REPLACE FUNCTION public.get_admin_telemetry_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  v_admin_ids UUID[] := ARRAY[]::uuid[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

  SELECT COALESCE(array_agg(p.id), ARRAY[]::uuid[])
  INTO v_admin_ids
  FROM public.profiles p
  WHERE LOWER(COALESCE(p.role, '')) IN (
      'admin','super_admin','student_support','support_agent',
      'finance_manager','content_manager','content_reviewer',
      'sme_teacher','readonly_analyst'
    )
    OR LOWER(COALESCE(p.staff_role, '')) IN (
      'admin','super_admin','student_support','support_agent',
      'finance_manager','content_manager','content_reviewer',
      'sme_teacher','readonly_analyst'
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

  SELECT COUNT(DISTINCT COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
  INTO v_total_students
  FROM public.profiles p
  WHERE NOT (p.id = ANY(v_admin_ids));

  WITH active_24h_union AS (
    SELECT l.user_id FROM public.user_activity_logs l WHERE l.started_at >= v_since_24h AND l.user_id IS NOT NULL
    UNION SELECT a.user_id FROM public.attempts a WHERE a.created_at >= v_since_24h AND a.user_id IS NOT NULL
    UNION SELECT q.user_id FROM public.quiz_attempts q WHERE q.created_at >= v_since_24h AND q.user_id IS NOT NULL
    UNION SELECT s.user_id::uuid FROM public.live_test_submissions s WHERE s.submitted_at >= v_since_24h AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    UNION SELECT us.user_id FROM public.user_sessions us WHERE us.started_at >= v_since_24h AND us.user_id IS NOT NULL
    UNION SELECT p.id FROM public.profiles p WHERE p.last_active_at >= v_since_24h
  )
  SELECT COUNT(DISTINCT user_id)
  INTO v_active_24h
  FROM active_24h_union
  WHERE NOT (user_id = ANY(v_admin_ids));

  -- Today questions: attempts & quiz_attempts are dual-write (take GREATEST),
  -- while live_test_submissions is an independent write path (ADD it).
  WITH att_today_legacy AS (
    SELECT a.user_id, COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND a.answers IS NOT NULL AND jsonb_typeof(a.answers) = 'object'
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4')))
    GROUP BY a.user_id
  ),
  att_today_slim AS (
    SELECT a.user_id, COALESCE(SUM(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)), 0) AS q_cnt
    FROM public.attempts a
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
    GROUP BY a.user_id
  ),
  att_today AS (
    SELECT COALESCE(l.user_id, s.user_id) AS user_id, (COALESCE(l.q_cnt, 0) + COALESCE(s.q_cnt, 0)) AS q_cnt
    FROM att_today_legacy l FULL OUTER JOIN att_today_slim s ON s.user_id = l.user_id
  ),
  qa_today AS (
    SELECT q.user_id, COALESCE(SUM(GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0))), 0) AS q_cnt
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_today_start AND q.created_at < v_tomorrow_start
      AND q.user_id IS NOT NULL AND NOT (q.user_id = ANY(v_admin_ids))
    GROUP BY q.user_id
  ),
  lts_today AS (
    SELECT s.user_id::uuid AS user_id, COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0) AS q_cnt
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_today_start AND s.submitted_at < v_tomorrow_start
      AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND NOT (s.user_id::uuid = ANY(v_admin_ids))
    GROUP BY s.user_id::uuid
  ),
  practice_quiz_today AS (
    SELECT
      COALESCE(att.user_id, qa.user_id) AS user_id,
      GREATEST(COALESCE(att.q_cnt, 0), COALESCE(qa.q_cnt, 0)) AS q_cnt
    FROM att_today att
    FULL OUTER JOIN qa_today qa ON qa.user_id = att.user_id
  ),
  combined_today AS (
    SELECT
      COALESCE(pq.q_cnt, 0) + COALESCE(lts.q_cnt, 0) AS q_cnt
    FROM practice_quiz_today pq
    FULL OUTER JOIN lts_today lts ON lts.user_id = pq.user_id
  )
  SELECT COALESCE(SUM(q_cnt), 0) INTO v_today_attempts FROM combined_today;

  -- Historical subject breakdown (non-overlapping bands: legacy JSON rows, slim rows, >30d rollup)
  WITH subj_counts AS (
    SELECT subject_id, COUNT(DISTINCT attempt_key) AS cnt
    FROM (
      SELECT DISTINCT
        a.user_id::text || ':' || ((a.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text || ':' || kv.key AS attempt_key,
        COALESCE(NULLIF(TRIM(a.subject_id), ''), 'General Practice') AS subject_id
      FROM public.attempts a
      CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
      WHERE a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
        AND a.answers IS NOT NULL AND jsonb_typeof(a.answers) = 'object'
        AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
        AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4')))
    ) l
    GROUP BY subject_id
    UNION ALL
    SELECT
      COALESCE(NULLIF(TRIM(a.subject_id), ''), 'General Practice') AS subject_id,
      SUM(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)) AS cnt
    FROM public.attempts a
    WHERE a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND COALESCE(a.total_questions, 0) > 0
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
    GROUP BY 1
    UNION ALL
    SELECT
      COALESCE(NULLIF(TRIM(r.subject_id), ''), 'General Practice') AS subject_id,
      SUM(GREATEST(COALESCE(r.total_questions, 0), 0)) AS cnt
    FROM public.user_topic_stats_rollup r
    WHERE NOT (r.user_id = ANY(v_admin_ids))
    GROUP BY 1
  ),
  subj_agg AS (
    SELECT subject_id, SUM(cnt)::bigint AS cnt
    FROM subj_counts GROUP BY subject_id
  )
  SELECT
    COALESCE((SELECT SUM(cnt) FROM subj_agg), 0),
    COALESCE((SELECT jsonb_object_agg(subject_id, cnt) FROM (SELECT subject_id, cnt FROM subj_agg ORDER BY cnt DESC LIMIT 6) s), '{}'::jsonb)
  INTO v_total_attempts, v_subject_breakdown;

  SELECT count(*) INTO v_total_questions FROM public.questions WHERE deleted_at IS NULL;
  SELECT count(*) INTO v_total_subjects FROM public.subjects;
  SELECT count(*) INTO v_total_chapters FROM public.chapters;
  SELECT count(*) INTO v_total_tests FROM public.live_tests;
  SELECT count(*) INTO v_total_submissions FROM public.live_test_submissions;
  SELECT count(*) INTO v_total_reports FROM public.question_reports WHERE status = 'pending' OR status IS NULL;
  SELECT count(*) INTO v_active_broadcasts FROM public.broadcast_notifications WHERE is_active = true;

  -- Exam breakdown: match v_total_students exclusion & email deduplication exactly
  WITH dedup_students AS (
    SELECT DISTINCT ON (COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
      COALESCE(NULLIF(TRIM(p.target_exam), ''), 'General') AS target_exam
    FROM public.profiles p
    WHERE NOT (p.id = ANY(v_admin_ids))
    ORDER BY COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text), p.created_at ASC
  )
  SELECT coalesce(jsonb_object_agg(target_exam, cnt), '{}'::jsonb)
  INTO v_exam_breakdown
  FROM (
    SELECT target_exam, count(*) AS cnt
    FROM dedup_students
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
$function$;

-- 2) Fix get_admin_live_velocity_metrics()
CREATE OR REPLACE FUNCTION public.get_admin_live_velocity_metrics(
  p_tz text DEFAULT 'Asia/Kolkata'::text,
  p_days integer DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  v_today_live_test BIGINT := 0;
  v_dau_history JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

  IF p_tz IS NOT NULL AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_tz) THEN
    v_tz := p_tz;
  END IF;

  v_today_local := date_trunc('day', now() AT TIME ZONE v_tz);
  v_today_start := v_today_local AT TIME ZONE v_tz;
  v_yesterday_start := (v_today_local - interval '1 day') AT TIME ZONE v_tz;
  v_tomorrow_start := (v_today_local + interval '1 day') AT TIME ZONE v_tz;
  v_history_start := (v_today_local - ((v_days - 1) || ' days')::interval) AT TIME ZONE v_tz;

  SELECT COALESCE(array_agg(p.id), ARRAY[]::uuid[])
  INTO v_admin_ids
  FROM public.profiles p
  WHERE LOWER(COALESCE(p.role, '')) IN (
      'admin','super_admin','student_support','support_agent',
      'finance_manager','content_manager','content_reviewer',
      'sme_teacher','readonly_analyst'
    )
    OR LOWER(COALESCE(p.staff_role, '')) IN (
      'admin','super_admin','student_support','support_agent',
      'finance_manager','content_manager','content_reviewer',
      'sme_teacher','readonly_analyst'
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
    v_today_registered, v_yesterday_registered, v_total_registered,
    v_today_reg_android, v_today_reg_web, v_today_reg_unknown,
    v_yest_reg_android, v_yest_reg_web, v_yest_reg_unknown,
    v_total_reg_android, v_total_reg_web, v_total_reg_unknown
  FROM dedup_student_profiles;

  WITH days AS (
    SELECT gs::date AS day_date
    FROM generate_series((v_today_local - ((v_days - 1) || ' days')::interval)::date, v_today_local::date, interval '1 day') AS gs
  ),
  activity_union AS (
    SELECT (l.started_at AT TIME ZONE v_tz)::date AS day_date, l.user_id FROM public.user_activity_logs l WHERE l.started_at >= v_history_start AND l.started_at < v_tomorrow_start AND l.user_id IS NOT NULL AND NOT (l.user_id = ANY(v_admin_ids))
    UNION SELECT (a.created_at AT TIME ZONE v_tz)::date, a.user_id FROM public.attempts a WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
    UNION SELECT (q.created_at AT TIME ZONE v_tz)::date, q.user_id FROM public.quiz_attempts q WHERE q.created_at >= v_history_start AND q.created_at < v_tomorrow_start AND q.user_id IS NOT NULL AND NOT (q.user_id = ANY(v_admin_ids))
    UNION SELECT (s.submitted_at AT TIME ZONE v_tz)::date, s.user_id::uuid FROM public.live_test_submissions s WHERE s.submitted_at >= v_history_start AND s.submitted_at < v_tomorrow_start AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' AND NOT (s.user_id::uuid = ANY(v_admin_ids))
    UNION SELECT (us.started_at AT TIME ZONE v_tz)::date, us.user_id FROM public.user_sessions us WHERE us.started_at >= v_history_start AND us.started_at < v_tomorrow_start AND us.user_id IS NOT NULL AND NOT (us.user_id = ANY(v_admin_ids))
    UNION SELECT (p.last_active_at AT TIME ZONE v_tz)::date, p.id FROM public.profiles p WHERE p.last_active_at >= v_history_start AND p.last_active_at < v_tomorrow_start AND NOT (p.id = ANY(v_admin_ids))
  ),
  dau_by_day AS (
    SELECT d.day_date, COUNT(DISTINCT au.user_id) AS active_students
    FROM days d LEFT JOIN activity_union au ON au.day_date = d.day_date GROUP BY d.day_date
  ),
  att_legacy AS (
    SELECT (a.created_at AT TIME ZONE v_tz)::date AS day_date, a.user_id, COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND a.answers IS NOT NULL AND jsonb_typeof(a.answers) = 'object'
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4')))
    GROUP BY 1, 2
  ),
  att_slim AS (
    SELECT (a.created_at AT TIME ZONE v_tz)::date AS day_date, a.user_id, COALESCE(SUM(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)), 0) AS q_cnt
    FROM public.attempts a
    WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND COALESCE(a.total_questions, 0) > 0
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
    GROUP BY 1, 2
  ),
  att_per_user_day AS (
    SELECT COALESCE(l.day_date, s.day_date) AS day_date, COALESCE(l.user_id, s.user_id) AS user_id, (COALESCE(l.q_cnt, 0) + COALESCE(s.q_cnt, 0)) AS q_cnt
    FROM att_legacy l FULL OUTER JOIN att_slim s ON s.day_date = l.day_date AND s.user_id = l.user_id
  ),
  qa_per_user_day AS (
    SELECT (q.created_at AT TIME ZONE v_tz)::date AS day_date, q.user_id, COALESCE(SUM(GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0))), 0) AS q_cnt
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_history_start AND q.created_at < v_tomorrow_start AND q.user_id IS NOT NULL AND NOT (q.user_id = ANY(v_admin_ids))
    GROUP BY 1, 2
  ),
  lts_per_user_day AS (
    SELECT (s.submitted_at AT TIME ZONE v_tz)::date AS day_date, s.user_id::uuid AS user_id, COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0) AS q_cnt
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_history_start AND s.submitted_at < v_tomorrow_start AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' AND NOT (s.user_id::uuid = ANY(v_admin_ids))
    GROUP BY 1, 2
  ),
  practice_quiz_user_day AS (
    SELECT
      COALESCE(att.day_date, qa.day_date) AS day_date,
      COALESCE(att.user_id, qa.user_id) AS user_id,
      GREATEST(COALESCE(att.q_cnt, 0), COALESCE(qa.q_cnt, 0)) AS q_cnt
    FROM att_per_user_day att
    FULL OUTER JOIN qa_per_user_day qa ON qa.day_date = att.day_date AND qa.user_id = att.user_id
  ),
  combined_user_day AS (
    SELECT
      COALESCE(pq.day_date, lts.day_date) AS day_date,
      COALESCE(pq.user_id, lts.user_id) AS user_id,
      COALESCE(pq.q_cnt, 0) + COALESCE(lts.q_cnt, 0) AS q_cnt
    FROM practice_quiz_user_day pq
    FULL OUTER JOIN lts_per_user_day lts ON lts.day_date = pq.day_date AND lts.user_id = pq.user_id
  ),
  q_by_day AS (
    SELECT d.day_date, COALESCE(SUM(cud.q_cnt), 0) AS questions_attempted
    FROM days d LEFT JOIN combined_user_day cud ON cud.day_date = d.day_date GROUP BY d.day_date
  )
  SELECT
    COALESCE(jsonb_agg(jsonb_build_object('date', to_char(dbd.day_date, 'YYYY-MM-DD'), 'activeStudents', dbd.active_students, 'questionsAttempted', qbd.questions_attempted) ORDER BY dbd.day_date), '[]'::jsonb),
    COALESCE(MAX(dbd.active_students) FILTER (WHERE dbd.day_date = v_today_local::date), 0),
    COALESCE(MAX(dbd.active_students) FILTER (WHERE dbd.day_date = (v_today_local - interval '1 day')::date), 0),
    COALESCE(MAX(qbd.questions_attempted) FILTER (WHERE qbd.day_date = v_today_local::date), 0),
    COALESCE(MAX(qbd.questions_attempted) FILTER (WHERE qbd.day_date = (v_today_local - interval '1 day')::date), 0)
  INTO v_dau_history, v_today_active, v_yesterday_active, v_today_questions, v_yesterday_questions
  FROM dau_by_day dbd JOIN q_by_day qbd ON qbd.day_date = dbd.day_date;

  -- Live test questions count separately so they go into v_today_test, never Practice
  SELECT COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0)
  INTO v_today_live_test
  FROM public.live_test_submissions s
  WHERE s.submitted_at >= v_today_start AND s.submitted_at < v_tomorrow_start
    AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND NOT (s.user_id::uuid = ANY(v_admin_ids));

  -- Pre-aggregated mode lookup per (user_id, topic_id) for rows with NULL mode
  WITH today_qa_modes AS (
    SELECT
      qa.user_id,
      qa.topic_id,
      MAX(CASE
        WHEN LOWER(COALESCE(qa.exam_type, '')) = 'pyq' OR LOWER(COALESCE(qa.topic_name, '')) LIKE '%pyq%' THEN 3
        WHEN LOWER(COALESCE(qa.exam_type, '')) IN ('test','live','full_exam') OR LOWER(COALESCE(qa.topic_name, '')) ~ '\mtest\M' THEN 2
        ELSE 1
      END) AS qa_mode_rank
    FROM public.quiz_attempts qa
    WHERE qa.created_at >= v_today_start AND qa.created_at < v_tomorrow_start
      AND qa.user_id IS NOT NULL AND qa.topic_id IS NOT NULL
      AND NOT (qa.user_id = ANY(v_admin_ids))
    GROUP BY qa.user_id, qa.topic_id
  ),
  today_legacy_classified AS (
    SELECT a.user_id, kv.key AS q_id,
      MAX(CASE
        WHEN COALESCE(a.mode, a.answers->'_student_meta'->>'mode') = 'pyq' OR kv.key LIKE 'pyq-%' OR kv.key LIKE 'pyq_%' THEN 3
        WHEN COALESCE(a.mode, a.answers->'_student_meta'->>'mode') IN ('test','live','full_exam') THEN 2
        WHEN COALESCE(a.mode, a.answers->'_student_meta'->>'mode') = 'practice' THEN 1
        WHEN qm.qa_mode_rank IS NOT NULL THEN qm.qa_mode_rank
        ELSE 1
      END) AS mode_rank
    FROM public.attempts a
    LEFT JOIN today_qa_modes qm ON qm.user_id = a.user_id AND qm.topic_id = a.topic_id
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND a.answers IS NOT NULL AND jsonb_typeof(a.answers) = 'object'
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4')))
    GROUP BY a.user_id, kv.key
  ),
  today_slim_classified AS (
    SELECT
      CASE
        WHEN a.mode = 'pyq' THEN 3
        WHEN a.mode IN ('test','live','full_exam') THEN 2
        WHEN a.mode = 'practice' THEN 1
        WHEN qm.qa_mode_rank IS NOT NULL THEN qm.qa_mode_rank
        ELSE 1
      END AS mode_rank,
      LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200) AS q_cnt
    FROM public.attempts a
    LEFT JOIN today_qa_modes qm ON qm.user_id = a.user_id AND qm.topic_id = a.topic_id
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND NOT (a.user_id = ANY(v_admin_ids))
      AND COALESCE(a.total_questions, 0) > 0
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
  )
  SELECT
    COALESCE((SELECT COUNT(*) FROM today_legacy_classified WHERE mode_rank = 1), 0) + COALESCE((SELECT SUM(q_cnt) FROM today_slim_classified WHERE mode_rank = 1), 0),
    COALESCE((SELECT COUNT(*) FROM today_legacy_classified WHERE mode_rank = 2), 0) + COALESCE((SELECT SUM(q_cnt) FROM today_slim_classified WHERE mode_rank = 2), 0) + v_today_live_test,
    COALESCE((SELECT COUNT(*) FROM today_legacy_classified WHERE mode_rank = 3), 0) + COALESCE((SELECT SUM(q_cnt) FROM today_slim_classified WHERE mode_rank = 3), 0)
  INTO v_today_practice, v_today_test, v_today_pyq;

  RETURN jsonb_build_object(
    'todayRegistered', v_today_registered,
    'yesterdayRegistered', v_yesterday_registered,
    'totalRegistered', v_total_registered,
    'registrationBreakdown', jsonb_build_object(
      'today', jsonb_build_object('android', v_today_reg_android, 'web', v_today_reg_web, 'unknown', v_today_reg_unknown),
      'yesterday', jsonb_build_object('android', v_yest_reg_android, 'web', v_yest_reg_web, 'unknown', v_yest_reg_unknown),
      'total', jsonb_build_object('android', v_total_reg_android, 'web', v_total_reg_web, 'unknown', v_total_reg_unknown)
    ),
    'todayActive', v_today_active,
    'yesterdayActive', v_yesterday_active,
    'todayQuestionsAttempted', v_today_questions,
    'yesterdayQuestionsAttempted', v_yesterday_questions,
    'todayQuestionBreakdown', jsonb_build_object('practice', v_today_practice, 'test', v_today_test, 'pyq', v_today_pyq),
    'dauHistory', v_dau_history
  );
END;
$function$;

-- 3) Fix get_site_traffic_summary(p_days) off-by-one inclusive range
CREATE OR REPLACE FUNCTION public.get_site_traffic_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_start_date date := (now() AT TIME ZONE 'Asia/Kolkata')::date - GREATEST(COALESCE(p_days, 30) - 1, 0);
  v_history jsonb;
  v_total_visits bigint;
  v_unique_visitors bigint;
  v_mobile_visits bigint;
  v_desktop_visits bigint;
  v_app_downloads bigint;
  v_aggregated_hours jsonb := '{}'::jsonb;
  v_aggregated_districts jsonb := '{}'::jsonb;
  r RECORD;
  k TEXT;
  v_val BIGINT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'अनधिकृत: केवल प्रशासक ही यह डेटा देख सकते हैं।';
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.date ASC), '[]'::jsonb)
  INTO v_history
  FROM (
    SELECT
      date,
      total_visits,
      unique_visitors,
      mobile_visits,
      desktop_visits,
      logged_in_visits,
      guest_visits,
      sources,
      pages,
      hourly_distribution,
      district_distribution,
      app_download_clicks
    FROM public.site_daily_traffic
    WHERE date >= v_start_date
    ORDER BY date ASC
  ) t;

  SELECT
    coalesce(sum(total_visits), 0),
    coalesce(sum(unique_visitors), 0),
    coalesce(sum(mobile_visits), 0),
    coalesce(sum(desktop_visits), 0),
    coalesce(sum(app_download_clicks), 0)
  INTO
    v_total_visits,
    v_unique_visitors,
    v_mobile_visits,
    v_desktop_visits,
    v_app_downloads
  FROM public.site_daily_traffic
  WHERE date >= v_start_date;

  FOR r IN
    SELECT hourly_distribution, district_distribution
    FROM public.site_daily_traffic
    WHERE date >= v_start_date
  LOOP
    IF r.hourly_distribution IS NOT NULL THEN
      FOR k IN SELECT jsonb_object_keys(r.hourly_distribution)
      LOOP
        v_val := (r.hourly_distribution->>k)::bigint;
        v_aggregated_hours := jsonb_set(
          v_aggregated_hours,
          ARRAY[k],
          to_jsonb(coalesce((v_aggregated_hours->>k)::bigint, 0) + v_val)
        );
      END LOOP;
    END IF;

    IF r.district_distribution IS NOT NULL THEN
      FOR k IN SELECT jsonb_object_keys(r.district_distribution)
      LOOP
        v_val := (r.district_distribution->>k)::bigint;
        v_aggregated_districts := jsonb_set(
          v_aggregated_districts,
          ARRAY[k],
          to_jsonb(coalesce((v_aggregated_districts->>k)::bigint, 0) + v_val)
        );
      END LOOP;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'history', v_history,
    'total_visits', v_total_visits,
    'unique_visitors', v_unique_visitors,
    'mobile_visits', v_mobile_visits,
    'desktop_visits', v_desktop_visits,
    'app_download_clicks', v_app_downloads,
    'hourly_distribution', v_aggregated_hours,
    'district_distribution', v_aggregated_districts
  );
END;
$function$;

-- 4) Authoritative topic accuracy heatmap RPC (non-admin cloud students only, no dual-write double counting)
CREATE OR REPLACE FUNCTION public.get_admin_topic_accuracy_heatmap()
RETURNS TABLE (
  topic_id text,
  subject_id text,
  total_questions bigint,
  total_correct bigint,
  total_time_seconds bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_admin_ids UUID[] := ARRAY[]::uuid[];
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

  SELECT COALESCE(array_agg(p.id), ARRAY[]::uuid[])
  INTO v_admin_ids
  FROM public.profiles p
  WHERE LOWER(COALESCE(p.role, '')) IN (
      'admin','super_admin','student_support','support_agent',
      'finance_manager','content_manager','content_reviewer',
      'sme_teacher','readonly_analyst'
    )
    OR LOWER(COALESCE(p.staff_role, '')) IN (
      'admin','super_admin','student_support','support_agent',
      'finance_manager','content_manager','content_reviewer',
      'sme_teacher','readonly_analyst'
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

  RETURN QUERY
  WITH combined AS (
    SELECT
      a.topic_id::text AS topic_id,
      COALESCE(NULLIF(TRIM(a.subject_id), ''), '') AS subject_id,
      GREATEST(0, COALESCE(a.total_questions, 0))::bigint AS total_questions,
      LEAST(GREATEST(0, COALESCE(a.score, 0)), GREATEST(0, COALESCE(a.total_questions, 0)))::bigint AS total_correct,
      GREATEST(0, COALESCE(a.time_spent_seconds, 0))::bigint AS total_time_seconds
    FROM public.attempts a
    WHERE a.topic_id IS NOT NULL
      AND a.user_id IS NOT NULL
      AND NOT (a.user_id = ANY(v_admin_ids))
      AND COALESCE(a.total_questions, 0) > 0
    UNION ALL
    SELECT
      r.topic_id::text AS topic_id,
      COALESCE(NULLIF(TRIM(r.subject_id), ''), '') AS subject_id,
      GREATEST(0, COALESCE(r.total_questions, 0))::bigint AS total_questions,
      LEAST(GREATEST(0, COALESCE(r.total_score, 0)), GREATEST(0, COALESCE(r.total_questions, 0)))::bigint AS total_correct,
      GREATEST(0, COALESCE(r.total_time_seconds, 0))::bigint AS total_time_seconds
    FROM public.user_topic_stats_rollup r
    WHERE r.topic_id IS NOT NULL
      AND NOT (r.user_id = ANY(v_admin_ids))
      AND COALESCE(r.total_questions, 0) > 0
  )
  SELECT
    c.topic_id,
    MAX(c.subject_id) AS subject_id,
    SUM(c.total_questions)::bigint AS total_questions,
    SUM(c.total_correct)::bigint AS total_correct,
    SUM(c.total_time_seconds)::bigint AS total_time_seconds
  FROM combined c
  GROUP BY c.topic_id
  ORDER BY SUM(c.total_questions) DESC;
END;
$function$;

-- Lock down EXECUTE grants on all 4 SECURITY DEFINER admin RPCs
REVOKE ALL ON FUNCTION public.get_admin_telemetry_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_telemetry_summary() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_live_velocity_metrics(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_live_velocity_metrics(text, integer) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_site_traffic_summary(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_site_traffic_summary(integer) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_admin_topic_accuracy_heatmap() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_topic_accuracy_heatmap() TO authenticated, service_role;
