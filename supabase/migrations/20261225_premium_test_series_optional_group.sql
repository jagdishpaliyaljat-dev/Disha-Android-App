-- Migration: 20261225_premium_test_series_optional_group.sql
-- Supports Premium Test Series hierarchy:
--   Exam Name (coachings) -> Test Series Name (coaching_exams)
--   -> Optional Test Name Series (coaching_test_series) -> Tests (live_tests)
-- Adds direct_test_ids and optional badge on coaching_exams so tests can live
-- directly under a Test Series Name with explicit ordering and an optional badge.

ALTER TABLE public.coaching_exams
  ADD COLUMN IF NOT EXISTS badge text;

ALTER TABLE public.coaching_exams
  ADD COLUMN IF NOT EXISTS direct_test_ids jsonb DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS idx_live_tests_exam_id ON public.live_tests(exam_id);
