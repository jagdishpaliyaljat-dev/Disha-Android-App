-- Scheduled Mega Live Battles: Unlimited Scale, Guest Support, Late-Join Sync,
-- Server-Side Anti-Cheat, Persistent Leaderboard, Security Hardening & Coin Rewards
-- Date: 2026-12-29

-- 1. Extend public.scheduled_battles (backward-compatible)
ALTER TABLE public.scheduled_battles
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS exam_tag TEXT,
  ADD COLUMN IF NOT EXISTS access_mode TEXT NOT NULL DEFAULT 'all'
    CHECK (access_mode IN ('all', 'logged_in', 'vip')),
  ADD COLUMN IF NOT EXISTS reveal_window_sec INTEGER NOT NULL DEFAULT 4
    CHECK (reveal_window_sec >= 2 AND reveal_window_sec <= 15),
  ADD COLUMN IF NOT EXISTS late_join_cutoff_sec INTEGER
    CHECK (late_join_cutoff_sec IS NULL OR late_join_cutoff_sec >= 15),
  ADD COLUMN IF NOT EXISTS max_participants INTEGER
    CHECK (max_participants IS NULL OR max_participants >= 2),
  ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS participant_count INTEGER NOT NULL DEFAULT 0 CHECK (participant_count >= 0),
  ADD COLUMN IF NOT EXISTS results_published BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS reward_coins_top1 INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins_top1 >= 0 AND reward_coins_top1 <= 5000),
  ADD COLUMN IF NOT EXISTS reward_coins_top3 INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins_top3 >= 0 AND reward_coins_top3 <= 2000),
  ADD COLUMN IF NOT EXISTS reward_coins_participation INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins_participation >= 0 AND reward_coins_participation <= 500),
  ADD COLUMN IF NOT EXISTS rewards_distributed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_scheduled_battles_pinned_status
  ON public.scheduled_battles (is_pinned, status, scheduled_at ASC);

-- 2. Extend coin transactions check constraint to support 'battle_reward'
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  IF to_regclass('public.user_coin_transactions') IS NOT NULL THEN
    FOR v_constraint IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.user_coin_transactions'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) ILIKE '%tx_type%'
    LOOP
      EXECUTE format('ALTER TABLE public.user_coin_transactions DROP CONSTRAINT %I', v_constraint);
    END LOOP;

    ALTER TABLE public.user_coin_transactions
      ADD CONSTRAINT user_coin_transactions_tx_type_check
      CHECK (tx_type IN ('starter', 'reward_ad', 'video_notes_spend', 'admin_adjust', 'battle_reward'));
  END IF;
END $$;

-- 3. Persistent participants table (supports BOTH logged-in auth.users AND Guest participants)
CREATE TABLE IF NOT EXISTS public.scheduled_battle_participants (
  battle_id UUID NOT NULL REFERENCES public.scheduled_battles(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL CHECK (char_length(participant_id) BETWEEN 4 AND 80),
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  is_guest BOOLEAN NOT NULL DEFAULT false,
  guest_secret_hash TEXT,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60),
  avatar TEXT NOT NULL DEFAULT '',
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
  correct_count INTEGER NOT NULL DEFAULT 0 CHECK (correct_count >= 0),
  wrong_count INTEGER NOT NULL DEFAULT 0 CHECK (wrong_count >= 0),
  current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
  best_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  answered_count INTEGER NOT NULL DEFAULT 0 CHECK (answered_count >= 0),
  total_time_ms BIGINT NOT NULL DEFAULT 0 CHECK (total_time_ms >= 0),
  joined_at_question_idx INTEGER NOT NULL DEFAULT 0 CHECK (joined_at_question_idx >= 0),
  is_late_join BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (battle_id, participant_id)
);

-- Fast indexed leaderboard ranking: higher score first, then faster total time, then earlier join
CREATE INDEX IF NOT EXISTS idx_sbp_leaderboard
  ON public.scheduled_battle_participants (battle_id, score DESC, total_time_ms ASC, joined_at ASC);

