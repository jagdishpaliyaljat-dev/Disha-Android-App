-- Distributed fixed-window rate limiter backed by PostgreSQL.
-- Replaces cold-start-prone per-isolate in-memory Map buckets across
-- Supabase Edge Functions with zero external vendor dependencies.

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket_key text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  hits integer NOT NULL DEFAULT 0 CHECK (hits >= 0),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_api_rate_limits_expires_at
  ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

-- Deny direct access from anon/authenticated roles; only service_role
-- (and SECURITY DEFINER RPC below) may touch rate-limit state.
REVOKE ALL ON TABLE public.api_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket_key text,
  p_max_hits integer,
  p_window_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_window interval;
  v_hits integer;
  v_expires_at timestamptz;
BEGIN
  IF p_bucket_key IS NULL OR btrim(p_bucket_key) = '' THEN
    RAISE EXCEPTION 'p_bucket_key must be non-empty';
  END IF;
  IF p_max_hits IS NULL OR p_max_hits < 1 THEN
    RAISE EXCEPTION 'p_max_hits must be >= 1';
  END IF;
  IF p_window_seconds IS NULL OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'p_window_seconds must be >= 1';
  END IF;

  v_window := make_interval(secs => p_window_seconds);

  -- Opportunistic bounded cleanup so expired buckets do not grow unbounded.
  IF random() < 0.02 THEN
    DELETE FROM public.api_rate_limits
    WHERE bucket_key IN (
      SELECT bucket_key
      FROM public.api_rate_limits
      WHERE expires_at < v_now
      LIMIT 200
    );
  END IF;

  INSERT INTO public.api_rate_limits (bucket_key, window_start, hits, expires_at)
  VALUES (p_bucket_key, v_now, 1, v_now + v_window)
  ON CONFLICT (bucket_key) DO UPDATE
    SET
      window_start = CASE
        WHEN api_rate_limits.expires_at <= v_now THEN v_now
        ELSE api_rate_limits.window_start
      END,
      hits = CASE
        WHEN api_rate_limits.expires_at <= v_now THEN 1
        ELSE api_rate_limits.hits + 1
      END,
      expires_at = CASE
        WHEN api_rate_limits.expires_at <= v_now THEN v_now + v_window
        ELSE api_rate_limits.expires_at
      END
  RETURNING hits, expires_at INTO v_hits, v_expires_at;

  RETURN jsonb_build_object(
    'allowed', v_hits <= p_max_hits,
    'count', v_hits,
    'limit', p_max_hits,
    'reset_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;
