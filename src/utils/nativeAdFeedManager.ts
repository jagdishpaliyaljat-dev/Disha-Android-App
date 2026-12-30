/**
 * Ref-counted lifecycle manager for Google AdMob Native In-Feed Ads
 * rendered by @capacitor-community/admob's NativeAdFeed on Android & iOS.
 *
 * - Web/PWA builds never initialize native feeds (callers keep house-card fallback).
 * - Enforces at most 2 active feed managers (plugin limit) by reusing one feed per screen/variant.
 * - Clips overlays via `visibleArea` so native views stay clear of sticky headers & BottomNav.
 * - Auto-pauses when page goes hidden or modals open, and cleans up listeners on last unmount.
 */

import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  NativeAdFeed,
  NativeAdPluginEvents,
  NativeAdTemplate,
  type NativeAdStyle,
} from '@capacitor-community/admob';
import {
  getEffectiveAdUnitId,
  incrementNativeAdImpression,
  initializeAdMob,
  loadAdMobConfig,
  recordAdMobError,
  type ScreenId,
} from './admobService';

export interface NativeAdRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type NativeAdSlotStatus = 'loading' | 'loaded' | 'failed';
export type NativeAdStatusListener = (status: NativeAdSlotStatus) => void;

interface ManagedFeedEntry {
  feedId: string;
  configKey: string;
  adUnitId: string;
  feed: NativeAdFeed;
  refCount: number;
  handles: PluginListenerHandle[];
  slotListeners: Map<string, Set<NativeAdStatusListener>>;
  slotStatus: Map<string, NativeAdSlotStatus>;
  cleanupWindowListeners: () => void;
}

const MAX_ACTIVE_FEEDS = 2;
const managedFeeds = new Map<string, ManagedFeedEntry>();
const pendingCreates = new Map<string, Promise<ManagedFeedEntry | null>>();

export function isNativeAdPlatformSupported(): boolean {
  return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
}

export function getNativeFeedId(screenId: ScreenId, variant: 'compact' | 'standard'): string {
  return `disha-native-${screenId}-${variant}`;
}

export function buildNativeAdStyle(isDark: boolean): NativeAdStyle {
  if (isDark) {
    return {
      backgroundColor: '#1C1730',
      borderColor: '#2F2948',
      borderWidth: 1,
      cornerRadius: 16,
      headlineColor: '#F8FAFC',
      headlineFontSize: 15,
      bodyColor: '#B8B3C9',
      bodyFontSize: 12,
      callToActionBackgroundColor: '#7C5CFF',
      callToActionTextColor: '#FFFFFF',
      callToActionFontSize: 13,
    };
  }
  return {
    backgroundColor: '#FFFFFF',
    borderColor: '#E6E2F0',
    borderWidth: 1,
    cornerRadius: 16,
    headlineColor: '#0F0B1F',
    headlineFontSize: 15,
    bodyColor: '#524D64',
    bodyFontSize: 12,
    callToActionBackgroundColor: '#5B3DF5',
    callToActionTextColor: '#FFFFFF',
    callToActionFontSize: 13,
  };
}

/**
 * Computes the CSS-pixel viewport rect that native ads may paint inside,
 * excluding any visible sticky top header (in the active screen) and BottomNav.
 */
export function computeNativeAdVisibleArea(): NativeAdRect | undefined {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return undefined;
  }
  const viewportWidth = window.innerWidth || 0;
  const viewportHeight = window.innerHeight || 0;
  if (viewportWidth <= 0 || viewportHeight <= 0) {
    return undefined;
  }

  let top = 0;
  try {
    const activeHeaders = document.querySelectorAll('header');
    for (const header of activeHeaders) {
      const rect = header.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.top <= 4 && rect.bottom > top && rect.bottom < viewportHeight / 2) {
        top = rect.bottom;
      }
    }
  } catch {}

  let bottom = viewportHeight;
  try {
    const navBar = document.getElementById('bottom-navigation-bar');
    if (navBar) {
      const rect = navBar.getBoundingClientRect();
      const alongBottom = rect.width > rect.height && rect.top > viewportHeight / 2 && rect.height > 0;
      if (alongBottom) {
        bottom = Math.min(bottom, rect.top);
      }
    }
  } catch {}

  const height = Math.max(0, bottom - top);
  return { x: 0, y: top, width: viewportWidth, height };
}

function notifySlot(entry: ManagedFeedEntry, slotKey: string, status: NativeAdSlotStatus): void {
  entry.slotStatus.set(slotKey, status);
  const subs = entry.slotListeners.get(slotKey);
  if (!subs) return;
  for (const listener of subs) {
    try {
      listener(status);
    } catch {}
  }
}

async function destroyEntry(entry: ManagedFeedEntry): Promise<void> {
  managedFeeds.delete(entry.feedId);
  entry.cleanupWindowListeners();
  entry.slotListeners.clear();
  for (const handle of entry.handles) {
    try {
      await handle.remove();
    } catch {}
  }
  entry.handles.length = 0;
  try {
    await entry.feed.destroy();
  } catch {}
}

export interface NativeAdFeedHandle {
  feedId: string;
  attach: (slotKey: string, el: HTMLElement, onStatus: NativeAdStatusListener) => () => void;
  release: () => Promise<void>;
}

/**
 * Acquires (or creates) a shared NativeAdFeed manager for a given screen & card variant.
 * Returns null on Web/PWA or if native feed initialization fails.
 */
