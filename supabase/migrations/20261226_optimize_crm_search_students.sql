-- Optimize Admin Students directory loading speed (crm_search_students)
-- 1. Add B-tree indexes covering default newest-first sort and common quick filters
-- 2. Add an index-scan fast path in crm_search_students when no search/filter is active
--    (avoids ORDER BY CASE WHEN ... END full-table sort on every directory load)
-- 3. Preserve exact 9-argument signature, RBAC enforcement, PII masking, and JSON shape.

CREATE INDEX IF NOT EXISTS idx_profiles_created_at_desc
  ON public.profiles (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_blocked_created_at
  ON public.profiles (blocked, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profiles_premium_created_at
  ON public.profiles (is_premium, created_at DESC);

CREATE OR REPLACE FUNCTION public.crm_search_students(
  p_search TEXT DEFAULT '',
  p_status TEXT DEFAULT 'all',
  p_membership TEXT DEFAULT 'all',
  p_exam TEXT DEFAULT 'all',
  p_sort_by TEXT DEFAULT 'created_at',
  p_sort_dir TEXT DEFAULT 'desc',
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25,
  p_platform TEXT DEFAULT 'all'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := public.get_caller_crm_role();
  v_can_view_pii BOOLEAN := v_role IN ('super_admin', 'admin', 'student_support', 'support_agent', 'finance_manager');
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_page_size, 25), 1), 100);
  v_page INTEGER := GREATEST(COALESCE(p_page, 1), 1);
  v_offset INTEGER := (v_page - 1) * v_limit;
  v_search TEXT := lower(trim(COALESCE(p_search, '')));
  v_platform TEXT := lower(trim(COALESCE(p_platform, 'all')));
  v_is_unfiltered BOOLEAN := (
    v_search = ''
    AND COALESCE(p_status, 'all') = 'all'
    AND COALESCE(p_membership, 'all') = 'all'
    AND COALESCE(p_exam, 'all') = 'all'
    AND (v_platform = 'all' OR v_platform = '')
  );
  v_total BIGINT := 0;
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF v_role NOT IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer', 'readonly_analyst'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Student directory requires authorized staff role';
  END IF;

  -- Fast path: unfiltered newest-first / oldest-first uses idx_profiles_created_at_desc directly
  IF v_is_unfiltered AND COALESCE(p_sort_by, 'created_at') = 'created_at' THEN
    SELECT COUNT(*) INTO v_total FROM public.profiles;

    IF COALESCE(p_sort_dir, 'desc') = 'asc' THEN
      SELECT COALESCE(jsonb_agg(row_to_json(sub)), '[]'::jsonb)
        INTO v_rows
        FROM (
          SELECT
            p.id,
            COALESCE(p.display_name, 'Aspirant') AS display_name,
            CASE WHEN v_can_view_pii THEN COALESCE(p.email, '') ELSE public.mask_pii_email(p.email) END AS email,
            CASE WHEN v_can_view_pii THEN p.phone ELSE public.mask_pii_phone(p.phone) END AS phone,
            NOT v_can_view_pii AS pii_masked,
            p.created_at AS registration_date,
            COALESCE(p.last_active_at, p.updated_at, p.created_at) AS last_active_at,
            CASE
              WHEN COALESCE(p.blocked, false) OR p.status = 'blocked' THEN 'blocked'
              WHEN p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now() THEN 'restricted'
              ELSE COALESCE(p.status, 'active')
            END AS account_status,
            COALESCE(p.target_exam, 'Competitive Exams') AS target_exam,
            COALESCE(p.is_premium, false) AS is_premium,
            COALESCE(p.premium_plan_id, p.premium_plan, 'free') AS premium_plan,
            COALESCE(p.premium_until, p.vip_expiry) AS subscription_expiry,
            p.suspicious_flag,
            p.deletion_status,
            p.role,
            p.staff_role,
            p.streak_days,
            COALESCE(NULLIF(LOWER(p.signup_platform), ''), 'unknown') AS signup_platform
          FROM public.profiles p
          ORDER BY p.created_at ASC
          LIMIT v_limit
          OFFSET v_offset
        ) sub;
    ELSE
      SELECT COALESCE(jsonb_agg(row_to_json(sub)), '[]'::jsonb)
        INTO v_rows
        FROM (
          SELECT
            p.id,
            COALESCE(p.display_name, 'Aspirant') AS display_name,
            CASE WHEN v_can_view_pii THEN COALESCE(p.email, '') ELSE public.mask_pii_email(p.email) END AS email,
            CASE WHEN v_can_view_pii THEN p.phone ELSE public.mask_pii_phone(p.phone) END AS phone,
            NOT v_can_view_pii AS pii_masked,
            p.created_at AS registration_date,
            COALESCE(p.last_active_at, p.updated_at, p.created_at) AS last_active_at,
            CASE
              WHEN COALESCE(p.blocked, false) OR p.status = 'blocked' THEN 'blocked'
              WHEN p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now() THEN 'restricted'
              ELSE COALESCE(p.status, 'active')
            END AS account_status,
            COALESCE(p.target_exam, 'Competitive Exams') AS target_exam,
            COALESCE(p.is_premium, false) AS is_premium,
            COALESCE(p.premium_plan_id, p.premium_plan, 'free') AS premium_plan,
            COALESCE(p.premium_until, p.vip_expiry) AS subscription_expiry,
            p.suspicious_flag,
            p.deletion_status,
            p.role,
            p.staff_role,
            p.streak_days,
            COALESCE(NULLIF(LOWER(p.signup_platform), ''), 'unknown') AS signup_platform
          FROM public.profiles p
          ORDER BY p.created_at DESC
          LIMIT v_limit
          OFFSET v_offset
        ) sub;
    END IF;

    RETURN jsonb_build_object(
      'students', v_rows,
      'total', v_total,
      'page', v_page,
      'page_size', v_limit,
      'pii_masked', NOT v_can_view_pii,
      'caller_role', v_role
    );
  END IF;

  -- Filtered/search path: compute total + page in a single filtered pass via CTE
  WITH filtered AS (
    SELECT
      p.id,
      COALESCE(p.display_name, 'Aspirant') AS display_name,
      p.email AS raw_email,
      p.phone AS raw_phone,
      p.created_at AS registration_date,
      COALESCE(p.last_active_at, p.updated_at, p.created_at) AS last_active_at,
      CASE
        WHEN COALESCE(p.blocked, false) OR p.status = 'blocked' THEN 'blocked'
        WHEN p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now() THEN 'restricted'
        ELSE COALESCE(p.status, 'active')
      END AS account_status,
      COALESCE(p.target_exam, 'Competitive Exams') AS target_exam,
      COALESCE(p.is_premium, false) AS is_premium,
      COALESCE(p.premium_plan_id, p.premium_plan, 'free') AS premium_plan,
      COALESCE(p.premium_until, p.vip_expiry) AS subscription_expiry,
      p.suspicious_flag,
      p.deletion_status,
      p.role,
      p.staff_role,
      p.streak_days,
      COALESCE(NULLIF(LOWER(p.signup_platform), ''), 'unknown') AS signup_platform
    FROM public.profiles p
    WHERE (
        v_search = ''
        OR lower(COALESCE(p.display_name, '')) LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.email, '')) LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.phone, '')) LIKE '%' || v_search || '%'
        OR p.id::text LIKE '%' || v_search || '%'
        OR lower(COALESCE(p.target_exam, '')) LIKE '%' || v_search || '%'
      )
      AND (
        p_status = 'all'
        OR (p_status = 'active' AND COALESCE(p.status, 'active') = 'active' AND COALESCE(p.blocked, false) = false)
        OR (p_status = 'blocked' AND (p.status = 'blocked' OR COALESCE(p.blocked, false) = true))
        OR (p_status = 'restricted' AND p.account_restricted_until IS NOT NULL AND p.account_restricted_until > now())
        OR (p_status = 'suspicious' AND p.suspicious_flag = true)
        OR (p_status = 'deletion_requested' AND p.deletion_status IN ('requested', 'processing'))
      )
      AND (
        p_membership = 'all'
        OR (p_membership = 'premium' AND COALESCE(p.is_premium, false) = true AND (p.premium_until IS NULL OR p.premium_until > now()))
        OR (p_membership = 'expiring_7d' AND COALESCE(p.is_premium, false) = true AND p.premium_until BETWEEN now() AND (now() + INTERVAL '7 days'))
        OR (p_membership = 'expired' AND COALESCE(p.is_premium, false) = false AND p.premium_until IS NOT NULL AND p.premium_until <= now())
        OR (p_membership = 'free' AND COALESCE(p.is_premium, false) = false)
      )
      AND (
        p_exam = 'all'
        OR lower(COALESCE(p.target_exam, '')) = lower(p_exam)
      )
      AND (
        v_platform = 'all'
        OR v_platform = ''
        OR (v_platform = 'android' AND LOWER(COALESCE(p.signup_platform, '')) = 'android')
        OR (v_platform = 'web' AND LOWER(COALESCE(p.signup_platform, '')) = 'web')
        OR (v_platform = 'unknown' AND (p.signup_platform IS NULL OR LOWER(p.signup_platform) = 'unknown'))
      )
  )
  SELECT
    (SELECT COUNT(*) FROM filtered),
    COALESCE((
      SELECT jsonb_agg(row_to_json(sub))
      FROM (
        SELECT
          f.id,
          f.display_name,
          CASE WHEN v_can_view_pii THEN COALESCE(f.raw_email, '') ELSE public.mask_pii_email(f.raw_email) END AS email,
          CASE WHEN v_can_view_pii THEN f.raw_phone ELSE public.mask_pii_phone(f.raw_phone) END AS phone,
          NOT v_can_view_pii AS pii_masked,
          f.registration_date,
          f.last_active_at,
          f.account_status,
          f.target_exam,
          f.is_premium,
          f.premium_plan,
          f.subscription_expiry,
          f.suspicious_flag,
          f.deletion_status,
          f.role,
          f.staff_role,
          f.streak_days,
          f.signup_platform
        FROM filtered f
        ORDER BY
          CASE WHEN p_sort_by = 'last_active' AND p_sort_dir = 'asc' THEN f.last_active_at END ASC,
          CASE WHEN p_sort_by = 'last_active' AND p_sort_dir <> 'asc' THEN f.last_active_at END DESC,
          CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'asc' THEN f.display_name END ASC,
          CASE WHEN p_sort_by = 'name' AND p_sort_dir <> 'asc' THEN f.display_name END DESC,
          CASE WHEN p_sort_by = 'created_at' AND p_sort_dir = 'asc' THEN f.registration_date END ASC,
          f.registration_date DESC
        LIMIT v_limit
        OFFSET v_offset
      ) sub
    ), '[]'::jsonb)
  INTO v_total, v_rows;

  RETURN jsonb_build_object(
    'students', v_rows,
    'total', v_total,
    'page', v_page,
    'page_size', v_limit,
    'pii_masked', NOT v_can_view_pii,
    'caller_role', v_role
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.crm_search_students(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
