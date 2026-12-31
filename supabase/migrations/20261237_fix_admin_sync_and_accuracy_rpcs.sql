-- ============================================================================
-- Migration: 20261237_fix_admin_sync_and_accuracy_rpcs.sql
-- Purpose:
--   Fix verified Admin Panel missing/slow/wrong-data RPC bugs:
--   1. get_feature_adoption(p_days):
--      Read active public.feature_usage + user_activity_log ('quiz_complete')
--      instead of dead event names that had 0 rows; exclude admin/staff IDs.
--   2. get_top_active_users(p_limit, p_days):
--      Exclude admin/staff IDs, deduplicate attempts vs quiz_attempts dual-writes
--      (prefer attempts when matching user+date), and include user_activity_logs
--      in last_active.
--   3. get_subject_analytics(p_days):
--      Include both attempts and non-duplicated quiz_attempts; exclude admins.
--   4. get_site_traffic_summary(p_days):
--      Return both app_download_clicks and app_downloads (client compatibility)
--      and guard ::bigint JSON casts against non-numeric/null values.
--   5. crm_get_student_360(p_user_id):
--      Deduplicate attempts vs quiz_attempts (eliminating 2x double-counting)
--      and add attempt_summary.today_questions (IST Asia/Kolkata).
-- ============================================================================

-- 1) get_feature_adoption(p_days)
CREATE OR REPLACE FUNCTION public.get_feature_adoption(p_days integer DEFAULT 30)
RETURNS TABLE(feature_name text, feature_label text, unique_users bigint, adoption_pct numeric)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_days integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
  v_since_ts timestamptz := now() - make_interval(days => v_days);
  v_since_date date := (now() AT TIME ZONE 'Asia/Kolkata')::date - GREATEST(v_days - 1, 0);
  v_total_users bigint := 0;
  v_admin_ids uuid[] := ARRAY[]::uuid[];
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
    );

  SELECT COUNT(DISTINCT p.id) INTO v_total_users
  FROM public.profiles p
  WHERE NOT (p.id = ANY(v_admin_ids))
    AND COALESCE(p.last_active_at, p.updated_at, p.created_at) >= v_since_ts;

  IF v_total_users = 0 THEN
    v_total_users := 1;
  END IF;

  RETURN QUERY
  WITH events AS (
    SELECT fu.feature_key::text AS fname, fu.user_id
    FROM public.feature_usage fu
    WHERE fu.usage_date >= v_since_date
      AND fu.user_id IS NOT NULL
      AND NOT (fu.user_id = ANY(v_admin_ids))
      AND COALESCE(fu.usage_count, 0) > 0
    UNION ALL
    SELECT al.event_name::text AS fname, al.user_id
    FROM public.user_activity_log al
    WHERE al.created_at >= v_since_ts
      AND al.user_id IS NOT NULL
      AND NOT (al.user_id = ANY(v_admin_ids))
      AND al.event_name IN (
        'quiz_complete','pyq_paper_view','quiz_start','bookmark_add',
        'search_query','tab_view_tests','tab_view_ai','tab_view_profile'
      )
  )
  SELECT
    e.fname AS feature_name,
    CASE e.fname
      WHEN 'quiz_complete'    THEN 'Quiz Complete'
      WHEN 'pyq_paper_view'   THEN 'PYQ Vault'
      WHEN 'quiz_start'       THEN 'Quiz/Practice'
      WHEN 'bookmark_add'     THEN 'Bookmarks'
      WHEN 'search_query'     THEN 'Search'
      WHEN 'tab_view_tests'   THEN 'Live Tests'
      WHEN 'tab_view_ai'      THEN 'AI Tutor'
      WHEN 'tab_view_profile' THEN 'Profile'
      ELSE initcap(replace(e.fname, '_', ' '))
    END::text AS feature_label,
    COUNT(DISTINCT e.user_id)::bigint AS unique_users,
    LEAST(100.0, ROUND(COUNT(DISTINCT e.user_id) * 100.0 / v_total_users, 1)) AS adoption_pct
  FROM events e
  GROUP BY e.fname
  ORDER BY unique_users DESC, e.fname ASC;
END;
$function$;

