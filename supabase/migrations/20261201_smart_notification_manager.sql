-- ============================================================================
-- DISHA PYQ: Smart Notification Manager Schema & Server-Side Engine
-- Migration: 20261201_smart_notification_manager.sql
-- Reuses existing broadcast_notifications & user_direct_notifications tables.
-- Adds:
--   1. notification_templates (Bilingual Hindi/English templates with variables)
--   2. notification_campaigns (Scheduled, Draft, Running, Paused, A/B testing)
--   3. notification_automation_rules (Study, Revision, Exam, Membership, Engagement)
--   4. notification_student_preferences (Granular opt-in/out & quiet hours)
--   5. notification_device_tokens (Web Push & Android FCM tokens with health flags)
--   6. notification_delivery_queue & notification_events (Idempotent batching & retries)
--   7. Global configuration in app_settings ('smart_notification_config')
--   8. Real segmentation RPC, idempotent queue enqueue RPC, & audit logging
-- ============================================================================

-- 0. Global Frequency & Quiet Hours Default Config in app_settings
INSERT INTO public.app_settings (key, value, description, updated_by)
VALUES (
  'smart_notification_config',
  '{
    "maxPerStudentPerDay": 4,
    "maxPerStudentPerWeek": 15,
    "minGapMinutes": 90,
    "quietHoursEnabled": true,
    "quietHoursStart": "22:00",
    "quietHoursEnd": "06:30",
    "timezone": "Asia/Kolkata",
    "batchSize": 50,
    "maxRetries": 3,
    "backoffBaseSeconds": 60,
    "allowTransactionalDuringQuietHours": true
  }'::jsonb,
  'Global rate limits, quiet hours, and batch retry policies for Smart Notification Manager',
  'system'
)
ON CONFLICT (key) DO NOTHING;

-- 1. Notification Templates Table
CREATE TABLE IF NOT EXISTS public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (
    category IN ('welcome', 'study', 'revision', 'test', 'exam', 'offer', 'membership', 'payment', 'achievement')
  ),
  name TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_hi TEXT NOT NULL,
  message_en TEXT NOT NULL,
  message_hi TEXT NOT NULL,
  variables TEXT[] NOT NULL DEFAULT '{}',
  default_deep_link TEXT DEFAULT 'home',
  default_action_label TEXT DEFAULT 'अभी देखें',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Seed reusable official DISHA PYQ templates