export async function acquireNativeAdFeed(
  screenId: ScreenId,
  variant: 'compact' | 'standard',
  isProUser: boolean = false
): Promise<NativeAdFeedHandle | null> {
  if (!isNativeAdPlatformSupported()) {
    return null;
  }

  const config = loadAdMobConfig();
  const adUnitId = getEffectiveAdUnitId('native', config);
  const isTesting = Boolean(config.testMode);
  const npa = Boolean(config.privacyCompliance?.nonPersonalizedAdsOnly);
  const template = variant === 'compact' ? NativeAdTemplate.Small : NativeAdTemplate.Medium;
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark');
  const feedId = getNativeFeedId(screenId, variant);
  const configKey = `${adUnitId}|${isTesting}|${npa}|${template}|${isDark}`;

  const wrapEntry = (entry: ManagedFeedEntry): NativeAdFeedHandle => {
    entry.refCount += 1;
    let released = false;
    return {
      feedId: entry.feedId,
      attach: (slotKey: string, el: HTMLElement, onStatus: NativeAdStatusListener) => {
        const subs = entry.slotListeners.get(slotKey) || new Set<NativeAdStatusListener>();
        subs.add(onStatus);
        entry.slotListeners.set(slotKey, subs);

        const existing = entry.slotStatus.get(slotKey);
        if (existing) {
          onStatus(existing);
        } else {
          entry.slotStatus.set(slotKey, 'loading');
          onStatus('loading');
        }

        try {
          entry.feed.attach(slotKey, el);
        } catch (err) {
          recordAdMobError('native', err, entry.adUnitId);
          notifySlot(entry, slotKey, 'failed');
        }

        return () => {
          const currentSubs = entry.slotListeners.get(slotKey);
          if (currentSubs) {
            currentSubs.delete(onStatus);
            if (currentSubs.size === 0) {
              entry.slotListeners.delete(slotKey);
            }
          }
          try {
            entry.feed.detach(el);
          } catch {}
        };
      },
      release: async () => {
        if (released) return;
        released = true;
        entry.refCount = Math.max(0, entry.refCount - 1);
        if (entry.refCount === 0 && managedFeeds.get(entry.feedId) === entry) {
          await destroyEntry(entry);
        }
      },
    };
  };

  const existing = managedFeeds.get(feedId);
  if (existing && existing.configKey === configKey) {
    return wrapEntry(existing);
  }
  if (existing && existing.configKey !== configKey && existing.refCount === 0) {
    await destroyEntry(existing);
  }

  let createPromise = pendingCreates.get(feedId);
  if (!createPromise) {
    createPromise = (async (): Promise<ManagedFeedEntry | null> => {
      try {
        const initOk = await initializeAdMob(isProUser);
        if (!initOk) return null;

        // Plugin allows at most 2 active feed managers; evict any idle feed first.
        if (managedFeeds.size >= MAX_ACTIVE_FEEDS) {
          for (const candidate of managedFeeds.values()) {
            if (candidate.refCount === 0) {
              await destroyEntry(candidate);
              break;
            }
          }
          if (managedFeeds.size >= MAX_ACTIVE_FEEDS) {
            return null;
          }
        }

        const feed = await NativeAdFeed.create({
          feedId,
          adId: adUnitId,
          template,
          isTesting,
          npa,
          style: buildNativeAdStyle(isDark),
          visibleArea: computeNativeAdVisibleArea,
        });

        const entry: ManagedFeedEntry = {
          feedId,
          configKey,
          adUnitId,
          feed,
          refCount: 0,
          handles: [],
          slotListeners: new Map(),
          slotStatus: new Map(),
          cleanupWindowListeners: () => {},
        };

        const loadedHandle = await feed.addListener(NativeAdPluginEvents.Loaded, (evt) => {
          if (evt?.slotKey) notifySlot(entry, evt.slotKey, 'loaded');
        });
        const failedHandle = await feed.addListener(NativeAdPluginEvents.FailedToLoad, (evt) => {
          recordAdMobError('native', evt, adUnitId);
          if (evt?.slotKey) notifySlot(entry, evt.slotKey, 'failed');
        });
        const impressionHandle = await feed.addListener(NativeAdPluginEvents.AdImpression, () => {
          incrementNativeAdImpression();
        });
        entry.handles.push(loadedHandle, failedHandle, impressionHandle);

        if (typeof document !== 'undefined' && typeof window !== 'undefined') {
          const handleVisibility = () => {
            if (document.visibilityState === 'hidden') {
              feed.pause().catch(() => {});
            } else {
              feed.resume();
            }
          };
          const handleOverlayOpen = () => {
            feed.pause().catch(() => {});
          };
          document.addEventListener('visibilitychange', handleVisibility);
          window.addEventListener('open_login_modal', handleOverlayOpen);
          window.addEventListener('open_premium_modal', handleOverlayOpen);
          entry.cleanupWindowListeners = () => {
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('open_login_modal', handleOverlayOpen);
            window.removeEventListener('open_premium_modal', handleOverlayOpen);
          };
        }

        managedFeeds.set(feedId, entry);
        return entry;
      } catch (err) {
        recordAdMobError('native', err, adUnitId);
        console.warn('[AdMob] NativeAdFeed init failed, using fallback card:', err);
        return null;
      } finally {
        pendingCreates.delete(feedId);
      }
    })();
    pendingCreates.set(feedId, createPromise);
  }

  const created = await createPromise;
  if (!created) return null;
  return wrapEntry(created);
}

/**
 * Clears all managed native ad feeds (for unit tests).
 */
export async function resetNativeAdFeedsForTesting(): Promise<void> {
  const entries = Array.from(managedFeeds.values());
  pendingCreates.clear();
  for (const entry of entries) {
    await destroyEntry(entry);
  }
}
