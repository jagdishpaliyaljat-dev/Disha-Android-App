-- AI Video Notes Coin Wallet System (2026-12-29)
-- Provides tamper-resistant cross-device coin balances synced between
-- Web/PWA (app.dishapyq.online) and the Native Android/iOS APK.

CREATE TABLE IF NOT EXISTS public.user_coin_wallets (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 10 CHECK (balance >= 0),
  lifetime_earned INTEGER NOT NULL DEFAULT 10 CHECK (lifetime_earned >= 0),
  lifetime_spent INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_spent >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('starter', 'reward_ad', 'video_notes_spend', 'admin_adjust')),
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  ref_id TEXT UNIQUE,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_coin_tx_user_time
  ON public.user_coin_transactions (user_id, created_at DESC);

ALTER TABLE public.user_coin_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_coin_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_coin_wallets_read_own_or_admin" ON public.user_coin_wallets;
CREATE POLICY "user_coin_wallets_read_own_or_admin"
  ON public.user_coin_wallets FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "user_coin_wallets_admin_all" ON public.user_coin_wallets;
CREATE POLICY "user_coin_wallets_admin_all"
  ON public.user_coin_wallets FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "user_coin_tx_read_own_or_admin" ON public.user_coin_transactions;
CREATE POLICY "user_coin_tx_read_own_or_admin"
  ON public.user_coin_transactions FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "user_coin_tx_admin_all" ON public.user_coin_transactions;
CREATE POLICY "user_coin_tx_admin_all"
  ON public.user_coin_transactions FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 1. Get or initialize the caller's coin wallet with configured starter coins
CREATE OR REPLACE FUNCTION public.get_or_init_coin_wallet(
  p_starter_coins INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_starter INTEGER := GREATEST(0, LEAST(COALESCE(p_starter_coins, 10), 100));
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_row_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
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
    'updated_at', v_wallet.updated_at
  );
END;
$$;

-- 1b. Automatically create a 10-coin wallet whenever a new user signs up in auth.users
CREATE OR REPLACE FUNCTION public.handle_new_user_coin_wallet()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_starter INTEGER := 10;
  v_row_count INTEGER := 0;
BEGIN
  IF COALESCE(NEW.is_anonymous, false) THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (NEW.id, v_starter, v_starter, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  GET DIAGNOSTICS v_row_count = ROW_COUNT;

  IF v_row_count > 0 THEN
    INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
    VALUES (NEW.id, 'starter', v_starter, v_starter, 'starter_' || NEW.id::text)
    ON CONFLICT (ref_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_coin_wallet ON auth.users;
CREATE TRIGGER on_auth_user_created_coin_wallet
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_coin_wallet();

-- 1c. Idempotent backfill: ensure every existing non-anonymous user has a 10-coin wallet
INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
SELECT u.id, 10, 10, 0, now()
FROM auth.users u
WHERE COALESCE(u.is_anonymous, false) = false
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id)
SELECT w.user_id, 'starter', 10, w.balance, 'starter_' || w.user_id::text
FROM public.user_coin_wallets w
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_coin_transactions t WHERE t.ref_id = 'starter_' || w.user_id::text
)
ON CONFLICT (ref_id) DO NOTHING;

-- 2. Atomically credit coins after watching a rewarded ad (idempotent + respects Admin daily limit)
CREATE OR REPLACE FUNCTION public.credit_coin_wallet_reward(
  p_amount INTEGER DEFAULT 5,
  p_token TEXT DEFAULT NULL,
  p_ad_unit TEXT DEFAULT NULL,
  p_daily_limit INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_amount INTEGER := GREATEST(1, LEAST(COALESCE(p_amount, 5), 50));
  v_daily_limit INTEGER := GREATEST(0, LEAST(COALESCE(p_daily_limit, 0), 10000));
  v_token TEXT := COALESCE(NULLIF(BTRIM(p_token), ''), encode(gen_random_bytes(16), 'hex'));
  v_today_start TIMESTAMPTZ := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata');
  v_today_count INTEGER;
  v_wallet public.user_coin_wallets%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  -- Ensure wallet exists & lock row for atomic update
  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (v_uid, 10, 10, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = v_uid FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.user_coin_transactions WHERE ref_id = v_token) THEN
    RETURN jsonb_build_object('success', false, 'duplicate', true, 'balance', v_wallet.balance, 'error', 'Reward already claimed');
  END IF;

  SELECT COUNT(*) INTO v_today_count
  FROM public.user_coin_transactions
  WHERE user_id = v_uid
    AND tx_type = 'reward_ad'
    AND created_at >= v_today_start;

  -- v_daily_limit = 0 means UNLIMITED rewarded ads per day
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
  WHERE user_id = v_uid
  RETURNING * INTO v_wallet;

  INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
  VALUES (
    v_uid,
    'reward_ad',
    v_amount,
    v_wallet.balance,
    v_token,
    jsonb_build_object('ad_unit', COALESCE(p_ad_unit, ''))
  );

  RETURN jsonb_build_object(
    'success', true,
    'balance', v_wallet.balance,
    'credited', v_amount,
    'daily_count', v_today_count + 1
  );
END;
$$;

-- 3. Atomically deduct coins when generating Video Notes (clamps safely to >= 0)
CREATE OR REPLACE FUNCTION public.spend_coin_wallet(
  p_cost INTEGER DEFAULT 1,
  p_video_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_cost INTEGER := GREATEST(1, LEAST(COALESCE(p_cost, 1), 100));
  v_wallet public.user_coin_wallets%ROWTYPE;
  v_spent INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
  VALUES (v_uid, 10, 10, 0, now())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_wallet FROM public.user_coin_wallets WHERE user_id = v_uid FOR UPDATE;

  IF v_wallet.balance < v_cost THEN
    RETURN jsonb_build_object(
      'success', false,
      'insufficient', true,
      'balance', v_wallet.balance,
      'required', v_cost,
      'error', 'Insufficient coins'
    );
  END IF;

  v_spent := v_cost;
  UPDATE public.user_coin_wallets
  SET
    balance = balance - v_spent,
    lifetime_spent = lifetime_spent + v_spent,
    updated_at = now()
  WHERE user_id = v_uid
  RETURNING * INTO v_wallet;

  INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, meta)
  VALUES (
    v_uid,
    'video_notes_spend',
    -v_spent,
    v_wallet.balance,
    jsonb_build_object('video_id', COALESCE(p_video_id, ''))
  );

  RETURN jsonb_build_object(
    'success', true,
    'spent', v_spent,
    'balance', v_wallet.balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_init_coin_wallet(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_init_coin_wallet(INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) TO authenticated, service_role;
