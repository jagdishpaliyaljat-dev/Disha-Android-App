-- Fix Weekly Rankings System (2026-12-29)
-- Background:
--   Migration 20261208 hardened public.leaderboard_entries to owner/admin-only
--   SELECT and admin-only writes to stop email PII leaks & score tampering,
--   but did not add a safe SECURITY DEFINER read RPC (unlike
--   public.get_live_test_leaderboard). As a result, students could no longer
--   see other students' weekly rankings or write their own row (403 / 42501).
--
-- Solution:
--   1. Create public.get_weekly_leaderboard(p_week_id, p_limit, p_include_banned)
--      as a tamper-proof, non-PII SECURITY DEFINER RPC that aggregates real
--      server-recorded weekly activity from quiz_attempts, attempts, and
--      live_test_submissions (IST Monday-to-Monday window), merges with any
--      admin-managed leaderboard_entries rows, joins profiles for display_name
--      and photo_url ONLY (never email), and enforces leaderboard_bans.
--   2. Keep public.leaderboard_entries RLS hardened (no public email leak,
--      no client-side score tampering).
--   3. Add covering indexes for fast weekly leaderboard range scans.

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_created_at_user
  ON public.quiz_attempts (created_at DESC, user_id);

CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(
  p_week_id TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 200,
  p_include_banned BOOLEAN DEFAULT false
)
RETURNS TABLE (
  user_id TEXT,
  user_name TEXT,
  user_photo TEXT,
  week_id TEXT,
  total_attempted INTEGER,
  total_correct INTEGER,
  average_accuracy NUMERIC(5,2),
  total_points INTEGER,
  streak_days INTEGER,
  is_banned BOOLEAN,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_monday DATE;
  v_week_id TEXT;
  v_week_start TIMESTAMPTZ;
  v_week_end TIMESTAMPTZ;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500);
  v_show_banned BOOLEAN := COALESCE(p_include_banned, false) AND COALESCE(public.is_admin(), false);