CREATE INDEX IF NOT EXISTS idx_sbp_auth_user
  ON public.scheduled_battle_participants (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.scheduled_battle_participants FROM anon, authenticated;
ALTER TABLE public.scheduled_battle_participants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read scheduled battle participants" ON public.scheduled_battle_participants;
CREATE POLICY "Admins read scheduled battle participants"
  ON public.scheduled_battle_participants
  FOR SELECT
  TO authenticated
  USING (public.is_admin() OR auth_user_id = (SELECT auth.uid()));

-- 4. Idempotent answer ledger (prevents double scoring & refresh exploits)
CREATE TABLE IF NOT EXISTS public.scheduled_battle_answers (
  battle_id UUID NOT NULL REFERENCES public.scheduled_battles(id) ON DELETE CASCADE,
  participant_id TEXT NOT NULL,
  question_index INTEGER NOT NULL CHECK (question_index >= 0),
  selected_option INTEGER NOT NULL,
  is_correct BOOLEAN NOT NULL,
  time_taken_ms INTEGER NOT NULL CHECK (time_taken_ms >= 0),
  points_earned INTEGER NOT NULL CHECK (points_earned >= 0),
  answered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (battle_id, participant_id, question_index),
  FOREIGN KEY (battle_id, participant_id)
    REFERENCES public.scheduled_battle_participants(battle_id, participant_id)
    ON DELETE CASCADE
);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.scheduled_battle_answers FROM anon, authenticated;
ALTER TABLE public.scheduled_battle_answers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read scheduled battle answers" ON public.scheduled_battle_answers;
CREATE POLICY "Admins read scheduled battle answers"
  ON public.scheduled_battle_answers
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 5. Helper: strip answer keys & explanations from questions JSONB (server-side anti-cheat)
CREATE OR REPLACE FUNCTION public._mask_battle_questions(p_questions JSONB)
RETURNS JSONB
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT pg_catalog.jsonb_agg(
        (elem - 'correctIndex' - 'correct_index' - 'correct_answer' - 'correctAnswer' - 'explanation')
        ORDER BY ord
      )
      FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(p_questions) = 'array' THEN p_questions ELSE '[]'::jsonb END
      ) WITH ORDINALITY AS t(elem, ord)
    ),
    '[]'::jsonb
  );
$$;

-- 6. Helper: resolve caller identity (logged-in auth.uid() OR verified guest_id + secret)
CREATE OR REPLACE FUNCTION public._resolve_battle_participant_id(
  p_guest_id TEXT DEFAULT NULL,
  p_guest_secret TEXT DEFAULT NULL
)
RETURNS TABLE(participant_id TEXT, auth_user_id UUID, is_guest BOOLEAN, secret_hash TEXT)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_gid TEXT := pg_catalog.btrim(COALESCE(p_guest_id, ''));
  v_gsec TEXT := pg_catalog.btrim(COALESCE(p_guest_secret, ''));
BEGIN
  IF v_uid IS NOT NULL THEN
    RETURN QUERY SELECT 'u:' || v_uid::text, v_uid, false, NULL::text;
    RETURN;
  END IF;

  IF v_gid = '' OR v_gid !~ '^[A-Za-z0-9_-]{8,64}$' THEN
    RAISE EXCEPTION 'Invalid guest identifier';
  END IF;

  IF pg_catalog.char_length(v_gsec) < 8 THEN
    RAISE EXCEPTION 'Invalid guest session token';
  END IF;

  RETURN QUERY SELECT
    'g:' || v_gid,
    NULL::uuid,
    true,
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_gsec, 'UTF8')), 'hex');
END;
$$;

-- 7. Helper: transition due scheduled battles (called by pg_cron or lightweight RPC guard)
CREATE OR REPLACE FUNCTION public.advance_scheduled_battle_statuses()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.scheduled_battles
  SET
    status = 'live',
    started_at = COALESCE(started_at, scheduled_at),
    updated_at = pg_catalog.now()
  WHERE status = 'scheduled'
    AND scheduled_at <= pg_catalog.now();

  UPDATE public.scheduled_battles
  SET
    status = 'completed',
    ended_at = COALESCE(ended_at, pg_catalog.now()),
    updated_at = pg_catalog.now()
  WHERE status = 'live'
    AND pg_catalog.now() >= COALESCE(started_at, scheduled_at)
      + ((GREATEST(1, question_count) * (GREATEST(5, time_per_question_sec) + GREATEST(2, COALESCE(reveal_window_sec, 4)))) * INTERVAL '1 second');
