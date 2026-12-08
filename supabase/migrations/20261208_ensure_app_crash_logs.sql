-- Idempotent schema definition for app_crash_logs (matches live Supabase table & crashReportingService.ts)
CREATE TABLE IF NOT EXISTS public.app_crash_logs (
  id TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  error_name TEXT NOT NULL,
  error_message TEXT NOT NULL,
  stack_trace TEXT,
  component_name TEXT,
  category TEXT NOT NULL DEFAULT 'RUNTIME_ERROR',
  severity TEXT NOT NULL DEFAULT 'HIGH',
  user_id TEXT,
  app_version TEXT NOT NULL DEFAULT '1.0.16',
  platform TEXT NOT NULL DEFAULT 'desktop-web',
  user_agent TEXT,
  device_info JSONB,
  metadata JSONB,
  status TEXT NOT NULL DEFAULT 'open'
);

CREATE INDEX IF NOT EXISTS idx_app_crash_logs_created_at
  ON public.app_crash_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_app_crash_logs_status_severity
  ON public.app_crash_logs (status, severity);

ALTER TABLE public.app_crash_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow delete crash logs" ON public.app_crash_logs;
DROP POLICY IF EXISTS "Allow public insert to crash logs" ON public.app_crash_logs;
DROP POLICY IF EXISTS "Allow reading crash logs" ON public.app_crash_logs;
DROP POLICY IF EXISTS "Allow update crash logs" ON public.app_crash_logs;

DROP POLICY IF EXISTS "app_crash_logs_insert_any" ON public.app_crash_logs;
CREATE POLICY "app_crash_logs_insert_any"
  ON public.app_crash_logs FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "app_crash_logs_admin_select" ON public.app_crash_logs;
CREATE POLICY "app_crash_logs_admin_select"
  ON public.app_crash_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "app_crash_logs_admin_update" ON public.app_crash_logs;
CREATE POLICY "app_crash_logs_admin_update"
  ON public.app_crash_logs FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "app_crash_logs_admin_delete" ON public.app_crash_logs;
CREATE POLICY "app_crash_logs_admin_delete"
  ON public.app_crash_logs FOR DELETE
  TO authenticated
  USING (public.is_admin());
