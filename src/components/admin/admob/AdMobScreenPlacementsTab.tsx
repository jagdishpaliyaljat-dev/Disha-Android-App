import React from 'react';
import {
  Layers,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Sparkles,
  AlertTriangle,
  Monitor,
} from 'lucide-react';
import { AdMobConfig, ScreenId, ScreenAdPlacement, PlacementPriority } from '../../../types/admob';
import { DEFAULT_ADMOB_CONFIG } from '../../../utils/admobService';
import { triggerHaptic } from '../../../utils/audioFeedback';

interface AdMobScreenPlacementsTabProps {
  config: AdMobConfig;
  onChange: (updated: AdMobConfig) => void;
  readOnly?: boolean;
}

interface ScreenMeta {
  id: ScreenId;
  nameHi: string;
  nameEn: string;
  category: 'core' | 'exam' | 'utility';
  isExamProtected?: boolean;
  description: string;
}

const SCREENS: ScreenMeta[] = [
  {
    id: 'home',
    nameHi: 'होम स्क्रीन (Home Dashboard)',
    nameEn: 'Home Screen',
    category: 'core',
    description: 'ऐप का मुख्य डैशबोर्ड, जहां छात्र विषय और PYQ बैंक चुनते हैं।',
  },
  {
    id: 'subjects',
    nameHi: 'विषय चयन स्क्रीन (Subjects)',
    nameEn: 'Subjects Screen',
    category: 'core',
    description: 'राजस्थान इतिहास, भूगोल, राजव्यवस्था इत्यादि विषयों की सूची।',
  },
  {
    id: 'chapters',
    nameHi: 'अध्याय स्क्रीन (Chapters)',
    nameEn: 'Chapters Screen',
    category: 'core',
    description: 'विषय के अंतर्गत अध्यायों की सूची व PYQ संख्या।',
  },
  {
    id: 'topics',
    nameHi: 'टॉपिक स्क्रीन (Topics)',
    nameEn: 'Topics Screen',
    category: 'core',
    description: 'अध्याय के अंतर्गत उप-विषय और टॉपिक टेस्ट्स।',
  },
  {
    id: 'pyq_practice',
    nameHi: 'PYQ अभ्यास स्क्रीन (Active PYQ Practice)',
    nameEn: 'PYQ Practice Screen',
    category: 'exam',
    isExamProtected: true,
    description: 'छात्र सक्रिय रूप से परीक्षा प्रश्न पढ़ रहे हैं और उत्तर दे रहे हैं।',
  },
  {
    id: 'mcq_practice',
    nameHi: 'MCQ टेस्ट स्क्रीन (Active MCQ Session)',
    nameEn: 'MCQ Practice Screen',
    category: 'exam',
    isExamProtected: true,
    description: 'लाइव टाइमर और OMR मोड में सक्रिय टेस्ट परीक्षा स्क्रीन।',
  },
  {
    id: 'test_result',
    nameHi: 'टेस्ट परिणाम स्क्रीन (Test Result & Scorecard)',
    nameEn: 'Test Result Screen',
    category: 'exam',
    description: 'टेस्ट सबमिट होने के बाद स्कोरकार्ड, रैंक और समाधान स्क्रीन।',
  },
  {
    id: 'mistake_bank',
    nameHi: 'मिस्टेक बैंक (Mistake Bank)',
    nameEn: 'Mistake Bank',
    category: 'utility',
    description: 'छात्रों द्वारा गलत किए गए प्रश्नों का रिवीज़न बैंक।',
  },
  {
    id: 'bookmarks',
    nameHi: 'बुकमार्क्स (Saved Bookmarks)',
    nameEn: 'Bookmarks Screen',
    category: 'utility',
    description: 'छात्रों द्वारा सेव किए गए महत्वपूर्ण प्रश्नों का संकलन।',
  },
  {
    id: 'pdf_viewer',
    nameHi: 'PDF डाउनलोड व व्यूअर (PDF Download)',
    nameEn: 'PDF Viewer Screen',
    category: 'utility',
    description: 'PYQ पेपर्स व समाधान PDF डाउनलोड व पठन स्क्रीन।',
  },
];

