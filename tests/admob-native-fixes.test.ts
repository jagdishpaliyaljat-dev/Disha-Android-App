// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listeners, mockAdMob } = vi.hoisted(() => {
  const listeners: Record<string, Array<(payload?: any) => void>> = {};
  const mockAdMob = {
    initialize: vi.fn().mockResolvedValue(undefined),
    showBanner: vi.fn().mockResolvedValue(undefined),
    hideBanner: vi.fn().mockResolvedValue(undefined),
    removeBanner: vi.fn().mockResolvedValue(undefined),
    prepareInterstitial: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showInterstitial: vi.fn().mockResolvedValue(undefined),
    prepareRewardVideoAd: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showRewardVideoAd: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn(async (eventName: string, handler: (payload?: any) => void) => {
      listeners[eventName] = listeners[eventName] || [];
      listeners[eventName].push(handler);
      return {
        remove: vi.fn(async () => {
          listeners[eventName] = (listeners[eventName] || []).filter((h) => h !== handler);
        }),
      };
    }),
  };
  return { listeners, mockAdMob };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
  },
}));

vi.mock('@capacitor-community/admob', () => ({
  AdMob: mockAdMob,
  BannerAdPosition: {
    BOTTOM_CENTER: 'BOTTOM_CENTER',
    TOP_CENTER: 'TOP_CENTER',
  },
  BannerAdSize: {
    ADAPTIVE_BANNER: 'ADAPTIVE_BANNER',
  },
  RewardAdPluginEvents: {
    Rewarded: 'onRewarded',
    Dismissed: 'onDismissed',
    FailedToLoad: 'onFailedToLoad',
    FailedToShow: 'onFailedToShow',
  },
  MaxAdContentRating: {
    General: 'General',
    ParentalGuidance: 'ParentalGuidance',
    Teen: 'Teen',
    MatureAudience: 'MatureAudience',
  },
}));

vi.mock('../src/lib/supabase', () => ({
  isSupabaseConfigured: () => false,
  supabase: {
    rpc: vi.fn().mockResolvedValue({ data: { success: true }, error: null }),
  },
}));

import {
  clearAdMobErrorLog,
  computeBottomBannerMarginPx,
  DEFAULT_ADMOB_CONFIG,
  getLastAdMobError,
  resetAdMobStateForTesting,
  saveAdMobConfig,
  showBannerAd,
  triggerInterstitialAd,
  triggerRewardedAdDetailed,
} from '../src/utils/admobService';

