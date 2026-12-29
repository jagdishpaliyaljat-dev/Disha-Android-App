-- Phase 1: Hybrid Local-First attempts storage
-- 1. Add slim scalar `mode` column to public.attempts so RPCs no longer need
--    answers->'_student_meta'->>'mode' for practice/test/pyq breakdown.
-- 2. Backfill `mode` on existing rows that still carry _student_meta.mode.
-- 3. Shorten transitional answers JSON nulling window in cleanup_old_telemetry_logs()
--    from 14 days to 3 days (old APKs still work cleanly via dual-read).
-- 4. Update all 4 RPCs that previously unpacked attempts.answers via jsonb_each:
--      - public.get_weekly_leaderboard(date, text, integer)
--      - public.get_aspirant_public_profile(uuid, date)
--      - public.get_admin_live_velocity_metrics(text, integer)
--      - public.get_admin_telemetry_summary()
--    Each RPC keeps legacy jsonb_each support ONLY for historical rows that still
--    have non-empty question entries in `answers`, and uses fast scalar columns
--    (`total_questions`, `score`, `mode`) for new slim rows (`answers IS NULL`).

ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS mode TEXT
  CHECK (mode IS NULL OR mode IN ('practice', 'test', 'pyq', 'live', 'full_exam'));

-- Backfill mode from _student_meta.mode on existing rows (safe idempotent update)
UPDATE public.attempts
SET mode = answers->'_student_meta'->>'mode'
WHERE mode IS NULL
  AND answers IS NOT NULL
  AND jsonb_typeof(answers) = 'object'
  AND answers->'_student_meta'->>'mode' IN ('practice', 'test', 'pyq', 'live', 'full_exam');

-- Tighten transitional answers nulling window (14d -> 3d) while keeping 30d rollup intact
CREATE OR REPLACE FUNCTION private.cleanup_old_telemetry_logs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private'
AS $function$
begin
  delete from public.user_sessions
  where started_at < now() - interval '7 days';

  delete from public.ai_telemetry
  where created_at < now() - interval '7 days';

  delete from public.user_activity_logs
  where started_at < now() - interval '7 days';

  delete from public.user_direct_notifications
  where created_at < now() - interval '14 days';

  delete from public.notification_delivery_queue
  where created_at < now() - interval '14 days';

  if to_regclass('public.battle_telemetry') is not null then
    execute $q$
      delete from public.battle_telemetry
      where created_at < now() - interval '14 days'
    $q$;
  end if;

  if to_regclass('public.admob_request_telemetry') is not null then
    execute $q$
      delete from public.admob_request_telemetry
      where metric_date < current_date - 30
    $q$;
  end if;

  if to_regclass('public.admob_daily_metrics') is not null then
    execute $q$
      delete from public.admob_daily_metrics
      where metric_date < current_date - 90
    $q$;
  end if;

  if to_regclass('public.quota_consumption_idempotency') is not null then
    execute $q$
      delete from public.quota_consumption_idempotency
      where created_at < now() - interval '7 days'
    $q$;
  end if;

  -- Null heavy per-question JSON after 3 days (device IndexedDB keeps full history)
  update public.attempts
  set answers = NULL
  where created_at < now() - interval '3 days'
    and answers is not null;

  delete from public.attempts
  where user_id is null
    and created_at < now() - interval '7 days';

  with old_attempts as (
    delete from public.attempts
    where user_id is not null
      and created_at < now() - interval '30 days'
    returning user_id,
      coalesce(subject_id, '') as subject_id,
      coalesce(topic_id, '') as topic_id,
      coalesce(score, 0) as score,
      coalesce(total_questions, 0) as total_questions,
      coalesce(time_spent_seconds, 0) as time_spent_seconds,
      created_at
  ),
  agg as (
    select
      user_id,
      subject_id,
      topic_id,
      count(*)::integer as total_attempts,
      sum(score)::integer as total_score,
      sum(total_questions)::integer as total_questions,
      sum(time_spent_seconds)::integer as total_time_seconds,
      max(created_at) as last_attempt_at
    from old_attempts
    group by user_id, subject_id, topic_id
  )
  insert into public.user_topic_stats_rollup (
    user_id, subject_id, topic_id,
    total_attempts, total_score, total_questions, total_time_seconds,
    last_attempt_at, updated_at
  )
  select
    user_id, subject_id, topic_id,
    total_attempts, total_score, total_questions, total_time_seconds,
    last_attempt_at, now()
  from agg
  on conflict (user_id, subject_id, topic_id) do update set
    total_attempts = public.user_topic_stats_rollup.total_attempts + excluded.total_attempts,
    total_score = public.user_topic_stats_rollup.total_score + excluded.total_score,
    total_questions = public.user_topic_stats_rollup.total_questions + excluded.total_questions,
    total_time_seconds = public.user_topic_stats_rollup.total_time_seconds + excluded.total_time_seconds,
    last_attempt_at = greatest(public.user_topic_stats_rollup.last_attempt_at, excluded.last_attempt_at),
    updated_at = now();
end;
$function$;

