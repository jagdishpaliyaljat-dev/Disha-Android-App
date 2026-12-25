-- Adds optional structured metadata columns to public.questions so imported
-- maths tables, match-the-following tables, question types, and diagrams persist
-- across cloud sync and device reloads.
-- Idempotent and safe to run multiple times.

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS question_type TEXT,
  ADD COLUMN IF NOT EXISTS table_data JSONB,
  ADD COLUMN IF NOT EXISTS match_table JSONB,
  ADD COLUMN IF NOT EXISTS image_data JSONB;

COMMENT ON COLUMN public.questions.question_type IS 'Normalized MCQ type (e.g. single_correct, math, table_based, match_following, statement_based, assertion_reason).';
COMMENT ON COLUMN public.questions.table_data IS 'Optional structured data table JSON: { caption?: string, headers: string[], rows: string[][] }.';
COMMENT ON COLUMN public.questions.match_table IS 'Optional match-the-following table JSON: { leftTitle?: string, rightTitle?: string, rows: { left: string, right: string }[] }.';
COMMENT ON COLUMN public.questions.image_data IS 'Optional diagram/image metadata JSON: { type, url?, dataUrl?, svg?, alt?, description? }.';
