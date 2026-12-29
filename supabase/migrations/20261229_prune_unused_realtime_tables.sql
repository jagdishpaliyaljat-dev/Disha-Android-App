-- Prune tables with no client/server postgres_changes subscriptions from supabase_realtime.
-- Reduces realtime.list_changes WAL decoding CPU (1.6M+ calls / 5.1 hours over 13 days)
-- and avoids unnecessary broadcast fan-out on config and high-churn telemetry tables.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'app_settings',
    'banners',
    'broadcast_notifications',
    'chapters',
    'feature_access',
    'feature_usage',
    'free_plan_versions',
    'live_test_submissions',
    'news_articles',
    'pyq_folders',
    'pyq_papers',
    'subjects',
    'subscription_plans',
    'topics'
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
