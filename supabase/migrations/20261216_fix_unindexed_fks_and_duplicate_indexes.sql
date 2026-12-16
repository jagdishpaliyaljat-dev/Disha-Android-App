-- 2026-12-16: Advisor cleanup (performance) — flood fix follow-up.
-- 1) Cover every foreign key that had no supporting index (detected via
--    pg_constraint/pg_index check + Supabase database advisors). The
--    questions table is the largest relation; subtopic_id lookups were
--    doing sequential scans during curriculum/category joins.
-- 2) Drop exact-duplicate indexes reported by advisors.

CREATE INDEX IF NOT EXISTS idx_app_configuration_versions_created_by
  ON public.app_configuration_versions (created_by);
CREATE INDEX IF NOT EXISTS idx_app_configuration_versions_published_by
  ON public.app_configuration_versions (published_by);
CREATE INDEX IF NOT EXISTS idx_cashfree_subscription_charges_subscription_id
  ON public.cashfree_subscription_charges (subscription_id);
CREATE INDEX IF NOT EXISTS idx_fcm_tokens_user_id
  ON public.fcm_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_free_plan_versions_created_by
  ON public.free_plan_versions (created_by);
CREATE INDEX IF NOT EXISTS idx_free_plan_versions_published_by
  ON public.free_plan_versions (published_by);
CREATE INDEX IF NOT EXISTS idx_plan_audit_logs_performed_by
  ON public.plan_audit_logs (performed_by);
CREATE INDEX IF NOT EXISTS idx_profiles_invited_by
  ON public.profiles (invited_by);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_questions_subtopic_id
  ON public.questions (subtopic_id);
CREATE INDEX IF NOT EXISTS idx_referrals_order_id
  ON public.referrals (order_id);
CREATE INDEX IF NOT EXISTS idx_staff_invitations_invited_by
  ON public.staff_invitations (invited_by);
CREATE INDEX IF NOT EXISTS idx_student_entitlement_overrides_granted_by
  ON public.student_entitlement_overrides (granted_by);
CREATE INDEX IF NOT EXISTS idx_subscription_audit_logs_performed_by
  ON public.subscription_audit_logs (performed_by);
CREATE INDEX IF NOT EXISTS idx_subscription_audit_logs_target_user_id
  ON public.subscription_audit_logs (target_user_id);
CREATE INDEX IF NOT EXISTS idx_user_direct_notifications_sent_by
  ON public.user_direct_notifications (sent_by);

-- Exact duplicates (identical definitions reported by advisors). Keep the
-- idx_<table>_created_at / idx_user_activity_logs_started_at variants.
DROP INDEX IF EXISTS public.idx_crash_logs_created_at;
DROP INDEX IF EXISTS public.idx_user_activity_started_user;
