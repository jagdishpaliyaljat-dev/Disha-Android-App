import React, { useState } from 'react';
import {
  Smartphone,
  Apple,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { AdMobConfig, GOOGLE_TEST_AD_UNITS } from '../../../utils/admobService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface AdMobUnitIdsTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
}

export const AdMobUnitIdsTab: React.FC<AdMobUnitIdsTabProps> = ({
  config,
  onChange,
}) => {
  const [activePlatform, setActivePlatform] = useState<'android' | 'ios'>('android');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string) => {
    triggerHaptic('light');
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      triggerAdminToast('Ad Unit ID copied to clipboard', 'info');
    }
  };

  const handleResetToTestUnits = () => {
    triggerHaptic('medium');
    const updated: AdMobConfig = {
      ...config,
      testMode: true,
      appId: GOOGLE_TEST_AD_UNITS.appId,
      iosAppId: GOOGLE_TEST_AD_UNITS.iosAppId,
      adUnits: {
        android: {
          banner: GOOGLE_TEST_AD_UNITS.android.banner,
          interstitial: GOOGLE_TEST_AD_UNITS.android.interstitial,
          rewarded: GOOGLE_TEST_AD_UNITS.android.rewarded,
          appOpen: GOOGLE_TEST_AD_UNITS.android.appOpen,
          native: GOOGLE_TEST_AD_UNITS.android.native,
        },
        ios: {
          banner: GOOGLE_TEST_AD_UNITS.ios.banner,
          interstitial: GOOGLE_TEST_AD_UNITS.ios.interstitial,
          rewarded: GOOGLE_TEST_AD_UNITS.ios.rewarded,
          appOpen: GOOGLE_TEST_AD_UNITS.ios.appOpen,
          native: GOOGLE_TEST_AD_UNITS.ios.native,
        },
      },
      // Keep legacy single fields aligned
      banner: { ...config.banner, adUnitId: GOOGLE_TEST_AD_UNITS.banner },
      interstitial: { ...config.interstitial, adUnitId: GOOGLE_TEST_AD_UNITS.interstitial },
      rewarded: { ...config.rewarded, adUnitId: GOOGLE_TEST_AD_UNITS.rewarded },
      appOpen: { ...config.appOpen, adUnitId: GOOGLE_TEST_AD_UNITS.appOpen },
      pdfRewarded: { ...config.pdfRewarded, adUnitId: GOOGLE_TEST_AD_UNITS.rewarded },
      nativeInFeed: { ...config.nativeInFeed, adUnitId: GOOGLE_TEST_AD_UNITS.native },
    };

    onChange(updated);
    triggerAdminToast('आधिकारिक Google Test Ad Unit IDs रीसेट कर दिए गए हैं', 'info');
  };

  const handleUnitChange = (format: keyof typeof GOOGLE_TEST_AD_UNITS.android, val: string) => {
    const updatedAdUnits = {
      ...config.adUnits,
      [activePlatform]: {
        ...config.adUnits[activePlatform],
        [format]: val.trim(),
      },
    };

    onChange({
      ...config,
      adUnits: updatedAdUnits,
      // If updating Android, also update legacy top-level format adUnitId
      ...(activePlatform === 'android' && (config as any)[format]
        ? {
            [format]: {
              ...(config as any)[format],
              adUnitId: val.trim(),
            },
          }
        : {}),
    });
  };

  const currentPlatformUnits = config.adUnits?.[activePlatform] || GOOGLE_TEST_AD_UNITS[activePlatform];

  return (
    <div className="space-y-6">
      {/* 1. HEADER BAR & RESET ACTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-disha-purple" />
            AdMob App ID व Ad Unit ID प्रबंधन (Credentials)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Android और भविष्य के iOS बिल्ड के लिए लाइव AdMob कोड प्रबंधित करें
          </p>
        </div>

        <button
          onClick={handleResetToTestUnits}
          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1.5 transition-ui cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Google Sample Test IDs रीसेट करें
        </button>
      </div>

      {/* 2. PLATFORM TAB SELECTOR */}
      <div className="flex rounded-[20px] p-1.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 max-w-md">
        <button
          onClick={() => {
            triggerHaptic('light');
            setActivePlatform('android');
          }}
          className={`flex-1 py-2 text-xs font-black rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-2 ${
            activePlatform === 'android'
              ? 'bg-white dark:bg-ink-700 text-emerald-600 dark:text-emerald-400 shadow-xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          Android Ad Units
        </button>

        <button
          onClick={() => {
            triggerHaptic('light');
            setActivePlatform('ios');
          }}
          className={`flex-1 py-2 text-xs font-black rounded-xl transition-ui cursor-pointer flex items-center justify-center gap-2 ${
            activePlatform === 'ios'
              ? 'bg-white dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light shadow-xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
          }`}
        >
          <Apple className="w-4 h-4" />
          iOS Ad Units (Future)
        </button>
      </div>

      {/* 3. APP ID CONFIGURATION */}
      <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <span>AdMob Application ID ({activePlatform === 'android' ? 'Android' : 'iOS'})</span>
            <span className="text-[10px] text-slate-400 font-normal">
              (Format: ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY)
            </span>
          </label>
          {config.testMode && (
            <span className="px-2 py-0.5 text-[9px] font-black rounded bg-amber-500/10 text-amber-700 dark:text-amber-300">
              Sample App ID
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={activePlatform === 'android' ? config.appId : (config.iosAppId || '')}
            onChange={(e) => {
              if (activePlatform === 'android') {
                onChange({ ...config, appId: e.target.value.trim() });
              } else {
                onChange({ ...config, iosAppId: e.target.value.trim() });
              }
            }}
            placeholder={
              activePlatform === 'android'
                ? GOOGLE_TEST_AD_UNITS.appId
                : GOOGLE_TEST_AD_UNITS.iosAppId
            }
            className="flex-1 px-4 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
          />
          <button
            onClick={() =>
              handleCopy(
                activePlatform === 'android' ? config.appId : (config.iosAppId || ''),
                'appId'
              )
            }
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-500 transition-ui cursor-pointer"
            title="Copy ID"
          >
            {copiedKey === 'appId' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 4. AD UNITS INPUT LIST */}
      <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
          {activePlatform.toUpperCase()} Ad Unit IDs
        </h4>

        <div className="space-y-4">
          {/* Banner */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">01. Banner Ad Unit ID</span>
              <span className="text-[10px] text-slate-400 font-mono">Adaptive Banner</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currentPlatformUnits.banner}
                onChange={(e) => handleUnitChange('banner', e.target.value)}
                placeholder={GOOGLE_TEST_AD_UNITS[activePlatform].banner}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-disha-purple"
              />
              <button
                onClick={() => handleCopy(currentPlatformUnits.banner, 'banner')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'banner' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Interstitial */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">02. Interstitial Ad Unit ID</span>
              <span className="text-[10px] text-slate-400 font-mono">Full Screen Interstitial</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currentPlatformUnits.interstitial}
                onChange={(e) => handleUnitChange('interstitial', e.target.value)}
                placeholder={GOOGLE_TEST_AD_UNITS[activePlatform].interstitial}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-disha-purple"
              />
              <button
                onClick={() => handleCopy(currentPlatformUnits.interstitial, 'interstitial')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'interstitial' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Rewarded */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">03. Rewarded Video Ad Unit ID</span>
              <span className="text-[10px] text-slate-400 font-mono">Rewarded Video</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currentPlatformUnits.rewarded}
                onChange={(e) => handleUnitChange('rewarded', e.target.value)}
                placeholder={GOOGLE_TEST_AD_UNITS[activePlatform].rewarded}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-disha-purple"
              />
              <button
                onClick={() => handleCopy(currentPlatformUnits.rewarded, 'rewarded')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'rewarded' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* App Open */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">04. App Open Ad Unit ID</span>
              <span className="text-[10px] text-slate-400 font-mono">App Open Overlay</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currentPlatformUnits.appOpen}
                onChange={(e) => handleUnitChange('appOpen', e.target.value)}
                placeholder={GOOGLE_TEST_AD_UNITS[activePlatform].appOpen}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-disha-purple"
              />
              <button
                onClick={() => handleCopy(currentPlatformUnits.appOpen, 'appOpen')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'appOpen' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Native In-Feed */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300">05. Native Advanced Ad Unit ID</span>
              <span className="text-[10px] text-slate-400 font-mono">Native In-Feed</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={currentPlatformUnits.native}
                onChange={(e) => handleUnitChange('native', e.target.value)}
                placeholder={GOOGLE_TEST_AD_UNITS[activePlatform].native}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-disha-purple"
              />
              <button
                onClick={() => handleCopy(currentPlatformUnits.native, 'native')}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'native' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