BEGIN
  IF p_week_id IS NOT NULL AND p_week_id ~ '^\d{4}-\d{2}-\d{2}$' THEN
    BEGIN
      v_week_monday := date_trunc('week', p_week_id::date)::date;
    EXCEPTION WHEN OTHERS THEN
      v_week_monday := date_trunc('week', (now() AT TIME ZONE 'Asia/Kolkata'))::date;
    END;
  ELSE
    v_week_monday := date_trunc('week', (now() AT TIME ZONE 'Asia/Kolkata'))::date;
  END IF;

  v_week_id := to_char(v_week_monday, 'YYYY-MM-DD');
  v_week_start := (v_week_monday::timestamp AT TIME ZONE 'Asia/Kolkata');
  v_week_end := ((v_week_monday + 7)::timestamp AT TIME ZONE 'Asia/Kolkata');

  RETURN QUERY
  WITH qa_agg AS (
    SELECT
      q.user_id::text AS uid,
      SUM(GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0)))::integer AS attempted,
      SUM(GREATEST(0, COALESCE(q.correct_q, 0)))::integer AS correct,
      MAX(q.created_at) AS last_at
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_week_start
      AND q.created_at < v_week_end
      AND q.user_id IS NOT NULL
    GROUP BY q.user_id
  ),
  att_agg AS (
    SELECT
      a.user_id::text AS uid,
      SUM(GREATEST(0, COALESCE(a.total_questions, 0)))::integer AS attempted,
      SUM(LEAST(GREATEST(0, COALESCE(a.score, 0)), GREATEST(0, COALESCE(a.total_questions, 0))))::integer AS correct,
      MAX(a.created_at) AS last_at
    FROM public.attempts a
    WHERE a.created_at >= v_week_start
      AND a.created_at < v_week_end
      AND a.user_id IS NOT NULL
    GROUP BY a.user_id
  ),
  lts_agg AS (
    SELECT
      s.user_id::text AS uid,
      SUM(GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0)))::integer AS attempted,
      SUM(GREATEST(0, COALESCE(s.correct_count, 0)))::integer AS correct,
      MAX(s.submitted_at) AS last_at
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_week_start
      AND s.submitted_at < v_week_end
      AND s.user_id IS NOT NULL
      AND s.user_id <> ''
      AND s.user_id NOT LIKE 'guest%'
    GROUP BY s.user_id
  ),
  live_computed AS (
    SELECT
      COALESCE(qa.uid, att.uid, lts.uid) AS uid,
      (GREATEST(COALESCE(qa.attempted, 0), COALESCE(att.attempted, 0)) + COALESCE(lts.attempted, 0))::integer AS attempted,
      (GREATEST(COALESCE(qa.correct, 0), COALESCE(att.correct, 0)) + COALESCE(lts.correct, 0))::integer AS correct,
      ((GREATEST(COALESCE(qa.correct, 0), COALESCE(att.correct, 0)) + COALESCE(lts.correct, 0)) * 10)::integer AS points,
      GREATEST(
        COALESCE(qa.last_at, '-infinity'::timestamptz),
        COALESCE(att.last_at, '-infinity'::timestamptz),
        COALESCE(lts.last_at, '-infinity'::timestamptz)
      ) AS last_at
    FROM qa_agg qa
    FULL OUTER JOIN att_agg att ON att.uid = qa.uid
    FULL OUTER JOIN lts_agg lts ON lts.uid = COALESCE(qa.uid, att.uid)
  ),
  stored_lb AS (
    SELECT
      e.user_id::text AS uid,
      NULLIF(BTRIM(e.user_name), '') AS stored_name,
      NULLIF(BTRIM(e.user_photo), '') AS stored_photo,
      GREATEST(0, COALESCE(e.total_attempted, 0))::integer AS attempted,
      GREATEST(0, COALESCE(e.total_correct, 0))::integer AS correct,
      GREATEST(0, COALESCE(e.total_points, 0))::integer AS points,
      GREATEST(0, COALESCE(e.streak_days, 0))::integer AS streak_days,
      COALESCE(e.updated_at, v_week_start) AS last_at
    FROM public.leaderboard_entries e
    WHERE e.week_id = v_week_id
      AND e.user_id IS NOT NULL
      AND e.user_id NOT LIKE 'guest%'
      AND e.user_id NOT LIKE 'seed-user-%'
  ),
  merged AS (
    SELECT
      COALESCE(lc.uid, sl.uid) AS uid,
      sl.stored_name,
      sl.stored_photo,
      GREATEST(COALESCE(lc.attempted, 0), COALESCE(sl.attempted, 0))::integer AS total_attempted,
      GREATEST(COALESCE(lc.correct, 0), COALESCE(sl.correct, 0))::integer AS total_correct,
      GREATEST(COALESCE(lc.points, 0), COALESCE(sl.points, 0))::integer AS total_points,
      COALESCE(sl.streak_days, 0)::integer AS streak_days,
      GREATEST(
        COALESCE(lc.last_at, v_week_start),
        COALESCE(sl.last_at, v_week_start)
      ) AS updated_at
    FROM live_computed lc
    FULL OUTER JOIN stored_lb sl ON sl.uid = lc.uid
  )
  SELECT
    ranked.user_id,
    ranked.user_name,
    ranked.user_photo,
    ranked.week_id,
    ranked.total_attempted,
    ranked.total_correct,
    ranked.average_accuracy,
    ranked.total_points,
    ranked.streak_days,
    ranked.is_banned,
    ranked.updated_at
  FROM (
    SELECT
      m.uid AS user_id,
      COALESCE(NULLIF(BTRIM(p.display_name), ''), m.stored_name, 'Aspirant')::text AS user_name,
      COALESCE(NULLIF(BTRIM(p.photo_url), ''), m.stored_photo)::text AS user_photo,
      v_week_id AS week_id,
      m.total_attempted,
      (CASE WHEN m.total_attempted > 0 THEN LEAST(m.total_correct, m.total_attempted) ELSE 0 END)::integer AS total_correct,
      LEAST(
        100,
        GREATEST(
          0,
          ROUND((m.total_correct::numeric / GREATEST(m.total_attempted, 1)) * 100, 2)
        )
      )::numeric(5,2) AS average_accuracy,
      m.total_points,
      m.streak_days,
      (b.user_id IS NOT NULL) AS is_banned,
      m.updated_at
    FROM merged m
    LEFT JOIN public.profiles p
      ON m.uid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND p.id = m.uid::uuid
    LEFT JOIN public.leaderboard_bans b
      ON b.user_id = m.uid
    WHERE (m.total_attempted > 0 OR m.total_points > 0)
      AND m.uid NOT LIKE 'guest%'
      AND m.uid NOT LIKE 'seed-user-%'
      AND (v_show_banned OR b.user_id IS NULL)
  ) ranked
  ORDER BY
    ranked.total_points DESC,
    ranked.average_accuracy DESC,
    ranked.total_attempted DESC,
    ranked.updated_at ASC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_weekly_leaderboard(TEXT, INTEGER, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard(TEXT, INTEGER, BOOLEAN) TO anon, authenticated;
