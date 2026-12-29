// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" },
}));

vi.mock("@capacitor-community/admob", () => ({
  AdMob: {
    initialize: vi.fn(),
    showBanner: vi.fn(),
    hideBanner: vi.fn(),
    removeBanner: vi.fn(),
    prepareInterstitial: vi.fn(),
    showInterstitial: vi.fn(),
    prepareRewardVideoAd: vi.fn(),
    showRewardVideoAd: vi.fn(),
    loadAppOpen: vi.fn(),
    showAppOpen: vi.fn(),
    addListener: vi.fn(),
  },
  BannerAdPosition: { BOTTOM_CENTER: "BOTTOM_CENTER", TOP_CENTER: "TOP_CENTER" },
  BannerAdSize: { ADAPTIVE_BANNER: "ADAPTIVE_BANNER" },
  MaxAdContentRating: { General: "G", ParentalGuidance: "PG", Teen: "T", MatureAudience: "MA" },
  RewardAdPluginEvents: {
    Rewarded: "onRewardedVideoAdReward",
    Dismissed: "onRewardedVideoAdDismissed",
    FailedToLoad: "onRewardedVideoAdFailedToLoad",
    FailedToShow: "onRewardedVideoAdFailedToShow",
  },
}));

import {
  DEFAULT_ADMOB_CONFIG,
  saveAdMobConfig,
  loadAdMobConfig,
  showBannerAd,
  getDailyAdCount,
  resetAdMobStateForTesting,
  registerWebRewardedHandler,
  triggerRewardedAdDetailed,
  getAdMobDiagnosticSnapshot,
} from "../src/utils/admobService";
import {
  isAdFreeEntitled,
  getAdExemptionReason,
} from "../src/services/payment/featureAccessService";
import {
  addVideoNotesCoins,
  getVideoNotesCoins,
  spendVideoNotesCoins,
  resetVideoNotesWalletForTesting,
} from "../src/features/aiVideoNotes/lib/coins";

const ROOT = path.resolve(__dirname, "..");

