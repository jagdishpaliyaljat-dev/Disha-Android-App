-- Create live_test_submissions table if missing (fixes schema/migration drift)
CREATE TABLE IF NOT EXISTS public.live_test_submissions (
  submission_id TEXT PRIMARY KEY,
  test_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT 'Aspirant',
  user_email TEXT,
  test_title TEXT NOT NULL,
  score NUMERIC NOT NULL DEFAULT 0,
  total_marks NUMERIC NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  unattempted_count INTEGER NOT NULL DEFAULT 0,
  unattempted_e_count INTEGER NOT NULL DEFAULT 0,
  completely_blank_count INTEGER NOT NULL DEFAULT 0,
  blank_penalty NUMERIC NOT NULL DEFAULT 0,
  is_rpsc_disqualified BOOLEAN NOT NULL DEFAULT FALSE,
  time_taken_seconds INTEGER NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answers JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_test_submissions_test_id
  ON public.live_test_submissions (test_id, score DESC);

CREATE INDEX IF NOT EXISTS idx_live_test_submissions_user_id
  ON public.live_test_submissions (user_id);

ALTER TABLE public.live_test_submissions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'live_test_submissions'
      AND policyname = 'Public read live_test_submissions'
  ) THEN
    CREATE POLICY "Public read live_test_submissions"
      ON public.live_test_submissions
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'live_test_submissions'
      AND policyname = 'Authenticated insert own live_test_submissions'
  ) THEN
    CREATE POLICY "Authenticated insert own live_test_submissions"
      ON public.live_test_submissions
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid()::text = user_id);
  END IF;
END $$;
