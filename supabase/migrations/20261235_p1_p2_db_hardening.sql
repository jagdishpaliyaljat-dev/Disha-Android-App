-- ============================================================================
-- P1 / P2 Database & SQL Hardening Migration (2026-12-29)
-- Closes remaining high & medium database findings:
--   1. increment_ai_key_request_count: preserve active future cooldowns
--   2. record_campaign_interaction: validate p_type & check FOUND
--   3. validate_and_apply_coupon: reject NULL/<=0 amount & remove FOR UPDATE lock
--   4. record_admob_reward_claim: replace gen_random_bytes with gen_random_uuid
--   5. join_scheduled_battle: atomic conditional max_participants check (no TOCTOU)
--   6. get_scheduled_battle_leaderboard: single ranking pass, indexed my_rank,
--      cap p_offset <= 10000, opaque hash ID for non-self entries
--   7. get_weekly_leaderboard (active p_week_id overload): exclude admins,
--      blocked & deleted accounts, clamp per-row attempts <= 200, grant service_role
--   8. Partial unread index on user_direct_notifications
--   9. Bounded length CHECK on ai_feedback.target_id & non-negative CHECKs on admin_ai_keys
--  10. Retention helper private.cleanup_scheduled_battle_history() for <500 MB free tier
-- ============================================================================

