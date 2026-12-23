-- One-time cleanup: deactivate broadcast notifications older than 7 days
-- so old announcements no longer appear as active in Supabase or user feeds.
UPDATE public.broadcast_notifications
SET is_active = false
WHERE is_active = true
  AND created_at < NOW() - INTERVAL '7 days';
