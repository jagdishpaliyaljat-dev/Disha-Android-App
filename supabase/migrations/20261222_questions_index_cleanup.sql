-- ============================================================================
-- Migration: 20261222_questions_index_cleanup.sql
-- Purpose:
--   Drop 6 confirmed unused (idx_scan = 0) / duplicate indexes on public.questions
--   reclaiming ~10.8 MB of index space and reducing bulk-import write overhead.
--
-- Exact rollback definitions (captured live from pg_indexes 2026-12-22):
--   CREATE INDEX idx_questions_approval_status ON public.questions USING btree (approval_status);
--   CREATE INDEX idx_questions_exam_year ON public.questions USING btree (exam, year);
--   CREATE INDEX idx_questions_subject_id_id ON public.questions USING btree (subject_id, id);
--   CREATE INDEX idx_questions_subtopic_id_fk ON public.questions USING btree (subtopic_id);
--   CREATE INDEX idx_questions_verified_subject ON public.questions USING btree (subject_id, created_at DESC, id DESC) WHERE (verified = true);
--   CREATE INDEX idx_questions_verified_topic ON public.questions USING btree (topic_id, created_at DESC, id DESC) WHERE (verified = true);
-- ============================================================================

DROP INDEX IF EXISTS public.idx_questions_verified_subject;
DROP INDEX IF EXISTS public.idx_questions_verified_topic;
DROP INDEX IF EXISTS public.idx_questions_subject_id_id;
DROP INDEX IF EXISTS public.idx_questions_approval_status;
DROP INDEX IF EXISTS public.idx_questions_subtopic_id_fk;
DROP INDEX IF EXISTS public.idx_questions_exam_year;
