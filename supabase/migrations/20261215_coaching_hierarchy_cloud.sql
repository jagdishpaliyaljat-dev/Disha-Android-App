-- Migration: 20261215_coaching_hierarchy_cloud.sql
-- Description: Coaching Institute -> Exam -> Test Series hierarchy on cloud.
-- Until now coachingHierarchyStorage was localStorage-only, so institutes/
-- exams/series created by admin on one device never reached students.
-- This adds cloud tables (public read, admin write, realtime) and optional
-- coaching tags on live_tests so a live test can belong to a series.

-- 1. public.coachings
CREATE TABLE IF NOT EXISTS public.coachings (
  id text PRIMARY KEY,
  name text NOT NULL,
  logo_url text,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW()
);

ALTER TABLE public.coachings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coachings viewable by all" ON public.coachings;
DROP POLICY IF EXISTS "Coachings insertable by admin" ON public.coachings;
DROP POLICY IF EXISTS "Coachings updatable by admin" ON public.coachings;
DROP POLICY IF EXISTS "Coachings deletable by admin" ON public.coachings;

CREATE POLICY "Coachings viewable by all" ON public.coachings FOR SELECT USING (true);
CREATE POLICY "Coachings insertable by admin" ON public.coachings FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Coachings updatable by admin" ON public.coachings FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Coachings deletable by admin" ON public.coachings FOR DELETE USING (public.is_admin());

ALTER TABLE public.coachings REPLICA IDENTITY FULL;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.coachings;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- 2. public.coaching_exams
CREATE TABLE IF NOT EXISTS public.coaching_exams (
  id text PRIMARY KEY,
  coaching_id text NOT NULL,
  exam_name text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coaching_exams_coaching_id ON public.coaching_exams(coaching_id);

ALTER TABLE public.coaching_exams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coaching exams viewable by all" ON public.coaching_exams;
DROP POLICY IF EXISTS "Coaching exams insertable by admin" ON public.coaching_exams;
DROP POLICY IF EXISTS "Coaching exams updatable by admin" ON public.coaching_exams;
DROP POLICY IF EXISTS "Coaching exams deletable by admin" ON public.coaching_exams;

CREATE POLICY "Coaching exams viewable by all" ON public.coaching_exams FOR SELECT USING (true);
CREATE POLICY "Coaching exams insertable by admin" ON public.coaching_exams FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Coaching exams updatable by admin" ON public.coaching_exams FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Coaching exams deletable by admin" ON public.coaching_exams FOR DELETE USING (public.is_admin());

ALTER TABLE public.coaching_exams REPLICA IDENTITY FULL;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.coaching_exams;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- 3. public.coaching_test_series
CREATE TABLE IF NOT EXISTS public.coaching_test_series (
  id text PRIMARY KEY,
  coaching_id text NOT NULL,
  exam_id text NOT NULL,
  series_name text NOT NULL,
  description text,
  badge text,
  test_ids jsonb DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coaching_series_coaching_exam
  ON public.coaching_test_series(coaching_id, exam_id);

ALTER TABLE public.coaching_test_series ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coaching series viewable by all" ON public.coaching_test_series;
DROP POLICY IF EXISTS "Coaching series insertable by admin" ON public.coaching_test_series;
DROP POLICY IF EXISTS "Coaching series updatable by admin" ON public.coaching_test_series;
DROP POLICY IF EXISTS "Coaching series deletable by admin" ON public.coaching_test_series;

CREATE POLICY "Coaching series viewable by all" ON public.coaching_test_series FOR SELECT USING (true);
CREATE POLICY "Coaching series insertable by admin" ON public.coaching_test_series FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "Coaching series updatable by admin" ON public.coaching_test_series FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Coaching series deletable by admin" ON public.coaching_test_series FOR DELETE USING (public.is_admin());

ALTER TABLE public.coaching_test_series REPLICA IDENTITY FULL;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.coaching_test_series;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;

-- 4. Optional coaching tags on live_tests (nullable: existing tests untouched).
-- A test tagged with a series appears in that series even if it is not listed
-- in coaching_test_series.test_ids (link/unlink manages both).
ALTER TABLE public.live_tests ADD COLUMN IF NOT EXISTS coaching_id text;
ALTER TABLE public.live_tests ADD COLUMN IF NOT EXISTS exam_id text;
ALTER TABLE public.live_tests ADD COLUMN IF NOT EXISTS series_id text;

CREATE INDEX IF NOT EXISTS idx_live_tests_series_id ON public.live_tests(series_id);
