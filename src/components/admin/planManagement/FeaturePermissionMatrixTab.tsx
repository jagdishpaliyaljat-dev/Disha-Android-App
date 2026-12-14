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
  const [selectedCategory, setSelectedCategory] = useState<"all" | FeatureCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [editingMsgKey, setEditingMsgKey] = useState<string | null>(null);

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
    const num = val === "" ? null : Number(val);
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, dailyLimit: num } : r))
    );
  };

  const handleMonthlyLimitChange = (key: string, val: string) => {
    const num = val === "" ? null : Number(val);
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, monthlyLimit: num } : r))
    );
  };

  const handleToggleUpgradeRequired = (key: string) => {
    triggerHaptic("light");
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, upgradeRequired: !r.upgradeRequired } : r))
    );
  };

  const handleToggleStatus = (key: string) => {
    triggerHaptic("medium");
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, isEnabled: !r.isEnabled } : r))
    );
  };

  const handleLockMessageChange = (key: string, msg: string) => {
    setRules((prev) =>
      prev.map((r) => (r.featureKey === key ? { ...r, customLockMessage: msg } : r))
    );
  };

  // Quick Presets
  const applyPreset = (preset: "default" | "promo" | "strict_vip") => {
    triggerHaptic("medium");
    playClickSound();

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

    const success = await onSave(rules);
    setIsSaving(false);
    if (success) {
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-violet-500/10 via-purple-500/5 to-transparent border border-violet-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-[20px] bg-violet-500/10 text-violet-600 dark:text-violet-400">
            <Sliders className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800 dark:text-white">
              डायनामिक फ़ीचर परमिशन मैट्रिक्स (Centralized Permission Matrix)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ऐप के सभी 21 मुख्य फ़ीचर्स के लिए मुफ़्त/VIP एक्सेस, दैनिक/मासिक सीमाएँ, और कस्टम लॉक संदेश प्रबंधित करें।
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Presets */}
          <button
            onClick={() => applyPreset("promo")}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-ui cursor-pointer"
            title="Temporarily make features free for promotions"
          >
            🎁 प्रोमो मोड (Promo Mode)
          </button>
          <button
            onClick={() => applyPreset("strict_vip")}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-ui cursor-pointer"
            title="Lock premium modules exclusively to VIP"
          >
            👑 स्ट्रिक्ट VIP (Strict VIP)
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shadow-md shadow-violet-500/20 flex items-center gap-2 cursor-pointer transition-ui disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? "सहेज रहे हैं..." : "मैट्रिक्स सहेजें (Save)"}</span>
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-4 rounded-[20px] bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>फ़ीचर परमिशन मैट्रिक्स Supabase Cloud पर लाइव अपडेट हो गई है!</span>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                triggerHaptic("light");
                setSelectedCategory(tab.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-ui whitespace-nowrap cursor-pointer ${
                selectedCategory === tab.id
                  ? "bg-violet-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="फ़ीचर खोजें..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
          />
        </div>
      </div>

      {/* Permission Matrix Table */}
      <div className="bg-white dark:bg-ink-800 rounded-3xl border border-slate-200 dark:border-ink-600 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3.5 px-4 min-w-[220px]">फ़ीचर (Feature)</th>
                <th className="py-3.5 px-3 min-w-[130px]">एक्सेस लेवल (Access)</th>
                <th className="py-3.5 px-3 min-w-[100px]">दैनिक सीमा (Daily)</th>
                <th className="py-3.5 px-3 min-w-[100px]">मासिक सीमा (Monthly)</th>
                <th className="py-3.5 px-3 min-w-[90px]">अपग्रेड अनिवार्य</th>
                <th className="py-3.5 px-3 min-w-[200px]">कस्टम लॉक संदेश</th>
                <th className="py-3.5 px-3 text-right min-w-[80px]">स्थिति (Status)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {filteredRules.map((rule) => {
                const isPremiumOnly = rule.accessLevel === "premium";
                const isBoth = rule.accessLevel === "both";
                const isFreeOnly = rule.accessLevel === "free";
                const isDisabled = rule.accessLevel === "disabled" || !rule.isEnabled;

                return (
                  <tr
                    key={rule.featureKey}
                    className={`hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition-colors ${
                      isDisabled ? "opacity-60 bg-slate-100/30 dark:bg-white/[0.01]" : ""
                    }`}
                  >
                    {/* Feature Details */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`p-2 rounded-xl shrink-0 ${
                            isPremiumOnly
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              : "bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                          }`}
                        >
                          {isPremiumOnly ? <Crown className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 dark:text-white truncate">
                            {rule.titleHi}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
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
                            ? "bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300"
                            : isBoth
                            ? "bg-violet-500/10 border-violet-500/20 text-violet-700 dark:text-violet-300"
                            : isFreeOnly
                            ? "bg-disha-purple/10 border-disha-purple/20 text-disha-purple-deep dark:text-[#C4B5FD]"
                            : "bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300"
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
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-ink-700 text-xs font-bold text-center"
                        />
                        <span className="text-[10px] text-slate-400">/दिन</span>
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
                          className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-ink-700 text-xs font-bold text-center"
                        />
                        <span className="text-[10px] text-slate-400">/माह</span>
                      </div>
                    </td>

                    {/* Upgrade Requirement Toggle */}
                    <td className="py-3 px-3">
                      <button
                        onClick={() => handleToggleUpgradeRequired(rule.featureKey)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                          rule.upgradeRequired
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                            : "bg-slate-100 dark:bg-white/5 text-slate-400"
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
                            className="w-full px-2 py-1 text-xs rounded-lg border border-violet-500 bg-white dark:bg-ink-700"
                          />
                        </div>
                      ) : (
                        <div
                          onClick={() => setEditingMsgKey(rule.featureKey)}
                          className="text-slate-600 dark:text-slate-300 text-xs truncate max-w-[220px] cursor-pointer hover:text-violet-600 dark:hover:text-violet-400 flex items-center gap-1.5"
                          title="Click to edit custom lock message"
                        >
                          <span className="truncate">
                            {rule.customLockMessage || <span className="text-slate-400 italic">डिफ़ॉल्ट संदेश</span>}
                          </span>
                          <Edit2 className="w-3 h-3 text-slate-400 shrink-0 opacity-0 hover:opacity-100" />
                        </div>
                      )}
                    </td>

                    {/* Feature Status Toggle */}
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => handleToggleStatus(rule.featureKey)}
                        className={`p-1.5 rounded-xl cursor-pointer transition-colors ${
                          rule.isEnabled
                            ? "bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20"
                            : "bg-rose-500/10 text-rose-500 hover:bg-rose-500/20"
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