END;
$$;

REVOKE ALL ON FUNCTION public.advance_scheduled_battle_statuses() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.advance_scheduled_battle_statuses() TO service_role;

-- 8. Hardened sync_and_get_scheduled_battles()
-- Fixes the 20261208 regression: restores SET search_path = '', restores PII masking,
-- strips correctIndex for non-admins (anti-cheat), and only performs status UPDATEs when rows are actually due.
DROP FUNCTION IF EXISTS public.sync_and_get_scheduled_battles();
CREATE OR REPLACE FUNCTION public.sync_and_get_scheduled_battles()
RETURNS SETOF public.scheduled_battles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_admin BOOLEAN := COALESCE(public.is_admin(), false);
  v_now TIMESTAMPTZ := pg_catalog.now();
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.scheduled_battles
    WHERE (status = 'scheduled' AND scheduled_at <= v_now)
       OR (status = 'live' AND v_now >= COALESCE(started_at, scheduled_at)
            + ((GREATEST(1, question_count) * (GREATEST(5, time_per_question_sec) + GREATEST(2, COALESCE(reveal_window_sec, 4)))) * INTERVAL '1 second'))
  ) THEN
    PERFORM public.advance_scheduled_battle_statuses();
  END IF;

  RETURN QUERY
  SELECT
    sb.id,
    sb.room_code,
    sb.title,
    sb.category,
    sb.question_source,
    sb.subject_id,
    sb.chapter_id,
    sb.topic_id,
    sb.question_count,
    sb.time_per_question_sec,
    CASE
      WHEN v_is_admin THEN sb.questions
      WHEN sb.status = 'scheduled' AND sb.scheduled_at > v_now THEN '[]'::jsonb
      WHEN sb.status = 'completed' THEN sb.questions
      ELSE public._mask_battle_questions(sb.questions)
    END AS questions,
    sb.scheduled_at,
    sb.status,
    sb.allow_late_join,
    CASE WHEN v_is_admin THEN sb.created_by ELSE NULL::uuid END AS created_by,
    CASE WHEN v_is_admin THEN sb.created_by_email ELSE NULL::text END AS created_by_email,
    sb.started_at,
    sb.ended_at,
    sb.created_at,
    sb.updated_at,
    sb.description,
    sb.exam_tag,
    sb.access_mode,
    sb.reveal_window_sec,
    sb.late_join_cutoff_sec,
    sb.max_participants,
    sb.is_pinned,
    sb.participant_count,
    sb.results_published,
    sb.reward_coins_top1,
    sb.reward_coins_top3,
    sb.reward_coins_participation,
    sb.rewards_distributed_at
  FROM public.scheduled_battles sb
  WHERE sb.status IN ('scheduled', 'live', 'completed')
     OR (v_is_admin AND sb.status = 'cancelled')
  ORDER BY
    CASE sb.status
      WHEN 'live' THEN 0
      WHEN 'scheduled' THEN 1
      WHEN 'completed' THEN 2
      ELSE 3
    END,
    sb.is_pinned DESC,
    sb.scheduled_at ASC
  LIMIT 50;
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_and_get_scheduled_battles() TO anon, authenticated, service_role;

