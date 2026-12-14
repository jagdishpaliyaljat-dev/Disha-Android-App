import React, { useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Sliders,
  Clock,
  Sparkles,
  Smartphone,
  Eye,
  EyeOff,
  Flame,
} from 'lucide-react';
import { AdMobConfig } from '../../../types/admob';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface AdMobOverviewTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
  onKillSwitch: (killed: boolean) => void;
}

export const AdMobOverviewTab: React.FC<AdMobOverviewTabProps> = ({
  config,
  onChange,
  onKillSwitch,
}) => {
  const [showKillConfirm, setShowKillConfirm] = useState(false);

  const handleToggle = (key: keyof AdMobConfig) => {
    triggerHaptic('light');
    onChange({
      ...config,
      [key]: !config[key],
    });
  };

  const handleFormatToggle = (formatKey: keyof AdMobConfig['formats']) => {
    triggerHaptic('light');
    const updatedFormats = {
      ...config.formats,
      [formatKey]: {
        ...config.formats[formatKey],
        enabled: !config.formats[formatKey].enabled,
      },
    };
    onChange({
      ...config,
      formats: updatedFormats,
      // Keep legacy format fields synced
      [formatKey]: {
        ...(config as any)[formatKey],
        enabled: updatedFormats[formatKey].enabled,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. MASTER STATUS & EMERGENCY KILL SWITCH BANNER */}
      <div
        className={`p-5 rounded-3xl border transition-ui ${
          config.emergencyKillSwitch
            ? 'bg-rose-500/10 border-rose-500/40 text-rose-900 dark:text-rose-200'
            : config.enabled
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`p-3.5 rounded-[20px] ${
                config.emergencyKillSwitch
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/30 animate-pulse'
                  : config.enabled
                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                  : 'bg-amber-600 text-white shadow-lg shadow-amber-600/20'
              }`}
            >
              {config.emergencyKillSwitch ? (
                <Flame className="w-6 h-6" />
              ) : config.enabled ? (
                <ShieldCheck className="w-6 h-6" />
              ) : (
                <ShieldAlert className="w-6 h-6" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {config.emergencyKillSwitch
                    ? '⚠️ इमरजेंसी Ad किल-स्विच सक्रिय (KILL SWITCH ENGAGED)'
                    : config.enabled
                    ? 'Google AdMob विज्ञापन प्रणाली लाइव (Ads Active)'
                    : 'Google AdMob विज्ञापन प्रणाली बंद है (Ads Disabled)'}
                </h3>
                <span
                  className={`px-2 py-0.5 text-[10px] font-black rounded-full uppercase ${
                    config.emergencyKillSwitch
                      ? 'bg-rose-200 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200'
                      : config.enabled
                      ? 'bg-emerald-200 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {config.emergencyKillSwitch
                    ? 'Zero Ads'
                    : config.enabled
                    ? 'Active'
                    : 'Disabled'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {config.emergencyKillSwitch
                  ? 'सभी विज्ञापन, बैनर, इंटरस्टीशियल और रिवॉर्ड्स तत्काल ब्लॉक हैं।'
                  : 'मुफ़्त छात्रों के लिए स्क्रीन-वाइज विज्ञापनों का नियंत्रण सक्रिय है। VIP छात्र पूर्णतः Ad-Free हैं।'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {config.emergencyKillSwitch ? (
              <button
                onClick={() => onKillSwitch(false)}
                className="px-4 py-2 text-xs font-black rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 transition-ui cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                किल-स्विच हटाएं (Restore Ads)
              </button>
            ) : (
              <button
                onClick={() => setShowKillConfirm(true)}
                className="px-4 py-2 text-xs font-black rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20 transition-ui cursor-pointer flex items-center gap-1.5"
              >
                <Flame className="w-4 h-4" />
                Emergency Kill Switch
              </button>
            )}
          </div>
        </div>
      </div>

      {/* EMERGENCY KILL SWITCH CONFIRMATION MODAL */}
      {showKillConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="w-full max-w-md p-6 rounded-3xl bg-white dark:bg-ink-800 border border-rose-500/30 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="p-3 rounded-[20px] bg-rose-500/10">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-black">इमरजेंसी किल-स्विच पुष्टि</h4>
                <p className="text-xs text-slate-500">Confirm Emergency Ad Kill Switch</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              क्या आप तुरंत पूरे ऐप में सभी Google AdMob विज्ञापनों (Banner, Interstitial, Rewarded, App Open, Native) को तत्काल बंद करना चाहते हैं? यह निर्णय सभी छात्रों के ऐप पर तुरंत लागू होगा।
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setShowKillConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                onClick={() => {
                  setShowKillConfirm(false);
                  onKillSwitch(true);
                }}
                className="px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/30 cursor-pointer flex items-center gap-1.5"
              >
                <Flame className="w-4 h-4" />
                हां, तुरंत ब्लॉक करें (Kill Ads Now)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. CORE TOGGLES GRID */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Master Enabled */}
        <div className="p-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">ग्लोबल मास्टर स्विच</span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                config.enabled ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
          </div>
          <h4 className="text-sm font-black text-slate-900 dark:text-white">विज्ञापन ऑन / ऑफ</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            सामान्य स्थिति में विज्ञापनों को चालू या बंद रखने हेतु।
          </p>
          <button
            onClick={() => handleToggle('enabled')}
            className={`w-full py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer flex items-center justify-center gap-1.5 ${
              config.enabled
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
            }`}
          >
            {config.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {config.enabled ? 'सक्रिय (Enabled)' : 'अक्रिय (Disabled)'}
          </button>
        </div>

        {/* Test Mode Toggle */}
        <div className="p-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">डेवलपमेंट मोड</span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                config.testMode ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
              }`}
            />
          </div>
          <h4 className="text-sm font-black text-slate-900 dark:text-white">Google Test Ads</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            टेस्ट मोड ऑन होने पर आधिकारिक Google टेस्ट Ad यूनिट्स उपयोग होती हैं।
          </p>
          <button
            onClick={() => handleToggle('testMode')}
            className={`w-full py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer flex items-center justify-center gap-1.5 ${
              config.testMode
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            {config.testMode ? 'Test Mode (सुरक्षित)' : 'Production Mode (Live)'}
          </button>
        </div>

        {/* Target Audience */}
        <div className="p-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider">लक्षित छात्र वर्ग</span>
            <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
          </div>
          <h4 className="text-sm font-black text-slate-900 dark:text-white">VIP 100% Ad-Free</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            पेड सब्सक्राइबर्स को विज्ञापनों से पूर्ण छूट (Exemption) प्रदान करता है।
          </p>
          <div className="flex rounded-xl p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => {
                triggerHaptic('light');
                onChange({ ...config, targetAudience: 'free_only', premiumUsersExempt: true });
              }}
              className={`flex-1 py-1 text-[11px] font-bold rounded-lg transition-ui cursor-pointer ${
                config.targetAudience === 'free_only'
                  ? 'bg-white dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              केवल Free छात्र
            </button>
            <button
              onClick={() => {
                triggerHaptic('light');
                onChange({ ...config, targetAudience: 'all', premiumUsersExempt: false });
              }}
              className={`flex-1 py-1 text-[11px] font-bold rounded-lg transition-ui cursor-pointer ${
                config.targetAudience === 'all'
                  ? 'bg-white dark:bg-ink-700 text-rose-600 shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              सभी (All)
            </button>
          </div>
        </div>
      </div>

      {/* 3. AD FORMAT SUMMARY CARDS */}
      <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-disha-purple" />
              समर्थित विज्ञापन प्रारूप (Active Ad Formats)
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              प्रत्येक फॉर्मेट को व्यक्तिगत रूप से चालू या बंद करें
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Banner */}
          <div
            onClick={() => handleFormatToggle('banner')}
            className={`p-3.5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer select-none ${
              config.formats?.banner?.enabled
                ? 'bg-disha-purple/5 border-disha-purple/30 dark:border-disha-purple/40'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase text-slate-400">01. Banner</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  config.formats?.banner?.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <p className="text-xs font-black text-slate-900 dark:text-white">बैनर एड</p>
            <p className="text-[10px] text-slate-500">स्क्रीन के बॉटम में अडेप्टिव पट्टी</p>
            <div className="mt-2 text-[10px] font-bold text-disha-purple dark:text-disha-purple-light">
              {config.formats?.banner?.enabled ? 'सक्रिय (ON)' : 'निष्क्रिय (OFF)'}
            </div>
          </div>

          {/* Interstitial */}
          <div
            onClick={() => handleFormatToggle('interstitial')}
            className={`p-3.5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer select-none ${
              config.formats?.interstitial?.enabled
                ? 'bg-disha-purple/5 border-disha-purple/30 dark:border-disha-purple/40'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase text-slate-400">02. Interstitial</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  config.formats?.interstitial?.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <p className="text-xs font-black text-slate-900 dark:text-white">इंटरस्टीशियल</p>
            <p className="text-[10px] text-slate-500">क्विज़ रिजल्ट पर फुल-स्क्रीन</p>
            <div className="mt-2 text-[10px] font-bold text-disha-purple dark:text-disha-purple-light">
              {config.formats?.interstitial?.enabled ? 'सक्रिय (ON)' : 'निष्क्रिय (OFF)'}
            </div>
          </div>

          {/* Rewarded */}
          <div
            onClick={() => handleFormatToggle('rewarded')}
            className={`p-3.5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer select-none ${
              config.formats?.rewarded?.enabled
                ? 'bg-amber-500/5 border-amber-500/30 dark:border-amber-500/40'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase text-slate-400">03. Rewarded</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  config.formats?.rewarded?.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <p className="text-xs font-black text-slate-900 dark:text-white">रिवार्डेड वीडियो</p>
            <p className="text-[10px] text-slate-500">AI डाउट्स और PDF अनलॉक</p>
            <div className="mt-2 text-[10px] font-bold text-amber-600 dark:text-amber-400">
              {config.formats?.rewarded?.enabled ? 'सक्रिय (ON)' : 'निष्क्रिय (OFF)'}
            </div>
          </div>

          {/* App Open */}
          <div
            onClick={() => handleFormatToggle('appOpen')}
            className={`p-3.5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer select-none ${
              config.formats?.appOpen?.enabled
                ? 'bg-purple-500/5 border-purple-500/30 dark:border-purple-500/40'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase text-slate-400">04. App Open</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  config.formats?.appOpen?.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <p className="text-xs font-black text-slate-900 dark:text-white">ऐप ओपन एड</p>
            <p className="text-[10px] text-slate-500">ऐप खुलने या रीस्यूम होने पर</p>
            <div className="mt-2 text-[10px] font-bold text-purple-600 dark:text-purple-400">
              {config.formats?.appOpen?.enabled ? 'सक्रिय (ON)' : 'निष्क्रिय (OFF)'}
            </div>
          </div>

          {/* Native In-Feed */}
          <div
            onClick={() => handleFormatToggle('native')}
            className={`p-3.5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] cursor-pointer select-none ${
              config.formats?.native?.enabled
                ? 'bg-emerald-500/5 border-emerald-500/30 dark:border-emerald-500/40'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 opacity-60'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-black uppercase text-slate-400">05. Native Feed</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  config.formats?.native?.enabled ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>
            <p className="text-xs font-black text-slate-900 dark:text-white">नेटिव इन-फीड</p>
            <p className="text-[10px] text-slate-500">चैप्टर व टॉपिक लिस्ट के बीच</p>
            <div className="mt-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              {config.formats?.native?.enabled ? 'सक्रिय (ON)' : 'निष्क्रिय (OFF)'}
            </div>
          </div>
        </div>
      </div>

      {/* 4. PERFORMANCE & TIMEOUT SETTINGS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Ad Loading Timeout */}
        <div className="p-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-disha-purple" />
              Ad Loading Timeout
            </span>
            <span className="text-xs font-black text-disha-purple dark:text-disha-purple-light">
              {config.adLoadingTimeoutSeconds || 8} सेकंड
            </span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            कमजोर इंटरनेट पर छात्र का समय बचाने हेतु विज्ञापन लोड होने की अधिकतम समय-सीमा। समय पूरा होने पर ऐप सीधे आगे बढ़ जाएगा।
          </p>
          <input
            type="range"
            min="3"
            max="20"
            step="1"
            value={config.adLoadingTimeoutSeconds || 8}
            onChange={(e) => {
              onChange({
                ...config,
                adLoadingTimeoutSeconds: Number(e.target.value),
              });
            }}
            className="w-full accent-disha-purple cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>3s (फास्ट)</span>
            <span>8s (मानक)</span>
            <span>20s (धीमा)</span>
          </div>
        </div>

        {/* Ad Fallback */}
        <div className="p-4 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-purple-500" />
              आंतरिक Ad Fallback
            </span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                config.adFallbackEnabled ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            AdMob विज्ञापन उपलब्ध न होने या नो-फिल (No-Fill) की स्थिति में दिशा VIP पास का हाउस-बैनर स्वतः प्रदर्शित करें।
          </p>
          <button
            onClick={() => handleToggle('adFallbackEnabled')}
            className={`w-full py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer flex items-center justify-center gap-1.5 ${
              config.adFallbackEnabled
                ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
            }`}
          >
            {config.adFallbackEnabled ? 'हाउस बैनर फ़ॉलबैक सक्रिय' : 'फ़ॉलबैक बंद (खाली रखें)'}
          </button>
        </div>
      </div>
    </div>
  );
};
