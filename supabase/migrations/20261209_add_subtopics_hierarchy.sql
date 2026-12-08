-- ============================================================================
-- DISHA PYQ — Sub-Topics Hierarchy (Subject -> Chapter -> Topic -> Sub-Topic -> MCQ)
-- File: supabase/migrations/20261209_add_subtopics_hierarchy.sql
-- Additive & safe:
--   - Creates public.subtopics matching public.topics columns + RLS policies
--   - Adds nullable public.questions.subtopic_id with ON DELETE SET NULL so
--     deleting a sub-topic never deletes MCQs (zero data loss)
-- ============================================================================

-- 1. SUBTOPICS TABLE
CREATE TABLE IF NOT EXISTS public.subtopics (
    id TEXT PRIMARY KEY,
    topic_id TEXT NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
    chapter_id TEXT NOT NULL REFERENCES public.chapters(id) ON DELETE CASCADE,
    subject_id TEXT NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    hindi_name TEXT,
    order_index INTEGER DEFAULT 0,
    is_premium BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. INDEXES FOR SUBTOPICS
CREATE INDEX IF NOT EXISTS idx_subtopics_topic_id
  ON public.subtopics (topic_id);
CREATE INDEX IF NOT EXISTS idx_subtopics_topic_order
  ON public.subtopics (topic_id, order_index ASC);
CREATE INDEX IF NOT EXISTS idx_subtopics_chapter_id
  ON public.subtopics (chapter_id);
CREATE INDEX IF NOT EXISTS idx_subtopics_subject_id
  ON public.subtopics (subject_id);
CREATE INDEX IF NOT EXISTS idx_subtopics_premium
  ON public.subtopics (is_premium) WHERE is_premium;

-- 3. ROW LEVEL SECURITY & POLICIES (MATCHES public.topics)
ALTER TABLE public.subtopics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Subtopics" ON public.subtopics;
CREATE POLICY "Public Read Subtopics"
ON public.subtopics FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Admin Insert Subtopics" ON public.subtopics;
CREATE POLICY "Admin Insert Subtopics"
ON public.subtopics FOR INSERT
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin Update Subtopics" ON public.subtopics;
CREATE POLICY "Admin Update Subtopics"
ON public.subtopics FOR UPDATE
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin Delete Subtopics" ON public.subtopics;
CREATE POLICY "Admin Delete Subtopics"
ON public.subtopics FOR DELETE
USING (public.is_admin());

-- 4. LEAST-PRIVILEGE GRANTS
REVOKE ALL ON TABLE public.subtopics FROM PUBLIC, anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE public.subtopics FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.subtopics TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.subtopics TO authenticated;
GRANT ALL ON TABLE public.subtopics TO service_role;

-- 5. NULLABLE SUBTOPIC FOREIGN KEY ON QUESTIONS (SAFE ON DELETE SET NULL)
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS subtopic_id TEXT REFERENCES public.subtopics(id) ON DELETE SET NULL;

-- Partial indexes keep questions without a subtopic zero-overhead
CREATE INDEX IF NOT EXISTS idx_questions_subtopic_id
  ON public.questions (subtopic_id) WHERE subtopic_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_questions_subtopic_id_id
  ON public.questions (subtopic_id, id) WHERE subtopic_id IS NOT NULL;

-- 6. RELOAD POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
