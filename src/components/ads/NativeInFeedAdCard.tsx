import React, { useState, useEffect } from 'react';
import { AppIcon } from "../ui/AppIcon";
import { ArrowRight, ShieldCheck, Trophy } from 'lucide-react';
import {
  loadAdMobConfig,
  isUserExemptFromAds,
  canShowAdOnScreen,
  AdMobConfig,
  ScreenId,
} from '../../utils/admobService';
import { loadUserProfile } from '../../utils/userProfileStorage';
import { isAdFreeEntitled } from '../../services/payment/featureAccessService';
import { isVipProgramEnabled } from '../../services/payment/premiumConfigService';
import { triggerHaptic } from '../../utils/audioFeedback';

interface NativeInFeedAdCardProps {
  onOpenUpgrade?: () => void;
  variant?: 'compact' | 'standard';
  screenId?: ScreenId;
}

export const NativeInFeedAdCard: React.FC<NativeInFeedAdCardProps> = ({
  onOpenUpgrade,
  variant = 'standard',
  screenId = 'chapters',
}) => {
  const [config, setConfig] = useState<AdMobConfig>(() => loadAdMobConfig());
  const [vipEnabled, setVipEnabled] = useState<boolean>(() => isVipProgramEnabled());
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

  // Hide VIP promo card whenever VIP & Payments are paused from Admin, or user is exempt from ads
  if (!vipEnabled || isUserExemptFromAds(isPro, config) || !canShowAdOnScreen(screenId, 'native', isPro)) {
    return null;
  }

  const handleClick = () => {
    triggerHaptic('light');
    if (onOpenUpgrade) {
      onOpenUpgrade();
    } else {
      const upgradeBtn = document.getElementById('btn-disha-vip-upgrade');
      if (upgradeBtn) upgradeBtn.click();
    }
  };

  if (variant === 'compact') {
    return (
      <div className="my-2 p-3 rounded-2xl bg-[var(--disha-bg-surface)] border border-disha-purple/25 dark:border-disha-purple-light/25 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 text-xs font-semibold rounded-md bg-disha-purple/12 text-disha-purple dark:bg-disha-purple/25 dark:text-disha-purple-light shrink-0">
            Disha VIP
          </span>
          <p className="text-xs font-semibold text-[var(--disha-text-primary)] truncate">
            Ad-free study &amp; full mock series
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
            Disha VIP
          </span>
          <span className="text-xs text-[var(--disha-text-muted)] font-medium">Recommended</span>
        </div>
        <AppIcon name="star-badge" size={16} />
      </div>

      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-[var(--disha-text-primary)] flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
          <span>Go Ad-Free with Disha VIP</span>
        </h4>
        <p className="text-xs text-[var(--disha-text-secondary)] leading-relaxed font-medium">
          Full PYQs with explanations, live mock rankings, PDF downloads &amp; zero ads across the app.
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
          <span>Explore VIP</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
