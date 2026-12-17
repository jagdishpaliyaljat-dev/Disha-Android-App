-- Atomic public article view counter RPC.
-- news_articles allows public SELECT but restricts UPDATE to is_admin().
-- This SECURITY DEFINER RPC lets anonymous and authenticated readers increment
-- views for live articles without opening up direct table UPDATE permissions.

CREATE OR REPLACE FUNCTION public.increment_article_views(p_slug text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_slug text;
  v_new_views integer;
BEGIN
  v_clean_slug := btrim(coalesce(p_slug, ''));
  IF v_clean_slug = '' THEN
    RETURN 0;
  END IF;

  UPDATE public.news_articles
  SET views = COALESCE(views, 0) + 1
  WHERE slug = v_clean_slug
    AND (
      status = 'published'
      OR (status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for <= now())
    )
  RETURNING views INTO v_new_views;

  RETURN COALESCE(v_new_views, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.increment_article_views(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_article_views(text) TO anon, authenticated;
