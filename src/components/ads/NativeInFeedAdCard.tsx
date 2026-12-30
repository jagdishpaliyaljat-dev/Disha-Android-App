import React, { useState, useEffect, useId, useRef } from 'react';
import { AppIcon } from "../ui/AppIcon";
import { ArrowRight, ShieldCheck, Trophy } from 'lucide-react';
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
  const userProfile = loadUserProfile();
  const isPro = isAdFreeEntitled(userProfile);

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
  const standardDesc = vipEnabled
    ? 'Full PYQs with explanations, live mock rankings, PDF downloads & zero ads across the app.'
    : 'Kisi bhi YouTube class ke link se structured notes, key points & MCQ practice PDF banao.';
  const ctaText = vipEnabled ? 'Explore VIP' : 'Open';

  if (variant === 'compact') {
    return (
      <div className="my-2 p-3 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-xs flex items-center justify-between gap-3">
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
    <div className="my-3 p-4 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/20 dark:border-disha-purple-light/20 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 text-xs font-semibold rounded-md bg-disha-purple/12 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light">
            {badgeText}
          </span>
          <span className="text-xs text-[var(--disha-text-muted)] font-medium">Recommended</span>
        </div>
        <AppIcon name="star-badge" size={16} />
      </div>

      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-[var(--disha-text-primary)] flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{standardTitle}</span>
        </h4>
        <p className="text-xs text-[var(--disha-text-secondary)] leading-relaxed font-medium">
          {standardDesc}
        </p>
      </div>

      <div className="pt-0.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Official answer key based</span>
        </div>

        <button
          onClick={handleClick}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-disha-purple hover:bg-disha-purple-deep text-white transition-ui flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <span>{ctaText}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
