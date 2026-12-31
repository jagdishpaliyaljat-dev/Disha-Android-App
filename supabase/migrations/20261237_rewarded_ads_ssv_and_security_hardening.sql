-- ============================================================================
-- Migration: 20261237_rewarded_ads_ssv_and_security_hardening.sql
-- Purpose:
--   1. Create service_role-only table public.rewarded_ad_ssv_events to store
--      cryptographically verified Google AdMob SSV callbacks and prevent replay.
--   2. Update and lock down public.record_admob_reward_claim to service_role
--      only (allowing service_role callers where auth.uid() is NULL) so reward
--      logging is strictly server-authoritative via claim-rewarded-ad.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rewarded_ad_ssv_events (
  transaction_id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('video_notes_coins', 'ai_doubts')),
  ad_unit TEXT,
  key_id TEXT NOT NULL,
  custom_data TEXT,
  reward_amount INTEGER NOT NULL DEFAULT 0 CHECK (reward_amount >= 0),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  consumed_at TIMESTAMPTZ,
  CONSTRAINT chk_rewarded_ad_ssv_tx_len CHECK (char_length(transaction_id) BETWEEN 1 AND 160)
);

CREATE INDEX IF NOT EXISTS idx_rewarded_ad_ssv_user_reward
  ON public.rewarded_ad_ssv_events (user_id, reward_type, verified_at DESC);

ALTER TABLE public.rewarded_ad_ssv_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.rewarded_ad_ssv_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.rewarded_ad_ssv_events TO service_role;

-- Update record_admob_reward_claim to accept service_role calls (where auth.uid() IS NULL)
-- and revoke EXECUTE from PUBLIC, anon, and authenticated.
DO $$
BEGIN
  IF to_regclass('public.admob_reward_logs') IS NOT NULL THEN
    EXECUTE $sql$
      CREATE OR REPLACE FUNCTION public.record_admob_reward_claim(
        p_user_id UUID,
        p_reward_type TEXT,
        p_amount INTEGER DEFAULT 1,
        p_token TEXT DEFAULT NULL,
        p_ad_unit TEXT DEFAULT NULL
      )
      RETURNS JSONB
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public, pg_catalog
      AS $fn$
      DECLARE
        v_today_start TIMESTAMPTZ := date_trunc('day', timezone('utc'::text, now()));
        v_daily_count INTEGER;
        v_token TEXT := left(COALESCE(NULLIF(BTRIM(p_token), ''), replace(gen_random_uuid()::text, '-', '')), 120);
        v_claimed_id UUID;
        v_is_service BOOLEAN := (
          current_user IN ('postgres', 'service_role')
          OR COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
        );
        v_safe_amount INTEGER := GREATEST(1, LEAST(COALESCE(p_amount, 1), 50));
      BEGIN
        IF NOT v_is_service THEN
          RETURN jsonb_build_object('success', false, 'error', 'Unauthorized reward claim');
        END IF;

        IF p_user_id IS NULL THEN
          RETURN jsonb_build_object('success', false, 'error', 'User id required');
        END IF;

        SELECT COUNT(*)
        INTO v_daily_count
        FROM public.admob_reward_logs
        WHERE user_id = p_user_id AND created_at >= v_today_start;

        IF v_daily_count >= 10 THEN
          RETURN jsonb_build_object(
            'success', false,
            'error', 'दैनिक रिवॉर्ड सीमा (10) समाप्त हो चुकी है। कल पुनः प्रयास करें।'
          );
        END IF;

        IF EXISTS (
          SELECT 1 FROM public.admob_reward_logs
          WHERE user_id = p_user_id AND transaction_token = v_token
        ) THEN
          RETURN jsonb_build_object(
            'success', false,
            'error', 'यह रिवॉर्ड पहले ही प्राप्त किया जा चुका है (Duplicate claim prevented).'
          );
        END IF;

        INSERT INTO public.admob_reward_logs (
          user_id, reward_type, reward_amount, ad_unit_id, transaction_token, status
        ) VALUES (
          p_user_id, left(COALESCE(p_reward_type, ''), 64), v_safe_amount, left(COALESCE(p_ad_unit, ''), 160), v_token, 'CLAIMED'
        ) RETURNING id INTO v_claimed_id;

        INSERT INTO public.plan_audit_logs (
          action, target_type, target_id, details, performed_by
        ) VALUES (
          'ADMOB_REWARD_CLAIM',
          'admob_reward',
          v_claimed_id::text,
          jsonb_build_object('reward_type', left(COALESCE(p_reward_type, ''), 64), 'reward_amount', v_safe_amount, 'token', v_token),
          p_user_id
        );

        RETURN jsonb_build_object(
          'success', true,
          'claim_id', v_claimed_id
        );
      END;
      $fn$;
    $sql$;
  END IF;

  IF to_regprocedure('public.record_admob_reward_claim(uuid,text,integer,text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.record_admob_reward_claim(UUID, TEXT, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.record_admob_reward_claim(UUID, TEXT, INTEGER, TEXT, TEXT) TO service_role;';
  END IF;
END $$;
