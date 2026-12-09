-- ============================================================================
-- DISHA PYQ: Disha AI v2 Upgrades (Atomic Round-Robin + Telemetry Indexes)
-- Date: 2026-12-09
-- ============================================================================

CREATE OR REPLACE FUNCTION public.advance_ai_round_robin(p_pool_size INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_size INTEGER := GREATEST(1, COALESCE(p_pool_size, 1));
  v_current INTEGER := 0;
BEGIN
  INSERT INTO public.admin_ai_rotation_settings (id, policy, rr_index, updated_at)
  VALUES ('default', 'round_robin', 0, now())
  ON CONFLICT (id) DO NOTHING;

  SELECT rr_index
    INTO v_current
    FROM public.admin_ai_rotation_settings
   WHERE id = 'default'
   FOR UPDATE;

  v_current := COALESCE(v_current, 0) % v_size;

  UPDATE public.admin_ai_rotation_settings
     SET rr_index = (v_current + 1) % v_size,
         updated_at = now()
   WHERE id = 'default';

  RETURN v_current;
END;
$$;

REVOKE ALL ON FUNCTION public.advance_ai_round_robin(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_ai_round_robin(INTEGER) TO service_role;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'ai_telemetry'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_ai_telemetry_created_at
      ON public.ai_telemetry (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_telemetry_user_id_created
      ON public.ai_telemetry (user_id, created_at DESC);
  END IF;
END $$;
