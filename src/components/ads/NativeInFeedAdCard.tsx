import React, { useState, useEffect } from 'react';
import { Sparkles, ArrowRight, ShieldCheck, Trophy } from 'lucide-react';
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
      <div className="my-2 p-3 rounded-2xl bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-indigo-500/10 border border-amber-500/30 dark:border-amber-500/20 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 text-[12px] font-semibold uppercase tracking-wider rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
            प्रायोजित Ad
          </span>
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
            दिशा VIP 20-20 टेस्ट सीरीज
          </p>
        </div>
        <button
          onClick={handleClick}
          className="px-2.5 py-1 text-[12px] font-semibold rounded-lg bg-disha-purple text-white hover:bg-[#5E35C5] transition-ui shrink-0 cursor-pointer flex items-center gap-1"
        >
          देखें <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="my-3 p-4 rounded-3xl bg-gradient-to-br from-amber-500/10 via-purple-500/5 to-indigo-500/10 border border-amber-500/30 dark:border-amber-500/20 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 text-[12px] font-semibold uppercase tracking-wider rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
            प्रायोजित / Sponsored Ad
          </span>
          <span className="text-[12px] text-slate-400 font-medium">Google AdMob Feed</span>
        </div>
        <Sparkles className="w-4 h-4 text-amber-500" />
      </div>

      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
          <span>दिशा VIP 20-20 लाइव मॉक टेस्ट और टेस्ट सीरीज</span>
        </h4>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
          सभी राजस्थान प्रतियोगी परीक्षाओं के प्रामाणिक PYQ व्याख्या सहित, राज्य स्तरीय मेरिट रैंक और Ad-Free अनुभव प्राप्त करें।
        </p>
      </div>

      <div className="pt-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-[12px] text-emerald-600 dark:text-emerald-400 font-bold">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>आधिकारिक उत्तर कुंजी आधारित</span>
        </div>

        <button
          onClick={handleClick}
          className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-disha-purple to-purple-700 hover:from-[#5E35C5] hover:to-purple-800 text-white shadow-md shadow-disha-purple/20 transition-ui flex items-center gap-1.5 cursor-pointer"
        >
          <span>अनलॉक करें</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