-- 9. join_scheduled_battle() — supports unlimited users, Guests, exact server clock, late-join & seamless resume
CREATE OR REPLACE FUNCTION public.join_scheduled_battle(
  p_battle_id UUID,
  p_display_name TEXT,
  p_avatar TEXT DEFAULT '',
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
  v_existing public.scheduled_battle_participants%ROWTYPE;
  v_participant public.scheduled_battle_participants%ROWTYPE;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_now_ms BIGINT := (pg_catalog.extract(epoch FROM v_now) * 1000)::bigint;
  v_start_ts TIMESTAMPTZ;
  v_elapsed_sec INTEGER := 0;
  v_q_count INTEGER := 1;
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_total_sec INTEGER := 14;
  v_q_idx INTEGER := 0;
  v_sec_into_slot INTEGER := 0;
  v_in_reveal BOOLEAN := false;
  v_time_remaining INTEGER := 10;
  v_safe_name TEXT := pg_catalog.left(COALESCE(NULLIF(pg_catalog.btrim(p_display_name), ''), 'Player'), 40);
  v_safe_avatar TEXT := pg_catalog.left(COALESCE(p_avatar, ''), 500);
  v_inserted_count INTEGER := 0;
  v_is_vip BOOLEAN := false;
  v_is_late BOOLEAN := false;
  v_phase TEXT := 'live';
  v_answered_indices JSONB := '[]'::jsonb;
  v_last_answer JSONB := NULL;
BEGIN
  SELECT * INTO v_battle FROM public.scheduled_battles WHERE id = p_battle_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Battle not found');
  END IF;

  -- Advance status if due
  IF v_battle.status = 'scheduled' AND v_battle.scheduled_at <= v_now THEN
    UPDATE public.scheduled_battles
    SET status = 'live', started_at = COALESCE(started_at, scheduled_at), updated_at = v_now
    WHERE id = p_battle_id
    RETURNING * INTO v_battle;
  END IF;

  IF v_battle.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This battle was cancelled by admin.');
  END IF;

  -- Access mode checks
  IF v_battle.access_mode = 'logged_in' AND auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Login required to join this battle.', 'code', 'LOGIN_REQUIRED');
  END IF;

  IF v_battle.access_mode = 'vip' THEN
    IF auth.uid() IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'VIP Pass required to join this battle.', 'code', 'VIP_REQUIRED');
    END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.user_subscriptions
      WHERE user_id = auth.uid()
        AND status IN ('active', 'trialing')
        AND (expires_at IS NULL OR expires_at > v_now)
    ) INTO v_is_vip;
    IF NOT v_is_vip AND NOT COALESCE(public.is_admin(), false) THEN
      RETURN jsonb_build_object('success', false, 'error', 'VIP Pass required to join this battle.', 'code', 'VIP_REQUIRED');
    END IF;
  END IF;

  SELECT * INTO v_identity FROM public._resolve_battle_participant_id(p_guest_id, p_guest_secret);

  v_q_count := GREATEST(1, COALESCE(pg_catalog.jsonb_array_length(v_battle.questions), v_battle.question_count, 1));
  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_total_sec := v_q_count * v_slot_sec;
  v_start_ts := CASE WHEN v_battle.status = 'live' AND v_battle.started_at IS NOT NULL THEN v_battle.started_at ELSE v_battle.scheduled_at END;

  IF v_battle.status = 'scheduled' AND v_now < v_start_ts THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Battle has not started yet.',
      'code', 'UPCOMING',
      'server_now_ms', v_now_ms,
      'starts_in_sec', GREATEST(1, pg_catalog.ceil(pg_catalog.extract(epoch FROM (v_start_ts - v_now)))::int)
    );
  END IF;

  v_elapsed_sec := GREATEST(0, pg_catalog.floor(pg_catalog.extract(epoch FROM (v_now - v_start_ts)))::int);

  IF v_battle.status = 'completed' OR v_elapsed_sec >= v_total_sec THEN
    IF v_battle.status = 'live' THEN
      UPDATE public.scheduled_battles
      SET status = 'completed', ended_at = COALESCE(ended_at, v_now), updated_at = v_now
      WHERE id = p_battle_id
      RETURNING * INTO v_battle;
    END IF;
    v_phase := 'ended';
    v_q_idx := v_q_count - 1;
    v_time_remaining := 0;
  ELSE
    v_phase := 'live';
    v_q_idx := LEAST(v_q_count - 1, v_elapsed_sec / v_slot_sec);
    v_sec_into_slot := v_elapsed_sec % v_slot_sec;
    v_in_reveal := v_sec_into_slot >= v_q_time;
    v_time_remaining := CASE WHEN v_in_reveal THEN 0 ELSE GREATEST(1, v_q_time - v_sec_into_slot) END;
  END IF;

  -- Check existing participant record for seamless reconnect/resume
  SELECT * INTO v_existing
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id;

  IF FOUND THEN
    IF v_identity.is_guest AND v_existing.guest_secret_hash IS DISTINCT FROM v_identity.secret_hash THEN
      RETURN jsonb_build_object('success', false, 'error', 'Guest session mismatch. Please rejoin as a new player.', 'code', 'GUEST_AUTH_FAILED');
    END IF;

    UPDATE public.scheduled_battle_participants
    SET display_name = v_safe_name, avatar = CASE WHEN v_safe_avatar <> '' THEN v_safe_avatar ELSE avatar END, updated_at = v_now
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id
    RETURNING * INTO v_participant;
  ELSE
    IF v_phase = 'ended' THEN
      RETURN jsonb_build_object('success', false, 'error', 'This scheduled battle has already ended.', 'code', 'ENDED', 'server_now_ms', v_now_ms);
    END IF;

    -- Late join cutoff enforcement (only for NEW joiners; existing participants can always reconnect)
    IF NOT v_battle.allow_late_join AND v_elapsed_sec > 15 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Late join is disabled for this battle.', 'code', 'LATE_JOIN_DISABLED');
    END IF;

    IF v_battle.late_join_cutoff_sec IS NOT NULL AND v_elapsed_sec > v_battle.late_join_cutoff_sec THEN
      RETURN jsonb_build_object('success', false, 'error', 'The join window for this battle has closed.', 'code', 'CUTOFF_PASSED');
    END IF;

    IF v_battle.max_participants IS NOT NULL AND v_battle.participant_count >= v_battle.max_participants THEN
      RETURN jsonb_build_object('success', false, 'error', 'This battle room is full.', 'code', 'ROOM_FULL');
    END IF;

    v_is_late := (v_q_idx > 0 OR v_elapsed_sec > v_slot_sec);

    INSERT INTO public.scheduled_battle_participants (
      battle_id, participant_id, auth_user_id, is_guest, guest_secret_hash,
      display_name, avatar, joined_at_question_idx, is_late_join, joined_at, updated_at
    ) VALUES (
      p_battle_id, v_identity.participant_id, v_identity.auth_user_id, v_identity.is_guest, v_identity.secret_hash,
      v_safe_name, v_safe_avatar, v_q_idx, v_is_late, v_now, v_now
    )
    ON CONFLICT (battle_id, participant_id) DO NOTHING;

    GET DIAGNOSTICS v_inserted_count = ROW_COUNT;

    IF v_inserted_count > 0 THEN
      UPDATE public.scheduled_battles
      SET participant_count = participant_count + 1
      WHERE id = p_battle_id
      RETURNING * INTO v_battle;
    END IF;

    SELECT * INTO v_participant
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id;
  END IF;

  -- Include answered question indices so reconnecting users can't re-click already answered questions
  SELECT COALESCE(pg_catalog.jsonb_agg(a.question_index ORDER BY a.question_index), '[]'::jsonb)
  INTO v_answered_indices
  FROM public.scheduled_battle_answers a
  WHERE a.battle_id = p_battle_id AND a.participant_id = v_identity.participant_id;

  SELECT jsonb_build_object(
    'questionIndex', a.question_index,
    'selectedOption', a.selected_option,
    'timeTakenMs', a.time_taken_ms,
    'isCorrect', a.is_correct,
    'pointsEarned', a.points_earned
  )
  INTO v_last_answer
  FROM public.scheduled_battle_answers a
  WHERE a.battle_id = p_battle_id
    AND a.participant_id = v_identity.participant_id
    AND a.question_index = v_q_idx;

  RETURN jsonb_build_object(
    'success', true,
    'server_now_ms', v_now_ms,
    'position', jsonb_build_object(
      'phase', v_phase,
      'startsInSec', 0,
      'currentQuestionIndex', v_q_idx,
      'timeRemainingSec', v_time_remaining,
      'isInRevealWindow', v_in_reveal,
      'elapsedSec', v_elapsed_sec,
      'totalDurationSec', v_total_sec
    ),
    'questions', CASE
      WHEN v_phase = 'ended' THEN v_battle.questions
      ELSE public._mask_battle_questions(v_battle.questions)
    END,
    'participant_count', v_battle.participant_count,
    'participant', jsonb_build_object(
      'id', v_participant.participant_id,
      'name', v_participant.display_name,
      'avatar', v_participant.avatar,
      'isGuest', v_participant.is_guest,
      'score', v_participant.score,
      'streak', v_participant.current_streak,
      'bestStreak', v_participant.best_streak,
      'correctCount', v_participant.correct_count,
      'wrongCount', v_participant.wrong_count,
      'answeredCount', v_participant.answered_count,
      'joinedAtQuestionIdx', v_participant.joined_at_question_idx,
      'isLateJoin', v_participant.is_late_join,
      'answeredIndices', v_answered_indices,
      'lastAnswer', v_last_answer
    ),
    'battle', jsonb_build_object(
      'id', v_battle.id,
      'room_code', v_battle.room_code,
      'title', v_battle.title,
      'description', v_battle.description,
      'exam_tag', v_battle.exam_tag,
      'category', v_battle.category,
      'question_source', v_battle.question_source,
      'question_count', v_q_count,
      'time_per_question_sec', v_q_time,
      'reveal_window_sec', v_reveal_sec,
      'scheduled_at', v_battle.scheduled_at,
      'started_at', v_battle.started_at,
      'status', v_battle.status,
      'allow_late_join', v_battle.allow_late_join,
      'access_mode', v_battle.access_mode,
      'late_join_cutoff_sec', v_battle.late_join_cutoff_sec,
      'max_participants', v_battle.max_participants,
      'participant_count', v_battle.participant_count,
      'reward_coins_top1', v_battle.reward_coins_top1,
      'reward_coins_top3', v_battle.reward_coins_top3,
      'reward_coins_participation', v_battle.reward_coins_participation
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_scheduled_battle(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- 10. submit_scheduled_battle_answer() — atomic, idempotent, server-scored (anti-cheat!)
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
  v_question JSONB;
  v_correct_idx INTEGER := 0;
  v_explanation TEXT := '';
  v_is_correct BOOLEAN := false;
  v_now TIMESTAMPTZ := pg_catalog.now();
  v_start_ts TIMESTAMPTZ;
  v_q_time INTEGER := 10;
  v_reveal_sec INTEGER := 4;
  v_slot_sec INTEGER := 14;
  v_max_time_ms INTEGER := 10000;
  v_slot_start_ms BIGINT := 0;
  v_elapsed_ms BIGINT := 0;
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

  -- Check valid question index
  v_question := v_battle.questions -> p_question_index;
  IF v_question IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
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

  -- Time window check (generous +2500ms network grace)
  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_max_time_ms := GREATEST(5000, v_q_time * 1000);
  v_start_ts := COALESCE(v_battle.started_at, v_battle.scheduled_at);
  v_elapsed_ms := GREATEST(0, (pg_catalog.extract(epoch FROM (v_now - v_start_ts)) * 1000)::bigint);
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

  -- Compute server-authoritative time taken & score (matches calculateRoundScore formula)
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

-- 11. reveal_scheduled_battle_question() — time-gated reveal for skipped/timed-out questions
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

  v_question := v_battle.questions -> p_question_index;
  IF v_question IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid question index');
  END IF;

  v_q_time := GREATEST(5, COALESCE(v_battle.time_per_question_sec, 10));
  v_reveal_sec := GREATEST(2, COALESCE(v_battle.reveal_window_sec, 4));
  v_slot_sec := v_q_time + v_reveal_sec;
  v_start_ts := COALESCE(v_battle.started_at, v_battle.scheduled_at);
  v_elapsed_sec := GREATEST(0, pg_catalog.floor(pg_catalog.extract(epoch FROM (v_now - v_start_ts)))::int);
  v_unlock_sec := (p_question_index * v_slot_sec) + v_q_time - 1;

  IF v_battle.status <> 'completed' AND v_elapsed_sec < v_unlock_sec AND NOT COALESCE(public.is_admin(), false) THEN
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

-- 12. get_scheduled_battle_leaderboard() — Top N + caller's exact server rank + total participants
CREATE OR REPLACE FUNCTION public.get_scheduled_battle_leaderboard(
  p_battle_id UUID,
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0,
  p_guest_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 50), 200));
  v_offset INTEGER := GREATEST(0, COALESCE(p_offset, 0));
  v_total INTEGER := 0;
  v_me_id TEXT := NULL;
  v_top JSONB := '[]'::jsonb;
  v_me JSONB := NULL;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    v_me_id := 'u:' || auth.uid()::text;
  ELSIF p_guest_id IS NOT NULL AND pg_catalog.btrim(p_guest_id) ~ '^[A-Za-z0-9_-]{8,64}$' THEN
    v_me_id := 'g:' || pg_catalog.btrim(p_guest_id);
  END IF;

  SELECT COUNT(*)::int INTO v_total
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id;

  WITH ranked AS (
    SELECT
      participant_id,
      display_name,
      avatar,
      is_guest,
      score,
      correct_count,
      wrong_count,
      current_streak,
      best_streak,
      answered_count,
      total_time_ms,
      is_late_join,
      joined_at_question_idx,
      ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      jsonb_build_object(
        'rank', r.rank,
        'id', r.participant_id,
        'name', r.display_name,
        'avatar', r.avatar,
        'isGuest', r.is_guest,
        'score', r.score,
        'correctCount', r.correct_count,
        'wrongCount', r.wrong_count,
        'streak', r.current_streak,
        'bestStreak', r.best_streak,
        'answeredCount', r.answered_count,
        'totalTimeMs', r.total_time_ms,
        'isLateJoin', r.is_late_join,
        'joinedAtQuestionIdx', r.joined_at_question_idx
      )
      ORDER BY r.rank
    ),
    '[]'::jsonb
  )
  INTO v_top
  FROM (SELECT * FROM ranked ORDER BY rank LIMIT v_limit OFFSET v_offset) r;

  IF v_me_id IS NOT NULL THEN
    WITH ranked AS (
      SELECT
        participant_id,
        display_name,
        avatar,
        is_guest,
        score,
        correct_count,
        wrong_count,
        current_streak,
        best_streak,
        answered_count,
        total_time_ms,
        is_late_join,
        joined_at_question_idx,
        ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank
      FROM public.scheduled_battle_participants
      WHERE battle_id = p_battle_id
    )
    SELECT jsonb_build_object(
      'rank', r.rank,
      'id', r.participant_id,
      'name', r.display_name,
      'avatar', r.avatar,
      'isGuest', r.is_guest,
      'score', r.score,
      'correctCount', r.correct_count,
      'wrongCount', r.wrong_count,
      'streak', r.current_streak,
      'bestStreak', r.best_streak,
      'answeredCount', r.answered_count,
      'totalTimeMs', r.total_time_ms,
      'isLateJoin', r.is_late_join,
      'joinedAtQuestionIdx', r.joined_at_question_idx
    )
    INTO v_me
    FROM ranked r
    WHERE r.participant_id = v_me_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'total_participants', v_total,
    'top_players', v_top,
    'my_entry', v_me,
    'server_now_ms', (pg_catalog.extract(epoch FROM pg_catalog.now()) * 1000)::bigint
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_scheduled_battle_leaderboard(UUID, INTEGER, INTEGER, TEXT) TO anon, authenticated, service_role;