describe('AdMob native fixes regression suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of Object.keys(listeners)) {
      delete listeners[key];
    }
    localStorage.clear();
    document.body.innerHTML = '';
    resetAdMobStateForTesting();
    clearAdMobErrorLog();
  });

  it('subtracts BottomNav safe-area paddingBottom in computeBottomBannerMarginPx to avoid double inset', () => {
    const nav = document.createElement('nav');
    nav.id = 'bottom-navigation-bar';
    nav.style.paddingBottom = '24px';
    nav.getBoundingClientRect = () =>
      ({
        height: 92,
        width: 360,
        top: 0,
        left: 0,
        right: 360,
        bottom: 92,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(nav);

    // 92 - 24 = 68px content height, + 8px gap = 76dp (BannerExecutor adds the 24dp inset once)
    expect(computeBottomBannerMarginPx()).toBe(76);

    // Larger nav bar (e.g. font scaling) still subtracts paddingBottom properly
    nav.getBoundingClientRect = () =>
      ({
        height: 120,
        width: 360,
        top: 0,
        left: 0,
        right: 360,
        bottom: 120,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect;
    // 120 - 24 = 96px + 8 = 104dp
    expect(computeBottomBannerMarginPx()).toBe(104);
  });

  it('passes npa flag to showBanner, prepareInterstitial, and prepareRewardVideoAd', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        cooldownBetweenAdsSeconds: 0,
        minInterstitialIntervalSeconds: 0,
        newUserGraceSessions: 0,
      },
      privacyCompliance: {
        ...DEFAULT_ADMOB_CONFIG.privacyCompliance,
        nonPersonalizedAdsOnly: true,
      },
    });

    await showBannerAd('home', false);
    expect(mockAdMob.showBanner).toHaveBeenCalledWith(expect.objectContaining({ npa: true }));

    await triggerInterstitialAd('test_result', false, 'quiz_completed');
    expect(mockAdMob.prepareInterstitial).toHaveBeenCalledWith(expect.objectContaining({ npa: true }));

    await triggerRewardedAdDetailed('ai_doubts', () => {}, false);
    expect(mockAdMob.prepareRewardVideoAd).toHaveBeenCalledWith(expect.objectContaining({ npa: true }));
  });

  it('prefers admin-configured rewardAmount over AdMob Console default reward.amount', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      rewardedConfig: {
        ...DEFAULT_ADMOB_CONFIG.rewardedConfig,
        rewards: {
          ...DEFAULT_ADMOB_CONFIG.rewardedConfig.rewards,
          ai_doubts: { labelHi: '5 AI Doubts', amount: 5, dailyLimit: 4 },
        },
      },
    });

    mockAdMob.showRewardVideoAd.mockImplementationOnce(async () => {
      // Simulate AdMob Console returning default reward item amount = 1
      for (const fn of listeners.onRewarded || []) {
        fn({ type: 'reward', amount: 1 });
      }
    });

    const onReward = vi.fn();
    const outcome = await triggerRewardedAdDetailed('ai_doubts', onReward, false);
    expect(outcome.shown).toBe(true);
    expect(onReward).toHaveBeenCalledWith(5);
  });

  it('treats native REWARDED_AD_CANCELLED as cancelled without recording an AdMob error', async () => {
    mockAdMob.showRewardVideoAd.mockRejectedValueOnce({
      code: 'REWARDED_AD_CANCELLED',
      message: 'Rewarded ad dismissed before earning a reward.',
    });

    const onReward = vi.fn();
    const outcome = await triggerRewardedAdDetailed('ai_doubts', onReward, false);
    expect(outcome.shown).toBe(false);
    expect(outcome.reason).toBe('cancelled');
    expect(outcome.message).toContain('poora video ad');
    expect(onReward).not.toHaveBeenCalled();
    expect(getLastAdMobError()).toBeNull();
  });

  it('logs the Video Notes override adUnitId when interstitial or rewarded ad fails', async () => {
    const vnInterstitial = 'ca-app-pub-8710848389757066/1111111111';
    const vnRewarded = 'ca-app-pub-8710848389757066/2222222222';
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      testMode: false,
      frequencyControl: {
        ...DEFAULT_ADMOB_CONFIG.frequencyControl,
        cooldownBetweenAdsSeconds: 0,
        minInterstitialIntervalSeconds: 0,
        newUserGraceSessions: 0,
      },
      screenPlacements: {
        ...DEFAULT_ADMOB_CONFIG.screenPlacements,
        ai_video_notes: { enabled: true, banner: false, native: false, interstitial: true },
      },
      videoNotesCoins: {
        ...DEFAULT_ADMOB_CONFIG.videoNotesCoins!,
        interstitialOnGenerate: true,
        interstitialAdUnitId: vnInterstitial,
        rewardedAdUnitId: vnRewarded,
      },
    });

    mockAdMob.prepareInterstitial.mockRejectedValueOnce(new Error('NO_FILL'));
    await triggerInterstitialAd('ai_video_notes', false, 'video_notes_generated');
    expect(getLastAdMobError()?.adUnitId).toBe(vnInterstitial);

    mockAdMob.prepareRewardVideoAd.mockRejectedValueOnce(new Error('NO_FILL'));
    await triggerRewardedAdDetailed('video_notes_coins', () => {}, false);
    expect(getLastAdMobError()?.adUnitId).toBe(vnRewarded);
  });

  it('returns specific messages for unapproved account, format mismatch, network error, and no-fill', async () => {
    mockAdMob.prepareRewardVideoAd.mockRejectedValueOnce({
      code: '3',
      message: 'Account not approved yet. <https://support.google.com/admob/answer/9905175#1>',
    });
    const unapproved = await triggerRewardedAdDetailed('video_notes_coins', () => {}, false);
    expect(unapproved.shown).toBe(false);
    expect(unapproved.reason).toBe('load_failed');
    expect(unapproved.message).toContain('approved nahi hai');

    mockAdMob.prepareRewardVideoAd.mockRejectedValueOnce({
      code: '3',
      message: "Ad unit doesn't match format.",
    });
    const mismatch = await triggerRewardedAdDetailed('video_notes_coins', () => {}, false);
    expect(mismatch.shown).toBe(false);
    expect(mismatch.reason).toBe('load_failed');
    expect(mismatch.message).toContain('format galat');

    mockAdMob.prepareRewardVideoAd.mockRejectedValueOnce({
      code: '2',
      message: 'A network error occurred.',
    });
    const network = await triggerRewardedAdDetailed('video_notes_coins', () => {}, false);
    expect(network.shown).toBe(false);
    expect(network.reason).toBe('load_failed');
    expect(network.message).toContain('Network error');

    mockAdMob.prepareRewardVideoAd.mockRejectedValueOnce({
      code: '3',
      message: 'No fill.',
    });
    const noFill = await triggerRewardedAdDetailed('video_notes_coins', () => {}, false);
    expect(noFill.shown).toBe(false);
    expect(noFill.reason).toBe('load_failed');
    expect(noFill.message).toContain('fill available nahi');
  });
});
