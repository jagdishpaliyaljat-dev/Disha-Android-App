// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

let mockIsNative = true;

const adMobMock = vi.hoisted(() => ({
  initialize: vi.fn().mockResolvedValue(undefined),
  requestConsentInfo: vi.fn().mockResolvedValue({ isConsentFormAvailable: false }),
  showConsentForm: vi.fn().mockResolvedValue(undefined),
  showBanner: vi.fn().mockResolvedValue(undefined),
  hideBanner: vi.fn().mockResolvedValue(undefined),
  removeBanner: vi.fn().mockResolvedValue(undefined),
  prepareInterstitial: vi.fn().mockResolvedValue(undefined),
  showInterstitial: vi.fn().mockResolvedValue(undefined),
  prepareRewardVideoAd: vi.fn().mockResolvedValue(undefined),
  showRewardVideoAd: vi.fn().mockResolvedValue(undefined),
  loadAppOpen: vi.fn().mockResolvedValue(undefined),
  showAppOpen: vi.fn().mockResolvedValue(undefined),
  addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mockIsNative,
    getPlatform: () => (mockIsNative ? "android" : "web"),
  },
}));

vi.mock("@capacitor-community/admob", () => ({
  AdMob: adMobMock,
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
  resetAdMobStateForTesting,
  setAdMobUserContext,
  getDaysSinceRegistration,
  isColdStartOnlyModeActive,
  isAutoAdsSuppressedByColdStartMode,
  isNonVideoNotesRewardedSuppressed,
  hasColdStartSessionAdBeenShown,
  isColdStartAdEligibleForUser,
  canShowAdOnScreen,
  showBannerAd,
  recordQuizCompletionAndMaybeShowAd,
  maybeShowVideoNotesInterstitial,
  showAppOpenAd,
  triggerRewardedAdDetailed,
  triggerPdfDownloadRewardedAd,
  recordAppLaunch,
  registerWebRewardedHandler,
  getAdMobDiagnosticSnapshot,
  getDailyAdCount,
} from "../src/utils/admobService";
import {
  getOrCreateGuestFirstSeenAt,
  createGuestUserProfile,
} from "../src/utils/guestManager";

const ROOT = path.resolve(__dirname, "..");
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

describe("Cold-Start-Only Full-Screen Ad Policy", () => {
  beforeEach(() => {
    localStorage.clear();
    resetAdMobStateForTesting();
    registerWebRewardedHandler(null);
    mockIsNative = true;
    vi.clearAllMocks();
    adMobMock.initialize.mockResolvedValue(undefined);
    adMobMock.loadAppOpen.mockResolvedValue(undefined);
    adMobMock.showAppOpen.mockResolvedValue(undefined);
    adMobMock.prepareInterstitial.mockResolvedValue(undefined);
    adMobMock.showInterstitial.mockResolvedValue(undefined);
    adMobMock.hideBanner.mockResolvedValue(undefined);
    adMobMock.removeBanner.mockResolvedValue(undefined);
  });

  function enableColdStartPolicy(overrides: Partial<NonNullable<typeof DEFAULT_ADMOB_CONFIG.coldStartOnly>> = {}) {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      enabled: true,
      emergencyKillSwitch: false,
      coldStartOnly: {
        enabled: true,
        minDaysSinceRegistration: 4,
        fallbackToInterstitial: true,
        suppressOtherAutoAds: true,
        allowOnlyVideoNotesAds: true,
        ...overrides,
      },
    });
  }

  it("defaults coldStartOnly.enabled to false for backward compatibility", () => {
    const cfg = loadAdMobConfig();
    expect(cfg.coldStartOnly?.enabled).toBe(false);
    expect(cfg.coldStartOnly?.minDaysSinceRegistration).toBe(4);
    expect(cfg.coldStartOnly?.fallbackToInterstitial).toBe(true);
    expect(cfg.coldStartOnly?.suppressOtherAutoAds).toBe(true);
    expect(cfg.coldStartOnly?.allowOnlyVideoNotesAds).toBe(true);
    expect(isColdStartOnlyModeActive(cfg)).toBe(false);
    expect(isAutoAdsSuppressedByColdStartMode(cfg)).toBe(false);
    expect(isNonVideoNotesRewardedSuppressed(cfg)).toBe(false);
  });

  it("mergeAdMobConfig preserves partial coldStartOnly settings from storage", () => {
    localStorage.setItem(
      "disha_admob_config_v2",
      JSON.stringify({
        coldStartOnly: { enabled: true, minDaysSinceRegistration: 7 },
      })
    );
    const loaded = loadAdMobConfig();
    expect(loaded.coldStartOnly).toEqual({
      enabled: true,
      minDaysSinceRegistration: 7,
      fallbackToInterstitial: true,
      suppressOtherAutoAds: true,
      allowOnlyVideoNotesAds: true,
    });
  });

  it("enforces post-registration waiting days (Day 1-4 blocked, Day 5+ eligible)", () => {
    enableColdStartPolicy({ minDaysSinceRegistration: 4 });
    const now = Date.parse("2026-12-30T12:00:00.000Z");

    const day1 = new Date(now - 2 * HOUR_MS).toISOString();
    const day4End = new Date(now - 95 * HOUR_MS).toISOString();
    const day5Start = new Date(now - 96 * HOUR_MS).toISOString();
    const day10 = new Date(now - 10 * DAY_MS).toISOString();

    expect(getDaysSinceRegistration(day1, now)).toBe(0);
    expect(isColdStartAdEligibleForUser(day1, loadAdMobConfig(), now)).toMatchObject({
      eligible: false,
      daysSinceRegistration: 0,
      requiredDays: 4,
      reason: "grace_days",
    });

    expect(isColdStartAdEligibleForUser(day4End, loadAdMobConfig(), now)).toMatchObject({
      eligible: false,
      daysSinceRegistration: 3,
      reason: "grace_days",
    });

    expect(isColdStartAdEligibleForUser(day5Start, loadAdMobConfig(), now)).toMatchObject({
      eligible: true,
      daysSinceRegistration: 4,
      reason: "eligible",
    });

    expect(isColdStartAdEligibleForUser(day10, loadAdMobConfig(), now)).toMatchObject({
      eligible: true,
      daysSinceRegistration: 10,
      reason: "eligible",
    });

    expect(isColdStartAdEligibleForUser(null, loadAdMobConfig(), now)).toMatchObject({
      eligible: false,
      daysSinceRegistration: null,
      reason: "missing_registration_date",
    });

    enableColdStartPolicy({ minDaysSinceRegistration: 0 });
    expect(isColdStartAdEligibleForUser(day1, loadAdMobConfig(), now).eligible).toBe(true);
  });

  it("persists guest first-seen timestamp across repeated createGuestUserProfile calls", () => {
    const first = getOrCreateGuestFirstSeenAt();
    const profile1 = createGuestUserProfile();
    const profile2 = createGuestUserProfile();
    expect(profile1.createdAt).toBe(first);
    expect(profile2.createdAt).toBe(first);
  });

  it("shows App Open ad once on cold start for Day 5+ user (bypassing legacy grace & cooldown), blocks resume and repeat", async () => {
    enableColdStartPolicy({ minDaysSinceRegistration: 4 });
    const fiveDaysAgo = new Date(Date.now() - 5 * DAY_MS).toISOString();
    setAdMobUserContext({ createdAt: fiveDaysAgo });

    // Resume must NEVER show in Cold-Start-Only mode
    expect(await showAppOpenAd(false, { trigger: "resume", userCreatedAt: fiveDaysAgo })).toBe(false);
    expect(adMobMock.loadAppOpen).not.toHaveBeenCalled();

    // First cold start succeeds even though default newUserGraceSessions is 2
    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: fiveDaysAgo })).toBe(true);
    expect(adMobMock.loadAppOpen).toHaveBeenCalledTimes(1);
    expect(adMobMock.showAppOpen).toHaveBeenCalledTimes(1);
    expect(hasColdStartSessionAdBeenShown()).toBe(true);
    expect(getDailyAdCount("appOpen")).toBe(1);

    // Repeat cold start or resume in SAME session is strictly blocked
    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: fiveDaysAgo })).toBe(false);
    expect(await showAppOpenAd(false, { trigger: "resume", userCreatedAt: fiveDaysAgo })).toBe(false);
    expect(adMobMock.loadAppOpen).toHaveBeenCalledTimes(1);

    // Simulate full app kill & fresh cold start
    resetAdMobStateForTesting();
    enableColdStartPolicy({ minDaysSinceRegistration: 4 });
    expect(hasColdStartSessionAdBeenShown()).toBe(false);
    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: fiveDaysAgo })).toBe(true);
    expect(adMobMock.loadAppOpen).toHaveBeenCalledTimes(2);
  });

  it("blocks cold-start ad during first 4 days after registration and for VIP or kill switch", async () => {
    enableColdStartPolicy({ minDaysSinceRegistration: 4 });
    const twoDaysAgo = new Date(Date.now() - 2 * DAY_MS).toISOString();
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS).toISOString();

    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: twoDaysAgo })).toBe(false);
    expect(await showAppOpenAd(true, { trigger: "cold_start", userCreatedAt: tenDaysAgo })).toBe(false);
    expect(adMobMock.loadAppOpen).not.toHaveBeenCalled();

    saveAdMobConfig({
      ...loadAdMobConfig(),
      emergencyKillSwitch: true,
    });
    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: tenDaysAgo })).toBe(false);
    expect(adMobMock.loadAppOpen).not.toHaveBeenCalled();
  });

  it("falls back to Interstitial when App Open fails and fallbackToInterstitial is enabled", async () => {
    enableColdStartPolicy({ minDaysSinceRegistration: 4, fallbackToInterstitial: true });
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS).toISOString();
    adMobMock.loadAppOpen.mockRejectedValueOnce(new Error("NO_FILL"));

    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: tenDaysAgo })).toBe(true);
    expect(adMobMock.loadAppOpen).toHaveBeenCalledTimes(1);
    expect(adMobMock.prepareInterstitial).toHaveBeenCalledTimes(1);
    expect(adMobMock.showInterstitial).toHaveBeenCalledTimes(1);
    expect(hasColdStartSessionAdBeenShown()).toBe(true);
    expect(getDailyAdCount("interstitial")).toBe(1);

    // No second ad in same session
    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: tenDaysAgo })).toBe(false);
  });

  it("does NOT fall back to Interstitial when fallbackToInterstitial is false", async () => {
    enableColdStartPolicy({ minDaysSinceRegistration: 4, fallbackToInterstitial: false });
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS).toISOString();
    adMobMock.loadAppOpen.mockRejectedValueOnce(new Error("NO_FILL"));

    expect(await showAppOpenAd(false, { trigger: "cold_start", userCreatedAt: tenDaysAgo })).toBe(false);
    expect(adMobMock.prepareInterstitial).not.toHaveBeenCalled();
    expect(hasColdStartSessionAdBeenShown()).toBe(false);
  });

  it("aborts presentation if user enters a blocked focus screen while ad is loading", async () => {
    enableColdStartPolicy({ minDaysSinceRegistration: 4, fallbackToInterstitial: true });
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS).toISOString();
    let blocked = false;
    adMobMock.loadAppOpen.mockImplementationOnce(async () => {
      blocked = true;
    });

    const shown = await showAppOpenAd(false, {
      trigger: "cold_start",
      userCreatedAt: tenDaysAgo,
      isBlockedNow: () => blocked,
    });
    expect(shown).toBe(false);
    expect(adMobMock.showAppOpen).not.toHaveBeenCalled();
    expect(adMobMock.prepareInterstitial).not.toHaveBeenCalled();
  });

  it("allows ONLY Cold-Start + YouTube Video Notes ads when allowOnlyVideoNotesAds is true (PDF downloads free)", async () => {
    enableColdStartPolicy({ suppressOtherAutoAds: true, allowOnlyVideoNotesAds: true });
    recordAppLaunch();
    recordAppLaunch();
    recordAppLaunch();
    saveAdMobConfig({
      ...loadAdMobConfig(),
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        ai_video_notes: {
          enabled: true,
          banner: false,
          native: false,
          interstitial: true,
        },
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        interstitialOnGenerate: true,
        rewardedEnabled: true,
      },
    });

    // All non-Video-Notes screens blocked
    expect(canShowAdOnScreen("home", "banner", false)).toBe(false);
    expect(canShowAdOnScreen("chapters", "native", false)).toBe(false);
    expect(canShowAdOnScreen("test_result", "interstitial", false)).toBe(false);
    expect(canShowAdOnScreen("home", "appOpen", false)).toBe(false);

    expect(await showBannerAd("home", false)).toBe(false);
    expect(adMobMock.hideBanner).toHaveBeenCalled();
    expect(await recordQuizCompletionAndMaybeShowAd(false)).toBe(false);

    // YouTube Video Notes interstitial stays allowed when enabled in Video Notes tab
    expect(canShowAdOnScreen("ai_video_notes", "interstitial", false)).toBe(true);
    expect(await maybeShowVideoNotesInterstitial(false)).toBe(true);

    // PDF download proceeds directly with zero ad
    let pdfDownloaded = false;
    const pdfOk = await triggerPdfDownloadRewardedAd(() => {
      pdfDownloaded = true;
    }, false);
    expect(pdfOk).toBe(true);
    expect(pdfDownloaded).toBe(true);
    expect(adMobMock.prepareRewardVideoAd).not.toHaveBeenCalled();

    // Non-Video-Notes rewarded ads are blocked
    mockIsNative = false;
    registerWebRewardedHandler(async () => true);
    const aiSpy = vi.fn();
    const aiReward = await triggerRewardedAdDetailed("ai_doubts", aiSpy, false);
    expect(aiReward.shown).toBe(false);
    expect(aiReward.reason).toBe("disabled");
    expect(aiSpy).not.toHaveBeenCalled();

    // Video Notes rewarded ads stay active
    const vnSpy = vi.fn();
    const vnReward = await triggerRewardedAdDetailed("video_notes_coins", vnSpy, false);
    expect(vnReward.shown).toBe(true);
    expect(vnSpy).toHaveBeenCalledWith(5);

    const snap = getAdMobDiagnosticSnapshot("home", false);
    expect(snap.coldStartOnly.enabled).toBe(true);
    expect(snap.coldStartOnly.allowOnlyVideoNotesAds).toBe(true);
    expect(snap.blockedReason).toContain("only YouTube Video Notes ads allowed");
  });

  it("blocks all auto ads including Video Notes interstitial while keeping all rewarded ads when allowOnlyVideoNotesAds is false", async () => {
    enableColdStartPolicy({ suppressOtherAutoAds: true, allowOnlyVideoNotesAds: false });
    saveAdMobConfig({
      ...loadAdMobConfig(),
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        ai_video_notes: { enabled: true, banner: false, native: false, interstitial: true },
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        interstitialOnGenerate: true,
        rewardedEnabled: true,
      },
    });

    expect(canShowAdOnScreen("ai_video_notes", "interstitial", false)).toBe(false);
    expect(await maybeShowVideoNotesInterstitial(false)).toBe(false);

    mockIsNative = false;
    registerWebRewardedHandler(async () => true);
    const aiSpy = vi.fn();
    const aiReward = await triggerRewardedAdDetailed("ai_doubts", aiSpy, false);
    expect(aiReward.shown).toBe(true);
    expect(aiSpy).toHaveBeenCalledWith(5);
  });

  it("wires Cold-Start-Only controls in AdminAdMobControlSection", () => {
    const adminSrc = fs.readFileSync(
      path.join(ROOT, "src/components/admin/AdminAdMobControlSection.tsx"),
      "utf8"
    );
    expect(adminSrc).toContain("Cold-Start Full-Screen Ad Policy");
    expect(adminSrc).toContain("minDaysSinceRegistration");
    expect(adminSrc).toContain("fallbackToInterstitial");
    expect(adminSrc).toContain("suppressOtherAutoAds");
    expect(adminSrc).toContain("allowOnlyVideoNotesAds");
    expect(adminSrc).toContain("Only YouTube Video Notes Ads Allowed");
    expect(adminSrc).toContain("Days After Registration");
  });
});
