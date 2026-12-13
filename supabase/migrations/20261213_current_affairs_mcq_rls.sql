-- 20261213_current_affairs_mcq_rls.sql
-- E2E audit P2 (2026-12-13): current_affairs_mcqs had a public read policy
-- USING (true), so MCQs under UNPUBLISHED subtopics/topics/chapters were
-- directly readable by anon/authenticated clients via REST even though
-- the parent tables correctly filter on is_published. Restrict MCQ reads
-- to rows whose whole parent chain is published (students), plus admins.
-- Student app behaviour is unchanged for published content: the service
-- only ever fetches MCQs of published subtopics shown in the UI.

DROP POLICY IF EXISTS "Public read ca mcqs" ON public.current_affairs_mcqs;

CREATE POLICY "Public read ca mcqs"
  ON public.current_affairs_mcqs
  FOR SELECT
  TO authenticated, anon
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1
      FROM public.current_affairs_subtopics st
      JOIN public.current_affairs_topics t ON t.id = st.topic_id
      JOIN public.current_affairs_chapters c ON c.id = t.chapter_id
      WHERE st.id = current_affairs_mcqs.subtopic_id
        AND st.is_published = true
        AND t.is_published = true
        AND c.is_published = true
    )
  );