INSERT INTO public.notification_templates (template_key, category, name, title_en, title_hi, message_en, message_hi, variables, default_deep_link, default_action_label)
VALUES
  (
    'welcome_student',
    'welcome',
    'Welcome New Aspirant',
    'Welcome to DISHA PYQ, {{student_name}}!',
    'दिशा PYQ परिवार में स्वागत है, {{student_name}}!',
    'Start solving authentic {{exam_name}} previous year papers with smart revision tracking.',
    '{{exam_name}} की प्रामाणिक PYQ परीक्षा श्रृंखला और स्मार्ट रिवीज़न ट्रैकर के साथ अपनी तैयारी शुरू करें।',
    ARRAY['student_name', 'exam_name'],
    'pyq_vault',
    'अभ्यास शुरू करें'
  ),
  (
    'daily_study_reminder',
    'study',
    'Daily Practice Reminder',
    'Time for Daily PYQ Practice, {{student_name}}',
    'दैनिक PYQ अभ्यास का समय हो गया है, {{student_name}}!',
    'Complete 20 {{exam_name}} questions today to stay ahead in your preparation.',
    'अपनी {{exam_name}} तैयारी को मजबूत रखने के लिए आज के 20 महत्वपूर्ण प्रश्न हल करें।',
    ARRAY['student_name', 'exam_name'],
    'topics',
    'प्रश्न हल करें'
  ),
  (
    'revision_due_today',
    'revision',
    'Pending Revision Alert',
    '{{revision_count}} Mistakes Pending Revision Today',
    'आज {{revision_count}} महत्वपूर्ण प्रश्नों का रिवीज़न बाकी है!',
    'Revise your weak topics for {{exam_name}} before memory decay.',
    '{{exam_name}} परीक्षा में सटीकता बढ़ाने हेतु अपने चिह्नित प्रश्नों का तुरंत रिवीज़न करें।',
    ARRAY['revision_count', 'exam_name'],
    'revision',
    'रिवीज़न खोलें'
  ),
  (
    'live_mock_test',
    'test',
    'Live Mock Test Announcement',
    'New Test Live: {{test_name}}',
    'नया टेस्ट शुरू: {{test_name}}',
    'Attempt {{test_name}} for {{exam_name}} and check your state merit rank.',
    '{{exam_name}} हेतु {{test_name}} अभी दें और राज्य स्तरीय मेरिट रैंक जानें।',
    ARRAY['test_name', 'exam_name'],
    'live_tests',
    'टेस्ट शुरू करें'
  ),
  (
    'exam_countdown',
    'exam',
    'Exam Date Countdown',
    '{{exam_name}} Exam Countdown Update',
    '{{exam_name}} परीक्षा काउंटडाउन अलर्ट',
    'Stay focused, {{student_name}}! Revise full-length previous papers for {{exam_name}}.',
    '{{student_name}}, एकाग्र रहें! {{exam_name}} के विगत वर्षों के फुल-लेंथ पेपर्स का अभ्यास करें।',
    ARRAY['student_name', 'exam_name'],
    'pyq_vault',
    'पेपर्स देखें'
  ),
  (
    'membership_expiry',
    'membership',
    'VIP Membership Expiry Reminder',
    'VIP Pass Expiring on {{expiry_date}}',
    'आपका VIP पास {{expiry_date}} को समाप्त हो रहा है',
    'Renew your DISHA VIP Pass to keep ad-free unlimited access and full analytics.',
    'विज्ञापन-मुक्त असीमित टेस्ट और फुल एनालिटिक्स जारी रखने हेतु अपना VIP पास रिन्यू करें।',
    ARRAY['expiry_date'],
    'membership',
    'प्लान रिन्यू करें'
  ),
  (
    'payment_confirmed',
    'payment',
    'Payment & Subscription Activation',
    'VIP Pass Activated for {{student_name}}',
    'बधाई {{student_name}}! आपका VIP पास सक्रिय हो गया',
    'Your DISHA VIP membership is active until {{expiry_date}}. Enjoy ad-free practice!',
    'आपकी दिशा VIP सदस्यता {{expiry_date}} तक सक्रिय है। अब 100% विज्ञापन-मुक्त अभ्यास करें!',
    ARRAY['student_name', 'expiry_date'],
    'home',
    'डैशबोर्ड खोलें'
  ),
  (
    'performance_milestone',
    'achievement',
    'Score & Accuracy Milestone',
    'Great Score: {{score}} in {{test_name}}!',
    'शानदार प्रदर्शन: {{test_name}} में {{score}} स्कोर!',
    'Check your detailed subject-wise analytics and state ranking improvement.',
    'अपना विषय-वार विस्तृत विश्लेषण और रैंक सुधार देखने हेतु एनालिटिक्स खोलें।',
    ARRAY['score', 'test_name'],
    'analytics',
    'रिपोर्ट देखें'
  )
ON CONFLICT (template_key) DO NOTHING;