-- 13. get_scheduled_battle_admin_report() — Admin analytics & CSV export data
CREATE OR REPLACE FUNCTION public.get_scheduled_battle_admin_report(
  p_battle_id UUID,
  p_limit INTEGER DEFAULT 500
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 500), 2000));
  v_summary JSONB;
  v_rows JSONB;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin access required');
  END IF;

  SELECT jsonb_build_object(
    'total_participants', COUNT(*)::int,
    'guest_count', COUNT(*) FILTER (WHERE is_guest)::int,
    'logged_in_count', COUNT(*) FILTER (WHERE NOT is_guest)::int,
    'late_join_count', COUNT(*) FILTER (WHERE is_late_join)::int,
    'avg_score', COALESCE(pg_catalog.round(AVG(score)::numeric, 1), 0),
    'max_score', COALESCE(MAX(score), 0)
  )
  INTO v_summary
  FROM public.scheduled_battle_participants
  WHERE battle_id = p_battle_id;

  WITH ranked AS (
    SELECT
      ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank,
      participant_id,
      display_name,
      is_guest,
      score,
      correct_count,
      wrong_count,
      best_streak,
      answered_count,
      total_time_ms,
      is_late_join,
      joined_at_question_idx,
      joined_at
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id
    ORDER BY score DESC, total_time_ms ASC, joined_at ASC
    LIMIT v_limit
  )
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) ORDER BY r.rank), '[]'::jsonb)
  INTO v_rows
  FROM ranked r;

  RETURN jsonb_build_object('success', true, 'summary', v_summary, 'participants', v_rows);