-- ── 1. Preserve concurrent future cooldowns on AI key counter increment ────
CREATE OR REPLACE FUNCTION public.increment_ai_key_request_count(p_key_id TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_new_count INTEGER;
BEGIN
  IF p_key_id IS NULL OR btrim(p_key_id) = '' THEN
    RETURN NULL;
  END IF;

  UPDATE public.admin_ai_keys
  SET
    status = CASE
      WHEN cooldown_until IS NULL OR cooldown_until <= now() THEN 'available'
      ELSE status
    END,
    cooldown_until = CASE
      WHEN cooldown_until IS NOT NULL AND cooldown_until > now() THEN cooldown_until
      ELSE NULL
    END,
    last_error = CASE
      WHEN cooldown_until IS NOT NULL AND cooldown_until > now() THEN last_error
      ELSE NULL
    END,
    request_count = COALESCE(request_count, 0) + 1,
    updated_at = now()
  WHERE id = p_key_id
  RETURNING request_count INTO v_new_count;

  RETURN v_new_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_ai_key_request_count(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_ai_key_request_count(TEXT) TO service_role;

-- ── 2. Validate p_type and row existence in record_campaign_interaction ────
CREATE OR REPLACE FUNCTION public.record_campaign_interaction(
  p_campaign_id uuid,
  p_type text,
  p_revenue numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $function$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_type TEXT := UPPER(BTRIM(COALESCE(p_type, '')));
  v_rows INTEGER := 0;
BEGIN
  IF v_type NOT IN ('IMPRESSION', 'CLICK', 'CONVERSION') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid interaction type');
  END IF;

  IF v_type = 'IMPRESSION' THEN
    UPDATE public.monetization_campaigns
       SET impressions_count = impressions_count + 1, updated_at = now()
     WHERE id = p_campaign_id;
  ELSIF v_type = 'CLICK' THEN
    UPDATE public.monetization_campaigns
       SET clicks_count = clicks_count + 1, updated_at = now()
     WHERE id = p_campaign_id;
  ELSIF v_type = 'CONVERSION' THEN
    IF current_user NOT IN ('postgres', 'service_role') AND v_jwt_role <> 'service_role' AND NOT COALESCE(public.is_admin(), false) THEN
      RAISE EXCEPTION 'Unauthorized: CONVERSION events must be recorded server-side';
    END IF;
    UPDATE public.monetization_campaigns
       SET conversions_count = conversions_count + 1,
           revenue_generated = revenue_generated + GREATEST(0, COALESCE(p_revenue, 0)),
           updated_at = now()
     WHERE id = p_campaign_id;
  END IF;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.record_campaign_interaction(uuid, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_campaign_interaction(uuid, text, numeric) TO authenticated, service_role;

-- ── 3. Guard NULL/<=0 amount & remove FOR UPDATE in validate_and_apply_coupon ─
CREATE OR REPLACE FUNCTION public.validate_and_apply_coupon(
  p_code text,
  p_plan_id text,
  p_amount numeric,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $function$
DECLARE
  v_jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_effective_uid UUID;
  v_coupon public.coupons%ROWTYPE;
  v_user_usage_count INTEGER;
  v_discount NUMERIC := 0;
  v_final_amount NUMERIC;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN jsonb_build_object('valid', false, 'error', 'अमान्य राशि।');
  END IF;

  IF p_code IS NULL OR BTRIM(p_code) = '' THEN
    RETURN jsonb_build_object('valid', false, 'error', 'कूपन कोड आवश्यक है।');
  END IF;

  IF current_user IN ('postgres', 'service_role') OR v_jwt_role = 'service_role' OR COALESCE(public.is_admin(), false) THEN
    v_effective_uid := p_user_id;
  ELSE
    v_effective_uid := auth.uid();
  END IF;

  SELECT * INTO v_coupon
    FROM public.coupons
   WHERE UPPER(code) = UPPER(TRIM(p_code))
   LIMIT 1;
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

-- ── 4. Replace gen_random_bytes with gen_random_uuid in record_admob_reward_claim ─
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
      BEGIN
        IF auth.uid() IS NULL THEN
          RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
        END IF;

        IF auth.uid() <> p_user_id AND NOT public.is_admin() THEN
          RETURN jsonb_build_object('success', false, 'error', 'Unauthorized reward claim');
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
          p_user_id, left(COALESCE(p_reward_type, ''), 64), GREATEST(1, LEAST(COALESCE(p_amount, 1), 50)), left(COALESCE(p_ad_unit, ''), 160), v_token, 'CLAIMED'
        ) RETURNING id INTO v_claimed_id;

        INSERT INTO public.plan_audit_logs (
          action, target_type, target_id, details, performed_by
        ) VALUES (
          'ADMOB_REWARD_CLAIM',
          'admob_reward',
          v_claimed_id::text,
          jsonb_build_object('reward_type', left(COALESCE(p_reward_type, ''), 64), 'reward_amount', GREATEST(1, LEAST(COALESCE(p_amount, 1), 50)), 'token', v_token),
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
END $$;

-- ── 5. Fix join_scheduled_battle max_participants TOCTOU race condition ──────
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
  v_now_ms BIGINT := (EXTRACT(epoch FROM v_now) * 1000)::bigint;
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
  v_slot_claimed BOOLEAN := false;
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

  IF v_battle.status = 'scheduled' AND v_battle.scheduled_at <= v_now THEN
    UPDATE public.scheduled_battles
    SET status = 'live', started_at = COALESCE(started_at, scheduled_at), updated_at = v_now
    WHERE id = p_battle_id
    RETURNING * INTO v_battle;
  END IF;

  IF v_battle.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'This battle was cancelled by admin.');
  END IF;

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
    ) OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid()
        AND is_premium = true
        AND (premium_until IS NULL OR premium_until > v_now)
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
      'starts_in_sec', GREATEST(1, pg_catalog.ceil(EXTRACT(epoch FROM (v_start_ts - v_now)))::int)
    );
  END IF;

  v_elapsed_sec := GREATEST(0, pg_catalog.floor(EXTRACT(epoch FROM (v_now - v_start_ts)))::int);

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

    IF NOT v_battle.allow_late_join AND v_elapsed_sec > 15 THEN
      RETURN jsonb_build_object('success', false, 'error', 'Late join is disabled for this battle.', 'code', 'LATE_JOIN_DISABLED');
    END IF;

    IF v_battle.late_join_cutoff_sec IS NOT NULL AND v_elapsed_sec > v_battle.late_join_cutoff_sec THEN
      RETURN jsonb_build_object('success', false, 'error', 'The join window for this battle has closed.', 'code', 'CUTOFF_PASSED');
    END IF;

    -- Atomic conditional slot reservation prevents exceeding max_participants under concurrency
    IF v_battle.max_participants IS NOT NULL THEN
      UPDATE public.scheduled_battles
      SET participant_count = participant_count + 1
      WHERE id = p_battle_id
        AND participant_count < max_participants
      RETURNING * INTO v_battle;

      IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'This battle room is full.', 'code', 'ROOM_FULL');
      END IF;
      v_slot_claimed := true;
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

    IF v_inserted_count = 0 AND v_slot_claimed THEN
      -- Concurrent duplicate join from same user: release reserved slot
      UPDATE public.scheduled_battles
      SET participant_count = GREATEST(0, participant_count - 1)
      WHERE id = p_battle_id
      RETURNING * INTO v_battle;
    ELSIF v_inserted_count > 0 AND NOT v_slot_claimed THEN
      UPDATE public.scheduled_battles
      SET participant_count = participant_count + 1
      WHERE id = p_battle_id
      RETURNING * INTO v_battle;
    END IF;

    SELECT * INTO v_participant
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id AND participant_id = v_identity.participant_id;
  END IF;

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
      'max_participants', v_battle.max_participants,
      'participant_count', v_battle.participant_count,
      'results_published', v_battle.results_published
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_scheduled_battle(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- ── 6. Optimize get_scheduled_battle_leaderboard (no double sort, cap offset, mask UUIDs) ─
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
  v_offset INTEGER := GREATEST(0, LEAST(COALESCE(p_offset, 0), 10000));
  v_total INTEGER := 0;
  v_me_id TEXT := NULL;
  v_me_row public.scheduled_battle_participants%ROWTYPE;
  v_me_rank INTEGER := 0;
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

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      jsonb_build_object(
        'rank', r.rank,
        'id', CASE WHEN v_me_id IS NOT NULL AND r.participant_id = v_me_id THEN r.participant_id ELSE 'p:' || pg_catalog.left(pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(r.participant_id, 'UTF8')), 'hex'), 12) END,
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
  FROM (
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
    ORDER BY score DESC, total_time_ms ASC, joined_at ASC
    LIMIT v_limit OFFSET v_offset
  ) r;

  IF v_me_id IS NOT NULL THEN
    SELECT * INTO v_me_row
    FROM public.scheduled_battle_participants
    WHERE battle_id = p_battle_id AND participant_id = v_me_id;

    IF FOUND THEN
      SELECT (COUNT(*) + 1)::int INTO v_me_rank
      FROM public.scheduled_battle_participants p
      WHERE p.battle_id = p_battle_id
        AND (
          p.score > v_me_row.score
          OR (p.score = v_me_row.score AND p.total_time_ms < v_me_row.total_time_ms)
          OR (p.score = v_me_row.score AND p.total_time_ms = v_me_row.total_time_ms AND p.joined_at < v_me_row.joined_at)
        );

      v_me := jsonb_build_object(
        'rank', v_me_rank,
        'id', v_me_row.participant_id,
        'name', v_me_row.display_name,
        'avatar', v_me_row.avatar,
        'isGuest', v_me_row.is_guest,
        'score', v_me_row.score,
        'correctCount', v_me_row.correct_count,
        'wrongCount', v_me_row.wrong_count,
        'streak', v_me_row.current_streak,
        'bestStreak', v_me_row.best_streak,
        'answeredCount', v_me_row.answered_count,
        'totalTimeMs', v_me_row.total_time_ms,
        'isLateJoin', v_me_row.is_late_join,
        'joinedAtQuestionIdx', v_me_row.joined_at_question_idx
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'total_participants', v_total,
    'top_players', v_top,
    'my_entry', v_me,
    'server_now_ms', (EXTRACT(epoch FROM pg_catalog.now()) * 1000)::bigint
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_scheduled_battle_leaderboard(UUID, INTEGER, INTEGER, TEXT) TO anon, authenticated, service_role;

-- ── 7. Harden active get_weekly_leaderboard overload (p_week_id) ────────────
CREATE OR REPLACE FUNCTION public.get_weekly_leaderboard(
  p_week_id TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 200,
  p_include_banned BOOLEAN DEFAULT false
)
RETURNS TABLE (
  user_id TEXT,
  user_name TEXT,
  user_photo TEXT,
  week_id TEXT,
  total_attempted INTEGER,
  total_correct INTEGER,
  average_accuracy NUMERIC(5,2),
  total_points INTEGER,
  streak_days INTEGER,
  is_banned BOOLEAN,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_week_monday DATE;
  v_week_id TEXT;
  v_week_start TIMESTAMPTZ;
  v_week_end TIMESTAMPTZ;
  v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 200), 1), 500);
  v_show_banned BOOLEAN := COALESCE(p_include_banned, false) AND COALESCE(public.is_admin(), false);