export const AdMobScreenPlacementsTab: React.FC<AdMobScreenPlacementsTabProps> = ({
  config,
  onChange,
  readOnly = false,
}) => {
  const placements: Record<ScreenId, ScreenAdPlacement> = {
    ...DEFAULT_ADMOB_CONFIG.screenPlacements,
    ...(config.screenPlacements || {}),
  };

  const handleScreenToggle = (screenId: ScreenId, field: keyof ScreenAdPlacement) => {
    if (readOnly) return;
    triggerHaptic('light');
    const currentScreen = placements[screenId] || { enabled: true };
    const updatedScreen: ScreenAdPlacement = {
      ...currentScreen,
      [field]: !currentScreen[field],
    };

    const updatedPlacements: Record<ScreenId, ScreenAdPlacement> = {
      ...placements,
      [screenId]: updatedScreen,
    };

    onChange({
      ...config,
      screenPlacements: updatedPlacements,
    });
  };

  const handleFieldChange = (
    screenId: ScreenId,
    field: 'priority' | 'fallbackBehavior',
    value: any
  ) => {
    if (readOnly) return;
    triggerHaptic('light');
    const currentScreen = placements[screenId] || { enabled: true };
    onChange({
      ...config,
      screenPlacements: {
        ...placements,
        [screenId]: {
          ...currentScreen,
          [field]: value,
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. EDUCATIONAL INTEGRITY SHIELD BANNER */}
      <div className="p-4 rounded-3xl bg-disha-purple/10 border border-disha-purple/20 text-[#4C1D95] dark:text-[#DDD6FE]">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-[20px] bg-disha-purple text-white shrink-0 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-black flex items-center gap-2">
              परीक्षा अनुभव सुरक्षा गारंटी (Student Exam Integrity Rule)
              <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-[#DDD6FE] text-[#4C1D95] dark:bg-[#4C1D95]/60 dark:text-[#DDD6FE]">
                Non-Disruptive
              </span>
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
              सक्रिय परीक्षा (Active PYQ & MCQ Practice) के दौरान इंटरस्टीशियल विज्ञापन दिखाना सख्त वर्जित है। छात्र जब एकाग्रता से प्रश्न पढ़ रहे हों या टेस्ट दे रहे हों, तब कोई भी विज्ञापन नहीं दिखाया जाएगा। विज्ञापन केवल रिजल्ट आने के बाद या सामान्य लिस्ट स्क्रीन पर ही दिखाए जा सकते हैं।
            </p>
          </div>
        </div>
      </div>

      {/* 2. SCREEN-WISE PLACEMENT TABLE */}
      <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-disha-purple" />
              स्क्रीन-वाइज विज्ञापन विन्यास (Screen-wise Placement Matrix)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              प्रत्येक स्क्रीन के लिए बैनर, नेटिव और इंटरस्टीशियल प्रारूप अलग-अलग निर्धारित करें।
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700/60 text-[11px] font-black text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-3">स्क्रीन नाम</th>
                <th className="py-3 px-3 text-center">मास्टर स्विच</th>
                <th className="py-3 px-3 text-center">प्राथमिकता (Priority)</th>
                <th className="py-3 px-3 text-center">बैनर (Banner)</th>
                <th className="py-3 px-3 text-center">नेटिव फीड (Native)</th>
                <th className="py-3 px-3 text-center">इंटरस्टीशियल</th>
                <th className="py-3 px-3 text-center">फ़ॉलबैक</th>
                <th className="py-3 px-3 text-right">सुरक्षा स्थिति</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {SCREENS.map((s) => {
                const placement = placements[s.id] || { enabled: true };
                return (
                  <tr
                    key={s.id}
                    className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors ${
                      !placement.enabled ? 'opacity-50' : ''
                    }`}
                  >
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {s.nameHi}
                      </div>
                      <div className="text-[10px] text-slate-500 font-medium">
                        {s.description}
                      </div>
                    </td>

                    {/* Master Screen Toggle */}
                    <td className="py-3 px-3 text-center">
                      <button
                        disabled={readOnly}
                        onClick={() => handleScreenToggle(s.id, 'enabled')}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-ui cursor-pointer disabled:cursor-not-allowed ${
                          placement.enabled
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {placement.enabled ? 'चालू (ON)' : 'बंद (OFF)'}
                      </button>
                    </td>

                    {/* Priority Selector */}
                    <td className="py-3 px-3 text-center">
                      <select
                        disabled={readOnly || !placement.enabled}
                        value={placement.priority || (s.id === 'home' || s.id === 'test_result' ? 'HIGH' : 'MEDIUM')}
                        onChange={(e) => handleFieldChange(s.id, 'priority', e.target.value as PlacementPriority)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      >
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </td>

                    {/* Banner Toggle */}
                    <td className="py-3 px-3 text-center">
                      <button
                        disabled={readOnly || !placement.enabled}
                        onClick={() => handleScreenToggle(s.id, 'banner')}
                        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-ui cursor-pointer disabled:cursor-not-allowed ${
                          placement.banner
                            ? 'bg-purple-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                        }`}
                        title="Toggle Banner Ad"
                      >
                        {placement.banner ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </button>
                    </td>

                    {/* Native Toggle */}
                    <td className="py-3 px-3 text-center">
                      <button
                        disabled={readOnly || !placement.enabled}
                        onClick={() => handleScreenToggle(s.id, 'native')}
                        className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-ui cursor-pointer disabled:cursor-not-allowed ${
                          placement.native
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                        }`}
                        title="Toggle Native Feed Ad"
                      >
                        {placement.native ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                      </button>
                    </td>

                    {/* Interstitial Toggle */}
                    <td className="py-3 px-3 text-center">
                      {s.isExamProtected ? (
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20"
                          title="Locked for exam integrity"
                        >
                          सुरक्षित (Locked OFF)
                        </span>
                      ) : (
                        <button
                          disabled={readOnly || !placement.enabled}
                          onClick={() => handleScreenToggle(s.id, 'interstitial')}
                          className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition-ui cursor-pointer disabled:cursor-not-allowed ${
                            placement.interstitial
                              ? 'bg-disha-purple text-white shadow-xs'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                          }`}
                          title="Toggle Interstitial Ad"
                        >
                          {placement.interstitial ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                        </button>
                      )}
                    </td>

                    {/* Fallback Selector */}
                    <td className="py-3 px-3 text-center">
                      <select
                        disabled={readOnly || !placement.enabled}
                        value={placement.fallbackBehavior || 'house_vip'}
                        onChange={(e) => handleFieldChange(s.id, 'fallbackBehavior', e.target.value)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                      >
                        <option value="house_vip">VIP House Ad</option>
                        <option value="collapse">Collapse Space</option>
                        <option value="none">No Fallback</option>
                      </select>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-3 text-right">
                      {s.isExamProtected ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          🛡️ परीक्षा सुरक्षित
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-medium">
                          सामान्य स्क्रीन
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
