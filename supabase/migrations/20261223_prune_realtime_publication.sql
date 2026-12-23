-- Prune high-churn and bulk-write tables from supabase_realtime publication.
-- Reduces WAL decoding CPU (previously 869k+ calls / 10.7M ms) and prevents
-- broadcast storms during bulk question imports.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'questions',
    'ai_telemetry',
    'battle_telemetry',
    'plan_audit_logs'
  ]
  LOOP
    IF EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime DROP TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
