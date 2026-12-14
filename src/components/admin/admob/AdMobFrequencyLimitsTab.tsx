import React from 'react';
import {
  Clock,
  Gauge,
  Sliders,
  AlertCircle,
  HelpCircle,
  Zap,
  Repeat,
} from 'lucide-react';
import { AdMobConfig, FrequencyControlConfig } from '../../../types/admob';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface AdMobFrequencyLimitsTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
}

export const AdMobFrequencyLimitsTab: React.FC<AdMobFrequencyLimitsTabProps> = ({
  config,
  onChange,
}) => {
  const freq = config.frequencyControl || {
    minInterstitialIntervalSeconds: 180,
    quizzesPerInterstitial: 2,
    maxInterstitialsPerDay: 6,
    maxInterstitialsPerSession: 3,
    maxTotalAdsPerDay: 25,
    maxRewardedAdsPerDay: 8,
    appOpenCooldownHours: 4,
    cooldownBetweenAdsSeconds: 60,
    requestTimeoutSeconds: 8,
  };

  const handleUpdate = (field: keyof FrequencyControlConfig, val: number) => {
    triggerHaptic('light');
    const updatedFreq = {
      ...freq,
      [field]: val,
    };
    onChange({
      ...config,
      frequencyControl: updatedFreq,
      // Keep legacy fields in sync
      interstitial: {
        ...config.interstitial,
        cooldownSeconds: updatedFreq.minInterstitialIntervalSeconds,
        frequencyEveryNQuizzes: updatedFreq.quizzesPerInterstitial,
      },
      appOpen: {
        ...config.appOpen,
        cooldownHours: updatedFreq.appOpenCooldownHours,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* HEADER CARD */}
      <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-[20px] bg-amber-500 text-white shrink-0 mt-0.5">
            <Gauge className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-black">
              डायनामिक फ्रीक्वेंसी कैपिंग और थ्रॉटलिंग (Frequency Capping)
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed font-medium">
              छात्रों के अध्ययन अनुभव को सुखद रखने के लिए विज्ञापनों की दर सीमित करें। इससे यूजर एंगेजमेंट बना रहता है और AdMob पॉलिसी उल्लंघन (Ad Spamming) का कोई खतरा नहीं रहता।
            </p>
          </div>
        </div>
      </div>

      {/* CONTROLS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* 1. Min Interstitial Interval */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-disha-purple" />
              इंटरस्टीशियल न्यूनतम अंतराल (Cooldown)
            </span>
            <span className="px-2.5 py-1 text-xs font-black rounded-lg bg-disha-purple/10 text-disha-purple-deep dark:text-[#C4B5FD]">
              {freq.minInterstitialIntervalSeconds} सेकंड ({Math.round(freq.minInterstitialIntervalSeconds / 60)} मिनट)
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            दो फुल-स्क्रीन विज्ञापनों के बीच आवश्यक न्यूनतम समय।
          </p>
          <input
            type="range"
            min="60"
            max="600"
            step="30"
            value={freq.minInterstitialIntervalSeconds}
            onChange={(e) => handleUpdate('minInterstitialIntervalSeconds', Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>60s (1 मिनट)</span>
            <span>180s (3 मिनट - अनुशंसित)</span>
            <span>600s (10 मिनट)</span>
          </div>
        </div>

        {/* 2. Quizzes Per Interstitial */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Repeat className="w-4 h-4 text-purple-500" />
              कितने क्विज़ के बाद Ad दिखे? (Frequency)
            </span>
            <span className="px-2.5 py-1 text-xs font-black rounded-lg bg-purple-500/10 text-purple-700 dark:text-purple-300">
              हर {freq.quizzesPerInterstitial} क्विज़ के बाद
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            छात्र द्वारा N क्विज़ सबमिट करने पर ही अगला इंटरस्टीशियल विज्ञापन योग्य होगा।
          </p>
          <div className="grid grid-cols-4 gap-2 pt-1">
            {[1, 2, 3, 5].map((num) => (
              <button
                key={num}
                onClick={() => handleUpdate('quizzesPerInterstitial', num)}
                className={`py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
                  freq.quizzesPerInterstitial === num
                    ? 'bg-disha-purple text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {num} {num === 1 ? 'क्विज़' : 'क्विज़'}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Daily Interstitial Cap */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-emerald-500" />
              अधिकतम दैनिक इंटरस्टीशियल (Daily Cap)
            </span>
            <span className="px-2.5 py-1 text-xs font-black rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              {freq.maxInterstitialsPerDay} प्रति छात्र/दिन
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            एक छात्र को 24 घंटे में अधिकतम कितने इंटरस्टीशियल दिखाए जा सकते हैं।
          </p>
          <input
            type="range"
            min="2"
            max="20"
            step="1"
            value={freq.maxInterstitialsPerDay}
            onChange={(e) => handleUpdate('maxInterstitialsPerDay', Number(e.target.value))}
            className="w-full accent-emerald-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>2 (न्यूनतम)</span>
            <span>6 (अनुशंसित)</span>
            <span>20 (अधिकतम)</span>
          </div>
        </div>

        {/* 4. Session Interstitial Cap */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500" />
              प्रति सेशन अधिकतम Ad (Session Cap)
            </span>
            <span className="px-2.5 py-1 text-xs font-black rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">
              {freq.maxInterstitialsPerSession} प्रति सेशन
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            एक बार ऐप खोलने से लेकर बंद करने तक की सीमा।
          </p>
          <input
            type="range"
            min="1"
            max="10"
            step="1"
            value={freq.maxInterstitialsPerSession}
            onChange={(e) => handleUpdate('maxInterstitialsPerSession', Number(e.target.value))}
            className="w-full accent-amber-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>1 (हल्का)</span>
            <span>3 (संतुलित)</span>
            <span>10 (अधिक)</span>
          </div>
        </div>

        {/* 5. App Open Cooldown */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-disha-purple" />
              ऐप ओपन Ad कूलडाउन (App Open Cooldown)
            </span>
            <span className="px-2.5 py-1 text-xs font-black rounded-lg bg-disha-purple/10 text-disha-purple-deep dark:text-[#C4B5FD]">
              {freq.appOpenCooldownHours} घंटे
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            ऐप रीस्यूम या दोबारा खोलने पर ऐप ओपन Ad दिखाने के बीच न्यूनतम समय।
          </p>
          <input
            type="range"
            min="1"
            max="12"
            step="1"
            value={freq.appOpenCooldownHours}
            onChange={(e) => handleUpdate('appOpenCooldownHours', Number(e.target.value))}
            className="w-full accent-indigo-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>1 घंटा</span>
            <span>4 घंटे (मानक)</span>
            <span>12 घंटे</span>
          </div>
        </div>

        {/* 6. Cooldown Between Any Ads */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-rose-500" />
              सामान्य विज्ञापनों के बीच कूलडाउन
            </span>
            <span className="px-2.5 py-1 text-xs font-black rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300">
              {freq.cooldownBetweenAdsSeconds} सेकंड
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed font-medium">
            किसी भी दो फुल-स्क्रीन विज्ञापनों (App Open, Interstitial) के बीच अनिवार्य विराम।
          </p>
          <input
            type="range"
            min="15"
            max="180"
            step="15"
            value={freq.cooldownBetweenAdsSeconds}
            onChange={(e) => handleUpdate('cooldownBetweenAdsSeconds', Number(e.target.value))}
            className="w-full accent-rose-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>15s</span>
            <span>60s (अनुशंसित)</span>
            <span>180s</span>
          </div>
        </div>
      </div>
    </div>
  );
};
