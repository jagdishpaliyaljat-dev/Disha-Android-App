-- Consolidated student boot RPC: collapses separate profile flags, subscription summary,
-- entitlement snapshot, and unread direct notification count into 1 HTTP call (instead of 4-5).
-- SECURITY INVOKER so all existing table RLS policies apply normally.
CREATE OR REPLACE FUNCTION public.get_student_boot_state()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_profile JSONB := NULL;
  v_unread_direct INTEGER := 0;
  v_subscription JSONB := jsonb_build_object('state', 'FREE', 'is_premium', false);
  v_entitlement JSONB := jsonb_build_object('authenticated', false);
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object(
      'authenticated', false,
      'profile_flags', NULL,
      'subscription', v_subscription,
      'entitlement', v_entitlement,
      'unread_direct_count', 0,
      'server_time', now()
    );
  END IF;

  SELECT jsonb_build_object(
    'id', p.id,
    'role', p.role,
    'staff_role', p.staff_role,
    'staff_status', p.staff_status,
    'status', p.status,
    'blocked', COALESCE(p.blocked, false),
    'account_restricted_until', p.account_restricted_until,
    'restriction_reason', p.restriction_reason,
    'session_revoked_at', p.session_revoked_at,
    'deletion_status', p.deletion_status,
    'is_premium', COALESCE(p.is_premium, false),
    'premium_plan', p.premium_plan,
    'premium_until', p.premium_until,
    'streak_days', COALESCE(p.streak_days, 0),
    'updated_at', p.updated_at
  )
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_uid
  LIMIT 1;

  SELECT COUNT(*)::integer
  INTO v_unread_direct
  FROM public.user_direct_notifications n
  WHERE n.user_id = v_uid
    AND COALESCE(n.is_read, false) = false;

  v_subscription := public.get_student_subscription_summary();
  v_entitlement := public.get_my_entitlement_snapshot();

  RETURN jsonb_build_object(
    'authenticated', true,
    'profile_flags', v_profile,
    'subscription', v_subscription,
    'entitlement', v_entitlement,
    'unread_direct_count', v_unread_direct,
    'server_time', now()
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_student_boot_state() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_student_boot_state() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_student_boot_state() TO authenticated;
