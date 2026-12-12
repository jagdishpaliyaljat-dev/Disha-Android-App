import React from 'react';
import {
  Gift,
  Award,
  Sparkles,
  ShieldCheck,
  FileDown,
  Clock,
  History,
  CheckCircle2,
} from 'lucide-react';
import { AdMobConfig, RewardType } from '../../../types/admob';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface AdMobRewardedEconomyTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
}

export const AdMobRewardedEconomyTab: React.FC<AdMobRewardedEconomyTabProps> = ({
  config,
  onChange,
}) => {
  const economy = config.rewardedConfig || {
    defaultRewardType: 'ai_doubts',
    rewards: {
      ai_doubts: { labelHi: '5 दिशा AI डाउट्स', amount: 5, dailyLimit: 4 },
      mock_test_pass: { labelHi: '1 मॉक टेस्ट पास', amount: 1, dailyLimit: 2 },
      pdf_download: { labelHi: '1 PDF डाउनलोड अनलॉक', amount: 1, dailyLimit: 5 },
      ad_free_hour: { labelHi: '1 घंटा Ad-Free अनुभव', amount: 1, dailyLimit: 1 },
    },
  };

  const handleRewardUpdate = (
    type: RewardType,
    field: 'amount' | 'dailyLimit',
    val: number
  ) => {
    triggerHaptic('light');
    const updatedRewards = {
      ...economy.rewards,
      [type]: {
        ...economy.rewards[type],
        [field]: val,
      },
    };

    onChange({
      ...config,
      rewardedConfig: {
        ...economy,
        rewards: updatedRewards,
      },
      // Keep legacy rewarded count aligned
      rewarded: {
        ...config.rewarded,
        rewardDoubtsCount:
          type === 'ai_doubts' && field === 'amount'
            ? val
            : config.rewarded?.rewardDoubtsCount || 5,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. HEADER CARD */}
      <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-[20px] bg-amber-500 text-white shrink-0 mt-0.5">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-black">
              रिवार्डेड वीडियो छात्र अर्थव्यवस्था (Rewarded Video Economy)
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed font-medium">
              छात्र अपनी स्वेच्छा से 15-30 सेकंड का प्रायोजित वीडियो देखकर अतिरिक्त AI डाउट्स या टेस्ट अनलॉक कर सकते हैं। यह कभी भी अनिवार्य नहीं है और टेस्ट के बीच में कभी नहीं आता।
            </p>
          </div>
        </div>
      </div>

      {/* 2. REWARD TYPES GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* AI Doubts */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">Disha AI Tutor डाउट्स</span>
            </div>
            <span className="text-[10px] font-black uppercase text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded-md">
              AI Doubts
            </span>
          </div>

          <p className="text-xs text-slate-500 font-medium">
            1 रिवार्डेड वीडियो देखने पर छात्र को मिलने वाले अतिरिक्त AI संदेह समाधान क्रेडिट।
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">क्रेडिट प्रति वीडियो</label>
              <input
                type="number"
                min="1"
                max="20"
                value={economy.rewards.ai_doubts?.amount || 5}
                onChange={(e) => handleRewardUpdate('ai_doubts', 'amount', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">दैनिक अधिकतम सीमा</label>
              <input
                type="number"
                min="1"
                max="10"
                value={economy.rewards.ai_doubts?.dailyLimit || 4}
                onChange={(e) => handleRewardUpdate('ai_doubts', 'dailyLimit', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
        </div>

        {/* Mock Test Pass */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Award className="w-4 h-4" />
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">फुल-लेंथ मॉक टेस्ट पास</span>
            </div>
            <span className="text-[10px] font-black uppercase text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-md">
              Test Pass
            </span>
          </div>

          <p className="text-xs text-slate-500 font-medium">
            फ्री छात्रों के लिए वीडियो देखने पर 1 अतिरिक्त RPSC या CET मॉक टेस्ट अनलॉक।
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">पास प्रति वीडियो</label>
              <input
                type="number"
                min="1"
                max="5"
                value={economy.rewards.mock_test_pass?.amount || 1}
                onChange={(e) => handleRewardUpdate('mock_test_pass', 'amount', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">दैनिक अधिकतम सीमा</label>
              <input
                type="number"
                min="1"
                max="5"
                value={economy.rewards.mock_test_pass?.dailyLimit || 2}
                onChange={(e) => handleRewardUpdate('mock_test_pass', 'dailyLimit', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
        </div>

        {/* PDF Download */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <FileDown className="w-4 h-4" />
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">PDF एक्सपोर्ट अनलॉक</span>
            </div>
            <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
              PDF Export
            </span>
          </div>

          <p className="text-xs text-slate-500 font-medium">
            फ्री छात्रों के लिए 1 रिवार्डेड वीडियो देखकर समाधान सहित PDF डाउनलोड करना।
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">डाउनलोड प्रति वीडियो</label>
              <input
                type="number"
                min="1"
                max="5"
                value={economy.rewards.pdf_download?.amount || 1}
                onChange={(e) => handleRewardUpdate('pdf_download', 'amount', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">दैनिक अधिकतम सीमा</label>
              <input
                type="number"
                min="1"
                max="10"
                value={economy.rewards.pdf_download?.dailyLimit || 5}
                onChange={(e) => handleRewardUpdate('pdf_download', 'dailyLimit', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
        </div>

        {/* 1-Hour Ad-Free Pass */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-sm font-black text-slate-900 dark:text-white">1 घंटा Ad-Free अनुभव</span>
            </div>
            <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md">
              Ad-Free Hour
            </span>
          </div>

          <p className="text-xs text-slate-500 font-medium">
            1 वीडियो देखकर अगले 60 मिनट के लिए पूरे ऐप में सभी विज्ञापनों को म्यूट करना।
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">घंटे प्रति वीडियो</label>
              <input
                type="number"
                min="1"
                max="3"
                value={economy.rewards.ad_free_hour?.amount || 1}
                onChange={(e) => handleRewardUpdate('ad_free_hour', 'amount', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 block mb-1">दैनिक अधिकतम सीमा</label>
              <input
                type="number"
                min="1"
                max="3"
                value={economy.rewards.ad_free_hour?.dailyLimit || 1}
                onChange={(e) => handleRewardUpdate('ad_free_hour', 'dailyLimit', Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3. ANTI-FRAUD VERIFICATION BADGE */}
      <div className="p-4 rounded-[20px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <div>
            <h5 className="text-xs font-black">Duplicate Claim Prevention & Transaction Token Security</h5>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              प्रत्येक रिवार्ड आधिकारिक SDK कॉलबैक और यूनिक ट्रांजैक्शन टोकन के साथ सुरक्षित है। रीप्ले या फ्रॉड क्लेम पूरी तरह ब्लॉक हैं।
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 text-[10px] font-black rounded-lg bg-emerald-600 text-white shrink-0">
          सक्रिय (Active)
        </span>
      </div>
    </div>
  );
};
