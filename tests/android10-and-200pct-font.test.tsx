import fs from 'fs';
import path from 'path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { transformCssForChrome74 } from '../scripts/chrome74CssCompat';

const ROOT = path.resolve(__dirname, '..');

describe('Android 10 WebView, 200% Font Scaling & AdMob App-Open Guards', () => {
  it('targets chrome74 in vite.config.ts so Android 10 (API 29) WebView never fails on ES2020 ?. or ?? syntax', () => {
    const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain("target: 'chrome74'");
    expect(viteCfg).toContain("cssTarget: 'chrome74'");
    expect(viteCfg).toContain('transformCssForChrome74');
  });

  it('downlevels Tailwind v4 @layer, :where/:is, logical props, oklab gradients, and transforms for Chrome 74', () => {
    const sample =
      '@layer properties{@supports (((-webkit-hyphens:none)) and (not (margin-trim:block))){*,:before,:after,::backdrop{--tw-shadow:0 0 #0000}}}' +
      '@layer theme{:root{--spacing:.25rem}}' +
      '@layer components;@layer utilities{' +
      '.dark\\:bg-black:where(.dark,.dark *){background-color:#000}' +
      ':where(.space-y-4>:not(:last-child)){margin-block-end:calc(var(--spacing) * 4)}' +
      ':is(:where(.group):hover .dark\\:group-hover\\:text-white:where(.dark,.dark *)){color:#fff}' +
      ':is(:where(.group):is([open],:popover-open,:open) .group-open\\:rotate-180){rotate:180deg}' +
      '.px-4{padding-inline:calc(var(--spacing) * 4)}' +
      '.-inset-0\\.5{inset:calc(var(--spacing) * -.5)}' +
      '.bg-gradient-to-r{--tw-gradient-position:to right in oklab;background-image:linear-gradient(var(--tw-gradient-stops))}' +
      '.-translate-x-1\\/2{--tw-translate-x:-50%;translate:var(--tw-translate-x) var(--tw-translate-y)}' +
      '}';

    const out = transformCssForChrome74(sample);
    expect(out).not.toContain('@layer');
    expect(out).not.toContain('-webkit-hyphens:none');
    expect(out).not.toContain(':where(');
    expect(out).not.toContain(':is(');
    expect(out).not.toContain(':popover-open');
    expect(out).toContain('*,:before,:after{--tw-shadow:0 0 #0000}');
    expect(out).toContain('::backdrop{--tw-shadow:0 0 #0000}');
    expect(out).toContain('.dark .dark\\:bg-black');
    expect(out).toContain('.space-y-4>:not(:last-child){margin-bottom:calc(var(--spacing) * 4);margin-block-end:calc(var(--spacing) * 4)}');
    expect(out).toContain('.dark .group:hover .dark\\:group-hover\\:text-white');
    expect(out).toContain('.group[open] .group-open\\:rotate-180');
    expect(out).toContain('padding-left:calc(var(--spacing) * 4);padding-right:calc(var(--spacing) * 4);padding-inline:calc(var(--spacing) * 4)');
    expect(out).toContain('top:calc(var(--spacing) * -.5);right:calc(var(--spacing) * -.5);bottom:calc(var(--spacing) * -.5);left:calc(var(--spacing) * -.5)');
    expect(out).toContain('--tw-gradient-position:to right;');
    expect(out).toContain('@supports (background-image:linear-gradient(in lab, red, red)){.bg-gradient-to-r{--tw-gradient-position:to right in oklab}}');
    expect(out).toContain('@supports not (translate:0){');
    expect(out).toContain('transform:rotate(180deg)');
    expect(out).toContain('transform:translate3d(var(--tw-translate-x,0),var(--tw-translate-y,0),0)');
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
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/hooks/app/useAppLifecycleSync.ts'), 'utf8');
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
    const prevLocalStorage = (globalThis as any).localStorage;
    const memStore = new Map<string, string>([['disha_app_launch_count', '5']]);
    (globalThis as any).localStorage = {
      getItem: (k: string) => (memStore.has(k) ? memStore.get(k)! : null),
      setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
      removeItem: (k: string) => { memStore.delete(k); },
      clear: () => { memStore.clear(); },
    };
    try {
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
    } finally {
      if (prevLocalStorage === undefined) {
        delete (globalThis as any).localStorage;
      } else {
        (globalThis as any).localStorage = prevLocalStorage;
      }
    }
  });

  it('prevents 200% font header/banner clipping, keeps Disha AI UI English-only, and defers startup native bridges', () => {
    const appLogoSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/AppLogo.tsx'), 'utf-8');
    const homeTabSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/HomeTab.tsx'), 'utf-8');
    const bannerSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/BannerSlides.tsx'), 'utf-8');
    const aiModalSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/DishaAITutorModal.tsx'), 'utf-8');
    const appSrc = [
      fs.readFileSync(path.resolve(__dirname, '../src/hooks/app/useAppNotifications.ts'), 'utf-8'),
      fs.readFileSync(path.resolve(__dirname, '../src/hooks/app/useAppLifecycleSync.ts'), 'utf-8'),
    ].join('\n');

    // Home header + horizontal logo allow shrinking inside flex-1 min-w-0 so Sign In & actions never overlap brand
    expect(appLogoSrc).toContain('min-w-0 max-w-full shrink whitespace-nowrap');
    expect(homeTabSrc).toContain('flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-hidden');

    // BannerSlides keeps compact responsive height with safe overflow handling
    expect(bannerSrc).toContain('h-[148px] sm:h-[152px]');
    expect(bannerSrc).toContain('banner.imageUrl && !failedImageIds[banner.id]');

    // Disha AI Tutor header constrains title/subtitle and renders English-only dashboard/action labels
    expect(aiModalSrc).toContain('flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1');
    expect(aiModalSrc).toContain('Smart Suggestions Based on Your Data');
    expect(aiModalSrc).toContain('AI Weakness Diagnosis');
    expect(aiModalSrc).not.toContain('आपके डेटा के अनुसार स्मार्ट सुझाव');
    expect(aiModalSrc).not.toContain('कुल अभ्यास');

    // App.tsx defers heavy Push + AdMob/cloud startup init past first paint to avoid TalkBack/WebView cold-boot ANR
    expect(appSrc).toContain('const pushInitTimer = setTimeout(');
    expect(appSrc).toContain('const startupSyncTimer = setTimeout(');
  });
});
