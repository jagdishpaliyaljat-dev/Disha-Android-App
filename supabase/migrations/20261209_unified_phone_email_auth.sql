-- Unified Phone + Email Authentication Support
-- Normalizes existing Indian 10-digit mobile numbers on profiles and enforces
-- uniqueness for non-empty phone numbers so one phone maps to at most one account.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT NULL;

-- Normalize existing +91 / 0-prefixed 10-digit Indian numbers where possible
UPDATE public.profiles
SET phone = regexp_replace(regexp_replace(trim(phone), '[\s()-]', '', 'g'), '^(?:\+?91|0)([6-9]\d{9})$', '\1')
WHERE phone IS NOT NULL
  AND length(trim(phone)) > 0
  AND regexp_replace(trim(phone), '[\s()-]', '', 'g') ~ '^(?:\+?91|0)?[6-9]\d{9}$';

-- Convert blank phone strings to NULL so partial unique index ignores unlinked accounts
UPDATE public.profiles
SET phone = NULL
WHERE phone IS NOT NULL AND length(trim(phone)) = 0;

-- Clear duplicate phone references on older rows if any pre-existing duplicates exist
WITH ranked AS (
  SELECT
    id,
    phone,
    ROW_NUMBER() OVER (PARTITION BY phone ORDER BY last_login_at DESC NULLS LAST, created_at ASC, id ASC) AS rn
  FROM public.profiles
  WHERE phone IS NOT NULL
)
UPDATE public.profiles p
SET phone = NULL
FROM ranked r
WHERE p.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_unique_phone
  ON public.profiles (phone)
  WHERE phone IS NOT NULL AND length(trim(phone)) > 0;
