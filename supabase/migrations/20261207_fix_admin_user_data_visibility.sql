-- Fix Admin Panel user data visibility:
-- 1. Repair public.is_admin() so Super Admins / Staff & verified admin emails work reliably
-- 2. Update handle_new_user() and backfill any auth.users missing from public.profiles
-- 3. Deploy get_caller_crm_role(), mask_pii_email(), mask_pii_phone(), and crm_search_students()

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role' IN ('admin', 'super_admin'))
    OR (
      LOWER(COALESCE(
        NULLIF(auth.jwt() ->> 'email', ''),
        NULLIF(auth.jwt() -> 'user_metadata' ->> 'email', ''),
        ''
      )) IN (
        'jagdishpaliyaljat@gmail.com',
        'jagdishpaliyaljat2003@gmail.com',
        'zdpaliyal@gmail.com',
        'kamleshchoudhary96022@gmail.com',
        'disha2020prep@gmail.com'
      )
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND (
          profiles.role IN ('admin', 'super_admin')
          OR (
            profiles.staff_role IN (
              'admin', 'super_admin', 'student_support', 'support_agent',
              'finance_manager', 'content_manager', 'content_reviewer', 'readonly_analyst'
            )
            AND COALESCE(profiles.staff_status, 'active') = 'active'
          )
        )
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_display_name text;
  v_photo_url text;
  v_role text;
  v_email text;
BEGIN
  v_email := LOWER(COALESCE(NEW.email, ''));
  v_display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(split_part(NEW.email, '@', 1), ''),
    'Student'
  );
  v_photo_url := COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture',
    ''
  );
  IF v_email IN (
    'jagdishpaliyaljat@gmail.com',
    'jagdishpaliyaljat2003@gmail.com',
    'zdpaliyal@gmail.com',
    'kamleshchoudhary96022@gmail.com',
    'disha2020prep@gmail.com'
  ) OR (NEW.raw_app_meta_data->>'role' IN ('admin', 'super_admin')) THEN
    v_role := 'admin';
  ELSE
    v_role := 'student';
  END IF;

  INSERT INTO public.profiles (id, email, display_name, photo_url, role, updated_at)
  VALUES (
    NEW.id,
    NEW.email,
    v_display_name,
    v_photo_url,
    v_role,
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    display_name = CASE
      WHEN profiles.display_name IS NULL OR profiles.display_name = '' OR profiles.display_name = 'Student' OR profiles.display_name = 'User'
      THEN EXCLUDED.display_name
      ELSE profiles.display_name
    END,
    photo_url = CASE
      WHEN profiles.photo_url IS NULL OR profiles.photo_url = ''
      THEN EXCLUDED.photo_url
      ELSE profiles.photo_url
    END,
    role = CASE
      WHEN v_role = 'admin' THEN 'admin'
      ELSE profiles.role
    END,
    updated_at = NOW();

  RETURN NEW;
END;
$$;

-- Backfill any auth.users missing from public.profiles
INSERT INTO public.profiles (id, email, display_name, photo_url, role, created_at, updated_at)
SELECT
  u.id,
  u.email,
  COALESCE(
    NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''),
    NULLIF(split_part(COALESCE(u.email, ''), '@', 1), ''),
    'Student'
  ),
  COALESCE(
    u.raw_user_meta_data->>'avatar_url',
    u.raw_user_meta_data->>'picture',
    ''
  ),
  CASE
    WHEN LOWER(COALESCE(u.email, '')) IN (
      'jagdishpaliyaljat@gmail.com',
      'jagdishpaliyaljat2003@gmail.com',
      'zdpaliyal@gmail.com',
      'kamleshchoudhary96022@gmail.com',
      'disha2020prep@gmail.com'
    ) OR (u.raw_app_meta_data->>'role' IN ('admin', 'super_admin')) THEN 'admin'
    ELSE 'student'
  END,
  COALESCE(u.created_at, NOW()),
  NOW()
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_caller_crm_role()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_jwt_role TEXT := COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '');
  v_jwt_email TEXT := LOWER(COALESCE(NULLIF(auth.jwt() ->> 'email', ''), NULLIF(auth.jwt() -> 'user_metadata' ->> 'email', ''), ''));
  v_staff_role TEXT;
  v_role TEXT;
  v_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 'anon';
  END IF;

  IF v_jwt_role IN ('super_admin', 'admin') THEN
    RETURN v_jwt_role;
  END IF;

  IF v_jwt_email IN (
    'jagdishpaliyaljat@gmail.com',
    'jagdishpaliyaljat2003@gmail.com',
    'zdpaliyal@gmail.com',
    'kamleshchoudhary96022@gmail.com',
    'disha2020prep@gmail.com'
  ) THEN
    RETURN 'super_admin';
  END IF;

  SELECT staff_role, role, COALESCE(staff_status, 'active')
    INTO v_staff_role, v_role, v_status
    FROM public.profiles
   WHERE id = v_uid;

  IF v_status <> 'active' THEN
    RETURN 'student';
  END IF;

  IF v_staff_role IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer',
    'sme_teacher', 'readonly_analyst'
  ) THEN
    RETURN v_staff_role;
  END IF;

  IF v_role IN ('super_admin', 'admin') THEN
    RETURN v_role;
  END IF;

  RETURN 'student';
