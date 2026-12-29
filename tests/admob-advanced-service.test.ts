// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
  },
}));

vi.mock('@capacitor-community/admob', () => ({
  AdMob: {
    initialize: vi.fn().mockResolvedValue(undefined),
    showBanner: vi.fn().mockResolvedValue(undefined),
    hideBanner: vi.fn().mockResolvedValue(undefined),
    prepareInterstitial: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showInterstitial: vi.fn().mockResolvedValue(undefined),
    prepareRewardVideoAd: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showRewardVideoAd: vi.fn().mockResolvedValue(undefined),
    loadAppOpen: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showAppOpen: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
  },
  BannerAdPosition: {
    BOTTOM_CENTER: 'BOTTOM_CENTER',
    TOP_CENTER: 'TOP_CENTER',
  },
  BannerAdSize: {
    ADAPTIVE_BANNER: 'ADAPTIVE_BANNER',
  },
  RewardAdPluginEvents: {
    Rewarded: 'onRewarded',
  },
}));

vi.mock('../src/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: null, error: null }),
        }),
      }),
      upsert: async () => ({ error: null }),
    }),
  },
}));

import {
  DEFAULT_ADMOB_CONFIG,
  GOOGLE_TEST_AD_UNITS,
  checkCanShowAppOpen,
  loadAdMobConfig,
  saveAdMobConfig,
  triggerPdfDownloadRewardedAd,
  showAppOpenAd,
  AdMobConfig,
} from '../src/utils/admobService';

describe('Advanced AdMob Placements Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('includes default configurations for App Open, PDF Rewarded and Native In-Feed', () => {
    const config = loadAdMobConfig();
    expect(config.appOpen).toBeDefined();
    expect(config.appOpen.enabled).toBe(true);
    expect(config.appOpen.adUnitId).toBe(GOOGLE_TEST_AD_UNITS.appOpen);
    expect(config.appOpen.cooldownHours).toBe(6);

    expect(config.pdfRewarded).toBeDefined();
    expect(config.pdfRewarded.enabled).toBe(true);

    expect(config.nativeInFeed).toBeDefined();
    expect(config.nativeInFeed.enabled).toBe(true);
    expect(config.nativeInFeed.feedInterval).toBe(8);
  });

  it('regulates App Open ad display based on cooldown hours', () => {
    const config: AdMobConfig = {
      ...DEFAULT_ADMOB_CONFIG,
      appOpen: {
        ...DEFAULT_ADMOB_CONFIG.appOpen,
        enabled: true,
        cooldownHours: 2, // 2 hours
      },
    };

    const now = Date.now();
    const oneHourAgo = now - 1 * 60 * 60 * 1000;
    const threeHoursAgo = now - 3 * 60 * 60 * 1000;

    // First time ever (lastAppOpenTime = 0) -> true
    expect(checkCanShowAppOpen(0, config)).toBe(true);

    // Within 2h cooldown -> false
    expect(checkCanShowAppOpen(oneHourAgo, config)).toBe(false);

    // After 2h cooldown expired -> true
    expect(checkCanShowAppOpen(threeHoursAgo, config)).toBe(true);

    // If disabled -> false
    expect(
      checkCanShowAppOpen(threeHoursAgo, {
        ...config,
        appOpen: { ...config.appOpen, enabled: false },
      })
    ).toBe(false);
  });

  it('PDF download triggers callback upon rewarded video completion (mock/web)', async () => {
    let pdfUnlocked = false;
    const res = await triggerPdfDownloadRewardedAd(() => {
      pdfUnlocked = true;
    }, false);

    expect(res).toBe(true);
    expect(pdfUnlocked).toBe(true);
  });

  it('VIP users automatically bypass PDF rewarded ads', async () => {
    let pdfUnlocked = false;
    const res = await triggerPdfDownloadRewardedAd(() => {
      pdfUnlocked = true;
    }, true); // isProUser = true

    expect(res).toBe(true);
    expect(pdfUnlocked).toBe(true);
  });
});
