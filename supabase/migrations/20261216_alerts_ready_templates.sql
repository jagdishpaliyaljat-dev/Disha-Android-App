-- Seed additional ready-made notification templates for the Alerts builder
-- template picker (added 2026-12-16). Idempotent: existing template_key
-- values are left untouched.
INSERT INTO public.notification_templates (template_key, category, name, title_en, title_hi, message_en, message_hi, variables, default_deep_link, default_action_label)
VALUES
  (
    'weekend_mega_test',
    'test',
    'Weekend Mega Test',
    'Weekend Mega Test is Live: {{test_name}}',
    'वीकेंड मेगा टेस्ट शुरू: {{test_name}}',
    'Attempt {{test_name}} for {{exam_name}} today and check your merit rank.',
    '{{exam_name}} के लिए {{test_name}} आज ही दें और अपनी मेरिट रैंक देखें।',
    ARRAY['test_name', 'exam_name'],
    'live_tests',
    'टेस्ट शुरू करें'
  ),
  (
    'new_pyq_set',
    'study',
    'New PYQ Set Added',
    'New {{exam_name}} PYQ Set Added!',
    'नया {{exam_name}} PYQ सेट जुड़ गया है!',
    'Fresh previous-year questions are now live in the PYQ Bank. Practice today.',
    'ताज़ा पिछले वर्षों के प्रश्न अब PYQ बैंक में उपलब्ध हैं। आज ही अभ्यास शुरू करें।',
    ARRAY['exam_name'],
    'pyq_vault',
    'अभ्यास शुरू करें'
  ),
  (
    'exam_form_last_date',
    'exam',
    'Exam Form Last Date',
    '{{exam_name}} Form Last Date: {{expiry_date}}',
    '{{exam_name}} फ़ॉर्म की अंतिम तिथि: {{expiry_date}}',
    'Do not miss the deadline — complete your {{exam_name}} application form today.',
    'अंतिम तिथि न चूकें — अपना {{exam_name}} आवेदन फ़ॉर्म आज ही पूरा करें।',
    ARRAY['exam_name', 'expiry_date'],
    'home',
    'अभी देखें'
  ),
  (
    'exam_near_revision',
    'revision',
    'Exam Approaching — Revise',
    '{{exam_name}} is Approaching, {{student_name}}!',
    '{{exam_name}} परीक्षा पास है, {{student_name}}!',
    'Revise your marked questions today and strengthen weak topics before the exam.',
    'परीक्षा से पहले अपने चिह्नित प्रश्नों का रिवीज़न करें और कमज़ोर टॉपिक मजबूत बनाएं।',
    ARRAY['student_name', 'exam_name'],
    'revision',
    'रिवीज़न खोलें'
  ),
  (
    'vip_offer_free_users',
    'offer',
    'VIP Offer for Free Students',
    'Special VIP Offer — Valid Till {{expiry_date}}',
    'ख़ास VIP ऑफ़र — {{expiry_date}} तक मान्य',
    'Upgrade to VIP for ad-free unlimited tests and detailed analytics.',
    'विज्ञापन-मुक्त असीमित टेस्ट और विस्तृत विश्लेषण के लिए VIP में अपग्रेड करें।',
    ARRAY['expiry_date'],
    'membership',
    'ऑफ़र देखें'
  ),
  (
    'inactive_comeback',
    'study',
    'Comeback Reminder',
    'We Missed You, {{student_name}}!',
    'आपकी याद आई, {{student_name}}!',
    'Restart your {{exam_name}} preparation today with just 20 questions.',
    'आज सिर्फ़ 20 प्रश्नों से अपनी {{exam_name}} तैयारी फिर शुरू करें।',
    ARRAY['student_name', 'exam_name'],
    'topics',
    'पढ़ाई फिर शुरू करें'
  )
ON CONFLICT (template_key) DO NOTHING;
