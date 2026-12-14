-- 2026-12-15: guest attempt-sync fix + admin velocity RPC indexes.
-- Violations found by full-app audit:
-- 1. public.is_user_blocked() lacked EXECUTE for anon, so guest attempt
--    inserts (attempts table policies/triggers calling it) failed with
--    "permission denied for function is_user_blocked".
GRANT EXECUTE ON FUNCTION public.is_user_blocked() TO anon, authenticated;

-- 2. get_admin_live_velocity_metrics scans quiz_attempts /
--    user_activity_logs / user_sessions by time window; none had a
--    time+user index, contributing to DB statement timeouts (57014)
--    seen in postgrest_logs.
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_created_user
  ON public.quiz_attempts (created_at DESC, user_id);
CREATE INDEX IF NOT EXISTS idx_user_activity_started_user
  ON public.user_activity_logs (started_at DESC, user_id);
CREATE INDEX IF NOT EXISTS idx_user_sessions_started_user
  ON public.user_sessions (started_at DESC, user_id);
