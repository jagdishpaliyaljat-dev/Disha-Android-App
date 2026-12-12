import React from 'react';
import {
  Shield,
  ShieldCheck,
  CheckCircle2,
  FileText,
  ExternalLink,
  Users,
  Lock,
  Globe,
} from 'lucide-react';
import { AdMobConfig, PrivacyComplianceConfig } from '../../../types/admob';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface AdMobPrivacyComplianceTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
}

export const AdMobPrivacyComplianceTab: React.FC<AdMobPrivacyComplianceTabProps> = ({
  config,
  onChange,
}) => {
  const privacy = config.privacyCompliance || {
    umpEnabled: true,
    tagForChildDirectedTreatment: false,
    tagForUnderAgeOfConsent: false,
    maxAdContentRating: 'PG',
    nonPersonalizedAdsOnly: false,
    privacyPolicyUrl: 'https://dishapyq.online/privacy-policy',
  };

  const handleUpdate = (field: keyof PrivacyComplianceConfig, val: any) => {
    triggerHaptic('light');
    const updatedPrivacy = {
      ...privacy,
      [field]: val,
    };

    onChange({
      ...config,
      privacyCompliance: updatedPrivacy,
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. HEADER CARD */}
      <div className="p-4 rounded-3xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-900 dark:text-indigo-200">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-[20px] bg-indigo-600 text-white shrink-0 mt-0.5">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-black">
              Google गोपनीयता और नीति अनुपालन (Privacy & Policy Compliance)
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed font-medium">
              Google AdMob और Play Store नीतियों के पूर्ण अनुपालन के लिए UMP सहमति, COPPA और सामग्री रेटिंग विन्यास।
            </p>
          </div>
        </div>
      </div>

      {/* 2. COMPLIANCE CONTROLS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* UMP Consent */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-500" />
              <span className="text-xs font-black text-slate-900 dark:text-white">
                Google UMP (User Messaging Platform)
              </span>
            </div>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                privacy.umpEnabled ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            यूरोपीय संघ (EEA) व अन्य क्षेत्रों के छात्रों हेतु GDPR व गोपनीयता सहमति फॉर्म स्वतः प्रस्तुत करें।
          </p>
          <button
            onClick={() => handleUpdate('umpEnabled', !privacy.umpEnabled)}
            className={`w-full py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              privacy.umpEnabled
                ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            {privacy.umpEnabled ? 'UMP सहमति सक्रिय (Recommended)' : 'UMP सहमति निष्क्रिय'}
          </button>
        </div>

        {/* Max Content Rating */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-purple-500" />
              <span className="text-xs font-black text-slate-900 dark:text-white">
                अधिकतम विज्ञापन रेटिंग (Max Content Rating)
              </span>
            </div>
            <span className="px-2 py-0.5 text-xs font-black rounded bg-purple-500/10 text-purple-700 dark:text-purple-300">
              {privacy.maxAdContentRating}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            शैक्षणिक वातावरण के अनुरूप विज्ञापन सामग्री की अधिकतम सीमा (PG = Parental Guidance).
          </p>
          <div className="grid grid-cols-4 gap-2 pt-1">
            {(['G', 'PG', 'T', 'MA'] as const).map((rating) => (
              <button
                key={rating}
                onClick={() => handleUpdate('maxAdContentRating', rating)}
                className={`py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  privacy.maxAdContentRating === rating
                    ? 'bg-[#7045D8] text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {rating}
              </button>
            ))}
          </div>
        </div>

        {/* COPPA Child Directed */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-500" />
              <span className="text-xs font-black text-slate-900 dark:text-white">
                COPPA Child-Directed Treatment
              </span>
            </div>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                privacy.tagForChildDirectedTreatment ? 'bg-amber-500' : 'bg-slate-400'
              }`}
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            दिशा PYQ प्रतियोगी परीक्षा (16+ आयु वर्ग) ऐप है। अतः इसे 'False' (सामान्य दर्शक) रखें।
          </p>
          <button
            onClick={() =>
              handleUpdate(
                'tagForChildDirectedTreatment',
                !privacy.tagForChildDirectedTreatment
              )
            }
            className={`w-full py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              privacy.tagForChildDirectedTreatment
                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
            }`}
          >
            {privacy.tagForChildDirectedTreatment
              ? 'Child-Directed: True'
              : 'General Audience: False (अनुशंसित)'}
          </button>
        </div>

        {/* Non-Personalized Ads */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-black text-slate-900 dark:text-white">
                Non-Personalized Ads Only
              </span>
            </div>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                privacy.nonPersonalizedAdsOnly ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
          </div>
          <p className="text-xs text-slate-500 font-medium">
            यदि चालू किया जाए तो छात्र ट्रैकिंग बंद रहेगी और केवल सामान्य संदर्भ-आधारित विज्ञापन दिखेंगे।
          </p>
          <button
            onClick={() =>
              handleUpdate(
                'nonPersonalizedAdsOnly',
                !privacy.nonPersonalizedAdsOnly
              )
            }
            className={`w-full py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              privacy.nonPersonalizedAdsOnly
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            {privacy.nonPersonalizedAdsOnly
              ? 'केवल गैर-व्यक्तिगत विज्ञापन (NPA)'
              : 'मानक व्यक्तिगत विज्ञापन'}
          </button>
        </div>
      </div>

      {/* 3. PRIVACY POLICY URL */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-2.5">
        <label className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#7045D8]" />
          गोपनीयता नीति URL (Privacy Policy Link)
        </label>
        <div className="flex items-center gap-2">
          <input
            type="url"
            value={privacy.privacyPolicyUrl}
            onChange={(e) => handleUpdate('privacyPolicyUrl', e.target.value.trim())}
            placeholder="https://dishapyq.online/privacy-policy"
            className="flex-1 px-4 py-2.5 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#7045D8]"
          />
          <a
            href={privacy.privacyPolicyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
            title="Open Link"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* 4. POLICY CHECKLIST */}
      <div className="p-5 rounded-3xl bg-emerald-500/5 border border-emerald-500/20 space-y-3">
        <h4 className="text-xs font-black text-emerald-900 dark:text-emerald-300 uppercase tracking-wider flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          AdMob नीति अनुपालन चेकलिस्ट (Verified Compliance)
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>परीक्षा प्रश्नों के ऊपर कोई भी ओवरलैपिंग विज्ञापन नहीं</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>गलती से क्लिक होने वाले ट्रैप बटन (Accidental Traps) शून्य</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>रिवार्डेड वीडियो छात्र की स्पष्ट सहमति से ही शुरू होता है</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>VIP पेड छात्रों के लिए 100% शून्य विज्ञापन अनुभव लागू</span>
          </div>
        </div>
      </div>
    </div>
  );
};
