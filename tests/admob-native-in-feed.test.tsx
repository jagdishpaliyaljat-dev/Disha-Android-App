// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const hoisted = vi.hoisted(() => {
  let nativePlatform = true;
  const listeners: Record<string, Array<(event?: any) => void>> = {};
  const mockFeed = {
    feedId: 'disha-native-chapters-standard',
    attach: vi.fn(),
    detach: vi.fn(),
    pause: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn(),
    destroy: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn(async (eventName: string, cb: (event?: any) => void) => {
      listeners[eventName] = listeners[eventName] || [];
      listeners[eventName].push(cb);
      return {
        remove: vi.fn(async () => {
          listeners[eventName] = (listeners[eventName] || []).filter((h) => h !== cb);
        }),
      };
    }),
  };
  const createFeed = vi.fn(async (opts: any) => {
    mockFeed.feedId = opts.feedId;
    return mockFeed;
  });
  return {
    getNative: () => nativePlatform,
    setNative: (v: boolean) => {
      nativePlatform = v;
    },
    listeners,
    mockFeed,
    createFeed,
  };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => hoisted.getNative(),
    getPlatform: () => (hoisted.getNative() ? 'android' : 'web'),
  },
}));

vi.mock('@capacitor-community/admob', () => ({
  AdMob: {
    initialize: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
    hideBanner: vi.fn().mockResolvedValue(undefined),
    removeBanner: vi.fn().mockResolvedValue(undefined),
  },
  NativeAdFeed: {
    create: hoisted.createFeed,
  },
  NativeAdPluginEvents: {
    Loaded: 'nativeAdLoaded',
    FailedToLoad: 'nativeAdFailedToLoad',
    Clicked: 'nativeAdClicked',
    AdImpression: 'nativeAdImpression',
    Opened: 'nativeAdOpened',
    Closed: 'nativeAdClosed',
    AdPaid: 'nativeAdPaid',
  },
  NativeAdTemplate: {
    Small: 'small',
    Medium: 'medium',
  },
  BannerAdPosition: { BOTTOM_CENTER: 'BOTTOM_CENTER', TOP_CENTER: 'TOP_CENTER' },
  BannerAdSize: { ADAPTIVE_BANNER: 'ADAPTIVE_BANNER' },
  RewardAdPluginEvents: {
    Rewarded: 'onRewardedVideoAdReward',
    Dismissed: 'onRewardedVideoAdDismissed',
    FailedToLoad: 'onRewardedVideoAdFailedToLoad',
    FailedToShow: 'onRewardedVideoAdFailedToShow',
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
  supabase: {},
}));

vi.mock('../src/services/payment/featureAccessService', () => ({
  isAdFreeEntitled: () => false,
}));

vi.mock('../src/services/payment/premiumConfigService', () => ({
  isVipProgramEnabled: () => true,
}));

vi.mock('../src/utils/userProfileStorage', () => ({
  loadUserProfile: () => ({ id: 'u1', name: 'Test' }),
}));

import {
  clearAdMobErrorLog,
  DEFAULT_ADMOB_CONFIG,
  getDailyAdCount,
  getLastAdMobError,
  resetAdMobStateForTesting,
  saveAdMobConfig,
} from '../src/utils/admobService';
import {
  acquireNativeAdFeed,
  buildNativeAdStyle,
  computeNativeAdVisibleArea,
  resetNativeAdFeedsForTesting,
} from '../src/utils/nativeAdFeedManager';
import { NativeInFeedAdCard } from '../src/components/ads/NativeInFeedAdCard';

const flushMicrotasks = async () => {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
};

describe('AdMob Native In-Feed Ads integration', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(async () => {
    vi.clearAllMocks();
    for (const key of Object.keys(hoisted.listeners)) {
      delete hoisted.listeners[key];
    }
    hoisted.setNative(true);
    localStorage.clear();
    document.body.innerHTML = '';
    document.documentElement.classList.remove('dark');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    resetAdMobStateForTesting();
    clearAdMobErrorLog();
    await resetNativeAdFeedsForTesting();
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
  });

  it('builds valid hex theme tokens for light and dark modes', () => {
    const light = buildNativeAdStyle(false);
    const dark = buildNativeAdStyle(true);
    expect(light.backgroundColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(dark.backgroundColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(light.backgroundColor).not.toBe(dark.backgroundColor);
    expect(light.callToActionBackgroundColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });

  it('clips native visibleArea between sticky header and bottom navigation bar', () => {
    Object.defineProperty(window, 'innerWidth', { value: 360, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    const header = document.createElement('header');
    header.getBoundingClientRect = () =>
      ({ x: 0, y: 0, top: 0, bottom: 64, left: 0, right: 360, width: 360, height: 64, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(header);

    const nav = document.createElement('nav');
    nav.id = 'bottom-navigation-bar';
    nav.getBoundingClientRect = () =>
      ({ x: 0, y: 720, top: 720, bottom: 800, left: 0, right: 360, width: 360, height: 80, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(nav);

    expect(computeNativeAdVisibleArea()).toEqual({ x: 0, y: 64, width: 360, height: 656 });
  });

  it('returns null without creating a feed on Web/PWA and renders house card', async () => {
    hoisted.setNative(false);
    const handle = await acquireNativeAdFeed('chapters', 'standard', false);
    expect(handle).toBeNull();
    expect(hoisted.createFeed).not.toHaveBeenCalled();

    await act(async () => {
      root?.render(<NativeInFeedAdCard screenId="chapters" slotKey="chapter-after-1" />);
    });
    expect(container.textContent).toContain('Go Ad-Free with Disha VIP');
  });

  it('creates a native Medium feed, attaches stable slotKey, tracks impressions, and falls back on error', async () => {
    const liveNativeUnit = 'ca-app-pub-8710848389757066/6117031680';
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      testMode: false,
      adFallbackEnabled: true,
      adUnits: {
        ...DEFAULT_ADMOB_CONFIG.adUnits,
        android: {
          ...DEFAULT_ADMOB_CONFIG.adUnits.android,
          native: liveNativeUnit,
        },
      },
      privacyCompliance: {
        ...DEFAULT_ADMOB_CONFIG.privacyCompliance,
        nonPersonalizedAdsOnly: true,
      },
    });

    await act(async () => {
      root?.render(<NativeInFeedAdCard screenId="chapters" slotKey="chapter-after-raj" />);
      await flushMicrotasks();
    });

    const slot = container.querySelector('[data-testid="admob-native-slot"]') as HTMLDivElement;
    expect(slot).not.toBeNull();
    expect(slot.getAttribute('data-slot-key')).toBe('chapter-after-raj');
    expect(slot.className).toContain('h-[320px]');

    expect(hoisted.createFeed).toHaveBeenCalledWith(
      expect.objectContaining({
        feedId: 'disha-native-chapters-standard',
        adId: liveNativeUnit,
        template: 'medium',
        isTesting: false,
        npa: true,
      })
    );
    expect(hoisted.mockFeed.attach).toHaveBeenCalledWith('chapter-after-raj', slot);

    await act(async () => {
      for (const fn of hoisted.listeners.nativeAdLoaded || []) {
        fn({ slotKey: 'chapter-after-raj' });
      }
      for (const fn of hoisted.listeners.nativeAdImpression || []) {
        fn({ slotKey: 'chapter-after-raj' });
      }
    });
    expect(slot.getAttribute('data-native-status')).toBe('loaded');
    expect(getDailyAdCount('native')).toBe(1);

    await act(async () => {
      for (const fn of hoisted.listeners.nativeAdFailedToLoad || []) {
        fn({ slotKey: 'chapter-after-raj', code: 3, message: 'No fill' });
      }
      await flushMicrotasks();
    });
    expect(container.textContent).toContain('Go Ad-Free with Disha VIP');
    expect(getLastAdMobError()?.format).toBe('native');
    expect(getLastAdMobError()?.adUnitId).toBe(liveNativeUnit);

    await act(async () => {
      root?.unmount();
      await flushMicrotasks();
    });
    root = null;
    expect(hoisted.mockFeed.detach).toHaveBeenCalledWith(slot);
    expect(hoisted.mockFeed.destroy).toHaveBeenCalled();
  });

  it('collapses slot cleanly when native ad fails and adFallbackEnabled is false', async () => {
    saveAdMobConfig({
      ...DEFAULT_ADMOB_CONFIG,
      adFallbackEnabled: false,
    });

    await act(async () => {
      root?.render(
        <NativeInFeedAdCard screenId="chapters" variant="compact" slotKey="chapter-compact-1" />
      );
      await flushMicrotasks();
    });
    const slot = container.querySelector('[data-testid="admob-native-slot"]') as HTMLDivElement;
    expect(slot).not.toBeNull();
    expect(slot.className).toContain('h-[120px]');
    expect(hoisted.mockFeed.attach).toHaveBeenCalledWith('chapter-compact-1', slot);

    await act(async () => {
      for (const fn of hoisted.listeners.nativeAdFailedToLoad || []) {
        fn({ slotKey: 'chapter-compact-1', code: 3, message: 'No fill' });
      }
      await flushMicrotasks();
    });

    expect(container.firstChild).toBeNull();
  });
});
