import React, { useState } from "react";
import {
  Eye,
  Shield,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  Crown,
  BookOpen,
  Download,
  Trophy,
  Swords,
  Flame,
  ArrowRight,
  Zap,
} from "lucide-react";
import { UserProfile } from "../../../types";
import { canAccess, AccessCheckResult } from "../../../services/payment/featureAccessService";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

type StudentPersona = "free" | "vip_monthly" | "vip_yearly" | "expired" | "new_user";

const SIMULATED_FEATURES = [
  { key: "pyq_practice", title: "PYQ Practice (विगत वर्ष प्रश्न)", icon: BookOpen },
  { key: "mcq_practice", title: "MCQ Practice (सामान्य अभ्यास)", icon: BookOpen },
  { key: "topic_tests", title: "Topic Tests (टॉपिक टेस्ट्स)", icon: Zap },
  { key: "chapter_tests", title: "Chapter Tests (अध्याय टेस्ट्स)", icon: Zap },
  { key: "subject_tests", title: "Subject Tests (सब्जेक्ट टेस्ट्स)", icon: Zap },
  { key: "mock_tests", title: "Mock Tests (लाइव मॉक टेस्ट)", icon: Trophy },
  { key: "full_length_tests", title: "Full-Length Tests (परीक्षा सिमुलेटर)", icon: Trophy },
  { key: "mistake_bank", title: "Mistake Bank (गलत प्रश्न रिवीज़न)", icon: Flame },
  { key: "bookmarks", title: "Bookmarks (सहेजे गए प्रश्न)", icon: BookOpen },
  { key: "revision_tracker", title: "Revision Tracker (रिवीज़न ट्रैकर)", icon: Sparkles },
  { key: "test_history", title: "Test History (टेस्ट इतिहास)", icon: Trophy },
  { key: "performance_analytics", title: "Performance Analytics (हीटमैप)", icon: Sparkles },
  { key: "state_merit_rank", title: "State Merit Rank (मेरिट रैंक)", icon: Trophy },
  { key: "ai_tutor", title: "Disha AI Tutor (AI डाउट सॉल्वर)", icon: Sparkles },
  { key: "live_battle", title: "Live Battle (1v1 मुकाबला)", icon: Swords },
  { key: "pdf_export", title: "PDF Export (पेपर डाउनलोड)", icon: Download },
  { key: "ad_free", title: "Ad-Free (विज्ञापन-मुक्त)", icon: Shield },
];