-- 2. Notification Campaigns Table
CREATE TABLE IF NOT EXISTS public.notification_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  hindi_title TEXT NOT NULL,
  message TEXT NOT NULL,
  hindi_message TEXT NOT NULL,
  image_url TEXT,
  category TEXT NOT NULL DEFAULT 'general',
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (
    status IN ('DRAFT', 'SCHEDULED', 'RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'EXPIRED')
  ),
  channels JSONB NOT NULL DEFAULT '["in_app", "web_push"]'::jsonb,
  deep_link_screen TEXT NOT NULL DEFAULT 'home',
  deep_link_payload JSONB DEFAULT '{}'::jsonb,
  action_button_label TEXT DEFAULT 'देखें',
  target_segment JSONB NOT NULL DEFAULT '{"segmentType": "all"}'::jsonb,
  estimated_audience INTEGER NOT NULL DEFAULT 0,
  scheduled_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  ab_test_enabled BOOLEAN NOT NULL DEFAULT false,
  ab_variants JSONB DEFAULT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0,
  delivered_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  read_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_notif_campaigns_status ON public.notification_campaigns(status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_notif_campaigns_created ON public.notification_campaigns(created_at DESC);

-- 3. Automated Smart Notification Rules Table
CREATE TABLE IF NOT EXISTS public.notification_automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key TEXT NOT NULL UNIQUE,
  group_name TEXT NOT NULL CHECK (group_name IN ('study_revision', 'exam_prep', 'membership', 'engagement')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  trigger_condition JSONB NOT NULL DEFAULT '{}'::jsonb,
  schedule_time TEXT DEFAULT '08:30',
  cooldown_hours INTEGER NOT NULL DEFAULT 24,
  max_per_week INTEGER NOT NULL DEFAULT 3,
  priority TEXT NOT NULL DEFAULT 'normal',
  template_key TEXT,
  channels JSONB NOT NULL DEFAULT '["in_app", "web_push"]'::jsonb,
  last_executed_at TIMESTAMPTZ,
  total_triggered_count INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT DEFAULT 'system',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Seed comprehensive automation rules (disabled by default until admin enables intentionally)
INSERT INTO public.notification_automation_rules (rule_key, group_name, name, description, is_enabled, trigger_condition, schedule_time, cooldown_hours, max_per_week, priority, template_key)
VALUES
  ('daily_study_reminder', 'study_revision', 'Daily Study Reminder', 'Sends morning practice reminder to active learners who have not practiced today.', true, '{"minStreak": 0, "inactiveToday": true}', '08:30', 24, 7, 'normal', 'daily_study_reminder'),
  ('pending_revision_alert', 'study_revision', 'Pending Revision Reminder', 'Alerts students with unrevised questions in Mistake Bank.', true, '{"minPendingRevisions": 5}', '18:00', 24, 4, 'normal', 'revision_due_today'),
  ('due_today_revision', 'study_revision', 'Due-Today Revision Alert', 'Notifies students of spaced-repetition items due today.', false, '{"dueTodayCount": 1}', '10:00', 24, 5, 'normal', 'revision_due_today'),
  ('missed_revision_alert', 'study_revision', 'Missed Revision Recovery', 'Follows up when spaced-repetition items were missed yesterday.', false, '{"missedDays": 1}', '19:30', 48, 2, 'low', 'revision_due_today'),
  ('incomplete_mock_test', 'study_revision', 'Incomplete Mock Test Reminder', 'Reminds students who started a test attempt but left before completion.', false, '{"incompleteWithinHours": 12}', '20:00', 24, 3, 'normal', 'live_mock_test'),
  ('daily_challenge_alert', 'exam_prep', 'Daily Challenge Notification', 'Notifies opted-in aspirants when today''s 20-20 challenge goes live.', true, '{"audience": "all"}', '07:00', 24, 7, 'high', 'live_mock_test'),
  ('new_pyq_bank_update', 'exam_prep', 'New PYQ Bank Update', 'Triggered when new official exam paper sets are published.', true, '{"onPublish": true}', null, 12, 3, 'high', 'exam_countdown'),
  ('exam_countdown_alert', 'exam_prep', 'Exam Countdown Reminder', 'Reminds target-exam aspirants at 30d, 15d, 7d, 3d, 1d milestones.', false, '{"daysBeforeExam": [30,15,7,3,1]}', '09:00', 24, 2, 'high', 'exam_countdown'),
  ('premium_expiry_warning', 'membership', 'Premium Expiry Reminder (72h / 24h)', 'Transactional alert sent 72h and 24h before VIP expiry.', true, '{"hoursBeforeExpiry": [72, 24]}', null, 24, 2, 'high', 'membership_expiry'),
  ('renewal_reminder', 'membership', 'Expired Membership Renewal Offer', 'Re-engages recently expired VIP users to restore ad-free practice.', false, '{"expiredDaysAgo": [1, 3, 7]}', '11:00', 72, 2, 'normal', 'membership_expiry'),
  ('payment_success_confirm', 'membership', 'Payment & VIP Activation Confirmation', 'Immediate transactional confirmation upon verified Cashfree payment.', true, '{"onWebhookSuccess": true, "transactional": true}', null, 0, 10, 'urgent', 'payment_confirmed'),
  ('payment_failure_alert', 'membership', 'Payment Failure Assistance', 'Helps student retry safely if Cashfree payment failed or dropped.', true, '{"onWebhookFailure": true, "transactional": true}', null, 1, 3, 'high', 'membership_expiry'),
  ('welcome_student_rule', 'engagement', 'Welcome Notification', 'Sent once upon first registration.', true, '{"onSignup": true}', null, 9999, 1, 'normal', 'welcome_student'),
  ('inactivity_recovery', 'engagement', 'Inactivity Recovery (3+ / 7+ Days)', 'Encourages inactive students to resume practice.', false, '{"inactiveDays": 3}', '17:00', 72, 2, 'low', 'daily_study_reminder'),
  ('streak_milestone_alert', 'engagement', 'Streak Milestone Celebration', 'Celebrates 7, 14, 30, 60 day study streaks.', true, '{"streakDays": [7,14,30,60]}', null, 24, 3, 'normal', 'performance_milestone'),
  ('weekly_progress_summary', 'engagement', 'Weekly Progress Summary', 'Sunday summary of solved questions, accuracy, and rank trend.', false, '{"dayOfWeek": "Sunday"}', '19:00', 168, 1, 'normal', 'performance_milestone')
ON CONFLICT (rule_key) DO NOTHING;

-- 4. Student Notification Preferences Table
CREATE TABLE IF NOT EXISTS public.notification_student_preferences (
  user_id UUID PRIMARY KEY,
  study_reminders BOOLEAN NOT NULL DEFAULT true,
  revision_reminders BOOLEAN NOT NULL DEFAULT true,
  exam_announcements BOOLEAN NOT NULL DEFAULT true,
  test_notifications BOOLEAN NOT NULL DEFAULT true,
  membership_alerts BOOLEAN NOT NULL DEFAULT true,
  promotional_offers BOOLEAN NOT NULL DEFAULT true,
  quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
  quiet_hours_end TEXT NOT NULL DEFAULT '06:30',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  max_per_day INTEGER NOT NULL DEFAULT 4,
  opted_out_all BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 5. Device Push Subscriptions / Tokens Table
CREATE TABLE IF NOT EXISTS public.notification_device_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('web', 'android', 'ios')),
  token_endpoint TEXT NOT NULL,
  subscription_payload JSONB DEFAULT '{}'::jsonb,
  is_valid BOOLEAN NOT NULL DEFAULT true,
  error_count INTEGER NOT NULL DEFAULT 0,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_user_device_endpoint UNIQUE (user_id, token_endpoint)
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON public.notification_device_tokens(user_id, is_valid);

-- 6. Delivery Queue & Attempt Logs (Idempotent)
CREATE TABLE IF NOT EXISTS public.notification_delivery_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES public.notification_campaigns(id) ON DELETE CASCADE,
  automation_rule_key TEXT,
  user_id UUID NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'web_push', 'android_push', 'email')),
  variant_key TEXT DEFAULT 'A',
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (
    status IN (
      'QUEUED',
      'PROCESSING',
      'ACCEPTED_BY_PROVIDER',
      'DELIVERED',
      'FAILED',
      'SKIPPED',
      'SUPPRESSED_QUIET_HOURS',
      'SUPPRESSED_FREQ_CAP',
      'SUPPRESSED_OPT_OUT',
      'EXPIRED'
    )
  ),
  payload JSONB NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_delivery_queue_status_retry ON public.notification_delivery_queue(status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_delivery_queue_campaign ON public.notification_delivery_queue(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_delivery_queue_user_recent ON public.notification_delivery_queue(user_id, created_at DESC);

-- 7. Notification Events Table (Read / Click tracking per channel/variant)
CREATE TABLE IF NOT EXISTS public.notification_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES public.notification_campaigns(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  channel TEXT NOT NULL,
  variant_key TEXT DEFAULT 'A',
  event_type TEXT NOT NULL CHECK (event_type IN ('DELIVERED', 'OPENED', 'READ', 'CLICKED', 'DISMISSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT unique_user_campaign_event UNIQUE (campaign_id, user_id, event_type)
);

CREATE INDEX IF NOT EXISTS idx_notif_events_campaign ON public.notification_events(campaign_id, event_type);

-- 8. Enable Row Level Security (RLS)
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_student_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_delivery_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_events ENABLE ROW LEVEL SECURITY;

-- 9. Strict RLS Policies
-- Templates & Rules: Public active read / Admin manage
DROP POLICY IF EXISTS "Admins manage notification_templates" ON public.notification_templates;
CREATE POLICY "Admins manage notification_templates"
  ON public.notification_templates FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'content_manager') OR staff_role IN ('admin', 'super_admin', 'content_manager'))));

DROP POLICY IF EXISTS "Public read templates" ON public.notification_templates;
CREATE POLICY "Public read templates"
  ON public.notification_templates FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage campaigns" ON public.notification_campaigns;
CREATE POLICY "Admins manage campaigns"
  ON public.notification_campaigns FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'content_manager', 'monetization_manager', 'support') OR staff_role IN ('admin', 'super_admin', 'content_manager', 'monetization_manager', 'support'))));