-- 2) get_top_active_users(p_limit, p_days)
CREATE OR REPLACE FUNCTION public.get_top_active_users(p_limit integer DEFAULT 50, p_days integer DEFAULT 30)
RETURNS TABLE(
  user_id uuid,
  user_email text,
  user_name text,
  district text,
  platform text,
  total_attempts bigint,
  avg_score numeric,
  last_active timestamptz,
  total_sessions bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_days integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
  v_since_ts timestamptz := now() - make_interval(days => v_days);
  v_admin_ids uuid[] := ARRAY[]::uuid[];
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
    );

  RETURN QUERY
  WITH att_rows AS (
    SELECT
      a.user_id,
      (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date,
      ROUND(CASE WHEN COALESCE(a.total_questions, 0) > 0
        THEN (COALESCE(a.score, 0)::numeric / a.total_questions) * 100
        ELSE 0 END, 1) AS score_pct,
      a.created_at
    FROM public.attempts a
    WHERE a.created_at >= v_since_ts
      AND a.user_id IS NOT NULL
      AND NOT (a.user_id = ANY(v_admin_ids))
  ),
  att_user_days AS (
    SELECT DISTINCT ar.user_id, ar.day_date FROM att_rows ar
  ),
  qa_only_rows AS (
    SELECT
      q.user_id,
      (q.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date,
      COALESCE(q.score_pct, 0)::numeric AS score_pct,
      q.created_at
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_since_ts
      AND q.user_id IS NOT NULL
      AND NOT (q.user_id = ANY(v_admin_ids))
      AND NOT EXISTS (
        SELECT 1 FROM att_user_days aud
        WHERE aud.user_id = q.user_id
          AND aud.day_date = (q.created_at AT TIME ZONE 'Asia/Kolkata')::date
      )
  ),
  dedup_attempts AS (
    SELECT ar.user_id, ar.score_pct, ar.created_at FROM att_rows ar
    UNION ALL
    SELECT qo.user_id, qo.score_pct, qo.created_at FROM qa_only_rows qo
  ),
  attempt_stats AS (
    SELECT
      da.user_id,
      COUNT(*)::bigint AS total_attempts,
      ROUND(AVG(da.score_pct), 1)::numeric AS avg_score,
      MAX(da.created_at) AS last_attempt_at
    FROM dedup_attempts da
    GROUP BY da.user_id
  ),
  session_stats AS (
    SELECT
      us.user_id,
      COUNT(DISTINCT us.id)::bigint AS total_sessions,
      MAX(us.started_at) AS last_session_at,
      (ARRAY_AGG(us.platform ORDER BY us.started_at DESC))[1]::text AS latest_platform
    FROM public.user_sessions us
    WHERE us.started_at >= v_since_ts
      AND us.user_id IS NOT NULL
      AND NOT (us.user_id = ANY(v_admin_ids))
    GROUP BY us.user_id
  ),
  activity_stats AS (
    SELECT
      ual.user_id,
      MAX(ual.started_at) AS last_activity_at
    FROM public.user_activity_logs ual
    WHERE ual.started_at >= v_since_ts
      AND ual.user_id IS NOT NULL
      AND NOT (ual.user_id = ANY(v_admin_ids))
    GROUP BY ual.user_id
  )
  SELECT
    p.id AS user_id,
    COALESCE(p.email, '')::text AS user_email,
    COALESCE(p.display_name, 'Student')::text AS user_name,
    COALESCE(p.target_exam, '—')::text AS district,
    COALESCE(ss.latest_platform, NULLIF(p.signup_platform, ''), 'web')::text AS platform,
    COALESCE(ast.total_attempts, 0)::bigint AS total_attempts,
    COALESCE(ast.avg_score, 0)::numeric AS avg_score,
    GREATEST(
      COALESCE(p.last_active_at, p.updated_at, p.created_at),
      COALESCE(ast.last_attempt_at, p.created_at),
      COALESCE(ss.last_session_at, p.created_at),
      COALESCE(acts.last_activity_at, p.created_at)
    ) AS last_active,
    COALESCE(ss.total_sessions, 0)::bigint AS total_sessions
  FROM public.profiles p
  LEFT JOIN attempt_stats ast ON ast.user_id = p.id
  LEFT JOIN session_stats ss ON ss.user_id = p.id
  LEFT JOIN activity_stats acts ON acts.user_id = p.id
  WHERE NOT (p.id = ANY(v_admin_ids))
  ORDER BY total_attempts DESC, last_active DESC NULLS LAST
  LIMIT v_limit;
END;
$function$;

-- 3) get_subject_analytics(p_days)
CREATE OR REPLACE FUNCTION public.get_subject_analytics(p_days integer DEFAULT 30)
RETURNS TABLE(subject text, total_attempts bigint, avg_score numeric, weak_pct numeric, unique_students bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_days integer := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
  v_since_ts timestamptz := now() - make_interval(days => v_days);
  v_admin_ids uuid[] := ARRAY[]::uuid[];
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
    );

  RETURN QUERY
  WITH att_rows AS (
    SELECT
      COALESCE(NULLIF(TRIM(a.subject_id), ''), 'General')::text AS subject,
      a.user_id,
      (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date,
      CASE WHEN COALESCE(a.total_questions, 0) > 0
        THEN (COALESCE(a.score, 0)::numeric / a.total_questions) * 100
        ELSE 0 END AS score_pct
    FROM public.attempts a
    WHERE a.created_at >= v_since_ts
      AND a.user_id IS NOT NULL
      AND NOT (a.user_id = ANY(v_admin_ids))
      AND COALESCE(a.total_questions, 0) > 0
  ),
  att_user_days AS (
    SELECT DISTINCT ar.user_id, ar.day_date FROM att_rows ar
  ),
  qa_rows AS (
    SELECT
      COALESCE(NULLIF(TRIM(qa.subject), ''), 'General')::text AS subject,
      qa.user_id,
      COALESCE(qa.score_pct, 0)::numeric AS score_pct
    FROM public.quiz_attempts qa
    WHERE qa.created_at >= v_since_ts
      AND qa.user_id IS NOT NULL
      AND NOT (qa.user_id = ANY(v_admin_ids))
      AND qa.subject IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM att_user_days aud
        WHERE aud.user_id = qa.user_id
          AND aud.day_date = (qa.created_at AT TIME ZONE 'Asia/Kolkata')::date
      )
  ),
  combined AS (
    SELECT ar.subject, ar.user_id, ar.score_pct FROM att_rows ar
    UNION ALL
    SELECT qr.subject, qr.user_id, qr.score_pct FROM qa_rows qr
  )
  SELECT
    c.subject,
    COUNT(*)::bigint AS total_attempts,
    ROUND(AVG(c.score_pct), 1)::numeric AS avg_score,
    ROUND(COUNT(*) FILTER (WHERE c.score_pct < 50) * 100.0 / NULLIF(COUNT(*), 0), 1)::numeric AS weak_pct,
    COUNT(DISTINCT c.user_id)::bigint AS unique_students
  FROM combined c
  GROUP BY c.subject
  ORDER BY total_attempts DESC;
END;
$function$;

-- 4) get_site_traffic_summary(p_days)
CREATE OR REPLACE FUNCTION public.get_site_traffic_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
  v_raw TEXT;
  v_val BIGINT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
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
    IF r.hourly_distribution IS NOT NULL AND jsonb_typeof(r.hourly_distribution) = 'object' THEN
      FOR k IN SELECT jsonb_object_keys(r.hourly_distribution)
      LOOP
        v_raw := r.hourly_distribution->>k;
        v_val := CASE WHEN v_raw ~ '^[0-9]+$' THEN v_raw::bigint ELSE 0 END;
        v_aggregated_hours := jsonb_set(
          v_aggregated_hours,
          ARRAY[k],
          to_jsonb(coalesce((v_aggregated_hours->>k)::bigint, 0) + v_val)
        );
      END LOOP;
    END IF;

    IF r.district_distribution IS NOT NULL AND jsonb_typeof(r.district_distribution) = 'object' THEN
      FOR k IN SELECT jsonb_object_keys(r.district_distribution)
      LOOP
        v_raw := r.district_distribution->>k;
        v_val := CASE WHEN v_raw ~ '^[0-9]+$' THEN v_raw::bigint ELSE 0 END;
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
    'app_downloads', v_app_downloads,
    'hourly_distribution', v_aggregated_hours,
    'district_distribution', v_aggregated_districts
  );
