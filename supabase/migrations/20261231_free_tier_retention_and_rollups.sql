-- Free-tier 10k MAU DB size guard (< 500 MB hard cap):
-- 1. Create compact per-user/subject/topic rollup table (RLS-protected).
-- 2. Extend private.cleanup_old_telemetry_logs() to roll up old attempts (>30d) before pruning,
--    strip heavy answers JSONB after 14d, prune guest attempts after 7d, and tighten log retention.

CREATE TABLE IF NOT EXISTS public.user_topic_stats_rollup (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject_id text NOT NULL DEFAULT '',
  topic_id text NOT NULL DEFAULT '',
  total_attempts integer NOT NULL DEFAULT 0,
  total_score integer NOT NULL DEFAULT 0,
  total_questions integer NOT NULL DEFAULT 0,
  total_time_seconds integer NOT NULL DEFAULT 0,
  last_attempt_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, subject_id, topic_id)
);

ALTER TABLE public.user_topic_stats_rollup ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own topic stats rollup" ON public.user_topic_stats_rollup;
CREATE POLICY "Users can read own topic stats rollup"
  ON public.user_topic_stats_rollup
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION private.cleanup_old_telemetry_logs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private'
AS $function$
begin
  -- Preserve existing retention rules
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

  -- Strip heavy JSON answers blob from attempts older than 14 days
  update public.attempts
  set answers = NULL
  where created_at < now() - interval '14 days'
    and answers is not null;

  -- Remove anonymous guest attempts older than 7 days
  delete from public.attempts
  where user_id is null
    and created_at < now() - interval '7 days';

  -- Roll up authenticated attempts older than 30 days before deleting raw rows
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
