// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { subscribeToScheduledBattles } from "../src/utils/scheduledBattleService";
import { supabase } from "../src/lib/supabase";

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

describe("P0 Security Hardening (20261234)", () => {
  const migration = read("supabase/migrations/20261234_p0_security_hardening.sql");

  it("C-1: protects profiles.role, staff_role & staff_status via SECURITY INVOKER triggers without reopening UPDATE policy", () => {
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.protect_profiles_role()");
    expect(migration).toContain("CREATE OR REPLACE FUNCTION public.handle_profile_security_guard()");
    expect(migration).toContain("SECURITY INVOKER");
    expect(migration).toContain("NEW.staff_role IS DISTINCT FROM OLD.staff_role");
    expect(migration).toContain("NEW.staff_status IS DISTINCT FROM OLD.staff_status");
    expect(migration).not.toMatch(/CREATE POLICY[^;]*ON public\.profiles FOR UPDATE/s);
  });

  it("C-2: locks down auto-inactive-reminder with POST-only, constant-time secret check, timeout & generic errors", () => {
    const fn = read("supabase/functions/auto-inactive-reminder/index.ts");
    expect(fn).toContain('req.method !== "POST"');
    expect(fn).toContain("constantTimeEqualsSha256");
    expect(fn).toContain("x-cron-secret");
    expect(fn).toContain("AbortSignal.timeout(OAUTH_REQUEST_TIMEOUT_MS)");
    expect(fn).toContain("const { error: insertErr }");
    expect(fn).not.toContain("error: inactiveErr.message");
    expect(fn).not.toContain("error: err?.message");
  });

  it("C-3: locks coin wallet mutation RPCs to service_role, namespaces ad ref_ids & routes credits via claim-rewarded-ad", () => {
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.credit_coin_wallet_reward(INTEGER, TEXT, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;"
    );
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.spend_coin_wallet(INTEGER, TEXT) FROM PUBLIC, anon, authenticated;"
    );
    expect(migration).toContain("public.service_credit_coin_wallet_reward");
    expect(migration).toContain("public.service_spend_coin_wallet");
    expect(migration).toContain("'ad:' || p_user_id::text || ':' || left(v_raw_token, 100)");
    expect(migration).toContain("gen_random_uuid()::text");
    expect(migration).not.toContain("gen_random_bytes");
    expect(migration).toContain("ORDER BY auth_user_id ASC");

    const coinsTs = read("src/features/aiVideoNotes/lib/coins.ts");
    expect(coinsTs).toContain("supabase.functions.invoke('claim-rewarded-ad'");
    expect(coinsTs).not.toContain("supabase.rpc('credit_coin_wallet_reward'");
    expect(coinsTs).not.toContain("supabase.rpc('spend_coin_wallet'");
    expect(coinsTs).not.toContain("p_starter_coins:");

    const claimFn = read("supabase/functions/claim-rewarded-ad/index.ts");
    expect(claimFn).toContain("user.is_anonymous");
    expect(claimFn).toContain("checkDistributedRateLimit");
    expect(claimFn).toContain("service_credit_coin_wallet_reward");
    expect(claimFn).toContain("service_grant_daily_feature_bonus");

    const gateway = read("supabase/functions/ai-gateway/index.ts");
    expect(gateway).toContain("service_get_or_init_coin_wallet");
    expect(gateway).toContain("service_spend_coin_wallet");
    expect(gateway).toContain('chargeVideoNotesCoin(`chunk_${chunkIndex}`)');
    expect(gateway).toContain('chargeVideoNotesCoin(`bucket_${Math.floor(Math.max(0, endSec - 1) / 600)}`)');
    expect(gateway).toContain('chargeVideoNotesCoin(body.afterSliceFallback === true ? "bucket_0" : "full")');
  });

  it("C-4: locks grant_daily_feature_bonus to service_role and fixes NULL feature_key bypass", () => {
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION public.grant_daily_feature_bonus(TEXT, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;"
    );
    expect(migration).toContain("IF p_feature_key IS NULL OR p_feature_key NOT IN ('ai_tutor') THEN");
    expect(migration).toContain("public.service_grant_daily_feature_bonus");

    const featureAccess = read("src/services/payment/featureAccessService.ts");
    expect(featureAccess).toContain('supabase.functions.invoke("claim-rewarded-ad"');
    expect(featureAccess).not.toContain('supabase.rpc("grant_daily_feature_bonus"');
  });

  it("C-5: blocks negative JSONB array indices and invalid battle statuses/options in battle RPCs", () => {
    const matches = migration.match(/p_question_index IS NULL OR p_question_index < 0 OR p_question_index >= v_q_len/g) || [];
    expect(matches.length).toBe(2);
    expect(migration).toContain("IF v_battle.status <> 'live' THEN");
    expect(migration).toContain("IF v_battle.status IN ('scheduled', 'cancelled') AND NOT v_is_admin THEN");
    expect(migration).toContain("IF p_selected_option IS NULL OR p_selected_option < 0 OR p_selected_option >= v_opt_len THEN");
  });

  it("C-6: restricts scheduled_battles direct SELECT to admins and drops it from supabase_realtime", () => {
    expect(migration).toContain('DROP POLICY IF EXISTS "Anyone can view active or completed scheduled battles" ON public.scheduled_battles;');
    expect(migration).toContain('CREATE POLICY "Admins can view scheduled battles"');
    expect(migration).toContain("ALTER PUBLICATION supabase_realtime DROP TABLE public.scheduled_battles;");

    const serviceSrc = read("src/utils/scheduledBattleService.ts");
    expect(serviceSrc).not.toContain('table: "scheduled_battles"');
  });

  describe("subscribeToScheduledBattles polling safety", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("polls safely without subscribing to raw scheduled_battles Realtime channel and cleans up timer", () => {
      const channelSpy = vi.spyOn(supabase, "channel");
      const onChange = vi.fn();
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });

      const unsub = subscribeToScheduledBattles(onChange);
      expect(channelSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(26_000);
      expect(onChange).toHaveBeenCalledTimes(1);

      unsub();
      vi.advanceTimersByTime(60_000);
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });
});
