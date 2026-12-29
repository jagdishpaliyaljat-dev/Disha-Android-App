// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

const { mockInitialize, mockHideBanner, mockRemoveBanner, mockShowBanner, mockShowAppOpen, mockShowInterstitial, mockShowRewardVideoAd, mockSupabaseMaybeSingle } = vi.hoisted(() => ({
  mockInitialize: vi.fn().mockResolvedValue(undefined),
  mockHideBanner: vi.fn().mockResolvedValue(undefined),
  mockRemoveBanner: vi.fn().mockResolvedValue(undefined),
  mockShowBanner: vi.fn().mockResolvedValue(undefined),
  mockShowAppOpen: vi.fn().mockResolvedValue(undefined),
  mockShowInterstitial: vi.fn().mockResolvedValue(undefined),
  mockShowRewardVideoAd: vi.fn().mockResolvedValue(undefined),
  mockSupabaseMaybeSingle: vi.fn(),
}));

let mockNative = false;

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockNative,
    getPlatform: () => (mockNative ? 'android' : 'web'),
  },
}));

vi.mock('@capacitor-community/admob', () => ({
  AdMob: {
    initialize: mockInitialize,
    showBanner: mockShowBanner,
    hideBanner: mockHideBanner,
    removeBanner: mockRemoveBanner,
    prepareInterstitial: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showInterstitial: mockShowInterstitial,
    prepareRewardVideoAd: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showRewardVideoAd: mockShowRewardVideoAd,
    loadAppOpen: vi.fn().mockResolvedValue({ adUnitId: 'test' }),
    showAppOpen: mockShowAppOpen,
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
    Dismissed: 'onRewardedVideoAdDismissed',
    FailedToLoad: 'onRewardedVideoAdFailedToLoad',
  },
  MaxAdContentRating: {
    General: 'G',
    ParentalGuidance: 'PG',
    Teen: 'T',
    MatureAudience: 'MA',
  },
}));

vi.mock('../src/utils/r2PublicConfig', () => ({
  getR2PublicSetting: vi.fn().mockResolvedValue(null),
  getR2PublicConfig: vi.fn().mockResolvedValue(null),
  clearR2PublicConfigCache: vi.fn(),
}));

vi.mock('../src/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: mockSupabaseMaybeSingle,
        }),
      }),
    }),
  },
}));

import {
  DEFAULT_ADMOB_CONFIG,
  loadAdMobConfig,
  saveAdMobConfig,
  fetchAdMobConfigFromCloud,
  isAdMobCloudConfigSynced,
  canShowAdOnScreen,
  checkCanShowAppOpen,
  checkCanShowInterstitial,
  initializeAdMob,
  showBannerAd,
  showAppOpenAd,
  recordQuizCompletionAndMaybeShowAd,
  triggerInterstitialAd,
  triggerRewardedAd,
  triggerPdfDownloadRewardedAd,
  resetAdMobStateForTesting,
} from '../src/utils/admobService';

