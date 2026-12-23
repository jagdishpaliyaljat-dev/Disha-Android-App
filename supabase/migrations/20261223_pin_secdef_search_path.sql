-- Pin search_path on every SECURITY DEFINER function in public schema
-- that does not yet declare an explicit search_path in pg_proc.proconfig.
-- Idempotent and safe to re-run across staging/production databases.

DO $$
DECLARE
  r record;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND (
        p.proconfig IS NULL
        OR NOT EXISTS (
          SELECT 1
          FROM unnest(p.proconfig) AS cfg
          WHERE cfg LIKE 'search_path=%'
        )
      )
    ORDER BY p.oid::regprocedure::text
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', r.sig);
    v_count := v_count + 1;
  END LOOP;

  RAISE NOTICE 'Pinned search_path on % SECURITY DEFINER function(s) in schema public.', v_count;
END $$;
