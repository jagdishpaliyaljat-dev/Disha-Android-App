-- 2026-12-16 follow-up: fcm_tokens(user_id), push_subscriptions(user_id) and
-- questions(subtopic_id) already had PARTIAL indexes, which do not cover the
-- foreign keys for all rows. Add full (non-partial) indexes under _fk names.

CREATE INDEX IF NOT EXISTS idx_fcm_tokens_user_id_fk
  ON public.fcm_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id_fk
  ON public.push_subscriptions (user_id);
CREATE INDEX IF NOT EXISTS idx_questions_subtopic_id_fk
  ON public.questions (subtopic_id);
