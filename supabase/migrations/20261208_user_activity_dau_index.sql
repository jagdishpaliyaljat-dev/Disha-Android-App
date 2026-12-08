-- Real Daily Active Student (DAU) history support
-- The admin dashboard derives per-day DAU from user_activity_logs by filtering
-- started_at across the last 7 days and deduplicating user_id per calendar day.
-- The existing (user_id, started_at) index cannot serve a started_at-only range,
-- so add a dedicated index for the history query.
CREATE INDEX IF NOT EXISTS idx_user_activity_logs_started_at
  ON public.user_activity_logs (started_at DESC, user_id);

COMMENT ON INDEX public.idx_user_activity_logs_started_at IS
  'Supports admin DAU history queries over user_activity_logs (last 7/30 days).';
