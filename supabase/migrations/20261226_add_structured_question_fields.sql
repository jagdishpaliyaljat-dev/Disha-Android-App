-- Adds nullable structured content columns to public.questions so
-- Match-the-Following (सूची-I / सूची-II), data tables, statements,
-- assertion/reason, sequence items, and important facts persist losslessly.
-- Safe and idempotent to run multiple times.

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS question_type TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS match_table JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS table_data JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS statements JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS assertion TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS reason TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS instruction TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS passage TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS sequence_items JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS important_fact TEXT DEFAULT NULL;

-- Reload PostgREST schema cache immediately so new columns are queryable.
NOTIFY pgrst, 'reload schema';
