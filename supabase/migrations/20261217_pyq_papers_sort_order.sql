-- Add explicit sort_order column to public.pyq_papers for admin-controlled serial ordering
ALTER TABLE public.pyq_papers
  ADD COLUMN IF NOT EXISTS sort_order integer DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_pyq_papers_sort_order
  ON public.pyq_papers (sort_order ASC, paper_year DESC);
