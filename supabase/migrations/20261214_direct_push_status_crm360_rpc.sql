-- Re-apply crm_get_student_360 with push delivery fields included in the
-- notification history (push_status / push_attempted_at from
-- 20261214_direct_push_delivery_status.sql), so CRM 360 profile shows the
-- Sent -> Push -> Seen delivery ladder. Body identical to
-- 20261207_add_activity_logs_to_crm_360.sql except the notifications SELECT.

CREATE OR REPLACE FUNCTION public.crm_get_student_360(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := public.get_caller_crm_role();
  v_can_view_pii BOOLEAN := v_role IN ('super_admin', 'admin', 'student_support', 'support_agent', 'finance_manager');
  v_can_view_payments BOOLEAN := v_role IN ('super_admin', 'admin', 'finance_manager', 'student_support', 'support_agent');
  v_profile RECORD;
  v_profile_json JSONB;
  v_login_history JSONB := '[]'::jsonb;
  v_activity_logs JSONB := '[]'::jsonb;
  v_practice JSONB := '[]'::jsonb;
  v_mock_tests JSONB := '[]'::jsonb;
  v_bookmarks JSONB := '[]'::jsonb;
  v_subscriptions JSONB := '[]'::jsonb;
  v_payments JSONB := '[]'::jsonb;
  v_tickets JSONB := '[]'::jsonb;
  v_reports JSONB := '[]'::jsonb;
  v_notifications JSONB := '[]'::jsonb;
  v_notes JSONB := '[]'::jsonb;
  v_overrides JSONB := '[]'::jsonb;
  v_admin_actions JSONB := '[]'::jsonb;
  v_attempts_count BIGINT := 0;
  v_correct_sum BIGINT := 0;
  v_total_q_sum BIGINT := 0;
BEGIN
  IF v_role NOT IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer', 'readonly_analyst'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Student profile inspection requires staff role';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Student not found';
  END IF;

  v_profile_json := jsonb_build_object(
    'id', v_profile.id,
    'display_name', COALESCE(v_profile.display_name, 'Aspirant'),
    'email', CASE WHEN v_can_view_pii THEN COALESCE(v_profile.email, '') ELSE public.mask_pii_email(v_profile.email) END,
    'phone', CASE WHEN v_can_view_pii THEN v_profile.phone ELSE public.mask_pii_phone(v_profile.phone) END,
    'pii_masked', NOT v_can_view_pii,
    'photo_url', v_profile.photo_url,
    'target_exam', COALESCE(v_profile.target_exam, 'Competitive Exams'),
    'daily_goal_questions', COALESCE(v_profile.daily_goal_questions, 30),
    'streak_days', COALESCE(v_profile.streak_days, 0),
    'status', COALESCE(v_profile.status, 'active'),
    'blocked', COALESCE(v_profile.blocked, false),
    'account_restricted_until', v_profile.account_restricted_until,
    'restriction_reason', v_profile.restriction_reason,
    'suspicious_flag', COALESCE(v_profile.suspicious_flag, false),
    'suspicious_reason', v_profile.suspicious_reason,
    'session_revoked_at', v_profile.session_revoked_at,
    'deletion_requested_at', v_profile.deletion_requested_at,
    'deletion_status', COALESCE(v_profile.deletion_status, 'none'),
    'is_premium', COALESCE(v_profile.is_premium, false),
    'premium_plan', COALESCE(v_profile.premium_plan_id, v_profile.premium_plan, 'free'),
    'premium_until', COALESCE(v_profile.premium_until, v_profile.vip_expiry),
    'created_at', v_profile.created_at,
    'last_active_at', COALESCE(v_profile.last_active_at, v_profile.updated_at, v_profile.created_at),
    'last_login_at', COALESCE(v_profile.last_login_at, v_profile.updated_at, v_profile.created_at)
  );

  -- Sessions / Login history
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(s)), '[]'::jsonb) INTO v_login_history
      FROM (
        SELECT id, session_id, platform, app_version, started_at, ended_at, duration_sec, pages_visited, events_count
        FROM public.user_sessions
        WHERE user_id = p_user_id
        ORDER BY started_at DESC
        LIMIT 30
      ) s;
  EXCEPTION WHEN undefined_table THEN
    v_login_history := '[]'::jsonb;
  END;

  -- Recent In-App Activity Logs (screen, action, details, duration)
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(ua)), '[]'::jsonb) INTO v_activity_logs
      FROM (
        SELECT id, screen, action, details, duration_seconds, started_at, ended_at
        FROM public.user_activity_logs
        WHERE user_id = p_user_id
        ORDER BY started_at DESC
        LIMIT 25
      ) ua;
  EXCEPTION WHEN undefined_table THEN
    v_activity_logs := '[]'::jsonb;
  END;

  -- Combined Practice Attempts + Stats
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(q)), '[]'::jsonb) INTO v_practice
      FROM (
        SELECT id::text, COALESCE(topic_name, topic_id, 'Practice') AS title, COALESCE(subject, 'General') AS subject,
               exam_type, COALESCE(total_q, 0) AS total_q, COALESCE(correct_q, 0) AS correct_q,
               COALESCE(wrong_q, 0) AS wrong_q, COALESCE(score_pct, 0) AS score_pct,
               COALESCE(duration_sec, 0) AS duration_sec, COALESCE(platform, 'web') AS platform, created_at
        FROM public.quiz_attempts
        WHERE user_id = p_user_id
        UNION ALL
        SELECT id::text, COALESCE(topic_id, 'Practice Quiz') AS title, COALESCE(subject_id, 'General') AS subject,
               NULL AS exam_type, COALESCE(total_questions, 0) AS total_q, COALESCE(score, 0) AS correct_q,
               GREATEST(0, COALESCE(total_questions, 0) - COALESCE(score, 0)) AS wrong_q,
               ROUND(CASE WHEN COALESCE(total_questions, 0) > 0 THEN (COALESCE(score, 0)::numeric / total_questions) * 100 ELSE 0 END, 1) AS score_pct,
               COALESCE(time_spent_seconds, 0) AS duration_sec, 'web' AS platform, created_at
        FROM public.attempts
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) q;

    SELECT COUNT(*), COALESCE(SUM(correct_q), 0), COALESCE(SUM(total_q), 0)
      INTO v_attempts_count, v_correct_sum, v_total_q_sum
      FROM (
        SELECT correct_q, total_q FROM public.quiz_attempts WHERE user_id = p_user_id
        UNION ALL
        SELECT score AS correct_q, total_questions AS total_q FROM public.attempts WHERE user_id = p_user_id
      ) agg;
  EXCEPTION WHEN undefined_table THEN
    v_practice := '[]'::jsonb;
  END;

  -- Live Mock Test Submissions
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(m)), '[]'::jsonb) INTO v_mock_tests
      FROM (
        SELECT submission_id, test_id, test_title, score, total_marks, accuracy, time_spent_seconds, submitted_at
        FROM public.live_test_submissions
        WHERE user_id = p_user_id::text
        ORDER BY submitted_at DESC
        LIMIT 30
      ) m;
  EXCEPTION WHEN undefined_table THEN
    v_mock_tests := '[]'::jsonb;
  END;

  -- Bookmarks
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(b)), '[]'::jsonb) INTO v_bookmarks
      FROM (
        SELECT id::text, question_id, created_at
        FROM public.bookmarks
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) b;
  EXCEPTION WHEN undefined_table THEN
    v_bookmarks := '[]'::jsonb;
  END;

  -- Membership & Subscription History
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(sub)), '[]'::jsonb) INTO v_subscriptions
      FROM (
        SELECT id, plan_id, order_id, status, starts_at, expires_at, created_at
        FROM public.user_subscriptions
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) sub;
  EXCEPTION WHEN undefined_table THEN
    v_subscriptions := '[]'::jsonb;
  END;

  -- Verified Payment History (only for permitted roles)
  IF v_can_view_payments THEN
    BEGIN
      SELECT COALESCE(jsonb_agg(row_to_json(pay)), '[]'::jsonb) INTO v_payments
        FROM (
          SELECT o.order_id, o.plan_id, o.amount, o.currency, o.status, o.cf_payment_id,
                 o.payment_method, o.platform, o.paid_at, o.created_at
          FROM public.orders o
          WHERE o.user_id = p_user_id
          ORDER BY o.created_at DESC
          LIMIT 30
        ) pay;
    EXCEPTION WHEN undefined_table THEN
      v_payments := '[]'::jsonb;
    END;
  END IF;

  -- Support Tickets & Objections
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_tickets
      FROM (
        SELECT id, ticket_number, subject, category, priority, status, assigned_to_email,
               first_response_at, resolved_at, created_at, updated_at
        FROM public.student_support_tickets
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) t;
  EXCEPTION WHEN undefined_table THEN
    v_tickets := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb) INTO v_reports
      FROM (
        SELECT id::text, question_id, question_text,
               COALESCE(NULLIF(student_comment, ''), issue_type, 'Reported issue') AS reason,
               status, source_exam, resolved_at, created_at
        FROM public.question_reports
        WHERE student_uid = p_user_id::text
           OR (COALESCE(v_profile.email, '') <> '' AND lower(COALESCE(student_email, '')) = lower(v_profile.email))
        ORDER BY created_at DESC
        LIMIT 30
      ) r;
  EXCEPTION WHEN undefined_table THEN
    v_reports := '[]'::jsonb;
  END;

  -- Notification History
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(n)), '[]'::jsonb) INTO v_notifications
      FROM (
        SELECT id::text, title, message, type, is_read, read_at, created_at, push_status, push_attempted_at
        FROM public.user_direct_notifications
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) n;
  EXCEPTION WHEN undefined_table THEN
    v_notifications := '[]'::jsonb;
  END;

  -- Admin Notes & Entitlement Overrides & Audit History
  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(nt)), '[]'::jsonb) INTO v_notes
      FROM (
        SELECT id, category, note, false AS is_pinned, author_email, created_at
        FROM public.student_admin_notes
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) nt;
  EXCEPTION WHEN undefined_table THEN
    v_notes := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(ov)), '[]'::jsonb) INTO v_overrides
      FROM (
        SELECT id, feature_key, override_type, custom_daily_limit, custom_monthly_limit,
               expires_at, reason, granted_by_email, is_active, created_at
        FROM public.student_entitlement_overrides
        WHERE user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 30
      ) ov;
  EXCEPTION WHEN undefined_table THEN
    v_overrides := '[]'::jsonb;
  END;

  BEGIN
    SELECT COALESCE(jsonb_agg(row_to_json(al)), '[]'::jsonb) INTO v_admin_actions
      FROM (
        SELECT id::text, module, action, actor_email, actor_role, reason, details, created_at
        FROM public.admin_audit_logs
        WHERE target_user_id = p_user_id
        UNION ALL
        SELECT id::text, 'membership' AS module, action, COALESCE(performed_by_email, 'admin') AS actor_email,
               'admin' AS actor_role, notes AS reason,
               jsonb_build_object('plan_id', plan_id, 'duration_days', duration_days) AS details, created_at
        FROM public.subscription_audit_logs
        WHERE target_user_id = p_user_id
        ORDER BY created_at DESC
        LIMIT 50
      ) al;
  EXCEPTION WHEN undefined_table THEN
    v_admin_actions := '[]'::jsonb;
  END;

  RETURN jsonb_build_object(
    'profile', v_profile_json,
    'sessions', v_login_history,
    'activity_logs', v_activity_logs,
    'practice_attempts', v_practice,
    'attempt_summary', jsonb_build_object(
      'total_attempts', v_attempts_count,
      'total_correct', v_correct_sum,
      'total_questions', v_total_q_sum,
      'accuracy_pct', CASE WHEN v_total_q_sum > 0 THEN ROUND((v_correct_sum::numeric / v_total_q_sum) * 100, 1) ELSE 0 END
    ),
    'mock_tests', v_mock_tests,
    'bookmarks', v_bookmarks,
    'subscriptions', v_subscriptions,
    'payments', v_payments,
    'can_view_payments', v_can_view_payments,
    'support_tickets', v_tickets,
    'question_reports', v_reports,
    'notifications', v_notifications,
    'admin_notes', v_notes,
    'entitlement_overrides', v_overrides,
    'admin_actions', v_admin_actions
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.crm_get_student_360(UUID) TO authenticated, service_role;
