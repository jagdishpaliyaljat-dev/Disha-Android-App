-- ============================================================================
-- DISHA PYQ: Atomic request_count increment for public.admin_ai_keys
-- Date: 2026-12-29
-- Fixes:
--   - Prevents lost request_count increments caused by stale in-isolate key
--     pool caches and concurrent requests overwriting request_count with
--     (cached.request_count + 1).
-- Security:
--   - SECURITY DEFINER with pinned search_path = public, pg_catalog.
--   - Strictly service_role only (revoked from PUBLIC, anon, authenticated).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_ai_key_request_count(p_key_id TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_new_count INTEGER;
BEGIN
  IF p_key_id IS NULL OR btrim(p_key_id) = '' THEN
    RETURN NULL;
  END IF;

  UPDATE public.admin_ai_keys
  SET
    status = 'available',
    cooldown_until = NULL,
    last_error = NULL,
    request_count = COALESCE(request_count, 0) + 1,
    updated_at = now()
  WHERE id = p_key_id
  RETURNING request_count INTO v_new_count;

  RETURN v_new_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_ai_key_request_count(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ai_key_request_count(TEXT) TO service_role;