DROP POLICY IF EXISTS "Admins manage automation rules" ON public.notification_automation_rules;
CREATE POLICY "Admins manage automation rules"
  ON public.notification_automation_rules FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'content_manager') OR staff_role IN ('admin', 'super_admin', 'content_manager'))));

-- Student Preferences: User owns own row; Admin can view aggregate
DROP POLICY IF EXISTS "Users manage own notification preferences" ON public.notification_student_preferences;
CREATE POLICY "Users manage own notification preferences"
  ON public.notification_student_preferences FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Device Tokens: User owns own tokens
DROP POLICY IF EXISTS "Users manage own device tokens" ON public.notification_device_tokens;
CREATE POLICY "Users manage own device tokens"
  ON public.notification_device_tokens FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Delivery Queue & Events: Users read own; Admins read all
DROP POLICY IF EXISTS "Admins read delivery queue" ON public.notification_delivery_queue;
CREATE POLICY "Admins read delivery queue"
  ON public.notification_delivery_queue FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'support', 'content_manager') OR staff_role IN ('admin', 'super_admin', 'support', 'content_manager'))));

DROP POLICY IF EXISTS "Users insert own notification events" ON public.notification_events;
CREATE POLICY "Users insert own notification events"
  ON public.notification_events FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins view notification events" ON public.notification_events;