END;
$$;

CREATE OR REPLACE FUNCTION public.mask_pii_email(p_email TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_parts TEXT[];
  v_local TEXT;
  v_domain TEXT;
BEGIN
  IF p_email IS NULL OR length(trim(p_email)) = 0 THEN
    RETURN '';
  END IF;
  v_parts := string_to_array(trim(p_email), '@');
  IF array_length(v_parts, 1) <> 2 THEN
    RETURN '***';
  END IF;
  v_local := v_parts[1];
  v_domain := v_parts[2];
  IF length(v_local) <= 2 THEN
    RETURN left(v_local, 1) || '***@' || v_domain;
  END IF;
  RETURN left(v_local, 2) || '***@' || v_domain;
END;
$$;

CREATE OR REPLACE FUNCTION public.mask_pii_phone(p_phone TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_phone IS NULL OR length(trim(p_phone)) = 0 THEN
    RETURN NULL;
  END IF;
  IF length(trim(p_phone)) <= 4 THEN
    RETURN '****';
  END IF;
  RETURN repeat('*', GREATEST(4, length(trim(p_phone)) - 4)) || right(trim(p_phone), 4);
END;
$$;

CREATE OR REPLACE FUNCTION public.crm_search_students(
  p_search TEXT DEFAULT '',
  p_status TEXT DEFAULT 'all',
  p_membership TEXT DEFAULT 'all',
  p_exam TEXT DEFAULT 'all',
  p_sort_by TEXT DEFAULT 'created_at',
  p_sort_dir TEXT DEFAULT 'desc',
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 25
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
  v_offset INTEGER := (GREATEST(COALESCE(p_page, 1), 1) - 1) * v_limit;
  v_search TEXT := lower(trim(COALESCE(p_search, '')));
  v_total BIGINT := 0;
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF v_role NOT IN (
    'super_admin', 'admin', 'student_support', 'support_agent',
    'finance_manager', 'content_manager', 'content_reviewer', 'readonly_analyst'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Student directory requires authorized staff role';
  END IF;

  SELECT COUNT(*)
    INTO v_total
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
     );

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
        p.streak_days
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
      ORDER BY
        CASE WHEN p_sort_by = 'last_active' AND p_sort_dir = 'asc' THEN COALESCE(p.last_active_at, p.updated_at, p.created_at) END ASC,
        CASE WHEN p_sort_by = 'last_active' AND p_sort_dir <> 'asc' THEN COALESCE(p.last_active_at, p.updated_at, p.created_at) END DESC,
        CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'asc' THEN COALESCE(p.display_name, '') END ASC,
        CASE WHEN p_sort_by = 'name' AND p_sort_dir <> 'asc' THEN COALESCE(p.display_name, '') END DESC,
        CASE WHEN p_sort_by = 'created_at' AND p_sort_dir = 'asc' THEN p.created_at END ASC,
        p.created_at DESC
      LIMIT v_limit
      OFFSET v_offset
    ) sub;

  RETURN jsonb_build_object(
    'students', v_rows,
    'total', v_total,
    'page', GREATEST(COALESCE(p_page, 1), 1),
    'page_size', v_limit,
    'pii_masked', NOT v_can_view_pii,
    'caller_role', v_role
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_caller_crm_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.crm_search_students(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, INTEGER) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