-- 1) Dual-read get_weekly_leaderboard(date, text, integer)
CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(
  p_week_start date DEFAULT NULL::date,
  p_period text DEFAULT 'week'::text,
  p_limit integer DEFAULT 100
)
RETURNS TABLE(
  rank integer,
  user_id uuid,
  user_name text,
  user_photo text,
  target_exam text,
  week_id text,
  total_attempted integer,
  total_correct integer,
  average_accuracy numeric,
  total_points integer,
  streak_days integer,
  active_days integer,
  updated_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_period TEXT := lower(COALESCE(NULLIF(btrim(p_period), ''), 'week'));
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
  v_cur_monday DATE := date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_week_monday DATE;
  v_start_ts TIMESTAMPTZ;
  v_end_ts TIMESTAMPTZ;
  v_week_id TEXT;
BEGIN
  IF v_period = 'all_time' THEN
    v_start_ts := NULL;
    v_end_ts := NULL;
    v_week_id := 'all_time';
  ELSIF v_period = 'last_week' THEN
    v_week_monday := COALESCE(p_week_start, v_cur_monday) - 7;
    v_start_ts := (v_week_monday::timestamp) AT TIME ZONE 'Asia/Kolkata';
    v_end_ts := ((v_week_monday + 7)::timestamp) AT TIME ZONE 'Asia/Kolkata';
    v_week_id := to_char(v_week_monday, 'YYYY-MM-DD');
  ELSE
    v_week_monday := date_trunc('week', COALESCE(p_week_start, v_cur_monday)::timestamp)::date;
    v_start_ts := (v_week_monday::timestamp) AT TIME ZONE 'Asia/Kolkata';
    v_end_ts := ((v_week_monday + 7)::timestamp) AT TIME ZONE 'Asia/Kolkata';
    v_week_id := to_char(v_week_monday, 'YYYY-MM-DD');
  END IF;

  RETURN QUERY
  WITH excluded_users AS (
    SELECT p.id
    FROM public.profiles p
    WHERE lower(COALESCE(p.role, '')) IN (
        'admin', 'super_admin', 'student_support', 'support_agent',
        'finance_manager', 'content_manager', 'content_reviewer',
        'sme_teacher', 'readonly_analyst'
      )
      OR lower(COALESCE(p.staff_role, '')) IN (
        'admin', 'super_admin', 'student_support', 'support_agent',
        'finance_manager', 'content_manager', 'content_reviewer',
        'sme_teacher', 'readonly_analyst'
      )
      OR lower(COALESCE(p.email, '')) IN (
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
      OR COALESCE(p.blocked, false) = true
      OR COALESCE(p.deletion_status, 'none') <> 'none'
    UNION
    SELECT b.user_id::uuid
    FROM public.leaderboard_bans b
    WHERE b.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ),
  raw_legacy AS (
    SELECT
      a.user_id,
      kv.key AS q_key,
      (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS att_date,
      a.created_at,
      CASE
        WHEN jsonb_typeof(kv.value) = 'object' AND kv.value ? 'isCorrect'
          THEN lower(COALESCE(kv.value->>'isCorrect', 'false')) = 'true'
        WHEN COALESCE(a.total_questions, 1) = 1
          THEN COALESCE(a.score, 0) > 0
        ELSE false
      END AS is_correct
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.user_id IS NOT NULL
      AND a.answers IS NOT NULL
      AND jsonb_typeof(a.answers) = 'object'
      AND (v_start_ts IS NULL OR a.created_at >= v_start_ts)
      AND (v_end_ts IS NULL OR a.created_at < v_end_ts)
      AND a.user_id NOT IN (SELECT id FROM excluded_users)
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND COALESCE(kv.value->>'selectedOption', '') IN ('E', '4'))
      )
  ),
  dedup_legacy AS (
    SELECT r.user_id, r.q_key, bool_or(r.is_correct) AS is_correct, max(r.created_at) AS last_at
    FROM raw_legacy r
    GROUP BY r.user_id, r.q_key
  ),
  legacy_agg AS (
    SELECT
      d.user_id,
      count(*)::integer AS attempted,
      count(*) FILTER (WHERE d.is_correct)::integer AS correct,
      max(d.last_at) AS last_at
    FROM dedup_legacy d
    GROUP BY d.user_id
  ),
  slim_agg AS (
    SELECT
      a.user_id,
      sum(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200))::integer AS attempted,
      sum(LEAST(GREATEST(COALESCE(a.score, 0), 0), LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)))::integer AS correct,
      max(a.created_at) AS last_at
    FROM public.attempts a
    WHERE a.user_id IS NOT NULL
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
      AND (v_start_ts IS NULL OR a.created_at >= v_start_ts)
      AND (v_end_ts IS NULL OR a.created_at < v_end_ts)
      AND a.user_id NOT IN (SELECT id FROM excluded_users)
      AND COALESCE(a.total_questions, 0) > 0
    GROUP BY a.user_id
  ),
  active_by_user AS (
    SELECT u.user_id, count(DISTINCT u.att_date)::integer AS active_days
    FROM (
      SELECT r.user_id, r.att_date FROM raw_legacy r
      UNION
      SELECT a.user_id, (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS att_date
      FROM public.attempts a
      WHERE a.user_id IS NOT NULL
        AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
        AND (v_start_ts IS NULL OR a.created_at >= v_start_ts)
        AND (v_end_ts IS NULL OR a.created_at < v_end_ts)
        AND a.user_id NOT IN (SELECT id FROM excluded_users)
        AND COALESCE(a.total_questions, 0) > 0
    ) u
    GROUP BY u.user_id
  ),
  agg AS (
    SELECT
      COALESCE(l.user_id, s.user_id) AS user_id,
      (COALESCE(l.attempted, 0) + COALESCE(s.attempted, 0))::integer AS total_attempted,
      (COALESCE(l.correct, 0) + COALESCE(s.correct, 0))::integer AS total_correct,
      GREATEST(COALESCE(l.last_at, '-infinity'::timestamptz), COALESCE(s.last_at, '-infinity'::timestamptz)) AS updated_at
    FROM legacy_agg l
    FULL OUTER JOIN slim_agg s ON s.user_id = l.user_id
    WHERE (COALESCE(l.attempted, 0) + COALESCE(s.attempted, 0)) > 0
  ),
  ranked AS (
    SELECT
      row_number() OVER (
        ORDER BY (agg.total_correct * 10) DESC,
                 CASE WHEN agg.total_attempted > 0 THEN agg.total_correct::numeric / agg.total_attempted ELSE 0 END DESC,
                 agg.total_attempted DESC,
                 public._lb_safe_display_name(p.display_name) ASC
      )::integer AS rk,
      agg.user_id,
      public._lb_safe_display_name(p.display_name) AS user_name,
      NULLIF(btrim(p.photo_url), '') AS user_photo,
      COALESCE(NULLIF(btrim(p.target_exam), ''), 'Competitive Exams') AS target_exam,
      v_week_id AS week_id,
      agg.total_attempted,
      agg.total_correct,
      ROUND(
        CASE WHEN agg.total_attempted > 0
          THEN (agg.total_correct::numeric * 100.0) / agg.total_attempted::numeric
          ELSE 0
        END,
        1
      )::numeric(5,2) AS average_accuracy,
      (agg.total_correct * 10)::integer AS total_points,
      GREATEST(0, COALESCE(p.streak_days, 0))::integer AS streak_days,
      COALESCE(abu.active_days, 1)::integer AS active_days,
      agg.updated_at
    FROM agg
    INNER JOIN public.profiles p ON p.id = agg.user_id
    LEFT JOIN active_by_user abu ON abu.user_id = agg.user_id
  )
  SELECT
    ranked.rk, ranked.user_id, ranked.user_name, ranked.user_photo, ranked.target_exam,
    ranked.week_id, ranked.total_attempted, ranked.total_correct, ranked.average_accuracy,
    ranked.total_points, ranked.streak_days, ranked.active_days, ranked.updated_at
  FROM ranked
  ORDER BY ranked.rk ASC
  LIMIT v_limit;
END;
$function$;

-- 2) Dual-read get_aspirant_public_profile(uuid, date)
CREATE OR REPLACE FUNCTION public.get_aspirant_public_profile(
  p_user_id uuid,
  p_week_start date DEFAULT NULL::date
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_cur_monday DATE := date_trunc('week', now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_week_monday DATE := date_trunc('week', COALESCE(p_week_start, v_cur_monday)::timestamp)::date;
  v_week_start_ts TIMESTAMPTZ := (v_week_monday::timestamp) AT TIME ZONE 'Asia/Kolkata';
  v_week_end_ts TIMESTAMPTZ := ((v_week_monday + 7)::timestamp) AT TIME ZONE 'Asia/Kolkata';
  v_today_ist DATE := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  v_7d_start_ts TIMESTAMPTZ := ((v_today_ist - 6)::timestamp) AT TIME ZONE 'Asia/Kolkata';
  v_profile RECORD;
  v_weekly_stats JSONB;
  v_alltime_stats JSONB;
  v_subjects JSONB;
  v_weekly_subjects JSONB;
  v_daily_activity JSONB;
  v_recent_quizzes JSONB;
  v_weekly_rank INTEGER := NULL;
  v_weekly_participants INTEGER := 0;
  v_alltime_rank INTEGER := NULL;
  v_alltime_participants INTEGER := 0;
  v_week_quizzes INTEGER := 0;
  v_alltime_quizzes INTEGER := 0;
  v_live_tests_count INTEGER := 0;
BEGIN
  IF p_user_id IS NULL OR public._lb_is_excluded_profile(p_user_id) THEN
    RETURN NULL;
  END IF;

  SELECT
    p.id,
    public._lb_safe_display_name(p.display_name) AS user_name,
    NULLIF(btrim(p.photo_url), '') AS user_photo,
    COALESCE(NULLIF(btrim(p.target_exam), ''), 'Competitive Exams') AS target_exam,
    GREATEST(0, COALESCE(p.streak_days, 0))::integer AS streak_days,
    GREATEST(1, COALESCE(p.daily_goal_questions, 30))::integer AS daily_goal_questions,
    p.created_at
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT MAX(CASE WHEN lb.user_id = p_user_id THEN lb.rank ELSE NULL END), COUNT(*)::integer
  INTO v_weekly_rank, v_weekly_participants
  FROM public.get_weekly_leaderboard(v_week_monday, 'week', 200) lb;

  SELECT MAX(CASE WHEN lb.user_id = p_user_id THEN lb.rank ELSE NULL END), COUNT(*)::integer
  INTO v_alltime_rank, v_alltime_participants
  FROM public.get_weekly_leaderboard(NULL, 'all_time', 200) lb;

  SELECT
    COUNT(*) FILTER (WHERE q.created_at >= v_week_start_ts AND q.created_at < v_week_end_ts)::integer,
    COUNT(*)::integer
  INTO v_week_quizzes, v_alltime_quizzes
  FROM public.quiz_attempts q
  WHERE q.user_id = p_user_id
    AND (COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0)) > 0;

  SELECT COUNT(*)::integer INTO v_live_tests_count
  FROM public.live_test_submissions s
  WHERE s.user_id = p_user_id::text;

  WITH legacy_raw AS (
    SELECT
      a.id AS attempt_id,
      a.topic_id,
      a.created_at,
      (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS att_date,
      COALESCE(GREATEST(0, a.time_spent_seconds), 0) AS time_spent_seconds,
      kv.key AS q_key,
      CASE
        WHEN jsonb_typeof(kv.value) = 'object' AND kv.value ? 'isCorrect'
          THEN lower(COALESCE(kv.value->>'isCorrect', 'false')) = 'true'
        WHEN COALESCE(a.total_questions, 1) = 1
          THEN COALESCE(a.score, 0) > 0
        ELSE false
      END AS is_correct
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.user_id = p_user_id
      AND a.answers IS NOT NULL
      AND jsonb_typeof(a.answers) = 'object'
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (
        kv.value::text IN ('"E"', '"4"')
        OR (jsonb_typeof(kv.value) = 'object' AND COALESCE(kv.value->>'selectedOption', '') IN ('E', '4'))
      )
  ),
  slim_raw AS (
    SELECT
      a.id AS attempt_id,
      a.topic_id,
      a.created_at,
      (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS att_date,
      COALESCE(GREATEST(0, a.time_spent_seconds), 0) AS time_spent_seconds,
      LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)::integer AS attempted_q,
      LEAST(GREATEST(COALESCE(a.score, 0), 0), LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200))::integer AS correct_q
    FROM public.attempts a
    WHERE a.user_id = p_user_id
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
      AND COALESCE(a.total_questions, 0) > 0
  ),
  week_legacy AS (
    SELECT r.q_key, bool_or(r.is_correct) AS is_correct
    FROM legacy_raw r
    WHERE r.created_at >= v_week_start_ts AND r.created_at < v_week_end_ts
    GROUP BY r.q_key
  ),
  all_legacy AS (
    SELECT r.q_key, bool_or(r.is_correct) AS is_correct
    FROM legacy_raw r
    GROUP BY r.q_key
  ),
  week_slim AS (
    SELECT COALESCE(sum(s.attempted_q), 0)::integer AS att, COALESCE(sum(s.correct_q), 0)::integer AS cor
    FROM slim_raw s
    WHERE s.created_at >= v_week_start_ts AND s.created_at < v_week_end_ts
  ),
  all_slim AS (
    SELECT COALESCE(sum(s.attempted_q), 0)::integer AS att, COALESCE(sum(s.correct_q), 0)::integer AS cor
    FROM slim_raw s
  ),
  week_totals AS (
    SELECT
      ((SELECT COUNT(*)::integer FROM week_legacy) + (SELECT att FROM week_slim)) AS att,
      ((SELECT COUNT(*) FILTER (WHERE is_correct)::integer FROM week_legacy) + (SELECT cor FROM week_slim)) AS cor,
      (SELECT COALESCE(sum(sec), 0)::integer FROM (
        SELECT DISTINCT r.attempt_id, LEAST(r.time_spent_seconds, 3600) AS sec FROM legacy_raw r WHERE r.created_at >= v_week_start_ts AND r.created_at < v_week_end_ts
        UNION ALL
        SELECT s.attempt_id, LEAST(s.time_spent_seconds, 3600) AS sec FROM slim_raw s WHERE s.created_at >= v_week_start_ts AND s.created_at < v_week_end_ts
      ) t) AS total_sec,
      (SELECT COUNT(DISTINCT d)::integer FROM (
        SELECT r.att_date AS d FROM legacy_raw r WHERE r.created_at >= v_week_start_ts AND r.created_at < v_week_end_ts
        UNION
        SELECT s.att_date AS d FROM slim_raw s WHERE s.created_at >= v_week_start_ts AND s.created_at < v_week_end_ts
      ) dd) AS active_days
  ),
  all_totals AS (
    SELECT
      ((SELECT COUNT(*)::integer FROM all_legacy) + (SELECT att FROM all_slim)) AS att,
      ((SELECT COUNT(*) FILTER (WHERE is_correct)::integer FROM all_legacy) + (SELECT cor FROM all_slim)) AS cor,
      (SELECT COALESCE(sum(sec), 0)::integer FROM (
        SELECT DISTINCT r.attempt_id, LEAST(r.time_spent_seconds, 3600) AS sec FROM legacy_raw r
        UNION ALL
        SELECT s.attempt_id, LEAST(s.time_spent_seconds, 3600) AS sec FROM slim_raw s
      ) t) AS total_sec,
      (SELECT COUNT(DISTINCT d)::integer FROM (
        SELECT r.att_date AS d FROM legacy_raw r
        UNION
        SELECT s.att_date AS d FROM slim_raw s
      ) dd) AS active_days
  )
  SELECT
    jsonb_build_object(
      'rank', v_weekly_rank,
      'totalParticipants', v_weekly_participants,
      'totalAttempted', wt.att,
      'totalCorrect', wt.cor,
      'totalWrong', GREATEST(0, wt.att - wt.cor),
      'averageAccuracy', ROUND(CASE WHEN wt.att > 0 THEN (wt.cor::numeric * 100.0) / wt.att::numeric ELSE 0 END, 1),
      'totalPoints', wt.cor * 10,
      'activeDays', wt.active_days,
      'timeSpentSeconds', wt.total_sec,
      'quizzesCompleted', v_week_quizzes
    ),
    jsonb_build_object(
      'rank', v_alltime_rank,
      'totalParticipants', v_alltime_participants,
      'totalAttempted', at.att,
      'totalCorrect', at.cor,
      'totalWrong', GREATEST(0, at.att - at.cor),
      'averageAccuracy', ROUND(CASE WHEN at.att > 0 THEN (at.cor::numeric * 100.0) / at.att::numeric ELSE 0 END, 1),
      'totalPoints', at.cor * 10,
      'activeDays', at.active_days,
      'timeSpentSeconds', at.total_sec,
      'quizzesCompleted', v_alltime_quizzes,
      'liveTestsCount', v_live_tests_count
    )
  INTO v_weekly_stats, v_alltime_stats
  FROM week_totals wt, all_totals at;

  WITH subj_rows AS (
    SELECT subject_name, count(*)::integer AS attempted, count(*) FILTER (WHERE is_correct)::integer AS correct
    FROM (
      SELECT
        COALESCE(NULLIF(btrim(s.name), ''), NULLIF(btrim(t.name), ''), 'General Practice') AS subject_name,
        kv.key AS q_key,
        bool_or(
          CASE
            WHEN jsonb_typeof(kv.value) = 'object' AND kv.value ? 'isCorrect'
              THEN lower(COALESCE(kv.value->>'isCorrect', 'false')) = 'true'
            WHEN COALESCE(a.total_questions, 1) = 1
              THEN COALESCE(a.score, 0) > 0
            ELSE false
          END
        ) AS is_correct
      FROM public.attempts a
      LEFT JOIN public.topics t ON t.id = a.topic_id
      LEFT JOIN public.subjects s ON s.id = t.subject_id
      CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
      WHERE a.user_id = p_user_id
        AND a.answers IS NOT NULL
        AND jsonb_typeof(a.answers) = 'object'
        AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
        AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND COALESCE(kv.value->>'selectedOption', '') IN ('E', '4')))
      GROUP BY 1, 2
    ) lq
    GROUP BY subject_name
    UNION ALL
    SELECT
      COALESCE(NULLIF(btrim(s.name), ''), NULLIF(btrim(t.name), ''), NULLIF(btrim(a.subject_id), ''), 'General Practice') AS subject_name,
      sum(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200))::integer AS attempted,
      sum(LEAST(GREATEST(COALESCE(a.score, 0), 0), LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)))::integer AS correct
    FROM public.attempts a
    LEFT JOIN public.topics t ON t.id = a.topic_id
    LEFT JOIN public.subjects s ON s.id = t.subject_id
    WHERE a.user_id = p_user_id
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
      AND COALESCE(a.total_questions, 0) > 0
    GROUP BY 1
  ),
  subj_agg AS (
    SELECT subject_name, sum(attempted)::integer AS attempted, sum(correct)::integer AS correct
    FROM subj_rows
    GROUP BY subject_name
    ORDER BY attempted DESC, correct DESC
    LIMIT 8
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'name', subject_name,
    'attempted', attempted,
    'correct', correct,
    'accuracy', ROUND(CASE WHEN attempted > 0 THEN (correct::numeric * 100.0) / attempted::numeric ELSE 0 END, 1)
  ) ORDER BY attempted DESC, correct DESC), '[]'::jsonb)
  INTO v_subjects FROM subj_agg;

  WITH w_subj_rows AS (
    SELECT subject_name, count(*)::integer AS attempted, count(*) FILTER (WHERE is_correct)::integer AS correct
    FROM (
      SELECT
        COALESCE(NULLIF(btrim(s.name), ''), NULLIF(btrim(t.name), ''), 'General Practice') AS subject_name,
        kv.key AS q_key,
        bool_or(
          CASE
            WHEN jsonb_typeof(kv.value) = 'object' AND kv.value ? 'isCorrect'
              THEN lower(COALESCE(kv.value->>'isCorrect', 'false')) = 'true'
            WHEN COALESCE(a.total_questions, 1) = 1
              THEN COALESCE(a.score, 0) > 0
            ELSE false
          END
        ) AS is_correct
      FROM public.attempts a
      LEFT JOIN public.topics t ON t.id = a.topic_id
      LEFT JOIN public.subjects s ON s.id = t.subject_id
      CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
      WHERE a.user_id = p_user_id
        AND a.created_at >= v_week_start_ts AND a.created_at < v_week_end_ts
        AND a.answers IS NOT NULL
        AND jsonb_typeof(a.answers) = 'object'
        AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
        AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND COALESCE(kv.value->>'selectedOption', '') IN ('E', '4')))
      GROUP BY 1, 2
    ) lq
    GROUP BY subject_name
    UNION ALL
    SELECT
      COALESCE(NULLIF(btrim(s.name), ''), NULLIF(btrim(t.name), ''), NULLIF(btrim(a.subject_id), ''), 'General Practice') AS subject_name,
      sum(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200))::integer AS attempted,
      sum(LEAST(GREATEST(COALESCE(a.score, 0), 0), LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)))::integer AS correct
    FROM public.attempts a
    LEFT JOIN public.topics t ON t.id = a.topic_id
    LEFT JOIN public.subjects s ON s.id = t.subject_id
    WHERE a.user_id = p_user_id
      AND a.created_at >= v_week_start_ts AND a.created_at < v_week_end_ts
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
      AND COALESCE(a.total_questions, 0) > 0
    GROUP BY 1
  ),
  w_subj_agg AS (
    SELECT subject_name, sum(attempted)::integer AS attempted, sum(correct)::integer AS correct
    FROM w_subj_rows
    GROUP BY subject_name
    ORDER BY attempted DESC, correct DESC
    LIMIT 6
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'name', subject_name,
    'attempted', attempted,
    'correct', correct,
    'accuracy', ROUND(CASE WHEN attempted > 0 THEN (correct::numeric * 100.0) / attempted::numeric ELSE 0 END, 1)
  ) ORDER BY attempted DESC, correct DESC), '[]'::jsonb)
  INTO v_weekly_subjects FROM w_subj_agg;

  WITH days AS (
    SELECT d::date AS day_date FROM generate_series(v_today_ist - 6, v_today_ist, interval '1 day') AS d
  ),
  day_rows AS (
    SELECT day_date, count(*)::integer AS attempted, count(*) FILTER (WHERE is_correct)::integer AS correct
    FROM (
      SELECT
        (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date,
        kv.key AS q_key,
        bool_or(
          CASE
            WHEN jsonb_typeof(kv.value) = 'object' AND kv.value ? 'isCorrect'
              THEN lower(COALESCE(kv.value->>'isCorrect', 'false')) = 'true'
            WHEN COALESCE(a.total_questions, 1) = 1
              THEN COALESCE(a.score, 0) > 0
            ELSE false
          END
        ) AS is_correct
      FROM public.attempts a
      CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
      WHERE a.user_id = p_user_id
        AND a.created_at >= v_7d_start_ts
        AND a.answers IS NOT NULL
        AND jsonb_typeof(a.answers) = 'object'
        AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
        AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND COALESCE(kv.value->>'selectedOption', '') IN ('E', '4')))
      GROUP BY 1, 2
    ) ld
    GROUP BY day_date
    UNION ALL
    SELECT
      (a.created_at AT TIME ZONE 'Asia/Kolkata')::date AS day_date,
      sum(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200))::integer AS attempted,
      sum(LEAST(GREATEST(COALESCE(a.score, 0), 0), LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)))::integer AS correct
    FROM public.attempts a
    WHERE a.user_id = p_user_id
      AND a.created_at >= v_7d_start_ts
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
      AND COALESCE(a.total_questions, 0) > 0
    GROUP BY 1
  ),
  day_agg AS (
    SELECT day_date, sum(attempted)::integer AS attempted, sum(correct)::integer AS correct
    FROM day_rows
    GROUP BY day_date
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'date', to_char(days.day_date, 'YYYY-MM-DD'),
    'label', to_char(days.day_date, 'Dy'),
    'attempted', COALESCE(da.attempted, 0),
    'correct', COALESCE(da.correct, 0)
  ) ORDER BY days.day_date ASC), '[]'::jsonb)
  INTO v_daily_activity
  FROM days LEFT JOIN day_agg da ON da.day_date = days.day_date;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'topicName', COALESCE(NULLIF(btrim(rq.topic_name), ''), 'Practice Quiz'),
    'attemptedQ', (COALESCE(rq.correct_q, 0) + COALESCE(rq.wrong_q, 0)),
    'correctQ', COALESCE(rq.correct_q, 0),
    'wrongQ', COALESCE(rq.wrong_q, 0),
    'scorePct', ROUND(COALESCE(rq.score_pct, 0), 1),
    'examType', COALESCE(NULLIF(btrim(rq.exam_type), ''), 'practice'),
    'durationSec', GREATEST(0, COALESCE(rq.duration_sec, 0)),
    'createdAt', rq.created_at
  ) ORDER BY rq.created_at DESC), '[]'::jsonb)
  INTO v_recent_quizzes
  FROM (
    SELECT q.topic_name, q.correct_q, q.wrong_q, q.score_pct, q.exam_type, q.duration_sec, q.created_at
    FROM public.quiz_attempts q
    WHERE q.user_id = p_user_id
      AND (COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0)) > 0
    ORDER BY q.created_at DESC
    LIMIT 5
  ) rq;

  RETURN jsonb_build_object(
    'userId', v_profile.id,
    'userName', v_profile.user_name,
    'userPhoto', v_profile.user_photo,
    'targetExam', v_profile.target_exam,
    'streakDays', v_profile.streak_days,
    'dailyGoalQuestions', v_profile.daily_goal_questions,
    'joinedMonth', to_char(v_profile.created_at AT TIME ZONE 'Asia/Kolkata', 'Mon YYYY'),
    'isCurrentUser', (COALESCE((SELECT auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid) = v_profile.id),
    'weekId', to_char(v_week_monday, 'YYYY-MM-DD'),
    'weekly', v_weekly_stats,
    'allTime', v_alltime_stats,
    'subjects', v_subjects,
    'weeklySubjects', v_weekly_subjects,
    'dailyActivity', v_daily_activity,
    'recentQuizzes', v_recent_quizzes
  );
END;
$function$;

-- 3) Dual-read get_admin_telemetry_summary()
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
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required.';
  END IF;

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  )
  SELECT COUNT(DISTINCT COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
  INTO v_total_students FROM public.profiles p WHERE p.id NOT IN (SELECT id FROM admin_ids);

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  ),
  active_24h_union AS (
    SELECT l.user_id FROM public.user_activity_logs l WHERE l.started_at >= v_since_24h AND l.user_id IS NOT NULL
    UNION SELECT a.user_id FROM public.attempts a WHERE a.created_at >= v_since_24h AND a.user_id IS NOT NULL
    UNION SELECT q.user_id FROM public.quiz_attempts q WHERE q.created_at >= v_since_24h AND q.user_id IS NOT NULL
    UNION SELECT s.user_id::uuid FROM public.live_test_submissions s WHERE s.submitted_at >= v_since_24h AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    UNION SELECT us.user_id FROM public.user_sessions us WHERE us.started_at >= v_since_24h AND us.user_id IS NOT NULL
    UNION SELECT p.id FROM public.profiles p WHERE p.last_active_at >= v_since_24h
  )
  SELECT COUNT(DISTINCT user_id) INTO v_active_24h FROM active_24h_union WHERE user_id NOT IN (SELECT id FROM admin_ids);

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  ),
  att_today_legacy AS (
    SELECT a.user_id, COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND a.answers IS NOT NULL AND jsonb_typeof(a.answers) = 'object'
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4')))
    GROUP BY a.user_id
  ),
  att_today_slim AS (
    SELECT a.user_id, COALESCE(SUM(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)), 0) AS q_cnt
    FROM public.attempts a
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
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

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  ),
  subj_counts AS (
    SELECT subject_id, COUNT(DISTINCT attempt_key) AS cnt
    FROM (
      SELECT DISTINCT
        a.user_id::text || ':' || ((a.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text || ':' || kv.key AS attempt_key,
        COALESCE(NULLIF(TRIM(a.subject_id), ''), 'General Practice') AS subject_id
      FROM public.attempts a
      CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
      WHERE a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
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
    WHERE a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
    GROUP BY 1
    UNION ALL
    SELECT
      COALESCE(NULLIF(TRIM(r.subject_id), ''), 'General Practice') AS subject_id,
      SUM(GREATEST(COALESCE(r.total_questions, 0), 0)) AS cnt
    FROM public.user_topic_stats_rollup r
    WHERE r.user_id NOT IN (SELECT id FROM admin_ids)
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

  SELECT coalesce(jsonb_object_agg(target_exam, cnt), '{}'::jsonb) INTO v_exam_breakdown
  FROM (
    SELECT coalesce(nullif(trim(target_exam), ''), 'General') AS target_exam, count(*) AS cnt
    FROM public.profiles
    WHERE LOWER(COALESCE(role, '')) NOT IN ('admin', 'super_admin')
      AND LOWER(COALESCE(staff_role, '')) NOT IN ('admin', 'super_admin')
    GROUP BY 1 ORDER BY cnt DESC LIMIT 8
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

-- 4) Dual-read get_admin_live_velocity_metrics(text, integer)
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

  IF p_tz IS NOT NULL AND EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_tz) THEN
    v_tz := p_tz;
  END IF;

  v_today_local := date_trunc('day', now() AT TIME ZONE v_tz);
  v_today_start := v_today_local AT TIME ZONE v_tz;
  v_yesterday_start := (v_today_local - interval '1 day') AT TIME ZONE v_tz;
  v_tomorrow_start := (v_today_local + interval '1 day') AT TIME ZONE v_tz;
  v_history_start := (v_today_local - ((v_days - 1) || ' days')::interval) AT TIME ZONE v_tz;

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  ),
  dedup_student_profiles AS (
    SELECT DISTINCT ON (COALESCE(NULLIF(LOWER(TRIM(p.email)), ''), p.id::text))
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
    v_today_registered, v_yesterday_registered, v_total_registered,
    v_today_reg_android, v_today_reg_web, v_today_reg_unknown,
    v_yest_reg_android, v_yest_reg_web, v_yest_reg_unknown,
    v_total_reg_android, v_total_reg_web, v_total_reg_unknown
  FROM dedup_student_profiles;

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  ),
  days AS (
    SELECT gs::date AS day_date FROM generate_series((v_today_local - ((v_days - 1) || ' days')::interval)::date, v_today_local::date, interval '1 day') AS gs
  ),
  activity_union AS (
    SELECT (l.started_at AT TIME ZONE v_tz)::date AS day_date, l.user_id FROM public.user_activity_logs l WHERE l.started_at >= v_history_start AND l.started_at < v_tomorrow_start AND l.user_id IS NOT NULL
    UNION SELECT (a.created_at AT TIME ZONE v_tz)::date, a.user_id FROM public.attempts a WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start AND a.user_id IS NOT NULL
    UNION SELECT (q.created_at AT TIME ZONE v_tz)::date, q.user_id FROM public.quiz_attempts q WHERE q.created_at >= v_history_start AND q.created_at < v_tomorrow_start AND q.user_id IS NOT NULL
    UNION SELECT (s.submitted_at AT TIME ZONE v_tz)::date, s.user_id::uuid FROM public.live_test_submissions s WHERE s.submitted_at >= v_history_start AND s.submitted_at < v_tomorrow_start AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    UNION SELECT (us.started_at AT TIME ZONE v_tz)::date, us.user_id FROM public.user_sessions us WHERE us.started_at >= v_history_start AND us.started_at < v_tomorrow_start AND us.user_id IS NOT NULL
    UNION SELECT (p.last_active_at AT TIME ZONE v_tz)::date, p.id FROM public.profiles p WHERE p.last_active_at >= v_history_start AND p.last_active_at < v_tomorrow_start
  ),
  dau_by_day AS (
    SELECT d.day_date, COUNT(DISTINCT au.user_id) FILTER (WHERE au.user_id NOT IN (SELECT id FROM admin_ids)) AS active_students
    FROM days d LEFT JOIN activity_union au ON au.day_date = d.day_date GROUP BY d.day_date
  ),
  att_legacy AS (
    SELECT (a.created_at AT TIME ZONE v_tz)::date AS day_date, a.user_id, COUNT(DISTINCT kv.key) AS q_cnt
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND a.answers IS NOT NULL AND jsonb_typeof(a.answers) = 'object'
      AND kv.key NOT IN ('_student_meta', 'wrong', 'correct', 'skipped')
      AND NOT (kv.value::text IN ('"E"', '"4"') OR (jsonb_typeof(kv.value) = 'object' AND kv.value->>'selectedOption' IN ('E', '4')))
    GROUP BY 1, 2
  ),
  att_slim AS (
    SELECT (a.created_at AT TIME ZONE v_tz)::date AS day_date, a.user_id, COALESCE(SUM(LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200)), 0) AS q_cnt
    FROM public.attempts a
    WHERE a.created_at >= v_history_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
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
    WHERE q.created_at >= v_history_start AND q.created_at < v_tomorrow_start AND q.user_id IS NOT NULL AND q.user_id NOT IN (SELECT id FROM admin_ids)
    GROUP BY 1, 2
  ),
  lts_per_user_day AS (
    SELECT (s.submitted_at AT TIME ZONE v_tz)::date AS day_date, s.user_id::uuid AS user_id, COALESCE(SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))), 0) AS q_cnt
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_history_start AND s.submitted_at < v_tomorrow_start AND s.user_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' AND s.user_id::uuid NOT IN (SELECT id FROM admin_ids)
    GROUP BY 1, 2
  ),
  combined_user_day AS (
    SELECT COALESCE(att.day_date, qa.day_date, lts.day_date) AS day_date, COALESCE(att.user_id, qa.user_id, lts.user_id) AS user_id, GREATEST(COALESCE(att.q_cnt, 0), COALESCE(qa.q_cnt, 0), COALESCE(lts.q_cnt, 0)) AS q_cnt
    FROM att_per_user_day att
    FULL OUTER JOIN qa_per_user_day qa ON qa.day_date = att.day_date AND qa.user_id = att.user_id
    FULL OUTER JOIN lts_per_user_day lts ON lts.day_date = COALESCE(att.day_date, qa.day_date) AND lts.user_id = COALESCE(att.user_id, qa.user_id)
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

  WITH admin_ids AS (
    SELECT p.id FROM public.profiles p
    WHERE LOWER(COALESCE(p.role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.staff_role, '')) IN ('admin','super_admin','student_support','support_agent','finance_manager','content_manager','content_reviewer','sme_teacher','readonly_analyst')
      OR LOWER(COALESCE(p.email, '')) IN ('jagdishpaliyaljat@gmail.com','jagdishpaliyaljat2003@gmail.com','zdpaliyal@gmail.com','kamleshchoudhary96022@gmail.com','disha2020prep@gmail.com')
      OR p.id IN ('9a821db5-5257-42b2-af8a-7f9369b7937f'::uuid,'62971883-2873-4134-852d-8fe17b22c0a7'::uuid)
  ),
  today_legacy_classified AS (
    SELECT a.user_id, kv.key AS q_id,
      MAX(CASE
        WHEN COALESCE(a.mode, a.answers->'_student_meta'->>'mode') = 'pyq' OR kv.key LIKE 'pyq-%' OR kv.key LIKE 'pyq_%' THEN 3
        WHEN COALESCE(a.mode, a.answers->'_student_meta'->>'mode') IN ('test','live','full_exam') THEN 2
        WHEN COALESCE(a.mode, a.answers->'_student_meta'->>'mode') = 'practice' THEN 1
        WHEN EXISTS (SELECT 1 FROM public.quiz_attempts qa WHERE qa.user_id = a.user_id AND qa.created_at >= v_today_start AND qa.created_at < v_tomorrow_start AND a.topic_id IS NOT NULL AND qa.topic_id = a.topic_id AND (LOWER(COALESCE(qa.exam_type, '')) = 'pyq' OR LOWER(COALESCE(qa.topic_name, '')) LIKE '%pyq%')) THEN 3
        WHEN EXISTS (SELECT 1 FROM public.quiz_attempts qa WHERE qa.user_id = a.user_id AND qa.created_at >= v_today_start AND qa.created_at < v_tomorrow_start AND a.topic_id IS NOT NULL AND qa.topic_id = a.topic_id AND (LOWER(COALESCE(qa.exam_type, '')) IN ('test','live','full_exam') OR LOWER(COALESCE(qa.topic_name, '')) ~ '\mtest\M')) THEN 2
        ELSE 1
      END) AS mode_rank
    FROM public.attempts a
    CROSS JOIN LATERAL jsonb_each(a.answers) AS kv(key, value)
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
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
        WHEN EXISTS (SELECT 1 FROM public.quiz_attempts qa WHERE qa.user_id = a.user_id AND qa.created_at >= v_today_start AND qa.created_at < v_tomorrow_start AND a.topic_id IS NOT NULL AND qa.topic_id = a.topic_id AND (LOWER(COALESCE(qa.exam_type, '')) = 'pyq' OR LOWER(COALESCE(qa.topic_name, '')) LIKE '%pyq%')) THEN 3
        WHEN EXISTS (SELECT 1 FROM public.quiz_attempts qa WHERE qa.user_id = a.user_id AND qa.created_at >= v_today_start AND qa.created_at < v_tomorrow_start AND a.topic_id IS NOT NULL AND qa.topic_id = a.topic_id AND (LOWER(COALESCE(qa.exam_type, '')) IN ('test','live','full_exam') OR LOWER(COALESCE(qa.topic_name, '')) ~ '\mtest\M')) THEN 2
        ELSE 1
      END AS mode_rank,
      LEAST(GREATEST(COALESCE(a.total_questions, 0), 0), 200) AS q_cnt
    FROM public.attempts a
    WHERE a.created_at >= v_today_start AND a.created_at < v_tomorrow_start
      AND a.user_id IS NOT NULL AND a.user_id NOT IN (SELECT id FROM admin_ids)
      AND (a.answers IS NULL OR jsonb_typeof(a.answers) <> 'object' OR (a.answers - ARRAY['_student_meta', 'wrong', 'correct', 'skipped']) = '{}'::jsonb)
  )
  SELECT
    COALESCE((SELECT COUNT(*) FROM today_legacy_classified WHERE mode_rank = 1), 0) + COALESCE((SELECT SUM(q_cnt) FROM today_slim_classified WHERE mode_rank = 1), 0),
    COALESCE((SELECT COUNT(*) FROM today_legacy_classified WHERE mode_rank = 2), 0) + COALESCE((SELECT SUM(q_cnt) FROM today_slim_classified WHERE mode_rank = 2), 0),
    COALESCE((SELECT COUNT(*) FROM today_legacy_classified WHERE mode_rank = 3), 0) + COALESCE((SELECT SUM(q_cnt) FROM today_slim_classified WHERE mode_rank = 3), 0)
  INTO v_today_practice, v_today_test, v_today_pyq;

  IF (v_today_practice + v_today_test + v_today_pyq) < v_today_questions THEN
    v_today_practice := v_today_practice + (v_today_questions - (v_today_practice + v_today_test + v_today_pyq));
  END IF;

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
