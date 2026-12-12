import React, { useState, useEffect } from "react";
import {
  X,
  Save,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Sparkles,
  Crown,
  Clock,
  Layers,
  Tag,
  DollarSign,
  Percent,
} from "lucide-react";
import { SubscriptionPlan, PlanType } from "../../../types/planManagement";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

interface PlanEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: SubscriptionPlan | null;
  onSave: (plan: SubscriptionPlan) => Promise<boolean>;
}

export const PlanEditorModal: React.FC<PlanEditorModalProps> = ({
  isOpen,
  onClose,
  plan,
  onSave,
}) => {
  const isNew = !plan || !plan.id;

  const [id, setId] = useState("");
  const [type, setType] = useState<PlanType>("monthly");
  const [name, setName] = useState("");
  const [hindiName, setHindiName] = useState("");
  const [amount, setAmount] = useState<number>(10);
  const [originalAmount, setOriginalAmount] = useState<number>(10);
  const [durationDays, setDurationDays] = useState<number>(30);
  const [durationType, setDurationType] = useState<"days" | "lifetime">("days");
  const [tag, setTag] = useState("");
  const [benefits, setBenefits] = useState<string[]>([]);
  const [newBenefit, setNewBenefit] = useState("");
  const [isPopular, setIsPopular] = useState(false);
  const [isAutoPay, setIsAutoPay] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [displayOrder, setDisplayOrder] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (plan) {
      setId(plan.id);
      setType(plan.type);
      setName(plan.name);
      setHindiName(plan.hindiName);
      setAmount(plan.amount);
      setOriginalAmount(plan.originalAmount || plan.amount);
      setDurationDays(plan.durationDays);
      setDurationType(plan.durationType || "days");
      setTag(plan.tag || "");
      setBenefits(plan.benefits || []);
      setIsPopular(Boolean(plan.isPopular));
      setIsAutoPay(Boolean(plan.isAutoPay));
      setIsActive(plan.isActive !== false);
      setDisplayOrder(plan.displayOrder || 0);
    } else {
      setId(`plan_${Date.now().toString().slice(-5)}`);
      setType("monthly");
      setName("");
      setHindiName("");
      setAmount(10);
      setOriginalAmount(20);
      setDurationDays(30);
      setDurationType("days");
      setTag("");
      setBenefits([
        "सभी RPSC & RSMSSB Mock Tests अनलॉक",
        "Disha AI Tutor अनलिमिटेड 24/7 उपयोग",
        "असीमित PYQ Vault और टॉपिक वाइज़ प्रैक्टिस",
      ]);
      setIsPopular(false);
      setIsAutoPay(false);
      setIsActive(true);
      setDisplayOrder(10);
    }
    setError(null);
  }, [plan, isOpen]);

  if (!isOpen) return null;

  const handleAddBenefit = () => {
    if (!newBenefit.trim()) return;
    setBenefits([...benefits, newBenefit.trim()]);
    setNewBenefit("");
    triggerHaptic("light");
  };

  const handleRemoveBenefit = (idx: number) => {
    setBenefits(benefits.filter((_, i) => i !== idx));
    triggerHaptic("light");
  };

  const discountPercent =
    originalAmount > amount && originalAmount > 0
      ? Math.round(((originalAmount - amount) / originalAmount) * 100)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!id.trim()) {
      setError("Plan ID is required");
      return;
    }
    if (!name.trim()) {
      setError("English Plan Name is required");
      return;
    }
    if (!hindiName.trim()) {
      setError("Hindi Plan Name is required");
      return;
    }
    if (amount < 0) {
      setError("Amount cannot be negative");
      return;
    }

    const payload: SubscriptionPlan = {
      id: id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_"),
      type,
      name: name.trim(),
      hindiName: hindiName.trim(),
      amount: Number(amount),
      originalAmount: Number(originalAmount) >= Number(amount) ? Number(originalAmount) : Number(amount),
      durationDays: durationType === "lifetime" ? 3650 : Number(durationDays),
      durationType,
      tag: tag.trim() || undefined,
      benefits,
      featurePermissions: plan?.featurePermissions || {},
      isPopular,
      isAutoPay,
      isActive,
      isArchived: false,
      displayOrder: Number(displayOrder),
    };

    setIsSaving(true);
    triggerHaptic("medium");
    playClickSound();

    const success = await onSave(payload);
    setIsSaving(false);
    if (success) {
      onClose();
    } else {
      setError("Failed to save plan. Please check server logs.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#1B1536] rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-white">
                {isNew ? "नया सब्सक्रिप्शन प्लान बनाएं" : "सब्सक्रिप्शन प्लान संपादित करें"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isNew ? "Create a new Free or VIP Plan" : `Editing: ${plan?.name} (${plan?.id})`}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {error && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-[20px] flex items-center gap-2.5 text-rose-600 dark:text-rose-400 text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Row 1: ID & Plan Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Plan ID (Permanent Slug)
              </label>
              <input
                type="text"
                value={id}
                onChange={(e) => setId(e.target.value)}
                disabled={!isNew}
                placeholder="e.g. quarterly_special"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs text-slate-800 dark:text-white font-mono focus:outline-hidden focus:border-violet-500 disabled:opacity-60"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Plan Tier Category
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as PlanType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
              >
                <option value="free">Free Tier (₹0)</option>
                <option value="monthly">Monthly (1 Month)</option>
                <option value="quarterly">Quarterly (3 Months)</option>
                <option value="half_yearly">Half-Yearly (6 Months)</option>
                <option value="yearly">Yearly (1 Year)</option>
                <option value="lifetime">Lifetime (No Expiry)</option>
                <option value="custom">Custom Trial / Exam Special</option>
              </select>
            </div>
          </div>

          {/* Row 2: English & Hindi Names */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Plan Name (English)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 3 Months Booster Pass"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Plan Name (Hindi)
              </label>
              <input
                type="text"
                value={hindiName}
                onChange={(e) => setHindiName(e.target.value)}
                placeholder="e.g. 3 माह बूस्टर पास"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
                required
              />
            </div>
          </div>

          {/* Row 3: Pricing & Discounts */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-[20px] bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Final Price (₹ INR)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-sm font-bold text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Strikethrough Price (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={originalAmount}
                onChange={(e) => setOriginalAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-sm text-slate-500 dark:text-slate-400 line-through focus:outline-hidden focus:border-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Discount Calculated
              </label>
              <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1.5 h-[38px]">
                <Percent className="w-3.5 h-3.5" />
                <span>{discountPercent > 0 ? `${discountPercent}% छूट (Save ₹${originalAmount - amount})` : "कोई छूट नहीं"}</span>
              </div>
            </div>
          </div>

          {/* Row 4: Duration & Tags */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Validity Type
              </label>
              <select
                value={durationType}
                onChange={(e) => setDurationType(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
              >
                <option value="days">Specific Days (दिन)</option>
                <option value="lifetime">Lifetime (आजीवन)</option>
              </select>
            </div>

            {durationType === "days" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="3650"
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Badge / Tag
              </label>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="e.g. 🔥 बेस्ट वैल्यू"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
              />
            </div>
          </div>

          {/* Row 5: Flags (Popular, AutoPay, Active, Display Order) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-[20px] bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isPopular}
                onChange={(e) => setIsPopular(e.target.checked)}
                className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Popular Pass ⭐
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isAutoPay}
                onChange={(e) => setIsAutoPay(e.target.checked)}
                className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Auto-Pay Mandate ⚡
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Active in App ✅
              </span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Order:</span>
              <input
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value))}
                className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs font-bold text-center"
              />
            </div>
          </div>

          {/* Row 6: Benefits List */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Plan Benefits & Features ({benefits.length})
            </label>
            <div className="space-y-2 mb-3">
              {benefits.map((b, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-100 dark:border-white/5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <div className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{b}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveBenefit(idx)}
                    className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newBenefit}
                onChange={(e) => setNewBenefit(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddBenefit();
                  }
                }}
                placeholder="नया लाभ लिखें (e.g. 100% विज्ञापन-मुक्त)..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#251D4A] text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
              />
              <button
                type="button"
                onClick={handleAddBenefit}
                className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>जोड़ें</span>
              </button>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              रद्द करें
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-violet-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "सहेज रहे हैं..." : "प्लान सहेजें (Save)"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
