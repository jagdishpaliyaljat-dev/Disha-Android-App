-- ============================================================================
-- P0 Security Hardening Migration (2026-12-29)
-- Closes all 6 Critical vulnerabilities identified in full code review:
--   C-1: Protect profiles.role, staff_role & staff_status with SECURITY INVOKER
--        BEFORE UPDATE triggers (closes super_admin self-escalation).
--   C-3: Lock coin wallet mutation RPCs to service_role only, ignore client
--        amounts/limits/starter values, namespace ad ref_ids to prevent
--        battle_reward griefing, add server-side service_* RPCs, and harden
--        distribute_scheduled_battle_rewards ledger/ordering.
--   C-4: Lock grant_daily_feature_bonus to service_role only, fix NULL
--        feature_key guard, and add service_grant_daily_feature_bonus.
--   C-5: Fix negative JSONB array index leak in reveal_scheduled_battle_question
--        and submit_scheduled_battle_answer, plus status & option bounds checks.
--   C-6: Restrict direct SELECT on public.scheduled_battles to admins only and
--        remove public.scheduled_battles from supabase_realtime publication.
-- ============================================================================

-- ── C-1. Protect profiles.role, staff_role & staff_status ───────────────────
CREATE OR REPLACE FUNCTION public.protect_profiles_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $fn$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_app_role TEXT := LOWER(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''));
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.role IS NOT DISTINCT FROM OLD.role
       AND NEW.staff_role IS NOT DISTINCT FROM OLD.staff_role
       AND NEW.staff_status IS NOT DISTINCT FROM OLD.staff_status THEN
      RETURN NEW;
    END IF;

    IF current_user IN ('postgres', 'service_role')
       OR v_jwt_role = 'service_role'
       OR v_app_role = 'super_admin' THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Role and staff privileges can only be modified by a super administrator or backend service';
  END IF;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_protect_profiles_role ON public.profiles;
CREATE TRIGGER trg_protect_profiles_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profiles_role();

CREATE OR REPLACE FUNCTION public.handle_profile_security_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $fn$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_app_role TEXT := LOWER(COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', ''));
  v_is_privileged BOOLEAN := (
    current_user IN ('postgres', 'service_role')
    OR v_jwt_role = 'service_role'
    OR v_app_role = 'super_admin'
  );
BEGIN
  -- 1. Disallow changing the primary key ID
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Modifying user profile ID is strictly forbidden';
  END IF;

  -- 2. Disallow non-privileged callers from altering role, staff_role, or staff_status
  IF NOT v_is_privileged THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.staff_role IS DISTINCT FROM OLD.staff_role
       OR NEW.staff_status IS DISTINCT FROM OLD.staff_status THEN
      RAISE EXCEPTION 'Role and staff privileges can only be modified by a super administrator or backend service';
    END IF;
  END IF;

  -- 3. Prevent tampering with original registration timestamp
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    NEW.created_at := OLD.created_at;
  END IF;

  -- 4. Auto-update timestamp
  NEW.updated_at := now();
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_profile_security_guard ON public.profiles;
CREATE TRIGGER trg_profile_security_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_profile_security_guard();

-- ── C-3. Coin Wallet Hardening & Server-Side Config Helpers ─────────────────
DO $$
BEGIN
  IF to_regclass('public.user_coin_transactions') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'public.user_coin_transactions'::regclass
         AND conname = 'chk_user_coin_tx_ref_id_len'
     ) THEN
    ALTER TABLE public.user_coin_transactions
      ADD CONSTRAINT chk_user_coin_tx_ref_id_len
      CHECK (ref_id IS NULL OR char_length(ref_id) <= 160) NOT VALID;
  END IF;
END $$;

-- Helper: read starter coin amount from server app_settings (never client input)
CREATE OR REPLACE FUNCTION public._get_server_starter_coins()
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_raw TEXT;
  v_val INTEGER := 10;
BEGIN
  SELECT value -> 'videoNotesCoins' ->> 'newUserCoins'
    INTO v_raw
    FROM public.app_settings
   WHERE key = 'admob_config'
   LIMIT 1;
  IF v_raw IS NOT NULL AND v_raw ~ '^[0-9]+$' THEN
    v_val := GREATEST(0, LEAST(v_raw::INTEGER, 50));
  END IF;
  RETURN v_val;
