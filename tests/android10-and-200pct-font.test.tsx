import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

describe('Android 10 WebView, 200% Font Scaling & AdMob App-Open Guards', () => {
  it('targets chrome74 in vite.config.ts so Android 10 (API 29) WebView never fails on ES2020 ?. or ?? syntax', () => {
    const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain("target: 'chrome74'");
    expect(viteCfg).toContain("cssTarget: 'chrome74'");
  });

  it('constrains BottomNav, HomeTab stat tiles, and AnalyticsTab 7-day labels with min-w-0 and truncate for 200% font scaling', () => {
    const bottomNav = fs.readFileSync(path.join(ROOT, 'src/components/BottomNav.tsx'), 'utf8');
    const homeTab = fs.readFileSync(path.join(ROOT, 'src/components/HomeTab.tsx'), 'utf8');
    const analyticsTab = fs.readFileSync(path.join(ROOT, 'src/components/AnalyticsTab.tsx'), 'utf8');

    expect(bottomNav).toContain('gap-1 px-1.5');
    expect(bottomNav).toContain('flex-1 min-w-0');
    expect(bottomNav).toContain('truncate w-full text-center');

    expect(homeTab).toContain('min-w-0 text-center px-1.5');
    expect(homeTab).toContain('leading-tight truncate');

    expect(analyticsTab).toContain('grid-cols-7 gap-1 sm:gap-2');
    expect(analyticsTab).toContain('min-w-0 flex flex-col items-center');
    expect(analyticsTab).toContain('max-w-full truncate text-center');
  });

  it('prevents window.focus dialog returns from triggering App Open Ads and throttles cold-start via single-attempt ref', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('wasBackgroundedRef');
    expect(appSrc).toContain('isResumeFromBackground');
    expect(appSrc).toContain('coldStartAppOpenAttemptedRef');
  });
});

describe('AdMob Single-Flight App Open Guard & Banner Nav Clearance', () => {
  const mockLoadAppOpen = vi.fn();
  const mockShowAppOpen = vi.fn();
  const mockShowBanner = vi.fn().mockResolvedValue(undefined);
  const mockInitialize = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.resetModules();
    mockLoadAppOpen.mockReset();
    mockShowAppOpen.mockReset();
    mockShowBanner.mockClear();
    mockInitialize.mockClear();

    vi.doMock('@capacitor/core', () => ({
      Capacitor: { isNativePlatform: () => true },
    }));

    vi.doMock('@capacitor-community/admob', () => ({
      AdMob: {
        initialize: mockInitialize,
        showBanner: mockShowBanner,
        hideBanner: vi.fn().mockResolvedValue(undefined),
        removeBanner: vi.fn().mockResolvedValue(undefined),
        loadAppOpen: mockLoadAppOpen,
        showAppOpen: mockShowAppOpen,
      },
      BannerAdPosition: { BOTTOM_CENTER: 'BOTTOM_CENTER', TOP_CENTER: 'TOP_CENTER' },
      BannerAdSize: { ADAPTIVE_BANNER: 'ADAPTIVE_BANNER' },
      MaxAdContentRating: { General: 'General', ParentalGuidance: 'ParentalGuidance', Teen: 'Teen', MatureAudience: 'MatureAudience' },
      RewardAdPluginEvents: { Rewarded: 'onRewardedVideoAdReward', Dismissed: 'onRewardedVideoAdDismissed', FailedToLoad: 'onRewardedVideoAdFailedToLoad' },
    }));

    vi.doMock('../src/lib/supabase', () => ({
      supabase: {},
      isSupabaseConfigured: () => false,
    }));
  });

  it('deduplicates concurrent showAppOpenAd calls and clears elevated BottomNav with margin 76', async () => {
    let resolveLoad!: () => void;
    mockLoadAppOpen.mockImplementation(
      () => new Promise<void>((res) => { resolveLoad = res; })
    );
    mockShowAppOpen.mockResolvedValue(undefined);

    const { showAppOpenAd, showBannerAd } = await import('../src/utils/admobService');

    const first = showAppOpenAd(false);
    // Allow async pre-checks to enter loadAppOpen
    await new Promise((r) => setTimeout(r, 15));
    const second = showAppOpenAd(false);

    expect(await second).toBe(false);
    resolveLoad();
    expect(await first).toBe(true);
    expect(mockLoadAppOpen).toHaveBeenCalledTimes(1);
    expect(mockShowAppOpen).toHaveBeenCalledTimes(1);

    await showBannerAd('home', false);
    expect(mockShowBanner).toHaveBeenCalledWith(expect.objectContaining({ margin: 76 }));
  });
});
