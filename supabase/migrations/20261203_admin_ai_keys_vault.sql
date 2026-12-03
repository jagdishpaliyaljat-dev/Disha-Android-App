-- ============================================================================
-- DISHA PYQ: Admin AI Keys Vault & Rotation Pool
-- Date: 2026-12-03
-- Security:
--   - Raw AI API keys live ONLY in public.admin_ai_keys.
--   - RLS is enabled and ALL permissions are revoked from anon & authenticated.
--   - Only service_role (inside Supabase Edge Functions) can read/write keys.
--   - Students call `ai-gateway` (action='chat') and NEVER receive raw keys.
--   - Admins manage keys via `ai-gateway` (JWT + admin role verified) and only
--     ever see masked keys (e.g., ••••••••••••1234).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_ai_keys (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'openrouter', 'openai', 'claude', 'groq', 'cliproxy')),
  api_key TEXT NOT NULL,
  model TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  priority INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'available',
  cooldown_until TIMESTAMPTZ,
  last_error TEXT,
  request_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_ai_keys_enabled_priority
  ON public.admin_ai_keys (enabled, priority ASC);

CREATE TABLE IF NOT EXISTS public.admin_ai_rotation_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  policy TEXT NOT NULL DEFAULT 'priority_failover' CHECK (policy IN ('priority_failover', 'round_robin')),
  rr_index INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.admin_ai_rotation_settings (id, policy, rr_index)
VALUES ('default', 'priority_failover', 0)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.admin_ai_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_ai_rotation_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_ai_keys FROM anon, authenticated;
REVOKE ALL ON public.admin_ai_rotation_settings FROM anon, authenticated;

GRANT ALL ON public.admin_ai_keys TO service_role;
GRANT ALL ON public.admin_ai_rotation_settings TO service_role;
