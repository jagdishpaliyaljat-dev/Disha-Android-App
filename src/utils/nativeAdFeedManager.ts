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
const pendingCreates = new Map<string, { configKey: string; promise: Promise<ManagedFeedEntry | null> }>();
const pendingDestroys = new Map<string, Promise<void>>();
let overlaySuppressionCount = 0;

function isFeedSuppressed(): boolean {
  const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  return hidden || overlaySuppressionCount > 0;
}

function syncAllFeedPauseState(): void {
  const suppressed = isFeedSuppressed();
  for (const entry of managedFeeds.values()) {
    if (suppressed) {
      entry.feed.pause().catch(() => {});
    } else {
      try {
        entry.feed.resume();
      } catch {}
    }
  }
}

/**
 * Coordinates native ad overlay suppression with actual React modal state
 * (login, premium upgrade, etc.) so native views never draw over modals.
 */
export function setNativeAdOverlaySuppressed(suppressed: boolean): void {
  if (suppressed) {
    overlaySuppressionCount += 1;
  } else {
    overlaySuppressionCount = Math.max(0, overlaySuppressionCount - 1);
  }
  syncAllFeedPauseState();
}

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

function createCachedVisibleAreaReader(ttlMs: number = 100): {
  read: () => NativeAdRect | undefined;
  invalidate: () => void;
} {
  let cached: NativeAdRect | undefined;
  let cachedAt = 0;
  return {
    read: () => {
      const now = Date.now();
      if (cached !== undefined && now - cachedAt < ttlMs) {
        return cached;
      }
      cached = computeNativeAdVisibleArea();
      cachedAt = now;
      return cached;
    },
    invalidate: () => {
      cached = undefined;
      cachedAt = 0;
    },
  };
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

async function cleanupPartialFeed(
  feed: NativeAdFeed | null,
  handles: PluginListenerHandle[]
): Promise<void> {
  for (const handle of handles) {
    try {
      await handle.remove();
    } catch {}
  }
  handles.length = 0;
  if (feed) {
    try {
      await feed.destroy();
    } catch {}
  }
}

async function destroyEntry(entry: ManagedFeedEntry): Promise<void> {
  const existingDestroy = pendingDestroys.get(entry.feedId);
  if (managedFeeds.get(entry.feedId) === entry) {
    managedFeeds.delete(entry.feedId);
  }
  entry.cleanupWindowListeners();
  entry.slotListeners.clear();

  const destroyTask = (async () => {
    if (existingDestroy) {
      await existingDestroy.catch(() => {});
    }
    await cleanupPartialFeed(entry.feed, entry.handles);
  })();
  pendingDestroys.set(entry.feedId, destroyTask);
  try {
    await destroyTask;
  } finally {
    if (pendingDestroys.get(entry.feedId) === destroyTask) {
      pendingDestroys.delete(entry.feedId);
    }
  }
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

  // Serialize against any in-flight destruction for the same feedId.
  const inflightDestroy = pendingDestroys.get(feedId);
  if (inflightDestroy) {
    await inflightDestroy.catch(() => {});
  }

  const existing = managedFeeds.get(feedId);
  if (existing && existing.configKey === configKey) {
    return wrapEntry(existing);
  }
  if (existing && existing.configKey !== configKey && existing.refCount === 0) {
    await destroyEntry(existing);
  }

  // Do not reuse an in-flight creation with a mismatched configKey.
  let pending = pendingCreates.get(feedId);
  if (pending && pending.configKey !== configKey) {
    const prevCreated = await pending.promise.catch(() => null);
    if (prevCreated && prevCreated.refCount === 0 && managedFeeds.get(feedId) === prevCreated) {
      await destroyEntry(prevCreated);
    }
    const postDestroy = pendingDestroys.get(feedId);
    if (postDestroy) {
      await postDestroy.catch(() => {});
    }
    pending = pendingCreates.get(feedId);
  }

  let createPromise: Promise<ManagedFeedEntry | null> | undefined = undefined;
  if (pending && pending.configKey === configKey) {
    createPromise = pending.promise;
  } else {
    createPromise = (async (): Promise<ManagedFeedEntry | null> => {
      let createdFeed: NativeAdFeed | null = null;
      const acquiredHandles: PluginListenerHandle[] = [];
      try {
        const initOk = await initializeAdMob(isProUser);
        if (!initOk) return null;

        // Wait if another call started tearing down this feedId while init ran.
        const teardown = pendingDestroys.get(feedId);
        if (teardown) {
          await teardown.catch(() => {});
        }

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

        const visibleAreaCache = createCachedVisibleAreaReader(100);
        createdFeed = await NativeAdFeed.create({
          feedId,
          adId: adUnitId,
          template,
          isTesting,
          npa,
          style: buildNativeAdStyle(isDark),
          visibleArea: visibleAreaCache.read,
        });

        const feed = createdFeed;
        const entry: ManagedFeedEntry = {
          feedId,
          configKey,
          adUnitId,
          feed,
          refCount: 0,
          handles: acquiredHandles,
          slotListeners: new Map(),
          slotStatus: new Map(),
          cleanupWindowListeners: () => {},
        };

        const loadedHandle = await feed.addListener(NativeAdPluginEvents.Loaded, (evt) => {
          if (evt?.slotKey) notifySlot(entry, evt.slotKey, 'loaded');
        });
        acquiredHandles.push(loadedHandle);
        const failedHandle = await feed.addListener(NativeAdPluginEvents.FailedToLoad, (evt) => {
          recordAdMobError('native', evt, adUnitId);
          if (evt?.slotKey) notifySlot(entry, evt.slotKey, 'failed');
        });
        acquiredHandles.push(failedHandle);
        const impressionHandle = await feed.addListener(NativeAdPluginEvents.AdImpression, () => {
          incrementNativeAdImpression();
        });
        acquiredHandles.push(impressionHandle);

        if (typeof document !== 'undefined' && typeof window !== 'undefined') {
          let localEventOverlayOpen = false;
          const handleInvalidateArea = () => {
            visibleAreaCache.invalidate();
          };
          const handleVisibility = () => {
            visibleAreaCache.invalidate();
            syncAllFeedPauseState();
          };
          const handleOverlayOpen = () => {
            if (!localEventOverlayOpen) {
              localEventOverlayOpen = true;
              overlaySuppressionCount += 1;
            }
            syncAllFeedPauseState();
          };
          const handleOverlayClose = () => {
            if (localEventOverlayOpen) {
              localEventOverlayOpen = false;
              overlaySuppressionCount = Math.max(0, overlaySuppressionCount - 1);
            }
            syncAllFeedPauseState();
          };
          document.addEventListener('visibilitychange', handleVisibility);
          window.addEventListener('resize', handleInvalidateArea, { passive: true });
          window.addEventListener('orientationchange', handleInvalidateArea, { passive: true });
          window.addEventListener('open_login_modal', handleOverlayOpen);
          window.addEventListener('open_premium_modal', handleOverlayOpen);
          window.addEventListener('disha_open_premium_modal', handleOverlayOpen);
          window.addEventListener('close_login_modal', handleOverlayClose);
          window.addEventListener('close_premium_modal', handleOverlayClose);
          window.addEventListener('disha_close_premium_modal', handleOverlayClose);
          entry.cleanupWindowListeners = () => {
            if (localEventOverlayOpen) {
              localEventOverlayOpen = false;
              overlaySuppressionCount = Math.max(0, overlaySuppressionCount - 1);
            }
            visibleAreaCache.invalidate();
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('resize', handleInvalidateArea);
            window.removeEventListener('orientationchange', handleInvalidateArea);
            window.removeEventListener('open_login_modal', handleOverlayOpen);
            window.removeEventListener('open_premium_modal', handleOverlayOpen);
            window.removeEventListener('disha_open_premium_modal', handleOverlayOpen);
            window.removeEventListener('close_login_modal', handleOverlayClose);
            window.removeEventListener('close_premium_modal', handleOverlayClose);
            window.removeEventListener('disha_close_premium_modal', handleOverlayClose);
          };
        }

        if (isFeedSuppressed()) {
          feed.pause().catch(() => {});
        }

        managedFeeds.set(feedId, entry);
        return entry;
      } catch (err) {
        await cleanupPartialFeed(createdFeed, acquiredHandles);
        recordAdMobError('native', err, adUnitId);
        console.warn('[AdMob] NativeAdFeed init failed, using fallback card:', err);
        return null;
      } finally {
        if (createPromise && pendingCreates.get(feedId)?.promise === createPromise) {
          pendingCreates.delete(feedId);
        }
      }
    })();
    pendingCreates.set(feedId, { configKey, promise: createPromise });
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
  overlaySuppressionCount = 0;
  for (const entry of entries) {
    await destroyEntry(entry);
  }
  const destroys = Array.from(pendingDestroys.values());
  if (destroys.length > 0) {
    await Promise.allSettled(destroys);
  }
}
