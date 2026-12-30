import React, { useState, useEffect, useId, useRef } from 'react';
import { AppIcon } from "../ui/AppIcon";
import { ArrowRight } from 'lucide-react';
import {
  loadAdMobConfig,
  isUserExemptFromAds,
  canShowAdOnScreen,
  AdMobConfig,
  ScreenId,
} from '../../utils/admobService';
import {
  acquireNativeAdFeed,
  isNativeAdPlatformSupported,
  type NativeAdSlotStatus,
} from '../../utils/nativeAdFeedManager';
import { loadUserProfile } from '../../utils/userProfileStorage';
import { isAdFreeEntitled } from '../../services/payment/featureAccessService';
import { isVipProgramEnabled } from '../../services/payment/premiumConfigService';
import { triggerHaptic } from '../../utils/audioFeedback';

interface NativeInFeedAdCardProps {
  onOpenUpgrade?: () => void;
  variant?: 'compact' | 'standard';
  screenId?: ScreenId;
  /** Stable logical key identifying this ad slot (never an array index). */
  slotKey?: string;
}

export const NativeInFeedAdCard: React.FC<NativeInFeedAdCardProps> = ({
  onOpenUpgrade,
  variant = 'standard',
  screenId = 'chapters',
  slotKey,
}) => {
  const [config, setConfig] = useState<AdMobConfig>(() => loadAdMobConfig());
  const [vipEnabled, setVipEnabled] = useState<boolean>(() => isVipProgramEnabled());
  const [nativeStatus, setNativeStatus] = useState<NativeAdSlotStatus>('loading');
  const slotRef = useRef<HTMLDivElement | null>(null);
  const generatedId = useId();
  const stableSlotKey = slotKey || `slot-${screenId}-${generatedId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isNative = isNativeAdPlatformSupported();
  const isPro = React.useMemo(() => isAdFreeEntitled(loadUserProfile()), []);

  useEffect(() => {
    const handleUpdate = () => {
      setConfig(loadAdMobConfig());
    };
    const handleVipSync = () => {
      setVipEnabled(isVipProgramEnabled());
    };
    window.addEventListener('disha_admob_config_changed', handleUpdate);
    window.addEventListener('disha_vip_program_updated', handleVipSync);
    window.addEventListener('disha_premium_config_updated', handleVipSync);
    window.addEventListener('disha_plans_updated', handleVipSync);
    return () => {
      window.removeEventListener('disha_admob_config_changed', handleUpdate);
      window.removeEventListener('disha_vip_program_updated', handleVipSync);
      window.removeEventListener('disha_premium_config_updated', handleVipSync);
      window.removeEventListener('disha_plans_updated', handleVipSync);
    };
  }, []);

  const canDisplayAd = !isUserExemptFromAds(isPro, config) && canShowAdOnScreen(screenId, 'native', isPro);
  const requestConfigKey = [
    screenId,
    variant,
    isPro ? '1' : '0',
    stableSlotKey,
    config.testMode ? '1' : '0',
    config.privacyCompliance?.nonPersonalizedAdsOnly ? '1' : '0',
    config.adUnits?.android?.native || '',
    config.adUnits?.ios?.native || '',
  ].join('|');
  const prevConfigKeyRef = useRef<string>(requestConfigKey);
  const isNativeFailed = nativeStatus === 'failed';

  useEffect(() => {
    if (!isNative || !canDisplayAd) return;

    // If config changed after a prior failure, restore the native slot div first
    // and let the effect re-run once slotRef.current is mounted.
    if (prevConfigKeyRef.current !== requestConfigKey) {
      prevConfigKeyRef.current = requestConfigKey;
      if (isNativeFailed) {
        setNativeStatus('loading');
        return;
      }
    }

    const el = slotRef.current;
    if (!el) return;

    let cancelled = false;
    let detachSlot: (() => void) | null = null;
    let releaseFeed: (() => Promise<void>) | null = null;

    setNativeStatus('loading');
    acquireNativeAdFeed(screenId, variant, isPro)
      .then((handle) => {
        if (!handle || cancelled || !slotRef.current) {
          if (handle) {
            handle.release().catch(() => {});
          } else if (!cancelled) {
            setNativeStatus('failed');
          }
          return;
        }
        releaseFeed = handle.release;
        detachSlot = handle.attach(stableSlotKey, slotRef.current, (status) => {
          if (!cancelled) setNativeStatus(status);
        });
      })
      .catch(() => {
        if (!cancelled) setNativeStatus('failed');
      });

    return () => {
      cancelled = true;
      detachSlot?.();
      if (releaseFeed) {
        releaseFeed().catch(() => {});
      }
    };
  }, [isNative, canDisplayAd, screenId, variant, isPro, stableSlotKey, requestConfigKey, isNativeFailed]);

  // Hide whenever user is exempt from ads or admin disabled native ads for this screen.
  if (!canDisplayAd) {
    return null;
  }

  // On native Android/iOS, reserve a fixed-height slot owned by Google Mobile Ads SDK.
  if (isNative && nativeStatus !== 'failed') {
    const heightClass = variant === 'compact' ? 'h-[120px] my-2' : 'h-[320px] my-3';
    return (
      <div
        key={`native-slot-${stableSlotKey}`}
        ref={slotRef}
        data-testid="admob-native-slot"
        data-slot-key={stableSlotKey}
        data-native-status={nativeStatus}
        aria-label="Sponsored advertisement"
        className={`w-full ${heightClass} overflow-hidden rounded-2xl bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)]/70 dark:border-ink-700/70`}
      />
    );
  }

  // If native ad failed and admin disabled house fallback, collapse cleanly.
  if (isNative && nativeStatus === 'failed' && config.adFallbackEnabled === false) {
    return null;
  }

  const handleClick = () => {
    triggerHaptic('light');
    if (vipEnabled) {
      if (onOpenUpgrade) {
        onOpenUpgrade();
      } else {
        window.dispatchEvent(new CustomEvent('open_premium_modal', { detail: { trigger: 'native_ad_card' } }));
      }
      return;
    }
    window.dispatchEvent(new CustomEvent('open_ai_notes_tab'));
  };

  const badgeText = vipEnabled ? 'Disha VIP' : 'Study Tool';
  const compactTitle = vipEnabled ? 'Ad-free study & full mock series' : 'YouTube link se smart notes banao';
  const standardTitle = vipEnabled ? 'Go Ad-Free with Disha VIP' : 'Try Video Notes AI';
  const standardSubtitle = vipEnabled
    ? 'Full PYQs, mocks & zero ads'
    : 'YouTube link se smart notes & PDF';
  const ctaText = vipEnabled ? 'Explore' : 'Open';

  if (variant === 'compact') {
    return (
      <div
        key={`house-compact-${stableSlotKey}`}
        className="my-2 p-3 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-xs flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 text-xs font-semibold rounded-md bg-disha-purple/12 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light shrink-0">
            {badgeText}
          </span>
          <p className="text-xs font-semibold text-[var(--disha-text-primary)] truncate">
            {compactTitle}
          </p>
        </div>
        <button
          onClick={handleClick}
          className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-disha-purple text-white hover:bg-disha-purple-deep transition-ui shrink-0 cursor-pointer flex items-center gap-1"
        >
          View <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      key={`house-standard-${stableSlotKey}`}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
      className="m3-press w-full min-h-[64px] bg-[var(--disha-bg-surface)] border border-[var(--disha-border-subtle)]/70 dark:border-ink-700 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 rounded-2xl p-3.5 flex items-center gap-3.5 transition-ui cursor-pointer"
    >
      <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple-light/15 flex items-center justify-center shrink-0">
        <AppIcon name="star-badge" size={18} />
      </div>

      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-semibold text-[var(--disha-text-primary)] truncate leading-tight">
          {standardTitle}
        </h4>
        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-disha-purple/12 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light shrink-0">
            {badgeText}
          </span>
          <span className="text-xs text-[var(--disha-text-secondary)] truncate">
            {standardSubtitle}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleClick();
        }}
        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-disha-purple hover:bg-disha-purple-deep text-white transition-ui flex items-center gap-1 cursor-pointer shrink-0"
      >
        <span>{ctaText}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