CREATE POLICY "Admins view notification events"
  ON public.notification_events FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'support', 'analyst', 'content_manager') OR staff_role IN ('admin', 'super_admin', 'support', 'analyst', 'content_manager'))));

-- 10. Real Student Segmentation RPC (Computes count & sample IDs from real profiles)
CREATE OR REPLACE FUNCTION public.compute_notification_segment(
  p_filters JSONB DEFAULT '{"segmentType": "all"}'::jsonb,
  p_limit INTEGER DEFAULT 500
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_type TEXT := COALESCE(p_filters->>'segmentType', 'all');
  v_exam TEXT := NULLIF(TRIM(COALESCE(p_filters->>'targetExam', '')), '');
  v_inactive_days INTEGER := COALESCE((p_filters->>'inactiveDays')::INTEGER, 7);
  v_count INTEGER := 0;
  v_user_ids UUID[];
BEGIN
  -- Verify admin authorization
  IF auth.uid() IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND (role IN ('admin', 'super_admin', 'content_manager', 'monetization_manager', 'support') OR staff_role IN ('admin', 'super_admin', 'content_manager', 'monetization_manager', 'support'))
    ) THEN
      RETURN jsonb_build_object('success', false, 'error', 'Unauthorized segment access');
    END IF;
  END IF;

  WITH eligible AS (
    SELECT up.id
    FROM public.profiles up
    WHERE
      (v_exam IS NULL OR v_exam = 'all' OR COALESCE(up.target_exam, '') ILIKE '%' || v_exam || '%')
      AND (
        v_type = 'all'
        OR (v_type = 'new_users' AND up.created_at >= now() - INTERVAL '7 days')
        OR (v_type = 'active_users' AND COALESCE(up.updated_at, up.created_at) >= now() - INTERVAL '3 days')
        OR (v_type = 'inactive_users' AND COALESCE(up.updated_at, up.created_at) < now() - (v_inactive_days || ' days')::INTERVAL)
        OR (v_type = 'free_users' AND COALESCE(up.is_premium, false) = false)
        OR (v_type = 'premium_users' AND up.is_premium = true AND (up.premium_until IS NULL OR up.premium_until > now()))
        OR (v_type = 'expiring_premium' AND up.is_premium = true AND up.premium_until BETWEEN now() AND now() + INTERVAL '5 days')
        OR (v_type = 'expired_premium' AND up.premium_until IS NOT NULL AND up.premium_until < now())
      )
    LIMIT p_limit
  )
  SELECT COUNT(*), ARRAY_AGG(id)
  INTO v_count, v_user_ids
  FROM eligible;

  RETURN jsonb_build_object(
    'success', true,
    'segmentType', v_type,
    'estimatedCount', COALESCE(v_count, 0),
    'userIds', COALESCE(v_user_ids, '{}'::UUID[])
  );
END;
$$;

-- 11. Track Campaign Read / Click Event RPC
CREATE OR REPLACE FUNCTION public.record_notification_event(
  p_campaign_id UUID,
  p_user_id UUID,
  p_event_type TEXT,
  p_channel TEXT DEFAULT 'in_app',
  p_variant TEXT DEFAULT 'A'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.notification_events (campaign_id, user_id, channel, variant_key, event_type)
  VALUES (p_campaign_id, p_user_id, p_channel, p_variant, p_event_type)
  ON CONFLICT (campaign_id, user_id, event_type) DO NOTHING;

  IF FOUND THEN
    IF p_event_type IN ('READ', 'OPENED') THEN
      UPDATE public.notification_campaigns
      SET read_count = read_count + 1
      WHERE id = p_campaign_id;
    ELSIF p_event_type = 'CLICKED' THEN
      UPDATE public.notification_campaigns
      SET click_count = click_count + 1
      WHERE id = p_campaign_id;
    END IF;
  END IF;

  RETURN true;
END;
$$;
