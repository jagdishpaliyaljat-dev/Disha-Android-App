-- Migration: 20261214_direct_push_delivery_status.sql
-- Description: Delivery receipts for direct notifications (admin -> single student).
--
-- The send-fcm-push edge function already attempts an FCM/WebPush delivery for
-- every direct notification, but its outcome (sent / failed / not configured /
-- no device token) was fire-and-forget: Admin only ever saw the later "Seen"
-- (is_read) state and could not tell whether a push had reached the student's
-- device tray/lock screen at all. These two columns let the edge function
-- record the push outcome on the row itself (service role write), so the
-- admin drawer / CRM 360 can show: Sent -> Push delivered/failed -> Seen.
--
-- Statuses:
--   not_attempted  - row created, push never attempted via send-fcm-push
--                    (e.g. rows inserted by the smart-notification dispatcher,
--                    which tracks delivery in notification_delivery_queue)
--   sent           - FCM and/or WebPush accepted at least one message
--   failed         - device targets existed but every send failed
--   no_token       - user has no registered FCM token / WebPush subscription
--   not_configured - server lacks FIREBASE_SERVICE_ACCOUNT_JSON and VAPID keys

ALTER TABLE public.user_direct_notifications
  ADD COLUMN IF NOT EXISTS push_status TEXT NOT NULL DEFAULT 'not_attempted';

ALTER TABLE public.user_direct_notifications
  ADD COLUMN IF NOT EXISTS push_attempted_at TIMESTAMPTZ;

COMMENT ON COLUMN public.user_direct_notifications.push_status IS
  'Push delivery outcome written by send-fcm-push edge function: not_attempted|sent|failed|no_token|not_configured';
COMMENT ON COLUMN public.user_direct_notifications.push_attempted_at IS
  'When send-fcm-push last attempted delivery for this direct notification';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_direct_notifications_push_status_check'
      AND conrelid = 'public.user_direct_notifications'::regclass
  ) THEN
    ALTER TABLE public.user_direct_notifications
      ADD CONSTRAINT user_direct_notifications_push_status_check
      CHECK (push_status IN ('not_attempted', 'sent', 'failed', 'no_token', 'not_configured'));
  END IF;
END $$;