export const PreviewStudentExperienceTab: React.FC = () => {
  const [persona, setPersona] = useState<StudentPersona>("free");
  const [selectedFeature, setSelectedFeature] = useState<string>("mock_tests");
  const [simulatedUsageToday, setSimulatedUsageToday] = useState<number>(0);

  // Generate synthetic profile based on persona
  const mockProfile: UserProfile = {
    id: "simulated_student_123",
    email: "student@example.com",
    name: "रोहित शर्मा",
    displayName: "रोहित शर्मा (छात्र सिमुलेशन)",
    role: "student",
    createdAt: new Date().toISOString(),
    isPremium: persona === "vip_monthly" || persona === "vip_yearly",
    premiumPlan: persona === "vip_yearly" ? "yearly" : persona === "vip_monthly" ? "monthly" : undefined,
    premiumUntil:
      persona === "vip_monthly"
        ? new Date(Date.now() + 25 * 86400000).toISOString()
        : persona === "vip_yearly"
        ? new Date(Date.now() + 320 * 86400000).toISOString()
        : persona === "expired"
        ? new Date(Date.now() - 5 * 86400000).toISOString()
        : undefined,
  };

  const accessResult: AccessCheckResult = canAccess(selectedFeature, mockProfile);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-[20px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Eye className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800 dark:text-white">
              छात्र अनुभव सिमुलेटर (Preview Student Experience)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              वास्तविक डेटाबेस खातों को प्रभावित किए बिना देखें कि मुफ़्त, VIP, या समाप्त वैधता वाले छात्र को ऐप कैसा दिखाई देता है।
            </p>
          </div>
        </div>
      </div>

      {/* Persona Selector Tabs */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
          छात्र पर्सोना चुनें (Select Student Persona):
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { id: "free", label: "मुफ़्त छात्र (Free Student)", icon: BookOpen },
            { id: "vip_monthly", label: "1 माह VIP (Monthly VIP)", icon: Crown },
            { id: "vip_yearly", label: "1 वर्ष VIP (Yearly Super)", icon: Sparkles },
            { id: "expired", label: "समाप्त वैधता (Expired Plan)", icon: AlertTriangle },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => {
                triggerHaptic("light");
                setPersona(item.id as any);
              }}
              className={`p-3 rounded-[20px] border text-xs font-bold flex items-center gap-2 cursor-pointer transition-[border-color,background-color,box-shadow,transform] ${
                persona === item.id
                  ? "bg-violet-600 text-white border-violet-600 shadow-md shadow-violet-500/20"
                  : "bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Simulator Playground Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left: Feature Selector List */}
        <div className="md:col-span-1 p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-2 max-h-[500px] overflow-y-auto no-scrollbar">
          <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
            टेस्ट करने हेतु फ़ीचर चुनें:
          </h3>
          {SIMULATED_FEATURES.map((feat) => {
            const check = canAccess(feat.key, mockProfile);
            const isSelected = selectedFeature === feat.key;

            return (
              <button
                key={feat.key}
                onClick={() => {
                  triggerHaptic("light");
                  setSelectedFeature(feat.key);
                }}
                className={`w-full p-2.5 rounded-[20px] flex items-center justify-between text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? "bg-violet-500/15 border border-violet-500/40 text-violet-700 dark:text-violet-300 font-bold"
                    : "hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <feat.icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{feat.title}</span>
                </div>
                {check.allowed ? (
                  <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">
                    खुला
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-600 text-[10px] font-bold">
                    लॉक 🔒
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Live Simulated Student View */}
        <div className="md:col-span-2 p-6 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-6">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              <span>लाइव सिमुलेशन परिणाम:</span>
              <span className="text-violet-600 dark:text-violet-400 font-mono">
                {selectedFeature}
              </span>
            </div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              {SIMULATED_FEATURES.find((f) => f.key === selectedFeature)?.title}
            </h3>
          </div>

          {/* Access Banner */}
          {accessResult.allowed ? (
            <div className="p-5 rounded-[20px] bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 space-y-2 animate-in fade-in">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>एक्सेस अनुमत (Access Granted)</span>
              </div>
              <p className="text-xs text-emerald-600/90 dark:text-emerald-400/90">
                वर्तमान छात्र पर्सोना ({persona}) के पास इस फ़ीचर का पूर्ण उपयोग करने की अनुमति है।
                {accessResult.remainingToday !== undefined && (
                  <span className="block mt-1 font-bold">
                    दैनिक शेष सीमा: {accessResult.remainingToday} / {accessResult.dailyLimit}
                  </span>
                )}
              </p>
            </div>
          ) : (
            <div className="p-5 rounded-[20px] bg-gradient-to-b from-amber-500/10 to-rose-500/10 border border-amber-500/30 text-slate-800 dark:text-white space-y-4 animate-in fade-in">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-600 dark:text-amber-400">
                <Lock className="w-5 h-5" />
                <span>फ़ीचर लॉक है (Feature Locked — Paywall Triggered)</span>
              </div>

              <div className="p-4 rounded-xl bg-white/70 dark:bg-black/30 border border-white/20 text-xs">
                <div className="font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  छात्र को दिखने वाला संदेश (Student Notice):
                </div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {accessResult.message || "यह सुविधा VIP पास में शामिल है।"}
                </div>
              </div>

              {/* Simulated Paywall Action */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-semibold text-slate-500">अपग्रेड आवश्यक:</span>
                <button
                  type="button"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-violet-600 text-white text-xs font-bold shadow-md shadow-violet-500/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>VIP पास अनलॉक करें (Unlock VIP)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