END;
$$;

REVOKE ALL ON FUNCTION public.get_scheduled_battle_admin_report(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_scheduled_battle_admin_report(UUID, INTEGER) TO authenticated, service_role;

-- 14. distribute_scheduled_battle_rewards() — idempotent Coin Rewards for logged-in winners/participants
CREATE OR REPLACE FUNCTION public.distribute_scheduled_battle_rewards(p_battle_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_battle public.scheduled_battles%ROWTYPE;
  v_rec RECORD;
  v_reward INTEGER;
  v_ref_id TEXT;
  v_credited_count INTEGER := 0;
  v_total_coins INTEGER := 0;
  v_new_balance INTEGER;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) AND current_setting('role', true) <> 'service_role' THEN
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
    SELECT
      ROW_NUMBER() OVER (ORDER BY score DESC, total_time_ms ASC, joined_at ASC)::int AS rank,
      auth_user_id,
      score,
      answered_count
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id
      AND auth_user_id IS NOT NULL
      AND answered_count > 0
  LOOP
    v_reward := CASE
      WHEN v_rec.rank = 1 THEN GREATEST(v_battle.reward_coins_top1, v_battle.reward_coins_top3, v_battle.reward_coins_participation)
      WHEN v_rec.rank <= 3 THEN GREATEST(v_battle.reward_coins_top3, v_battle.reward_coins_participation)
      ELSE v_battle.reward_coins_participation
    END;

    IF v_reward > 0 THEN
      v_ref_id := 'battle_reward_' || p_battle_id::text || '_' || v_rec.auth_user_id::text;
      IF NOT EXISTS (SELECT 1 FROM public.user_coin_transactions WHERE ref_id = v_ref_id) THEN
        INSERT INTO public.user_coin_wallets (user_id, balance, lifetime_earned, lifetime_spent, updated_at)
        VALUES (v_rec.auth_user_id, 10, 10, 0, pg_catalog.now())
        ON CONFLICT (user_id) DO NOTHING;

        UPDATE public.user_coin_wallets
        SET
          balance = balance + v_reward,
          lifetime_earned = lifetime_earned + v_reward,
          updated_at = pg_catalog.now()
        WHERE user_id = v_rec.auth_user_id
        RETURNING balance INTO v_new_balance;

        INSERT INTO public.user_coin_transactions (user_id, tx_type, amount, balance_after, ref_id, meta)
        VALUES (
          v_rec.auth_user_id,
          'battle_reward',
          v_reward,
          v_new_balance,
          v_ref_id,
          jsonb_build_object('battle_id', p_battle_id, 'room_code', v_battle.room_code, 'rank', v_rec.rank, 'score', v_rec.score)
        )
        ON CONFLICT (ref_id) DO NOTHING;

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

-- 15. Optional pg_cron job: auto-advance scheduled -> live -> completed every minute
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'advance-scheduled-battles-every-minute';

    PERFORM cron.schedule(
      'advance-scheduled-battles-every-minute',
      '* * * * *',
      'SELECT public.advance_scheduled_battle_statuses();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron schedule skipped: %', SQLERRM;
END $$;

-- Rollback notes:
-- DROP FUNCTION IF EXISTS public.distribute_scheduled_battle_rewards(UUID);
-- DROP FUNCTION IF EXISTS public.get_scheduled_battle_admin_report(UUID, INTEGER);
-- DROP FUNCTION IF EXISTS public.get_scheduled_battle_leaderboard(UUID, INTEGER, INTEGER, TEXT);
-- DROP FUNCTION IF EXISTS public.reveal_scheduled_battle_question(UUID, INTEGER);
-- DROP FUNCTION IF EXISTS public.submit_scheduled_battle_answer(UUID, INTEGER, INTEGER, INTEGER, TEXT, TEXT);
-- DROP FUNCTION IF EXISTS public.join_scheduled_battle(UUID, TEXT, TEXT, TEXT, TEXT);
-- DROP FUNCTION IF EXISTS public.advance_scheduled_battle_statuses();
-- DROP FUNCTION IF EXISTS public._resolve_battle_participant_id(TEXT, TEXT);
-- DROP FUNCTION IF EXISTS public._mask_battle_questions(JSONB);
-- DROP TABLE IF EXISTS public.scheduled_battle_answers;
-- DROP TABLE IF EXISTS public.scheduled_battle_participants;
