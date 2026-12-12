-- Migration: 20261212_notification_realtime_publication.sql
-- Description: Enable Supabase Realtime (postgres_changes) for notification tables
--              so students receive broadcasts/direct notifications instantly in-app.
--              Tables were missing from the publication (repo migrations audit 2026-12-12);
--              realtime listeners existed in the app but never fired.

DO $$
BEGIN
  CREATE PUBLICATION supabase_realtime;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'broadcast_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.broadcast_notifications;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'user_direct_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_direct_notifications;
  END IF;
END $$;