END;
$function$;

-- 5) crm_get_student_360(p_user_id)
CREATE OR REPLACE FUNCTION public.crm_get_student_360(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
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
  v_today_q BIGINT := 0;
  v_today_start TIMESTAMPTZ := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
  v_tomorrow_start TIMESTAMPTZ := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + interval '1 day') AT TIME ZONE 'Asia/Kolkata';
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
    -- Deduplicate dual-writes: prefer attempts when a matching quiz_attempts row
    -- exists for the same student + IST day + total questions.
    WITH att_base AS (
      SELECT
        id::text,
        COALESCE(topic_id, 'Practice Quiz') AS title,
        COALESCE(subject_id, 'General') AS subject,
        NULL::text AS exam_type,
        COALESCE(total_questions, 0) AS total_q,
        COALESCE(score, 0) AS correct_q,
        GREATEST(0, COALESCE(total_questions, 0) - COALESCE(score, 0)) AS wrong_q,
        ROUND(CASE WHEN COALESCE(total_questions, 0) > 0 THEN (COALESCE(score, 0)::numeric / total_questions) * 100 ELSE 0 END, 1) AS score_pct,
        COALESCE(time_spent_seconds, 0) AS duration_sec,
        'web'::text AS platform,
        created_at,
        (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date
      FROM public.attempts
      WHERE user_id = p_user_id
    ),
    qa_dedup AS (
      SELECT
        q.id::text,
        COALESCE(q.topic_name, q.topic_id, 'Practice') AS title,
        COALESCE(q.subject, 'General') AS subject,
        q.exam_type,
        COALESCE(q.total_q, 0) AS total_q,
        COALESCE(q.correct_q, 0) AS correct_q,
        COALESCE(q.wrong_q, 0) AS wrong_q,
        COALESCE(q.score_pct, 0) AS score_pct,
        COALESCE(q.duration_sec, 0) AS duration_sec,
        COALESCE(q.platform, 'web') AS platform,
        q.created_at
      FROM public.quiz_attempts q
      WHERE q.user_id = p_user_id
        AND NOT EXISTS (
          SELECT 1 FROM att_base ab
          WHERE ab.day_date = (q.created_at AT TIME ZONE 'Asia/Kolkata')::date
            AND ABS(EXTRACT(EPOCH FROM (ab.created_at - q.created_at))) <= 120
        )
    ),
    merged AS (
      SELECT id, title, subject, exam_type, total_q, correct_q, wrong_q, score_pct, duration_sec, platform, created_at FROM att_base
      UNION ALL
      SELECT id, title, subject, exam_type, total_q, correct_q, wrong_q, score_pct, duration_sec, platform, created_at FROM qa_dedup
    )
    SELECT
      COALESCE((SELECT jsonb_agg(row_to_json(m)) FROM (SELECT * FROM merged ORDER BY created_at DESC LIMIT 50) m), '[]'::jsonb),
      COUNT(*),
      COALESCE(SUM(correct_q), 0),
      COALESCE(SUM(total_q), 0),
      COALESCE(SUM(total_q) FILTER (WHERE created_at >= v_today_start AND created_at < v_tomorrow_start), 0)
    INTO v_practice, v_attempts_count, v_correct_sum, v_total_q_sum, v_today_q
    FROM merged;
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
    v_today_q := v_today_q + COALESCE((
      SELECT SUM(GREATEST(0, COALESCE(correct_count, 0) + COALESCE(wrong_count, 0)))
      FROM public.live_test_submissions
      WHERE user_id::text = p_user_id::text
        AND submitted_at >= v_today_start AND submitted_at < v_tomorrow_start
    ), 0);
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
      'today_questions', v_today_q,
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
$function$;

GRANT EXECUTE ON FUNCTION public.get_feature_adoption(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_top_active_users(integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_subject_analytics(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_site_traffic_summary(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.crm_get_student_360(uuid) TO authenticated;
