import React, { useState } from "react";
import {
  Shield,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCw,
  Save,
  Search,
  Filter,
  Sliders,
  Sparkles,
  Swords,
  Trophy,
  BookOpen,
  Download,
  Power,
  Edit2,
  HelpCircle,
  Zap,
  Crown,
} from "lucide-react";
import { FeatureMatrixRule, FeatureAccessLevel, FeatureCategory } from "../../../types/planManagement";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

interface FeaturePermissionMatrixTabProps {
  matrix: FeatureMatrixRule[];
  onSave: (rules: FeatureMatrixRule[]) => Promise<boolean>;
}

const CATEGORY_TABS: { id: "all" | FeatureCategory; label: string }[] = [
  { id: "all", label: "सभी फ़ीचर्स (All 21)" },
  { id: "practice", label: "अभ्यास (Practice)" },
  { id: "tests", label: "टेस्ट्स (Tests)" },
  { id: "analytics", label: "एनालिटिक्स व रैंक (Analytics)" },
  { id: "tools", label: "स्मार्ट टूल्स व AI (Tools)" },
  { id: "general", label: "सामान्य (General)" },
];

export const FeaturePermissionMatrixTab: React.FC<FeaturePermissionMatrixTabProps> = ({
  matrix,
  onSave,
}) => {
  const [rules, setRules] = useState<FeatureMatrixRule[]>(() => [...matrix]);
  const isDirtyRef = React.useRef(false);
  const [selectedCategory, setSelectedCategory] = useState<"all" | FeatureCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editingMsgKey, setEditingMsgKey] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isDirtyRef.current) {
      setRules([...matrix]);
    }
  }, [matrix]);

  const filteredRules = rules.filter((r) => {
    if (selectedCategory !== "all" && r.category !== selectedCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.titleHi.toLowerCase().includes(q) ||
        r.titleEn.toLowerCase().includes(q) ||
        r.featureKey.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleLevelChange = (key: string, level: FeatureAccessLevel) => {
    triggerHaptic("light");
    isDirtyRef.current = true;
    setRules((prev) =>
      prev.map((r) => {
        if (r.featureKey !== key) return r;
        return {
          ...r,
          accessLevel: level,
          dailyLimit: level === "free" ? null : level === "premium" ? (r.dailyLimit ?? 0) : (r.dailyLimit ?? 5),
          upgradeRequired: level === "premium" || (level === "both" && (r.dailyLimit ?? 0) > 0),
        };
      })
    );
  };

  const handleDailyLimitChange = (key: string, val: string) => {
    isDirtyRef.current = true;
    const num = val === "" ? null : Number(val);
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, dailyLimit: num } : r))
    );
  };

  const handleMonthlyLimitChange = (key: string, val: string) => {
    isDirtyRef.current = true;
    const num = val === "" ? null : Number(val);
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, monthlyLimit: num } : r))
    );
  };

  const handleToggleUpgradeRequired = (key: string) => {
    triggerHaptic("light");
    isDirtyRef.current = true;
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, upgradeRequired: !r.upgradeRequired } : r))
    );
  };

  const handleToggleStatus = (key: string) => {
    triggerHaptic("medium");
    isDirtyRef.current = true;
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, isEnabled: !r.isEnabled } : r))
    );
  };

  const handleLockMessageChange = (key: string, msg: string) => {
    isDirtyRef.current = true;
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, customLockMessage: msg } : r))
    );
  };

  // Quick Presets
  const applyPreset = (preset: "default" | "promo" | "strict_vip") => {
    triggerHaptic("medium");
    playClickSound();
    isDirtyRef.current = true;

    if (preset === "promo") {
      // Everything free with generous limits
      setRules((prev) =>
        prev.map((r) => ({
          ...r,
          accessLevel: "both",
          dailyLimit: r.dailyLimit !== null ? 100 : null,
          monthlyLimit: null,
          upgradeRequired: false,
        }))
      );
    } else if (preset === "strict_vip") {
      // Lock all premium modules strictly to 0 daily limits
      setRules((prev) =>
        prev.map((r) => {
          if (["mock_tests", "full_length_tests", "chapter_tests", "subject_tests", "ai_tutor", "pdf_export", "state_merit_rank", "ad_free", "mistake_bank", "pyq_solutions"].includes(r.featureKey)) {
            return {
              ...r,
              accessLevel: "premium",
              dailyLimit: 0,
              monthlyLimit: 0,
              upgradeRequired: true,
            };
          }
          return r;
        })
      );
    }
  };

  const handleSave = async () => {
    triggerHaptic("medium");
    playClickSound();
    setIsSaving(true);
    setSaveSuccess(false);
    setSaveError(null);

    try {
      const success = await onSave(rules);
      if (success) {
        isDirtyRef.current = false;
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3500);
      } else {
        setSaveError("Failed to save feature permission matrix to cloud. Please try again.");
      }
    } catch (err: any) {
      setSaveError(err?.message || "Failed to save feature permission matrix.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Actions */}
      <div className="p-4 rounded-3xl border border-[#0E5A46]/20 flex items-center justify-end gap-2 flex-wrap">
        {/* Presets */}
        <button
          onClick={() => applyPreset("promo")}
          className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#EAF2EF] text-[#0E5A46] hover:bg-[#EAF2EF] transition-ui cursor-pointer"
          title="Temporarily make features free for promotions"
        >
          🎁 प्रोमो मोड (Promo Mode)
        </button>
        <button
          onClick={() => applyPreset("strict_vip")}
          className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#FBF2E1] text-[#9E6312] hover:bg-[#FBF2E1] transition-ui cursor-pointer"
          title="Lock premium modules exclusively to VIP"
        >
          👑 स्ट्रिक्ट VIP (Strict VIP)
        </button>
        <button
          onClick={handleSave}
          disabled={isSaving}
          className="px-5 py-2 rounded-xl bg-[#111110] hover:bg-[#111110] text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition-ui disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? "सहेज रहे हैं..." : "मैट्रिक्स सहेजें (Save)"}</span>
        </button>
      </div>

      {saveError && (
        <div className="p-4 rounded-[20px] bg-[#FCEEEB] border border-[#EBC8C0] flex items-center gap-2 text-[#B8422B] text-xs font-bold animate-in fade-in">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-4 rounded-[20px] bg-[#EAF2EF] border border-[#C9DDD5] flex items-center gap-2 text-[#0E5A46] text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>फ़ीचर परमिशन मैट्रिक्स Supabase Cloud पर लाइव अपडेट हो गई है!</span>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-3 bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF]">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              triggerHaptic("light");
              setSelectedCategory(tab.id);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-ui whitespace-nowrap cursor-pointer ${
 selectedCategory === tab.id
 ? "bg-[#111110] text-white"
 : "text-[#4A4A46] hover:bg-[#F1EFEA]"
 }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Permission Matrix Table */}
      <div className="bg-white rounded-3xl border-[0.75px] border-[#E8E5DF] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E8E5DF] bg-[#FAF9F7]/70 text-[#7D7C76] font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-4 min-w-[220px]">फ़ीचर (Feature)</th>
                <th className="py-3.5 px-3 min-w-[130px]">एक्सेस लेवल (Access)</th>
                <th className="py-3.5 px-3 min-w-[100px]">दैनिक सीमा (Daily)</th>
                <th className="py-3.5 px-3 min-w-[100px]">मासिक सीमा (Monthly)</th>
                <th className="py-3.5 px-3 min-w-[90px]">अपग्रेड अनिवार्य</th>
                <th className="py-3.5 px-3 min-w-[200px]">कस्टम लॉक संदेश</th>
                <th className="py-3.5 px-3 text-right min-w-[80px]">स्थिति (Status)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {filteredRules.map((rule) => {
                const isPremiumOnly = rule.accessLevel === "premium";
                const isBoth = rule.accessLevel === "both";
                const isFreeOnly = rule.accessLevel === "free";
                const isDisabled = rule.accessLevel === "disabled" || !rule.isEnabled;

                return (
                  <tr
                    key={rule.featureKey}
                    className={`hover:bg-[#FAF9F7]/50 transition-colors ${
 isDisabled ? "opacity-60 bg-[#F1EFEA]/30" : ""
 }`}
                  >
                    {/* Feature Details */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`p-2 rounded-xl shrink-0 ${
 isPremiumOnly
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#EAF2EF] text-[#0E5A46]"
 }`}
                        >
                          {isPremiumOnly ? <Crown className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-[#111110] truncate">
                            {rule.titleHi}
                          </div>
                          <div className="text-[11px] text-[#AAA8A1] truncate">
                            {rule.titleEn} • <span className="font-mono text-[10px]">{rule.featureKey}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Access Level Dropdown */}
                    <td className="py-3 px-3">
                      <select
                        value={rule.accessLevel}
                        onChange={(e) =>
                          handleLevelChange(rule.featureKey, e.target.value as FeatureAccessLevel)
                        }
                        className={`w-full px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-ui ${
 isPremiumOnly
 ? "bg-[#FBF2E1] border-[#E8D5B0] text-[#9E6312]"
 : isBoth
 ? "bg-[#EAF2EF] border-[#0E5A46]/20 text-[#0E5A46]"
 : isFreeOnly
 ? "bg-[#EAF2EF] border-[#0E5A46]/20 text-[#0E5A46]"
 : "bg-[#FCEEEB] border-[#EBC8C0] text-[#B8422B]"
 }`}
                      >
                        <option value="both">Both (दोनों प्लान)</option>
                        <option value="premium">Premium Only (केवल VIP)</option>
                        <option value="free">Free Access (मुफ़्त केवल)</option>
                        <option value="disabled">Disabled (पूर्ण बंद)</option>
                      </select>
                    </td>

                    {/* Daily Limit */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          value={rule.dailyLimit !== null && rule.dailyLimit !== undefined ? rule.dailyLimit : ""}
                          onChange={(e) => handleDailyLimitChange(rule.featureKey, e.target.value)}
                          placeholder="∞ Unltd"
                          className="w-16 px-2 py-1 rounded-lg border-[0.75px] border-[#E8E5DF] bg-white text-xs font-bold text-center"
                        />
                        <span className="text-[10px] text-[#AAA8A1]">/दिन</span>
                      </div>
                    </td>

                    {/* Monthly Limit */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          value={rule.monthlyLimit !== null && rule.monthlyLimit !== undefined ? rule.monthlyLimit : ""}
                          onChange={(e) => handleMonthlyLimitChange(rule.featureKey, e.target.value)}
                          placeholder="∞ Unltd"
                          className="w-16 px-2 py-1 rounded-lg border-[0.75px] border-[#E8E5DF] bg-white text-xs font-bold text-center"
                        />
                        <span className="text-[10px] text-[#AAA8A1]">/माह</span>
                      </div>
                    </td>

                    {/* Upgrade Requirement Toggle */}
                    <td className="py-3 px-3">
                      <button
                        onClick={() => handleToggleUpgradeRequired(rule.featureKey)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
 rule.upgradeRequired
 ? "bg-[#FBF2E1] text-[#9E6312] border border-[#E8D5B0]"
 : "bg-[#F1EFEA] text-[#AAA8A1]"
 }`}
                      >
                        {rule.upgradeRequired ? "हाँ (Yes 👑)" : "नहीं (No)"}
                      </button>
                    </td>

                    {/* Custom Lock Message */}
                    <td className="py-3 px-3">
                      {editingMsgKey === rule.featureKey ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            defaultValue={rule.customLockMessage || ""}
                            onBlur={(e) => {
                              handleLockMessageChange(rule.featureKey, e.target.value);
                              setEditingMsgKey(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleLockMessageChange(rule.featureKey, (e.target as any).value);
                                setEditingMsgKey(null);
                              }
                            }}
                            autoFocus
                            className="w-full px-2 py-1 text-xs rounded-lg border border-[#0E5A46] bg-white"
                          />
                        </div>
                      ) : (
                        <div
                          onClick={() => setEditingMsgKey(rule.featureKey)}
                          className="text-[#4A4A46] text-xs truncate max-w-[220px] cursor-pointer hover:text-[#0E5A46] flex items-center gap-1.5"
                          title="Click to edit custom lock message"
                        >
                          <span className="truncate">
                            {rule.customLockMessage || <span className="text-[#AAA8A1] italic">डिफ़ॉल्ट संदेश</span>}
                          </span>
                          <Edit2 className="w-3 h-3 text-[#AAA8A1] shrink-0 opacity-0 hover:opacity-100" />
                        </div>
                      )}
                    </td>

                    {/* Feature Status Toggle */}
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => handleToggleStatus(rule.featureKey)}
                        className={`p-1.5 rounded-xl cursor-pointer transition-colors ${
 rule.isEnabled
 ? "bg-[#EAF2EF] text-[#0E5A46] hover:bg-[#EAF2EF]"
 : "bg-[#FCEEEB] text-[#B8422B] hover:bg-[#FCEEEB]"
 }`}
                        title={rule.isEnabled ? "Feature is Enabled" : "Feature is Disabled"}
                      >
                        <Power className="w-4 h-4" />
                      </button>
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
