-- Leaderboard Manager: weekly leaderboard entries & ban list with RLS
CREATE TABLE IF NOT EXISTS public.leaderboard_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT 'Student',
  user_photo TEXT,
  email TEXT,
  week_id TEXT NOT NULL,
  total_attempted INTEGER NOT NULL DEFAULT 0,
  total_correct INTEGER NOT NULL DEFAULT 0,
  average_accuracy NUMERIC(5,2) NOT NULL DEFAULT 0,
  total_points INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (user_id, week_id)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_entries_week_points
  ON public.leaderboard_entries (week_id, total_points DESC);

CREATE TABLE IF NOT EXISTS public.leaderboard_bans (
  user_id TEXT PRIMARY KEY,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.leaderboard_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_bans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "leaderboard_entries_read_authenticated" ON public.leaderboard_entries;
CREATE POLICY "leaderboard_entries_read_authenticated"
  ON public.leaderboard_entries FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "leaderboard_entries_upsert_own" ON public.leaderboard_entries;
CREATE POLICY "leaderboard_entries_upsert_own"
  ON public.leaderboard_entries FOR ALL
  TO authenticated
  USING (user_id = auth.uid()::text OR public.is_admin())
  WITH CHECK (user_id = auth.uid()::text OR public.is_admin());

DROP POLICY IF EXISTS "leaderboard_bans_admin_all" ON public.leaderboard_bans;
CREATE POLICY "leaderboard_bans_admin_all"
  ON public.leaderboard_bans FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "leaderboard_bans_read_own" ON public.leaderboard_bans;
CREATE POLICY "leaderboard_bans_read_own"
  ON public.leaderboard_bans FOR SELECT
  TO authenticated
  USING (user_id = auth.uid()::text);