EXCEPTION WHEN OTHERS THEN
  RETURN 10;
END;
$$;

REVOKE ALL ON FUNCTION public._get_server_starter_coins() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._get_server_starter_coins() TO service_role;

-- Internal helper: initialize wallet + matching starter ledger row atomically
CREATE OR REPLACE FUNCTION public.service_get_or_init_coin_wallet(
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_starter INTEGER := public._get_server_starter_coins();
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_row_count INTEGER := 0;
  v_is_anon BOOLEAN := false;
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Service role required');
  END IF;

  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User ID required');
  END IF;

  SELECT COALESCE(is_anonymous, false) INTO v_is_anon FROM auth.users WHERE id = p_user_id;
  IF COALESCE(v_is_anon, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Anonymous users cannot hold coin wallets');
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (p_user_id, v_starter, v_starter, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 AND v_starter > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (p_user_id, 'starter', v_starter, v_starter, 'starter_' || p_user_id::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = p_user_id;

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_wallet.balance,
    'lifetime_earned', v_wallet.lifetime_earned,
    'lifetime_spent', v_wallet.lifetime_spent,
    'starter_credited', (v_row_count > 0 AND v_starter > 0),
    'starter_amount', CASE WHEN v_row_count > 0 THEN v_starter ELSE 0 END,
    'updated_at', v_wallet.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.service_get_or_init_coin_wallet(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_get_or_init_coin_wallet(UUID) TO service_role;

-- Replace client-callable get_or_init_coin_wallet: IGNORE p_starter_coins & block anonymous users
CREATE OR REPLACE FUNCTION public.get_or_init_coin_wallet(
  p_starter_coins INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_anon BOOLEAN := false;
  v_starter INTEGER := public._get_server_starter_coins();
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_row_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT COALESCE(is_anonymous, false) INTO v_is_anon FROM auth.users WHERE id = v_uid;
  IF COALESCE(v_is_anon, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Login required for coin wallet');
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (v_uid, v_starter, v_starter, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 AND v_starter > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (v_uid, 'starter', v_starter, v_starter, 'starter_' || v_uid::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = v_uid;

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_wallet.balance,
    'lifetime_earned', v_wallet.lifetime_earned,
    'lifetime_spent', v_wallet.lifetime_spent,
    'starter_credited', (v_row_count > 0 AND v_starter > 0),
    'starter_amount', CASE WHEN v_row_count > 0 THEN v_starter ELSE 0 END,
    'updated_at', v_wallet.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_init_coin_wallet(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_init_coin_wallet(INTEGER) TO authenticated, service_role;

-- Service-role-only reward credit RPC (reads amount & limit server-side, namespaces ref_id, enforces 10s cooldown)
CREATE OR REPLACE FUNCTION public.service_credit_coin_wallet_reward(
  p_user_id UUID,
  p_token TEXT DEFAULT NULL,
  p_ad_unit TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_raw_amount TEXT;
  v_raw_limit TEXT;
  v_amount INTEGER := 5;
  v_daily_limit INTEGER := 0;
  v_raw_token TEXT := COALESCE(NULLIF(BTRIM(p_token), ''), gen_random_uuid()::text);
  v_ref_id TEXT;
  v_today_start TIMESTAMPTZ := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata');
  v_today_count INTEGER := 0;
  v_last_claim TIMESTAMPTZ;
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_starter INTEGER := public._get_server_starter_coins();
  v_row_count INTEGER := 0;
  v_is_anon BOOLEAN := false;
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Service role required');
  END IF;

  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User ID required');
  END IF;

  SELECT COALESCE(is_anonymous, false) INTO v_is_anon FROM auth.users WHERE id = p_user_id;
  IF COALESCE(v_is_anon, false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Anonymous users cannot claim coin rewards');
  END IF;

  -- Load authoritative reward amount & daily limit from server app_settings
  SELECT
    value -> 'videoNotesCoins' ->> 'coinsPerRewardedAd',
    value -> 'videoNotesCoins' ->> 'dailyRewardedLimit'
  INTO v_raw_amount, v_raw_limit
  FROM public.app_settings
  WHERE key = 'admob_config'
  LIMIT 1;

  IF v_raw_amount IS NOT NULL AND v_raw_amount ~ '^[0-9]+$' THEN
    v_amount := GREATEST(1, LEAST(v_raw_amount::INTEGER, 20));
  END IF;
  IF v_raw_limit IS NOT NULL AND v_raw_limit ~ '^[0-9]+$' THEN
    v_daily_limit := GREATEST(0, LEAST(v_raw_limit::INTEGER, 100));
  END IF;

  -- Namespace ref_id to caller so ad tokens can NEVER collide with battle_reward_* or starter_*
  v_ref_id := 'ad:' || p_user_id::text || ':' || left(v_raw_token, 100);

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (p_user_id, v_starter, v_starter, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  IF v_row_count > 0 AND v_starter > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (p_user_id, 'starter', v_starter, v_starter, 'starter_' || p_user_id::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = p_user_id FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.user_coin_transactions WHERE ref_id = v_ref_id) THEN
    RETURN jsonb_build_object('success', false, 'duplicate', true, 'balance', v_wallet.balance, 'error', 'Reward already claimed');
  END IF;

  -- Enforce minimum 10s cooldown between consecutive rewarded-ad coin credits
  SELECT MAX(created_at) INTO v_last_claim
  FROM public.user_coin_transactions
  WHERE user_id = p_user_id
    AND tx_type = 'reward_ad';

  IF v_last_claim IS NOT NULL AND v_last_claim > (now() - INTERVAL '10 seconds') THEN
    RETURN jsonb_build_object(
      'success', false,
      'cooldown', true,
      'balance', v_wallet.balance,
      'error', 'Please finish watching the rewarded ad before claiming again'
    );
  END IF;

  SELECT COUNT(*) INTO v_today_count
  FROM public.user_coin_transactions
  WHERE user_id = p_user_id
    AND tx_type = 'reward_ad'
    AND created_at >= v_today_start;

  IF v_daily_limit > 0 AND v_today_count >= v_daily_limit THEN
    RETURN jsonb_build_object(
      'success', false,
      'limit_reached', true,
      'daily_count', v_today_count,
      'balance', v_wallet.balance,
      'error', 'Daily rewarded ad limit reached'
    );
  END IF;

  UPDATE public.user_coin_wallets
  SET
    balance = balance + v_amount,
    lifetime_earned = lifetime_earned + v_amount,
    updated_at = now()
  WHERE user_id = p_user_id
  RETURNING * INTO v_wallet;

  INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
  VALUES (
    p_user_id,
    'reward_ad',
    v_amount,
    v_wallet.balance,
    v_ref_id,
    jsonb_build_object('ad_unit', left(COALESCE(p_ad_unit, ''), 160))
  );

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_wallet.balance,
    'credited', v_amount,
    'daily_count', v_today_count + 1
  );
END;
$$;

REVOKE ALL ON FUNCTION public.service_credit_coin_wallet_reward(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_credit_coin_wallet_reward(UUID, TEXT, TEXT) TO service_role;

-- Replace & lock down legacy credit_coin_wallet_reward to service_role ONLY
CREATE OR REPLACE FUNCTION public.credit_coin_wallet_reward(
  p_amount INTEGER DEFAULT 5,
  p_token TEXT DEFAULT NULL,
  p_ad_unit TEXT DEFAULT NULL,
  p_daily_limit INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_uid UUID := auth.uid();
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Direct client coin credits are disabled');
  END IF;
  RETURN public.service_credit_coin_wallet_reward(v_uid, p_token, p_ad_unit);
END;
$$;

REVOKE ALL ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) TO service_role;

-- Service-role-only atomic coin spend RPC (idempotent on p_ref_id)
CREATE OR REPLACE FUNCTION public.service_spend_coin_wallet(
  p_user_id UUID,
  p_cost INTEGER DEFAULT 1,
  p_video_id TEXT DEFAULT NULL,
  p_ref_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_cost INTEGER := GREATEST(1, LEAST(COALESCE(p_cost, 1), 100));
  v_starter INTEGER := public._get_server_starter_coins();
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_row_count INTEGER := 0;
  v_ref_id TEXT := NULLIF(left(BTRIM(COALESCE(p_ref_id, '')), 140), '');
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Service role required');
  END IF;

  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'User ID required');
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (p_user_id, v_starter, v_starter, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  IF v_row_count > 0 AND v_starter > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (p_user_id, 'starter', v_starter, v_starter, 'starter_' || p_user_id::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = p_user_id FOR UPDATE;

  IF v_ref_id IS NOT NULL THEN
    v_ref_id := 'vn:' || left(v_ref_id, 140);
    IF EXISTS (SELECT 1 FROM public.user_coin_transactions WHERE ref_id = v_ref_id) THEN
      RETURN jsonb_build_object('success', true, 'duplicate', true, 'spent', 0, 'balance', v_wallet.balance);
    END IF;
  END IF;

  IF v_wallet.balance < v_cost THEN
    RETURN jsonb_build_object(
      'success', false,
      'insufficient', true,
      'balance', v_wallet.balance,
      'required', v_cost,
      'error', 'Insufficient coins'
    );
  END IF;

  UPDATE public.user_coin_wallets
  SET
    balance = balance - v_cost,
    lifetime_spent = lifetime_spent + v_cost,
    updated_at = now()
  WHERE user_id = p_user_id
  RETURNING * INTO v_wallet;

  INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
  VALUES (
    p_user_id,
    'video_notes_spend',
    -v_cost,
    v_wallet.balance,
    v_ref_id,
    jsonb_build_object('video_id', left(COALESCE(p_video_id, ''), 120))
  );

  RETURN jsonb_build_object(
    'success', true,
    'spent', v_cost,
    'balance', v_wallet.balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.service_spend_coin_wallet(UUID, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_spend_coin_wallet(UUID, INTEGER, TEXT, TEXT) TO service_role;

-- Replace & lock down legacy spend_coin_wallet to service_role ONLY
CREATE OR REPLACE FUNCTION public.spend_coin_wallet(
  p_cost INTEGER DEFAULT 1,
  p_video_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_uid UUID := auth.uid();
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Direct client coin spends are disabled');
  END IF;
  RETURN public.service_spend_coin_wallet(v_uid, p_cost, p_video_id, NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) TO service_role;

-- Harden distribute_scheduled_battle_rewards: starter ledger row, tx-first idempotency, deadlock-safe ordering
CREATE OR REPLACE FUNCTION public.distribute_scheduled_battle_rewards(
  p_battle_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_battle public.scheduled_battles%ROWTYPE;
  v_rec RECORD;
  v_reward INTEGER;
  v_starter INTEGER := public._get_server_starter_coins();
  v_ref_id TEXT;
  v_credited_count INTEGER := 0;
  v_total_coins INTEGER := 0;
  v_new_balance INTEGER;
  v_row_count INTEGER := 0;
BEGIN
  IF NOT COALESCE(public.is_admin(), false)
     AND current_user NOT IN ('postgres', 'service_role')
     AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  IF to_regclass('public.user_coin_wallets') IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Coin wallet table not installed');
  END IF;

  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  IF v_battle.status <> 'completed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle must be completed before distributing rewards');
  END IF;

  IF v_battle.rewards_distributed_at IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'already_distributed', true, 'credited_count', 0, 'total_coins', 0);
  END IF;

  IF v_battle.reward_coins_top1 <= 0 AND v_battle.reward_coins_top3 <= 0 AND v_battle.reward_coins_participation <= 0 THEN
    UPDATE public.scheduled_battles SET rewards_distributed_at = pg_catalog.now() WHERE id = p_battle_id;
    RETURN jsonb_build_object('success', true, 'credited_count', 0, 'total_coins', 0);
  END IF;

  FOR v_rec IN
    WITH ranked AS (
      SELECT
        ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank,
        auth_user_id,
        score
      FROM public.scheduled_battle_participants
      WHERE battle_id = p_battle_id
        AND auth_user_id IS NOT NULL
        AND answered_count > 0
    )
    SELECT rank, auth_user_id, score
    FROM ranked
    ORDER BY auth_user_id ASC
  LOOP
    v_reward := CASE
      WHEN v_rec.rank = 1 THEN GREATEST(v_battle.reward_coins_top1, v_battle.reward_coins_top3, v_battle.reward_coins_participation)
      WHEN v_rec.rank <= 3 THEN GREATEST(v_battle.reward_coins_top3, v_battle.reward_coins_participation)
      ELSE v_battle.reward_coins_participation
    END;

    IF v_reward > 0 THEN
      v_ref_id := 'battle_reward_' || p_battle_id::text || '_' || v_rec.auth_user_id::text;

      INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
      VALUES (v_rec.auth_user_id, v_starter, v_starter, 0, pg_catalog.now())
      ON CONFLICT (user_id) DO NOTHING;

      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      IF v_row_count > 0 AND v_starter > 0 THEN
        INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
        VALUES (v_rec.auth_user_id, 'starter', v_starter, v_starter, 'starter_' || v_rec.auth_user_id::text)
        ON CONFLICT (ref_id) DO NOTHING;
      END IF;

      -- Lock wallet row, then reserve transaction ref_id atomically BEFORE crediting balance
      SELECT balance INTO v_new_balance
      FROM public.user_coin_wallets
      WHERE user_id = v_rec.auth_user_id
      FOR UPDATE;

      INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
      VALUES (
        v_rec.auth_user_id,
        'battle_reward',
        v_reward,
        v_new_balance + v_reward,
        v_ref_id,
        jsonb_build_object('battle_id', p_battle_id, 'room_code', v_battle.room_code, 'rank', v_rec.rank, 'score', v_rec.score)
      )
      ON CONFLICT (ref_id) DO NOTHING;

      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      IF v_row_count > 0 THEN
        UPDATE public.user_coin_wallets
        SET
          balance = balance + v_reward,
          lifetime_earned = lifetime_earned + v_reward,
          updated_at = pg_catalog.now()
        WHERE user_id = v_rec.auth_user_id;

        v_credited_count := v_credited_count + 1;
        v_total_coins := v_total_coins + v_reward;
      END IF;
    END IF;
  END LOOP;

  UPDATE public.scheduled_battles SET rewards_distributed_at = pg_catalog.now() WHERE id = p_battle_id;

  RETURN jsonb_build_object(
    'success', true,
    'credited_count', v_credited_count,
    'total_coins', v_total_coins
  );
END;
$$;

REVOKE ALL ON FUNCTION public.distribute_scheduled_battle_rewards(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.distribute_scheduled_battle_rewards(UUID) TO authenticated, service_role;

-- ── C-4. Lock grant_daily_feature_bonus to service_role ONLY ────────────────
CREATE OR REPLACE FUNCTION public.service_grant_daily_feature_bonus(
  p_user_id UUID,
  p_feature_key TEXT,
  p_amount INTEGER DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_today DATE := (now() AT TIME ZONE 'Asia/Kolkata')::DATE;
  v_raw_amount TEXT;
  v_raw_limit TEXT;
  v_amount INTEGER := 5;
  v_daily_bonus_cap INTEGER := 20;
  v_current_bonus INTEGER := 0;
  v_new_bonus INTEGER := 0;
  v_last_update TIMESTAMPTZ;
  v_existing JSONB;
  v_result JSONB;
  v_idem TEXT := NULLIF(left(BTRIM(COALESCE(p_idempotency_key, '')), 140), '');
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'service_role_required');
  END IF;

  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'authentication_required');
  END IF;

  -- Null-safe allowlist check
  IF p_feature_key IS NULL OR p_feature_key NOT IN ('ai_tutor') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'feature_not_eligible');
  END IF;

  -- Load authoritative per-ad amount & daily ad limit from app_settings
  SELECT
    value -> 'rewardedConfig' -> 'rewards' -> 'ai_doubts' ->> 'amount',
    value -> 'rewardedConfig' -> 'rewards' -> 'ai_doubts' ->> 'dailyLimit'
  INTO v_raw_amount, v_raw_limit
  FROM public.app_settings
  WHERE key = 'admob_config'
  LIMIT 1;

  IF v_raw_amount IS NOT NULL AND v_raw_amount ~ '^[0-9]+$' THEN
    v_amount := LEAST(GREATEST(v_raw_amount::INTEGER, 1), 10);
  ELSIF p_amount IS NOT NULL THEN
    v_amount := LEAST(GREATEST(p_amount, 1), 10);
  END IF;

  IF v_raw_limit IS NOT NULL AND v_raw_limit ~ '^[0-9]+$' THEN
    v_daily_bonus_cap := LEAST(GREATEST(v_raw_limit::INTEGER, 1) * v_amount, 50);
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = p_user_id FOR UPDATE;

  IF v_idem IS NOT NULL THEN
    SELECT response_payload INTO v_existing
      FROM public.quota_consumption_idempotency
     WHERE user_id = p_user_id
       AND feature_key = ('bonus:' || p_feature_key)
       AND idempotency_key = v_idem;
    IF FOUND THEN
      RETURN v_existing || jsonb_build_object('idempotent_replay', true);
    END IF;
  END IF;

  SELECT COALESCE(bonus_count, 0), updated_at
    INTO v_current_bonus, v_last_update
    FROM public.daily_feature_bonus
   WHERE user_id = p_user_id AND feature_key = p_feature_key AND usage_date = v_today;

  -- Minimum 10s cooldown between rewarded-ad bonus grants
  IF v_last_update IS NOT NULL AND v_last_update > (now() - INTERVAL '10 seconds') THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'cooldown_active',
      'bonus_today', COALESCE(v_current_bonus, 0)
    );
  END IF;

  v_current_bonus := COALESCE(v_current_bonus, 0);

  IF v_current_bonus >= v_daily_bonus_cap THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'daily_bonus_cap_reached',
      'bonus_today', v_current_bonus
    );
  END IF;

  v_new_bonus := LEAST(v_daily_bonus_cap, v_current_bonus + v_amount);

  INSERT INTO public.daily_feature_bonus (user_id, feature_key, usage_date, bonus_count, updated_at)
  VALUES (p_user_id, p_feature_key, v_today, v_new_bonus, now())
  ON CONFLICT (user_id, feature_key, usage_date)
  DO UPDATE SET bonus_count = v_new_bonus, updated_at = now();

  v_result := jsonb_build_object(
    'ok', true,
    'feature_key', p_feature_key,
    'granted', v_new_bonus - v_current_bonus,
    'bonus_today', v_new_bonus
  );

  IF v_idem IS NOT NULL THEN
    INSERT INTO public.quota_consumption_idempotency (user_id, feature_key, idempotency_key, amount, response_payload)
    VALUES (p_user_id, 'bonus:' || p_feature_key, v_idem, v_amount, v_result)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.service_grant_daily_feature_bonus(UUID, TEXT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_grant_daily_feature_bonus(UUID, TEXT, INTEGER, TEXT) TO service_role;

-- Replace & lock down legacy grant_daily_feature_bonus to service_role ONLY
CREATE OR REPLACE FUNCTION public.grant_daily_feature_bonus(
  p_feature_key TEXT,
  p_amount INTEGER,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_uid UUID := auth.uid();
BEGIN
  IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'direct_client_grant_disabled');
  END IF;
  RETURN public.service_grant_daily_feature_bonus(v_uid, p_feature_key, p_amount, p_idempotency_key);
END;
$$;

REVOKE ALL ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) TO service_role;

-- ── C-5. Fix Negative JSONB Array Index & Bounds Checks on Battle RPCs ──────
CREATE OR REPLACE FUNCTION public.submit_scheduled_battle_answer(
  p_battle_id UUID,
  p_question_index INTEGER,
  p_selected_option INTEGER,
  p_time_taken_ms INTEGER,
  p_guest_id TEXT DEFAULT NULL,
  p_guest_secret TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_identity RECORD;
  v_participant public.scheduled_battle_participants%ROWTYPE;
  v_existing_ans public.scheduled_battle_answers%ROWTYPE;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_max_time_ms INTEGER := 10000;
  v_start_ts TIMESTAMPTZ;
  v_elapsed_ms BIGINT := 0;
  v_slot_start_ms BIGINT := 0;
  v_q_len INTEGER := 0;
  v_opt_len INTEGER := 4;
  v_question JSONB;
  v_correct_idx INTEGER := 0;
  v_explanation TEXT := '';
  v_is_correct BOOLEAN := false;
  v_clamped_ms INTEGER := 0;
  v_points INTEGER := 0;
  v_speed_bonus INTEGER := 0;
  v_streak_bonus INTEGER := 0;
  v_new_streak INTEGER := 0;
  v_best_streak INTEGER := 0;
  v_row_count INTEGER := 0;
BEGIN
  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  IF v_battle.status <> 'live' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle is not live');
  END IF;

  SELECT * INTO v_identity FROM public._resolve_battle_participant_id(p_guest_id, p_guest_secret);

  SELECT * INTO v_participant
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Participant not joined');
  END IF;

  IF v_identity.is_guest AND v_participant.guest_secret_hash IS DISTINCT FROM v_identity.secret_hash THEN
    RETURN jsonb_build_object('success', false, 'error', 'Guest session mismatch');
  END IF;

  -- Strict bounds check prevents PostgreSQL negative JSONB array indexing (jsonb -> -1)
  IF pg_catalog.jsonb_typeof(v_battle.questions) <> 'array' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid battle questions');
  END IF;
  v_q_len := pg_catalog.jsonb_array_length(v_battle.questions);
  IF p_question_index IS NULL OR p_question_index < 0 OR p_question_index >= v_q_len THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  v_question := v_battle.questions -> p_question_index;
  IF v_question IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  IF pg_catalog.jsonb_typeof(v_question -> 'options') = 'array' THEN
    v_opt_len := GREATEST(2, pg_catalog.jsonb_array_length(v_question -> 'options'));
  END IF;

  IF p_selected_option IS NULL OR p_selected_option < 0 OR p_selected_option >= v_opt_len THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid selected option');
  END IF;

  v_correct_idx := COALESCE((v_question->>'correctIndex')::int, (v_question->>'correct_index')::int, 0);
  v_explanation := COALESCE(v_question->>'explanation', '');

  -- Idempotency: return previous result if already answered
  SELECT * INTO v_existing_ans
  FROM public.scheduled_battle_answers
  WHERE battle_id = p_battle_id
    AND participant_id = v_identity.participant_id
    AND question_index = p_question_index;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'duplicate', true,
      'is_correct', v_existing_ans.is_correct,
      'correct_index', v_correct_idx,
      'explanation', v_explanation,
      'points_earned', v_existing_ans.points_earned,
      'new_score', v_participant.score,
      'new_streak', v_participant.current_streak,
      'correct_count', v_participant.correct_count,
      'wrong_count', v_participant.wrong_count
    );
  END IF;

  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_max_time_ms := GREATEST(5000, v_q_time * 1000);
  v_start_ts := COALESCE(v_battle.started_at, v_battle.scheduled_at);
  v_elapsed_ms := GREATEST(0, (EXTRACT(epoch FROM (v_now - v_start_ts)) * 1000)::bigint);
  v_slot_start_ms := p_question_index::bigint * v_slot_sec::bigint * 1000;

  IF v_elapsed_ms < (v_slot_start_ms - 1500) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Question is not active yet.');
  END IF;

  IF v_elapsed_ms > (v_slot_start_ms + v_max_time_ms + 2500) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Time window expired for this question.',
      'expired', true,
      'correct_index', v_correct_idx,
      'explanation', v_explanation
    );
  END IF;

  v_clamped_ms := GREATEST(300, LEAST(GREATEST(COALESCE(p_time_taken_ms, v_max_time_ms), (v_elapsed_ms - v_slot_start_ms)::int), v_max_time_ms));
  v_is_correct := (p_selected_option = v_correct_idx);

  IF v_is_correct THEN
    v_speed_bonus := pg_catalog.round(((v_max_time_ms - v_clamped_ms)::numeric / v_max_time_ms::numeric) * 50)::int;
    v_streak_bonus := CASE
      WHEN v_participant.current_streak >= 3 THEN 40
      WHEN v_participant.current_streak >= 2 THEN 20
      ELSE 0
    END;
    v_points := 100 + GREATEST(0, v_speed_bonus) + v_streak_bonus;
    v_new_streak := v_participant.current_streak + 1;
  ELSE
    v_points := 0;
    v_new_streak := 0;
  END IF;

  v_best_streak := GREATEST(v_participant.best_streak, v_new_streak);

  INSERT INTO public.scheduled_battle_answers (
    battle_id, participant_id, question_index, selected_option,
    is_correct, time_taken_ms, points_earned, answered_at
  ) VALUES (
    p_battle_id, v_identity.participant_id, p_question_index, p_selected_option,
    v_is_correct, v_clamped_ms, v_points, v_now
  )
  ON CONFLICT (battle_id, participant_id, question_index) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 THEN
    UPDATE public.scheduled_battle_participants
    SET
      score = score + v_points,
      correct_count = correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
      wrong_count = wrong_count + CASE WHEN v_is_correct THEN 0 ELSE 1 END,
      current_streak = v_new_streak,
      best_streak = v_best_streak,
      answered_count = answered_count + 1,
      total_time_ms = total_time_ms + v_clamped_ms,
      updated_at = v_now
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id
    RETURNING * INTO v_participant;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'is_correct', v_is_correct,
    'correct_index', v_correct_idx,
    'explanation', v_explanation,
    'points_earned', v_points,
    'new_score', v_participant.score,
    'new_streak', v_participant.current_streak,
    'best_streak', v_participant.best_streak,
    'correct_count', v_participant.correct_count,
    'wrong_count', v_participant.wrong_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_scheduled_battle_answer(UUID, INTEGER, INTEGER, INTEGER, TEXT, TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reveal_scheduled_battle_question(
  p_battle_id UUID,
  p_question_index INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_is_admin BOOLEAN := COALESCE(public.is_admin(), false);
  v_q_len INTEGER := 0;
  v_question JSONB;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_start_ts TIMESTAMPTZ;
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_elapsed_sec INTEGER := 0;
  v_unlock_sec INTEGER := 0;
BEGIN
  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  -- Block non-admin reveals on scheduled or cancelled battles
  IF v_battle.status IN ('scheduled', 'cancelled') AND NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle has not started yet.');
  END IF;

  -- Strict bounds check prevents PostgreSQL negative JSONB array indexing (jsonb -> -1)
  IF pg_catalog.jsonb_typeof(v_battle.questions) <> 'array' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid battle questions');
  END IF;
  v_q_len := pg_catalog.jsonb_array_length(v_battle.questions);
  IF p_question_index IS NULL OR p_question_index < 0 OR p_question_index >= v_q_len THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  v_question := v_battle.questions -> p_question_index;
  IF v_question IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_start_ts := COALESCE(v_battle.started_at, v_battle.scheduled_at);
  v_elapsed_sec := GREATEST(0, pg_catalog.floor(EXTRACT(epoch FROM (v_now - v_start_ts)))::int);
  v_unlock_sec := (p_question_index * v_slot_sec) + v_q_time - 1;

  IF v_battle.status <> 'completed' AND v_elapsed_sec < v_unlock_sec AND NOT v_is_admin THEN
    RETURN jsonb_build_object('success', false, 'error', 'Answer not revealed yet.');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'question_index', p_question_index,
    'correct_index', COALESCE((v_question->>'correctIndex')::int, (v_question->>'correct_index')::int, 0),
    'explanation', COALESCE(v_question->>'explanation', '')
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.reveal_scheduled_battle_question(UUID, INTEGER) TO anon, authenticated, service_role;

-- ── C-6. Close Direct SELECT & Realtime Answer/PII Leak on scheduled_battles ─
DROP POLICY IF EXISTS "Anyone can view scheduled battles" ON public.scheduled_battles;
DROP POLICY IF EXISTS "Anyone can view active or completed scheduled battles" ON public.scheduled_battles;
DROP POLICY IF EXISTS "Admins can view scheduled battles" ON public.scheduled_battles;

CREATE POLICY "Admins can view scheduled battles"
  ON public.scheduled_battles
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'scheduled_battles'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.scheduled_battles;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