BEGIN
  IF p_week_id IS NOT NULL AND p_week_id ~ '^\d{4}-\d{2}-\d{2}$' THEN
    BEGIN
      v_week_monday := date_trunc('week', p_week_id::date)::date;
    EXCEPTION WHEN OTHERS THEN
      v_week_monday := date_trunc('week', (now() AT TIME ZONE 'Asia/Kolkata'))::date;
    END;
  ELSE
    v_week_monday := date_trunc('week', (now() AT TIME ZONE 'Asia/Kolkata'))::date;
  END IF;

  v_week_id := to_char(v_week_monday, 'YYYY-MM-DD');
  v_week_start := (v_week_monday::timestamp AT TIME ZONE 'Asia/Kolkata');
  v_week_end := ((v_week_monday + 7)::timestamp AT TIME ZONE 'Asia/Kolkata');

  RETURN QUERY
  WITH qa_agg AS (
    SELECT
      q.user_id::text AS uid,
      SUM(LEAST(200, GREATEST(0, COALESCE(q.correct_q, 0) + COALESCE(q.wrong_q, 0))))::integer AS attempted,
      SUM(LEAST(200, GREATEST(0, COALESCE(q.correct_q, 0))))::integer AS correct,
      MAX(q.created_at) AS last_at
    FROM public.quiz_attempts q
    WHERE q.created_at >= v_week_start
      AND q.created_at < v_week_end
      AND q.user_id IS NOT NULL
    GROUP BY q.user_id
  ),
  att_agg AS (
    SELECT
      a.user_id::text AS uid,
      SUM(LEAST(200, GREATEST(0, COALESCE(a.total_questions, 0))))::integer AS attempted,
      SUM(LEAST(200, LEAST(GREATEST(0, COALESCE(a.score, 0)), GREATEST(0, COALESCE(a.total_questions, 0)))))::integer AS correct,
      MAX(a.created_at) AS last_at
    FROM public.attempts a
    WHERE a.created_at >= v_week_start
      AND a.created_at < v_week_end
      AND a.user_id IS NOT NULL
    GROUP BY a.user_id
  ),
  lts_agg AS (
    SELECT
      s.user_id::text AS uid,
      SUM(LEAST(200, GREATEST(0, COALESCE(s.correct_count, 0) + COALESCE(s.wrong_count, 0))))::integer AS attempted,
      SUM(LEAST(200, GREATEST(0, COALESCE(s.correct_count, 0))))::integer AS correct,
      MAX(s.submitted_at) AS last_at
    FROM public.live_test_submissions s
    WHERE s.submitted_at >= v_week_start
      AND s.submitted_at < v_week_end
      AND s.user_id IS NOT NULL
      AND s.user_id <> ''
      AND s.user_id NOT LIKE 'guest%'
    GROUP BY s.user_id
  ),
  live_computed AS (
    SELECT
      COALESCE(qa.uid, att.uid, lts.uid) AS uid,
      (GREATEST(COALESCE(qa.attempted, 0), COALESCE(att.attempted, 0)) + COALESCE(lts.attempted, 0))::integer AS attempted,
      (GREATEST(COALESCE(qa.correct, 0), COALESCE(att.correct, 0)) + COALESCE(lts.correct, 0))::integer AS correct,
      ((GREATEST(COALESCE(qa.correct, 0), COALESCE(att.correct, 0)) + COALESCE(lts.correct, 0)) * 10)::integer AS points,
      GREATEST(
        COALESCE(qa.last_at, '-infinity'::timestamptz),
        COALESCE(att.last_at, '-infinity'::timestamptz),
        COALESCE(lts.last_at, '-infinity'::timestamptz)
      ) AS last_at
    FROM qa_agg qa
    FULL OUTER JOIN att_agg att ON att.uid = qa.uid
    FULL OUTER JOIN lts_agg lts ON lts.uid = COALESCE(qa.uid, att.uid)
  ),
  stored_lb AS (
    SELECT
      e.user_id::text AS uid,
      NULLIF(BTRIM(e.user_name), '') AS stored_name,
      NULLIF(BTRIM(e.user_photo), '') AS stored_photo,
      GREATEST(0, COALESCE(e.total_attempted, 0))::integer AS attempted,
      GREATEST(0, COALESCE(e.total_correct, 0))::integer AS correct,
      GREATEST(0, COALESCE(e.total_points, 0))::integer AS points,
      GREATEST(0, COALESCE(e.streak_days, 0))::integer AS streak_days,
      COALESCE(e.updated_at, v_week_start) AS last_at
    FROM public.leaderboard_entries e
    WHERE e.week_id = v_week_id
      AND e.user_id IS NOT NULL
      AND e.user_id NOT LIKE 'guest%'
      AND e.user_id NOT LIKE 'seed-user-%'
  ),
  merged AS (
    SELECT
      COALESCE(lc.uid, sl.uid) AS uid,
      sl.stored_name,
      sl.stored_photo,
      GREATEST(COALESCE(lc.attempted, 0), COALESCE(sl.attempted, 0))::integer AS total_attempted,
      GREATEST(COALESCE(lc.correct, 0), COALESCE(sl.correct, 0))::integer AS total_correct,
      GREATEST(COALESCE(lc.points, 0), COALESCE(sl.points, 0))::integer AS total_points,
      COALESCE(sl.streak_days, 0)::integer AS streak_days,
      GREATEST(
        COALESCE(lc.last_at, v_week_start),
        COALESCE(sl.last_at, v_week_start)
      ) AS updated_at
    FROM live_computed lc
    FULL OUTER JOIN stored_lb sl ON sl.uid = lc.uid
  )
  SELECT
    ranked.user_id,
    ranked.user_name,
    ranked.user_photo,
    ranked.week_id,
    ranked.total_attempted,
    ranked.total_correct,
    ranked.average_accuracy,
    ranked.total_points,
    ranked.streak_days,
    ranked.is_banned,
    ranked.updated_at
  FROM (
    SELECT
      m.uid AS user_id,
      COALESCE(NULLIF(BTRIM(p.display_name), ''), m.stored_name, 'Aspirant')::text AS user_name,
      COALESCE(NULLIF(BTRIM(p.photo_url), ''), m.stored_photo)::text AS user_photo,
      v_week_id AS week_id,
      m.total_attempted,
      (CASE WHEN m.total_attempted > 0 THEN LEAST(m.total_correct, m.total_attempted) ELSE 0 END)::integer AS total_correct,
      LEAST(
        100,
        GREATEST(
          0,
          ROUND((m.total_correct::numeric / GREATEST(m.total_attempted, 1)) * 100, 2)
        )
      )::numeric(5,2) AS average_accuracy,
      m.total_points,
      m.streak_days,
      (b.user_id IS NOT NULL) AS is_banned,
      m.updated_at
    FROM merged m
    LEFT JOIN public.profiles p
      ON m.uid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     AND p.id = m.uid::uuid
    LEFT JOIN public.leaderboard_bans b
      ON b.user_id = m.uid
    WHERE (m.total_attempted > 0 OR m.total_points > 0)
      AND m.uid NOT LIKE 'guest%'
      AND m.uid NOT LIKE 'seed-user-%'
      AND (v_show_banned OR b.user_id IS NULL)
      -- Exclude blocked, deleted & admin/staff accounts
      AND COALESCE(p.blocked, false) = false
      AND COALESCE(p.deletion_status, 'none') = 'none'
      AND LOWER(COALESCE(p.role, 'student')) NOT IN ('admin', 'super_admin')
      AND LOWER(COALESCE(p.staff_role, 'student')) NOT IN ('admin', 'super_admin')
  ) ranked
  ORDER BY
    ranked.total_points DESC,
    ranked.average_accuracy DESC,
    ranked.total_attempted DESC,
    ranked.updated_at ASC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_weekly_leaderboard(TEXT, INTEGER, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_weekly_leaderboard(TEXT, INTEGER, BOOLEAN) TO anon, authenticated, service_role;

-- ── 8. Partial index for unread direct notifications boot count ─────────────
DO $$
BEGIN
  IF to_regclass('public.user_direct_notifications') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_udn_user_unread
      ON public.user_direct_notifications (user_id)
      WHERE COALESCE(is_read, false) = false;
  END IF;
END $$;

-- ── 9. Defensive CHECK bounds on ai_feedback & admin_ai_keys ────────────────
DO $$
BEGIN
  IF to_regclass('public.ai_feedback') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'public.ai_feedback'::regclass
         AND conname = 'chk_ai_feedback_target_id_len'
     ) THEN
    ALTER TABLE public.ai_feedback
      ADD CONSTRAINT chk_ai_feedback_target_id_len
      CHECK (char_length(target_id) BETWEEN 1 AND 200) NOT VALID;
  END IF;

  IF to_regclass('public.admin_ai_keys') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.admin_ai_keys'::regclass
        AND conname = 'chk_admin_ai_keys_priority_nonneg'
    ) THEN
      ALTER TABLE public.admin_ai_keys
        ADD CONSTRAINT chk_admin_ai_keys_priority_nonneg
        CHECK (priority IS NULL OR priority >= 0) NOT VALID;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.admin_ai_keys'::regclass
        AND conname = 'chk_admin_ai_keys_req_count_nonneg'
    ) THEN
      ALTER TABLE public.admin_ai_keys
        ADD CONSTRAINT chk_admin_ai_keys_req_count_nonneg
        CHECK (request_count IS NULL OR request_count >= 0) NOT VALID;
    END IF;
  END IF;
END $$;

-- ── 10. Retention helper for old scheduled_battle_answers (<500 MB DB cap) ──
CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.cleanup_scheduled_battle_history(p_days INTEGER DEFAULT 14)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_days INTEGER := GREATEST(7, LEAST(COALESCE(p_days, 14), 180));
  v_deleted INTEGER := 0;
BEGIN
  DELETE FROM public.scheduled_battle_answers a
  USING public.scheduled_battles b
  WHERE a.battle_id = b.id
    AND b.status IN ('completed', 'cancelled')
    AND COALESCE(b.ended_at, b.updated_at, b.scheduled_at) < (now() - make_interval(days => v_days));

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION private.cleanup_scheduled_battle_history(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.cleanup_scheduled_battle_history(INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
