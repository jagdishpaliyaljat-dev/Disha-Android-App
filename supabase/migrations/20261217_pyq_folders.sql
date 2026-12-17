-- Exam-wise PYQ Folders table + folder_id on pyq_papers
CREATE TABLE IF NOT EXISTS public.pyq_folders (
  id text PRIMARY KEY,
  name text NOT NULL,
  exam_board text DEFAULT 'RPSC',
  description text DEFAULT '',
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT NOW(),
  updated_at timestamptz DEFAULT NOW()
);

ALTER TABLE public.pyq_folders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "PYQ folders viewable by all" ON public.pyq_folders;
DROP POLICY IF EXISTS "PYQ folders insertable by admin" ON public.pyq_folders;
DROP POLICY IF EXISTS "PYQ folders updatable by admin" ON public.pyq_folders;
DROP POLICY IF EXISTS "PYQ folders deletable by admin" ON public.pyq_folders;

CREATE POLICY "PYQ folders viewable by all" ON public.pyq_folders FOR SELECT USING (true);
CREATE POLICY "PYQ folders insertable by admin" ON public.pyq_folders FOR INSERT WITH CHECK (public.is_admin());
CREATE POLICY "PYQ folders updatable by admin" ON public.pyq_folders FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "PYQ folders deletable by admin" ON public.pyq_folders FOR DELETE USING (public.is_admin());

ALTER TABLE public.pyq_folders REPLICA IDENTITY FULL;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pyq_folders;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.pyq_papers
  ADD COLUMN IF NOT EXISTS folder_id text;

CREATE INDEX IF NOT EXISTS idx_pyq_papers_folder_id
  ON public.pyq_papers (folder_id);
