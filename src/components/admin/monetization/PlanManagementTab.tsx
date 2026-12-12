import React, { useState } from "react";
import {
  Crown,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Sparkles,
  Zap,
  Calendar,
  Layers,
  Save,
  RotateCcw,
  Eye,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  AdminPremiumPlan,
  savePremiumPlansToCloud,
} from "../../../services/payment/premiumConfigService";

interface PlanManagementTabProps {
  plans: AdminPremiumPlan[];
  onPlansUpdated: (updated: AdminPremiumPlan[]) => void;
  adminEmail: string;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const PlanManagementTab: React.FC<PlanManagementTabProps> = ({
  plans,
  onPlansUpdated,
  adminEmail,
  showToast,
}) => {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [draftPlan, setDraftPlan] = useState<AdminPremiumPlan | null>(null);
  const [newFeatureText, setNewFeatureText] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const startEdit = (index: number) => {
    setEditingIndex(index);
    setIsCreating(false);
    setDraftPlan(JSON.parse(JSON.stringify(plans[index])));
  };

  const startCreate = () => {
    setIsCreating(true);
    setEditingIndex(null);
    setDraftPlan({
      id: `plan_${Date.now().toString(36)}`,
      name: "New Disha Pass",
      hindiName: "नया दिशा पास",
      amount: 49,
      originalAmount: 99,
      duration: "30 दिन",
      durationDays: 30,
      tag: "विशेष ऑफर",
      isPopular: false,
      isAutoPay: false,
      enabled: true,
      features: [
        "20,000+ PYQ प्रश्न व व्याख्याएं",
        "Disha AI Doubt Solver 24x7",
      ],
    });
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setIsCreating(false);
    setDraftPlan(null);
  };

  const saveCurrentDraft = async () => {
    if (!draftPlan) return;
    if (!draftPlan.id.trim() || !draftPlan.name.trim() || draftPlan.amount <= 0) {
      showToast("कृपया वैध प्लान आईडी, नाम और मूल्य दर्ज करें", "error");
      return;
    }

    let updatedList: AdminPremiumPlan[];
    if (isCreating) {
      if (plans.some((p) => p.id === draftPlan.id)) {
        showToast("यह प्लान आईडी पहले से मौजूद है", "error");
        return;
      }
      updatedList = [...plans, draftPlan];
    } else if (editingIndex !== null) {
      updatedList = [...plans];
      updatedList[editingIndex] = draftPlan;
    } else {
      return;
    }

    setIsSaving(true);
    try {
      const result = await Promise.race([
        savePremiumPlansToCloud(updatedList, adminEmail),
        new Promise<{ success: false; error: string }>((resolve) =>
          setTimeout(() => resolve({ success: false, error: "Cloud save timed out. Please try again." }), 15000)
        ),
      ]);

      if (result.success) {
        onPlansUpdated(updatedList);
        cancelEdit();
        showToast("प्लान सफलतापूर्वक सेव हो गया!");
      } else {
        showToast(result.error || "क्लाउड पर सेव करने में त्रुटि हुई", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "क्लाउड पर सेव करने में त्रुटि हुई", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const togglePlanActive = async (index: number) => {
    const updated = [...plans];
    updated[index] = { ...updated[index], enabled: !updated[index].enabled };
    const result = await savePremiumPlansToCloud(updated, adminEmail);
    if (result.success) {
      onPlansUpdated(updated);
      showToast(`प्लान ${updated[index].enabled ? "सक्रिय" : "निष्क्रिय"} कर दिया गया`);
    } else {
      showToast(result.error || "अपडेट विफल रहा", "error");
    }
  };

  const deletePlan = async (index: number) => {
    if (plans.length <= 1) {
      showToast("कम से कम एक प्लान सक्रिय होना आवश्यक है", "error");
      return;
    }
    if (!window.confirm(`क्या आप वाकई "${plans[index].name}" को हटाना चाहते हैं?`)) return;

    const updated = plans.filter((_, i) => i !== index);
    const result = await savePremiumPlansToCloud(updated, adminEmail);
    if (result.success) {
      onPlansUpdated(updated);
      showToast("प्लान हटा दिया गया");
    } else {
      showToast(result.error || "हटाने में त्रुटि हुई", "error");
    }
  };

  const addFeature = () => {
    if (!newFeatureText.trim() || !draftPlan) return;
    setDraftPlan({
      ...draftPlan,
      features: [...draftPlan.features, newFeatureText.trim()],
    });
    setNewFeatureText("");
  };

  const removeFeature = (featIdx: number) => {
    if (!draftPlan) return;
    setDraftPlan({
      ...draftPlan,
      features: draftPlan.features.filter((_, i) => i !== featIdx),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500" />
            Premium Plans & Pricing Architecture
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Configure student pass prices, durations, AutoPay mandates, and benefits shown on the paywall.
          </p>
        </div>
        <button
          onClick={startCreate}
          className="flex items-center gap-2 px-4 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl transition-all shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create New Plan
        </button>
      </div>

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {plans.map((p, idx) => {
          const discountPct =
            p.originalAmount > p.amount
              ? Math.round(((p.originalAmount - p.amount) / p.originalAmount) * 100)
              : 0;

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between p-5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] ${
                p.enabled
                  ? p.isPopular
                    ? "bg-purple-50/40 dark:bg-[#7045D8]/10 border-[#7045D8]/40 shadow-sm"
                    : "bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E]"
                  : "bg-slate-100/60 dark:bg-slate-900/40 border-slate-300 dark:border-slate-800 opacity-60"
              }`}
            >
              <div>
                {/* Badges */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                      p.enabled
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    {p.enabled ? "Published" : "Draft / Off"}
                  </span>
                  {p.tag && (
                    <span className="text-[10px] font-bold text-[#7045D8] bg-[#7045D8]/10 px-2 py-0.5 rounded-full">
                      {p.tag}
                    </span>
                  )}
                </div>

                {/* Title */}
                <h3 className="font-black text-slate-900 dark:text-white text-base">{p.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{p.hindiName}</p>

                {/* Price Display */}
                <div className="flex items-baseline gap-2 mt-4 mb-1">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">₹{p.amount}</span>
                  {p.originalAmount > p.amount && (
                    <span className="text-sm text-slate-400 line-through">₹{p.originalAmount}</span>
                  )}
                  {discountPct > 0 && (
                    <span className="text-xs font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                      {discountPct}% OFF
                    </span>
                  )}
                </div>

                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-4">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{p.duration} ({p.durationDays || 30} days)</span>
                </div>

                {/* Features preview */}
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-[#2D2355] pt-3 mb-4">
                  {p.features.slice(0, 3).map((feat, fIdx) => (
                    <li key={fIdx} className="flex items-start gap-1.5 leading-tight">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="truncate">{feat}</span>
                    </li>
                  ))}
                  {p.features.length > 3 && (
                    <li className="text-[11px] text-slate-400 font-medium">
                      +{p.features.length - 3} more benefits
                    </li>
                  )}
                </ul>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-[#2D2355]">
                <button
                  onClick={() => startEdit(idx)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#7045D8] bg-[#7045D8]/10 hover:bg-[#7045D8]/20 rounded-xl transition-all cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" />
                  Edit
                </button>
                <button
                  onClick={() => togglePlanActive(idx)}
                  className="px-2.5 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48] rounded-xl transition-all cursor-pointer"
                  title={p.enabled ? "Disable Plan" : "Enable Plan"}
                >
                  {p.enabled ? "Off" : "On"}
                </button>
                <button
                  onClick={() => deletePlan(idx)}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-all cursor-pointer"
                  title="Delete Plan"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit / Create Drawer Modal */}
      {draftPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-2xl max-h-[90vh] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-[#31275E]">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                {isCreating ? "Create New Premium Plan" : `Edit Plan: ${draftPlan.name}`}
              </h3>
              <button
                onClick={cancelEdit}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plan ID (Machine identifier)
                  </label>
                  <input
                    type="text"
                    value={draftPlan.id}
                    onChange={(e) => setDraftPlan({ ...draftPlan, id: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "") })}
                    disabled={!isCreating}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Promotional Badge / Tag
                  </label>
                  <input
                    type="text"
                    value={draftPlan.tag || ""}
                    onChange={(e) => setDraftPlan({ ...draftPlan, tag: e.target.value })}
                    placeholder="e.g. 🔥 सबसे लोकप्रिय"
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plan Name (English)
                  </label>
                  <input
                    type="text"
                    value={draftPlan.name}
                    onChange={(e) => setDraftPlan({ ...draftPlan, name: e.target.value })}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Plan Name (Hindi / Devanagari)
                  </label>
                  <input
                    type="text"
                    value={draftPlan.hindiName}
                    onChange={(e) => setDraftPlan({ ...draftPlan, hindiName: e.target.value })}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Final Price (₹)
                  </label>
                  <input
                    type="number"
                    value={draftPlan.amount}
                    onChange={(e) => setDraftPlan({ ...draftPlan, amount: Number(e.target.value) })}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Original MRP (₹)
                  </label>
                  <input
                    type="number"
                    value={draftPlan.originalAmount}
                    onChange={(e) => setDraftPlan({ ...draftPlan, originalAmount: Number(e.target.value) })}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Duration Days
                  </label>
                  <input
                    type="number"
                    value={draftPlan.durationDays || 30}
                    onChange={(e) => setDraftPlan({ ...draftPlan, durationDays: Number(e.target.value) })}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Duration Text
                  </label>
                  <input
                    type="text"
                    value={draftPlan.duration}
                    onChange={(e) => setDraftPlan({ ...draftPlan, duration: e.target.value })}
                    className="w-full mt-1.5 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap items-center gap-6 p-4 bg-slate-50 dark:bg-[#130E26] rounded-[20px] border border-slate-200 dark:border-[#31275E]">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draftPlan.enabled}
                    onChange={(e) => setDraftPlan({ ...draftPlan, enabled: e.target.checked })}
                    className="rounded text-[#7045D8] focus:ring-[#7045D8]"
                  />
                  <span>Published & Active</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draftPlan.isPopular}
                    onChange={(e) => setDraftPlan({ ...draftPlan, isPopular: e.target.checked })}
                    className="rounded text-[#7045D8] focus:ring-[#7045D8]"
                  />
                  <span>Featured / Popular</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={draftPlan.isAutoPay}
                    onChange={(e) => setDraftPlan({ ...draftPlan, isAutoPay: e.target.checked })}
                    className="rounded text-[#7045D8] focus:ring-[#7045D8]"
                  />
                  <span>UPI AutoPay Mandate</span>
                </label>
              </div>

              {/* Features List */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Benefits & Features (Student Highlights)
                </label>
                <div className="flex items-center gap-2 mt-1.5">
                  <input
                    type="text"
                    value={newFeatureText}
                    onChange={(e) => setNewFeatureText(e.target.value)}
                    placeholder="e.g. 24x7 AI Tutor Unlimited Access"
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                  />
                  <button
                    onClick={addFeature}
                    className="px-3.5 py-2 text-xs font-bold bg-[#7045D8] text-white rounded-xl hover:bg-[#5E37BD] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="space-y-1.5 mt-2.5 max-h-36 overflow-y-auto">
                  {draftPlan.features.map((feat, fIdx) => (
                    <div
                      key={fIdx}
                      className="flex items-center justify-between p-2 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60 text-xs"
                    >
                      <span className="text-slate-800 dark:text-slate-200">{feat}</span>
                      <button
                        onClick={() => removeFeature(fIdx)}
                        className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-3 p-5 border-t border-slate-200 dark:border-[#31275E] bg-slate-50/50 dark:bg-[#16102D]">
              <button
                onClick={cancelEdit}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={saveCurrentDraft}
                disabled={isSaving}
                className="flex items-center gap-2 px-5 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl transition-all shadow-md cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {isSaving ? "Saving to Cloud..." : "Save Plan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
