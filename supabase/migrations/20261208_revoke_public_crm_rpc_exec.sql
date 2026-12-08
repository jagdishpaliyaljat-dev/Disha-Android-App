-- Ensure PUBLIC default EXECUTE is revoked alongside anon for CRM/Admin SECURITY DEFINER RPCs
DO $$
BEGIN
  IF to_regprocedure('public.crm_get_student_360(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.crm_get_student_360(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.crm_get_student_360(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.crm_search_students(text,text,text,text,text,text,integer,integer)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.crm_search_students(text,text,text,text,text,text,integer,integer) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.crm_search_students(text,text,text,text,text,text,integer,integer) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.record_campaign_interaction(uuid,text,numeric)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.record_campaign_interaction(uuid,text,numeric) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.record_campaign_interaction(uuid,text,numeric) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.get_staff_role(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_staff_role(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_staff_role(uuid) TO authenticated, service_role;
  END IF;

  IF to_regprocedure('public.is_caller_admin()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.is_caller_admin() FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.is_caller_admin() TO authenticated, service_role;
  END IF;
END
$$;
