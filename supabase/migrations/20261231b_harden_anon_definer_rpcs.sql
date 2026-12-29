-- Harden SECURITY DEFINER RPCs and trigger functions:
-- 1. Revoke PUBLIC/anon EXECUTE on admin-only, CRM, coupon, campaign, and auth-only RPCs.
--    Note: Postgres grants EXECUTE to PUBLIC on new functions by default, and earlier
--    REVOKEs missed new overloads and trigger functions.
-- 2. Revoke PUBLIC/anon/authenticated EXECUTE on trigger functions (triggers execute as owner).
-- 3. Prevent authenticated users from spoofing campaign CONVERSION revenue or checking
--    another user's coupon usage count via validate_and_apply_coupon.

DO $$
BEGIN
  IF to_regprocedure('public.crm_search_students(text,text,text,text,text,text,integer,integer,text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.crm_search_students(text,text,text,text,text,text,integer,integer,text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.crm_search_students(text,text,text,text,text,text,integer,integer,text) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.crm_search_students(text,text,text,text,text,text,integer,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.crm_search_students(text,text,text,text,text,text,integer,integer) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.crm_search_students(text,text,text,text,text,text,integer,integer) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_admin_live_velocity_metrics(text,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_admin_live_velocity_metrics(text,integer) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_admin_live_velocity_metrics(text,integer) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_caller_crm_role()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_caller_crm_role() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_caller_crm_role() TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_staff_role(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_staff_role(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_staff_role(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_my_entitlement_snapshot()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_my_entitlement_snapshot() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_my_entitlement_snapshot() TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.enforce_bookmark_entitlement_on_insert()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.enforce_bookmark_entitlement_on_insert() FROM PUBLIC, anon, authenticated;
  END IF;

  IF to_regprocedure('public.record_payment_settlement()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.record_payment_settlement() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- Block non-admin/non-service_role spoofing of campaign CONVERSION revenue
CREATE OR REPLACE FUNCTION public.record_campaign_interaction(
  p_campaign_id uuid,
  p_type text,
  p_revenue numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
  IF p_type = 'IMPRESSION' THEN
    UPDATE public.monetization_campaigns
       SET impressions_count = impressions_count + 1, updated_at = now()
     WHERE id = p_campaign_id;
  ELSIF p_type = 'CLICK' THEN
    UPDATE public.monetization_campaigns
       SET clicks_count = clicks_count + 1, updated_at = now()
     WHERE id = p_campaign_id;
  ELSIF p_type = 'CONVERSION' THEN
    IF v_jwt_role <> 'service_role' AND NOT COALESCE(public.is_admin(), false) THEN
      RAISE EXCEPTION 'Unauthorized: CONVERSION events must be recorded server-side';
    END IF;
    UPDATE public.monetization_campaigns
       SET conversions_count = conversions_count + 1,
           revenue_generated = revenue_generated + GREATEST(0, COALESCE(p_revenue, 0)),
           updated_at = now()
     WHERE id = p_campaign_id;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_campaign_interaction(uuid, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_campaign_interaction(uuid, text, numeric) TO authenticated, service_role;

-- Bind coupon user-limit check to auth.uid() unless called by service_role or admin
CREATE OR REPLACE FUNCTION public.validate_and_apply_coupon(
  p_code text,
  p_plan_id text,
  p_amount numeric,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_effective_uid UUID;
  v_coupon public.coupons%ROWTYPE;
  v_user_usage_count INTEGER;
  v_discount NUMERIC := 0;
  v_final_amount NUMERIC;
BEGIN
  IF v_jwt_role = 'service_role' OR COALESCE(public.is_admin(), false) THEN
    v_effective_uid := p_user_id;
  ELSE
    v_effective_uid := auth.uid();
  END IF;

  SELECT * INTO v_coupon
    FROM public.coupons
   WHERE UPPER(code) = UPPER(TRIM(p_code))
   LIMIT 1
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'error', 'कूपन कोड अमान्य है।');
  END IF;

  IF NOT v_coupon.is_active THEN
    RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन अब सक्रिय नहीं है।');
  END IF;

  IF v_coupon.valid_from > now() THEN
    RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन अभी शुरू नहीं हुआ है।');
  END IF;

  IF v_coupon.valid_until IS NOT NULL AND v_coupon.valid_until < now() THEN
    RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन समाप्त हो चुका है।');
  END IF;

  IF p_amount < v_coupon.min_order_amount THEN
    RETURN jsonb_build_object('valid', false, 'error', 'इस कूपन के लिए न्यूनतम राशि ₹' || v_coupon.min_order_amount || ' होनी चाहिए।');
  END IF;

  IF v_coupon.applicable_plans IS NOT NULL
     AND NOT (v_coupon.applicable_plans @> '["*"]'::jsonb)
     AND NOT (v_coupon.applicable_plans @> to_jsonb(p_plan_id)) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'यह कूपन इस प्लान पर लागू नहीं होता।');
  END IF;

  IF v_coupon.usage_limit IS NOT NULL AND v_coupon.times_used >= v_coupon.usage_limit THEN
    RETURN jsonb_build_object('valid', false, 'error', 'इस कूपन की अधिकतम उपयोग सीमा समाप्त हो चुकी है।');
  END IF;

  IF v_effective_uid IS NOT NULL THEN
    SELECT COUNT(*) INTO v_user_usage_count
      FROM public.coupon_usages
     WHERE coupon_id = v_coupon.id AND user_id = v_effective_uid;
    IF v_user_usage_count >= v_coupon.user_limit THEN
      RETURN jsonb_build_object('valid', false, 'error', 'आप इस कूपन का पहले ही उपयोग कर चुके हैं।');
    END IF;
  END IF;

  IF v_coupon.discount_type = 'PERCENTAGE' THEN
    v_discount := ROUND((p_amount * v_coupon.discount_value / 100.0), 2);
    IF v_coupon.max_discount_amount IS NOT NULL AND v_discount > v_coupon.max_discount_amount THEN
      v_discount := v_coupon.max_discount_amount;
    END IF;
  ELSE
    v_discount := v_coupon.discount_value;
  END IF;

  IF v_discount >= p_amount THEN
    v_discount := p_amount - 1;
  END IF;

  v_final_amount := GREATEST(1.00, p_amount - v_discount);

  RETURN jsonb_build_object(
    'valid', true,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_amount', v_discount,
    'original_amount', p_amount,
    'final_amount', v_final_amount
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_and_apply_coupon(text, text, numeric, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_and_apply_coupon(text, text, numeric, uuid) TO authenticated, service_role;
