-- Scheduled Live Battles with automatic time-based start & late-join support

CREATE TABLE IF NOT EXISTS public.scheduled_battles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'all',
  question_source TEXT NOT NULL DEFAULT 'curated',
  subject_id TEXT,
  chapter_id TEXT,
  topic_id TEXT,
  question_count INTEGER NOT NULL DEFAULT 30 CHECK (question_count >= 1 AND question_count <= 200),
  time_per_question_sec INTEGER NOT NULL DEFAULT 10 CHECK (time_per_question_sec >= 5 AND time_per_question_sec <= 120),
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'completed', 'cancelled')),
  allow_late_join BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_email TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_battles_status_time
  ON public.scheduled_battles (status, scheduled_at ASC);

ALTER TABLE public.scheduled_battles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view scheduled battles" ON public.scheduled_battles;
CREATE POLICY "Anyone can view scheduled battles"
  ON public.scheduled_battles
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_admin()
    OR status IN ('live', 'completed')
    OR (status = 'scheduled' AND scheduled_at <= now())
  );

DROP POLICY IF EXISTS "Admins manage scheduled battles" ON public.scheduled_battles;
CREATE POLICY "Admins manage scheduled battles"
  ON public.scheduled_battles
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'scheduled_battles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.scheduled_battles;
  END IF;
END $$;

-- Automatically transitions scheduled -> live when scheduled_at <= now(),
-- and live -> completed once all question slots have elapsed.
CREATE OR REPLACE FUNCTION public.sync_and_get_scheduled_battles()
RETURNS SETOF public.scheduled_battles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.scheduled_battles
  SET
    status = 'live',
    started_at = COALESCE(started_at, scheduled_at),
    updated_at = now()
  WHERE status = 'scheduled'
    AND scheduled_at <= now();

  UPDATE public.scheduled_battles
  SET
    status = 'completed',
    ended_at = COALESCE(ended_at, now()),
    updated_at = now()
  WHERE status = 'live'
    AND now() >= COALESCE(started_at, scheduled_at)
      + ((question_count * (time_per_question_sec + 4)) * INTERVAL '1 second');

  RETURN QUERY
  SELECT
    sb.id,
    sb.room_code,
    sb.title,
    sb.category,
    sb.question_source,
    sb.subject_id,
    sb.chapter_id,
    sb.topic_id,
    sb.question_count,
    sb.time_per_question_sec,
    CASE
      WHEN sb.status = 'scheduled' AND sb.scheduled_at > now() AND NOT public.is_admin()
        THEN '[]'::jsonb
      ELSE sb.questions
    END AS questions,
    sb.scheduled_at,
    sb.status,
    sb.allow_late_join,
    sb.created_by,
    sb.created_by_email,
    sb.started_at,
    sb.ended_at,
    sb.created_at,
    sb.updated_at
  FROM public.scheduled_battles sb
  WHERE sb.status IN ('scheduled', 'live', 'completed')
  ORDER BY
    CASE sb.status
      WHEN 'live' THEN 0
      WHEN 'scheduled' THEN 1
      ELSE 2
    END,
    sb.scheduled_at ASC
  LIMIT 50;
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_and_get_scheduled_battles() TO anon, authenticated, service_role;