describe('AdMob Admin Pause & Cloud Sync Regression Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAdMobStateForTesting();
    mockNative = false;
    vi.clearAllMocks();
  });

  it('syncs paused cloud config from app_settings and blocks every ad format', async () => {
    mockNative = true;
    mockSupabaseMaybeSingle.mockResolvedValueOnce({
      data: {
        value: {
          ...DEFAULT_ADMOB_CONFIG,
          enabled: false,
          emergencyKillSwitch: true,
        },
      },
      error: null,
    });

    const synced = await fetchAdMobConfigFromCloud({ bypassTestShortCircuit: true });
    expect(isAdMobCloudConfigSynced()).toBe(true);
    expect(synced.enabled).toBe(false);
    expect(synced.emergencyKillSwitch).toBe(true);
    expect(mockHideBanner).toHaveBeenCalled();
    expect(mockRemoveBanner).toHaveBeenCalled();

    expect(canShowAdOnScreen('home', 'banner', false)).toBe(false);
    expect(canShowAdOnScreen('chapters', 'native', false)).toBe(false);
    expect(canShowAdOnScreen('test_result', 'interstitial', false)).toBe(false);

    expect(await showBannerAd('home', false)).toBe(false);
    expect(await showAppOpenAd(false)).toBe(false);
    expect(await recordQuizCompletionAndMaybeShowAd(false)).toBe(false);
    expect(await recordQuizCompletionAndMaybeShowAd(false)).toBe(false);
    expect(await triggerInterstitialAd('test_result', false)).toBe(false);
    expect(await triggerRewardedAd('ai_doubts', vi.fn(), false)).toBe(false);

    expect(mockShowBanner).not.toHaveBeenCalled();
    expect(mockShowAppOpen).not.toHaveBeenCalled();
    expect(mockShowInterstitial).not.toHaveBeenCalled();
    expect(mockShowRewardVideoAd).not.toHaveBeenCalled();
  });

  it('hides an active home banner even when showBannerAd is re-called on the same screen after pause', async () => {
    mockNative = true;

    // First banner shows while ads are active
    const shown = await showBannerAd('home', false);
    expect(shown).toBe(true);
    expect(mockShowBanner).toHaveBeenCalledTimes(1);

    // Admin pauses ads via local/realtime config update
    saveAdMobConfig({
      ...loadAdMobConfig(),
      enabled: false,
      emergencyKillSwitch: true,
    });

    // Re-evaluating showBannerAd('home') must hide/remove the same-screen banner
    mockHideBanner.mockClear();
    mockRemoveBanner.mockClear();
    const retry = await showBannerAd('home', false);
    expect(retry).toBe(false);
    expect(mockHideBanner).toHaveBeenCalled();
    expect(mockRemoveBanner).toHaveBeenCalled();
  });

  it('respects formats.*.enabled = false even if legacy format aliases remain true', () => {
    const cfg = {
      ...DEFAULT_ADMOB_CONFIG,
      enabled: true,
      emergencyKillSwitch: false,
      formats: {
        ...DEFAULT_ADMOB_CONFIG.formats,
        appOpen: { ...DEFAULT_ADMOB_CONFIG.formats.appOpen, enabled: false },
        interstitial: { enabled: false },
      },
      appOpen: { ...DEFAULT_ADMOB_CONFIG.appOpen, enabled: true },
      interstitial: { ...DEFAULT_ADMOB_CONFIG.interstitial, enabled: true },
    };

    expect(checkCanShowAppOpen(0, cfg)).toBe(false);
    expect(checkCanShowInterstitial(2, 0, cfg)).toBe(false);
  });

  it('still allows PDF download with zero ads when AdMob is paused', async () => {
    saveAdMobConfig({
      ...loadAdMobConfig(),
      enabled: false,
      emergencyKillSwitch: true,
    });

    let completed = false;
    const ok = await triggerPdfDownloadRewardedAd(() => {
      completed = true;
    }, false);

    expect(ok).toBe(true);
    expect(completed).toBe(true);
    expect(mockShowRewardVideoAd).not.toHaveBeenCalled();
  });

  it('verifies App.tsx syncs AdMob for guests, zero-realtime R2/startup, heartbeat, foreground, and waits for isAdMobConfigReady on cold start', () => {
    const appSource = fs.readFileSync(path.resolve(__dirname, '../src/hooks/app/useAppLifecycleSync.ts'), 'utf-8');

    // 1. Global sync runs in dedicated effect (not blocked by guest return)
    const guestGuardBlock = appSource.slice(
      appSource.indexOf('if (!isAuthenticated || !userProfile?.id || userProfile.id === "guest")'),
      appSource.indexOf('Global Cloud Config Sync (AdMob')
    );
    expect(guestGuardBlock).not.toContain('fetchAdMobConfigFromCloud');

    // 2. Zero-Realtime design (PR #108): AdMob syncs on startup before SDK init and via 2m heartbeat (no app_settings WebSocket)
    const startupAndHeartbeatBlock = appSource.slice(
      appSource.indexOf('Google AdMob cloud config sync FIRST'),
      appSource.indexOf('Re-sync on app foreground / focus resume')
    );
    expect(startupAndHeartbeatBlock).toContain('await fetchAdMobConfigFromCloud()');
    expect(startupAndHeartbeatBlock).toContain('Zero-Realtime design');
    expect(startupAndHeartbeatBlock).toContain('setInterval');
    expect(startupAndHeartbeatBlock).toContain('10 * 60_000');
    expect(appSource).not.toContain('{ event: "*", schema: "public", table: "app_settings" }');

    // 3. Cold start App Open Ad gates on isAdMobConfigReady
    const coldStartBlock = appSource.slice(
      appSource.indexOf('Google AdMob App Open Ad on Cold Start'),
      appSource.indexOf('Real-Time Online Presence Tracking')
    );
    expect(coldStartBlock).toContain('!isAdMobConfigReady');
    expect(coldStartBlock).toContain('fetchAdMobConfigFromCloud');

    // 4. Foreground resume refreshes cloud config before showAppOpenAd
    const foregroundBlock = appSource.slice(
      appSource.indexOf('const handleForeground'),
      appSource.indexOf('Google AdMob App Open Ad on Cold Start')
    );
    expect(foregroundBlock).toContain('await fetchAdMobConfigFromCloud');
    expect(foregroundBlock.indexOf('await fetchAdMobConfigFromCloud')).toBeLessThan(
      foregroundBlock.indexOf('await showAppOpenAd')
    );
  });

  it('deduplicates concurrent native initializeAdMob calls and short-circuits once initialized', async () => {
    mockNative = true;
    let resolveInit!: () => void;
    mockInitialize.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveInit = resolve;
        })
    );

    const first = initializeAdMob(false);
    const second = initializeAdMob(false);
    await Promise.resolve();
    resolveInit();

    const [ok1, ok2] = await Promise.all([first, second]);
    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(mockInitialize).toHaveBeenCalledTimes(1);

    const third = await initializeAdMob(false);
    expect(third).toBe(true);
    expect(mockInitialize).toHaveBeenCalledTimes(1);

    // Changing privacy/content-rating options must reapply native AdMob.initialize
    saveAdMobConfig({
      ...loadAdMobConfig(),
      privacyCompliance: {
        ...loadAdMobConfig().privacyCompliance,
        tagForChildDirectedTreatment: true,
      },
    });
    const fourth = await initializeAdMob(false);
    expect(fourth).toBe(true);
    expect(mockInitialize).toHaveBeenCalledTimes(2);
    expect(mockInitialize).toHaveBeenLastCalledWith(
      expect.objectContaining({ tagForChildDirectedTreatment: true })
    );
  });

  it('queues an overlapping reversion to prior options behind an in-flight init with different options', async () => {
    mockNative = true;
    const resolvers: Array<() => void> = [];
    mockInitialize.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvers.push(resolve);
        })
    );

    try {
      // 1. Complete initial init with testMode=true
      saveAdMobConfig({ ...loadAdMobConfig(), testMode: true });
      const first = initializeAdMob(false);
      await vi.waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(1));
      resolvers[0]();
      expect(await first).toBe(true);

      // 2. Start in-flight init with testMode=false
      saveAdMobConfig({ ...loadAdMobConfig(), testMode: false });
      const second = initializeAdMob(false);
      await vi.waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(2));

      // 3. While testMode=false is still pending, revert back to testMode=true
      saveAdMobConfig({ ...loadAdMobConfig(), testMode: true });
      const third = initializeAdMob(false);

      // Finish second (false), then third (true) must invoke AdMob.initialize
      resolvers[1]();
      expect(await second).toBe(true);
      await vi.waitFor(() => expect(mockInitialize).toHaveBeenCalledTimes(3));
      resolvers[2]();
      expect(await third).toBe(true);

      expect(mockInitialize.mock.calls.map((c) => c[0].initializeForTesting)).toEqual([
        true,
        false,
        true,
      ]);
    } finally {
      mockInitialize.mockResolvedValue(undefined);
    }
  });
});