describe("Coins System & Ads Fix", () => {
  beforeEach(() => {
    localStorage.clear();
    resetAdMobStateForTesting();
    resetVideoNotesWalletForTesting();
    registerWebRewardedHandler(null);
  });

  it("decouples isAdFreeEntitled from vip_enabled=false so free/expired users keep ads & coins active", () => {
    localStorage.setItem("disha_monetization_config_v1", JSON.stringify({ vip_enabled: false }));
    const freeUser: any = { id: "u_free", isPremium: false, role: "student" };
    const expiredUser: any = {
      id: "u_exp",
      isPremium: true,
      premiumUntil: new Date(Date.now() - 60_000).toISOString(),
      role: "student",
    };
    const activeVip: any = {
      id: "u_vip",
      isPremium: true,
      premiumUntil: new Date(Date.now() + 86_400_000).toISOString(),
      role: "student",
    };

    expect(isAdFreeEntitled(freeUser)).toBe(false);
    expect(getAdExemptionReason(freeUser)).toBe("free_user");
    expect(isAdFreeEntitled(expiredUser)).toBe(false);
    expect(getAdExemptionReason(expiredUser)).toBe("free_user");
    expect(isAdFreeEntitled(activeVip)).toBe(true);
    expect(getAdExemptionReason(activeVip)).toBe("vip_active");
  });

  it("does not burn fake daily banner ad counts on Web/PWA", async () => {
    saveAdMobConfig({ ...DEFAULT_ADMOB_CONFIG, enabled: true, emergencyKillSwitch: false });
    expect(await showBannerAd("home", false)).toBe(true);
    expect(getDailyAdCount("banner")).toBe(0);
    expect(getDailyAdCount()).toBe(0);
  });

  it("mergeAdMobConfig preserves rewardedConfig.rewards.video_notes_coins.dailyLimit when videoNotesCoins is omitted", () => {
    localStorage.setItem(
      "disha_admob_config_v2",
      JSON.stringify({
        rewardedConfig: {
          defaultRewardType: "ai_doubts",
          rewards: {
            video_notes_coins: { labelHi: "5 coins", amount: 5, dailyLimit: 3 },
          },
        },
      })
    );
    const loaded = loadAdMobConfig();
    expect(loaded.videoNotesCoins?.dailyRewardedLimit).toBe(3);
  });

  it("routes Web rewarded ads through registered countdown handler and blocks reward on cancel", async () => {
    saveAdMobConfig({ ...DEFAULT_ADMOB_CONFIG, enabled: true, emergencyKillSwitch: false });
    const rewardSpy = vi.fn();

    registerWebRewardedHandler(async () => false);
    const cancelled = await triggerRewardedAdDetailed("video_notes_coins", rewardSpy, false);
    expect(cancelled.shown).toBe(false);
    expect(cancelled.reason).toBe("web_cancelled");
    expect(rewardSpy).not.toHaveBeenCalled();

    registerWebRewardedHandler(async () => true);
    const completed = await triggerRewardedAdDetailed("video_notes_coins", rewardSpy, false);
    expect(completed.shown).toBe(true);
    expect(completed.reason).toBe("shown");
    expect(rewardSpy).toHaveBeenCalledWith(5);
  });

  it("coins wallet initializes, credits, spends accurately, and emits disha_coins_updated event", () => {
    const events: any[] = [];
    const listener = (e: Event) => events.push((e as CustomEvent).detail);
    window.addEventListener("disha_coins_updated", listener);

    expect(getVideoNotesCoins("u_coin_1")).toBe(10);
    expect(addVideoNotesCoins(5, "u_coin_1")).toBe(15);
    expect(spendVideoNotesCoins(3, "u_coin_1")).toEqual({ spent: 3, remaining: 12 });
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events[events.length - 1]).toEqual({ userId: "u_coin_1", balance: 12 });

    window.removeEventListener("disha_coins_updated", listener);
  });

  it("getAdMobDiagnosticSnapshot reports Web platform clearly", () => {
    saveAdMobConfig({ ...DEFAULT_ADMOB_CONFIG, enabled: true, emergencyKillSwitch: false });
    const snap = getAdMobDiagnosticSnapshot("home", false);
    expect(snap.platform).toBe("web");
    expect(snap.enabled).toBe(true);
    expect(snap.blockedReason).toContain("Web/PWA");
  });

  it("backgroundJob avoids isAdFreeEntitled(null) and coin wallet SQL migration is hardened", () => {
    const bgSrc = fs.readFileSync(
      path.join(ROOT, "src/features/aiVideoNotes/lib/backgroundJob.ts"),
      "utf8"
    );
    expect(bgSrc).not.toContain("isAdFreeEntitled(null)");
    expect(bgSrc).toContain("spendVideoNotesCoinsAsync");

    const sql = fs.readFileSync(
      path.join(ROOT, "supabase/migrations/20261229_coin_wallet_system.sql"),
      "utf8"
    );
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.user_coin_wallets");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.user_coin_transactions");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("SET search_path = public");
    expect(sql).toContain("FOR UPDATE");
    expect(sql).toContain("credit_coin_wallet_reward");
    expect(sql).toContain("spend_coin_wallet");
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.credit_coin_wallet_reward");
    expect(sql).toContain("v_row_count INTEGER := 0");
    expect(sql).not.toContain("v_inserted BOOLEAN");
    expect(sql).toContain("starter_credited");
    expect(sql).toContain("handle_new_user_coin_wallet");
    expect(sql).toContain("on_auth_user_created_coin_wallet");
    expect(sql).toContain("FROM auth.users u");

    const appSrc = fs.readFileSync(path.join(ROOT, "src/hooks/app/useAppLifecycleSync.ts"), "utf8");
    expect(appSrc).toContain("syncCoinWalletFromCloud");
    expect(appSrc).toContain("disha_starter_coins_credited");
  });
});
