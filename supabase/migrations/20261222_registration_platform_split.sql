-- ============================================================================
-- Migration: 20261222_registration_platform_split.sql
-- Purpose:
--   1. Add immutable-on-first-write `signup_platform` column to `public.profiles`
--      ('android' | 'web' | 'unknown') to separate App vs Website registrations.
--   2. Backfill existing users from their earliest `public.user_sessions` row.
--   3. Extend `public.get_admin_live_velocity_metrics` with `registrationBreakdown`.
--   4. Extend `public.crm_search_students` with `p_platform` filter & `signup_platform` field.
-- ============================================================================

-- 1. Schema addition
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS signup_platform TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_signup_platform_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_signup_platform_check
      CHECK (signup_platform IS NULL OR signup_platform IN ('android', 'web', 'unknown'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_signup_platform_created
  ON public.profiles (signup_platform, created_at DESC);

-- 2. Backfill existing profiles from earliest recorded session platform
WITH earliest_session AS (
  SELECT DISTINCT ON (us.user_id)
    us.user_id,
    CASE
      WHEN LOWER(COALESCE(us.platform, '')) = 'android' THEN 'android'
      WHEN LOWER(COALESCE(us.platform, '')) = 'web' THEN 'web'
      ELSE 'unknown'
    END AS platform
  FROM public.user_sessions us
  WHERE us.user_id IS NOT NULL
  ORDER BY us.user_id, us.started_at ASC
)
UPDATE public.profiles p
SET signup_platform = es.platform
FROM earliest_session es
WHERE p.id = es.user_id
  AND (p.signup_platform IS NULL OR p.signup_platform = 'unknown');

-- 3. Extended Overview Velocity RPC (preserves all existing fields + adds registrationBreakdown)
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

  -- A. Student registrations (excluding admins/staff, deduplicated by email/id)
  --    Pick each deduplicated user's earliest profile row so counts sum cleanly across platforms.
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
  dedup_student_profiles AS (
    SELECT DISTINCT ON (COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
      COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text) AS user_key,
      p.created_at,
      CASE
        WHEN LOWER(COALESCE(p.signup_platform, '')) = 'android' THEN 'android'
        WHEN LOWER(COALESCE(p.signup_platform, '')) = 'web' THEN 'web'
        ELSE 'unknown'
      END AS platform
    FROM public.profiles p
    WHERE p.id NOT IN (SELECT id FROM admin_ids)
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
            THEN 3
          WHEN a.answers->'_student_meta'->>'mode' = 'test'
            THEN 2
          WHEN a.answers->'_student_meta'->>'mode' = 'practice'
            THEN 1
          WHEN EXISTS (
            SELECT 1 FROM public.quiz_attempts qa
            WHERE qa.user_id = a.user_id
              AND qa.created_at >= v_today_start
              AND qa.created_at < v_tomorrow_start
              AND a.topic_id IS NOT NULL
              AND qa.topic_id = a.topic_id
              AND (LOWER(COALESCE(qa.exam_type, '')) = 'pyq' OR LOWER(COALESCE(qa.topic_name, '')) LIKE '%pyq%')
          )
            THEN 3
          WHEN EXISTS (
            SELECT 1 FROM public.quiz_attempts qa
            WHERE qa.user_id = a.user_id
              AND qa.created_at >= v_today_start
              AND qa.created_at < v_tomorrow_start
              AND a.topic_id IS NOT NULL
              AND qa.topic_id = a.topic_id
              AND (LOWER(COALESCE(qa.exam_type, '')) IN ('test', 'live', 'full_exam') OR LOWER(COALESCE(qa.topic_name, '')) ~ '\mtest\M')
          )
            THEN 2
          ELSE 1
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

REVOKE ALL ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_live_velocity_metrics(TEXT, INT) TO authenticated;

-- 4. Drop previous 8-arg overload to avoid PostgREST ambiguity, then create 9-arg crm_search_students
DROP FUNCTION IF EXISTS public.crm_search_students(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.crm_search_students(
  p_search TEXT DEFAULT '',
  p_status TEXT DEFAULT 'all',
  p_membership TEXT DEFAULT 'all',
  p_exam TEXT DEFAULT 'all',
  p_sort_by TEXT DEFAULT 'created_at',
  p_sort_dir TEXT DEFAULT 'desc',
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25,
  p_platform TEXT DEFAULT 'all'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := public.get_caller_crm_role();
  v_can_view_pii BOOLEAN := v_role IN ('super_admin', 'admin', 'student_support', 'support_agent', 'finance_manager');
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_page_size, 25), 1), 100);
  v_offset INTEGER := (GREATEST(COALESCE(p_page, 1), 1) - 1) * v_limit;
  v_search TEXT := lower(trim(COALESCE(p_search, '')));
  v_platform TEXT := lower(trim(COALESCE(p_platform, 'all')));
  v_total BIGINT := 0;
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF v_role NOT IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer', 'readonly_analyst'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Student directory requires authorized staff role';
  END IF;

  SELECT COUNT(*)
    INTO v_total
    FROM public.profiles p
   WHERE (
       v_search = ''
       OR lower(COALESCE(p.display_name, '')) LIKE '%' || v_search || '%'
       OR lower(COALESCE(p.email, '')) LIKE '%' || v_search || '%'
       OR lower(COALESCE(p.phone, '')) LIKE '%' || v_search || '%'
       OR p.id::text LIKE '%' || v_search || '%'
       OR lower(COALESCE(p.target_exam, '')) LIKE '%' || v_search || '%'
     )
     AND (
       p_status = 'all'
       OR (p_status = 'active' AND COALESCE(p.status, 'active') = 'active' AND COALESCE(p.blocked, false) = false)
       OR (p_status = 'blocked' AND (p.status = 'blocked' OR COALESCE(p.blocked, false) = true))
       OR (p_status = 'restricted' AND p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now())
       OR (p_status = 'suspicious' AND p.suspicious_flag = true)
       OR (p_status = 'deletion_requested' AND p.deletion_status IN ('requested', 'processing'))
     )
     AND (
       p_membership = 'all'
       OR (p_membership = 'premium' AND COALESCE(p.is_premium, false) = true AND (p.premium_until IS NULL OR p.premium_until > now()))
       OR (p_membership = 'expiring_7d' AND COALESCE(p.is_premium, false) = true AND p.premium_until BETWEEN now() AND (now() + INTERVAL '7 days'))
       OR (p_membership = 'expired' AND COALESCE(p.is_premium, false) = false AND p.premium_until IS NOT NULL AND p.premium_until <= now())
       OR (p_membership = 'free' AND COALESCE(p.is_premium, false) = false)
     )
     AND (
       p_exam = 'all'
       OR lower(COALESCE(p.target_exam, '')) = lower(p_exam)
     )
     AND (
       v_platform = 'all'
       OR v_platform = ''
       OR (v_platform = 'android' AND LOWER(COALESCE(p.signup_platform, '')) = 'android')
       OR (v_platform = 'web' AND LOWER(COALESCE(p.signup_platform, '')) = 'web')
       OR (v_platform = 'unknown' AND (p.signup_platform IS NULL OR LOWER(p.signup_platform) = 'unknown'))
     );

  SELECT COALESCE(jsonb_agg(row_to_json(sub)), '[]'::jsonb)
    INTO v_rows
    FROM (
      SELECT
        p.id,
        COALESCE(p.display_name, 'Aspirant') AS display_name,
        CASE WHEN v_can_view_pii THEN COALESCE(p.email, '') ELSE public.mask_pii_email(p.email) END AS email,
        CASE WHEN v_can_view_pii THEN p.phone ELSE public.mask_pii_phone(p.phone) END AS phone,
        NOT v_can_view_pii AS pii_masked,
        p.created_at AS registration_date,
        COALESCE(p.last_active_at, p.updated_at, p.created_at) AS last_active_at,
        CASE
          WHEN COALESCE(p.blocked, false) OR p.status = 'blocked' THEN 'blocked'
          WHEN p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now() THEN 'restricted'
          ELSE COALESCE(p.status, 'active')
        END AS account_status,
        COALESCE(p.target_exam, 'Competitive Exams') AS target_exam,
        COALESCE(p.is_premium, false) AS is_premium,
        COALESCE(p.premium_plan_id, p.premium_plan, 'free') AS premium_plan,
        COALESCE(p.premium_until, p.vip_expiry) AS subscription_expiry,
        p.suspicious_flag,
        p.deletion_status,
        p.role,
        p.staff_role,
        p.streak_days,
        COALESCE(NULLIF(LOWER(p.signup_platform), ''), 'unknown') AS signup_platform
      FROM public.profiles p
      WHERE (
          v_search = ''
          OR lower(COALESCE(p.display_name, '')) LIKE '%' || v_search || '%'
          OR lower(COALESCE(p.email, '')) LIKE '%' || v_search || '%'
          OR lower(COALESCE(p.phone, '')) LIKE '%' || v_search || '%'
          OR p.id::text LIKE '%' || v_search || '%'
          OR lower(COALESCE(p.target_exam, '')) LIKE '%' || v_search || '%'
        )
        AND (
          p_status = 'all'
          OR (p_status = 'active' AND COALESCE(p.status, 'active') = 'active' AND COALESCE(p.blocked, false) = false)
          OR (p_status = 'blocked' AND (p.status = 'blocked' OR COALESCE(p.blocked, false) = true))
          OR (p_status = 'restricted' AND p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now())
          OR (p_status = 'suspicious' AND p.suspicious_flag = true)
          OR (p_status = 'deletion_requested' AND p.deletion_status IN ('requested', 'processing'))
        )
        AND (
          p_membership = 'all'
          OR (p_membership = 'premium' AND COALESCE(p.is_premium, false) = true AND (p.premium_until IS NULL OR p.premium_until > now()))
          OR (p_membership = 'expiring_7d' AND COALESCE(p.is_premium, false) = true AND p.premium_until BETWEEN now() AND (now() + INTERVAL '7 days'))
          OR (p_membership = 'expired' AND COALESCE(p.is_premium, false) = false AND p.premium_until IS NOT NULL AND p.premium_until <= now())
          OR (p_membership = 'free' AND COALESCE(p.is_premium, false) = false)
        )
        AND (
          p_exam = 'all'
          OR lower(COALESCE(p.target_exam, '')) = lower(p_exam)
        )
        AND (
          v_platform = 'all'
          OR v_platform = ''
          OR (v_platform = 'android' AND LOWER(COALESCE(p.signup_platform, '')) = 'android')
          OR (v_platform = 'web' AND LOWER(COALESCE(p.signup_platform, '')) = 'web')
          OR (v_platform = 'unknown' AND (p.signup_platform IS NULL OR LOWER(p.signup_platform) = 'unknown'))
        )
      ORDER BY
        CASE WHEN p_sort_by = 'last_active' AND p_sort_dir = 'asc' THEN COALESCE(p.last_active_at, p.updated_at, p.created_at) END ASC,
        CASE WHEN p_sort_by = 'last_active' AND p_sort_dir <> 'asc' THEN COALESCE(p.last_active_at, p.updated_at, p.created_at) END DESC,
        CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'asc' THEN COALESCE(p.display_name, '') END ASC,
        CASE WHEN p_sort_by = 'name' AND p_sort_dir <> 'asc' THEN COALESCE(p.display_name, '') END DESC,
        CASE WHEN p_sort_by = 'created_at' AND p_sort_dir = 'asc' THEN p.created_at END ASC,
        p.created_at DESC
      LIMIT v_limit
      OFFSET v_offset
    ) sub;

  RETURN jsonb_build_object(
    'students', v_rows,
    'total', v_total,
    'page', GREATEST(COALESCE(p_page, 1), 1),
    'page_size', v_limit,
    'pii_masked', NOT v_can_view_pii,
    'caller_role', v_role
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.crm_search_students(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
