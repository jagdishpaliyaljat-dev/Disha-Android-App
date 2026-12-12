import React, { useState } from "react";
import {
  Tag,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Percent,
  Calendar,
  Sparkles,
  RefreshCw,
  Gift,
  CheckCircle2,
} from "lucide-react";
import { CouponRecord } from "../../../types/monetization";
import {
  createCoupon,
  updateCoupon,
  deleteCoupon,
} from "../../../services/payment/monetizationService";

interface CouponManagementTabProps {
  coupons: CouponRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail: string;
}

export const CouponManagementTab: React.FC<CouponManagementTabProps> = ({
  coupons,
  isLoading,
  onRefresh,
  showToast,
  adminEmail,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FLAT">("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState(20);
  const [minOrderAmount, setMinOrderAmount] = useState(10);
  const [maxDiscountAmount, setMaxDiscountAmount] = useState<number | undefined>(50);
  const [usageLimit, setUsageLimit] = useState<number | undefined>(500);
  const [userLimit, setUserLimit] = useState(1);
  const [isActive, setIsActive] = useState(true);

  const openCreate = () => {
    setEditingCoupon(null);
    setCode("");
    setDescription("Special aspirant discount");
    setDiscountType("PERCENTAGE");
    setDiscountValue(20);
    setMinOrderAmount(10);
    setMaxDiscountAmount(50);
    setUsageLimit(500);
    setUserLimit(1);
    setIsActive(true);
    setShowModal(true);
  };

  const openEdit = (c: CouponRecord) => {
    setEditingCoupon(c);
    setCode(c.code);
    setDescription(c.description || "");
    setDiscountType(c.discount_type);
    setDiscountValue(c.discount_value);
    setMinOrderAmount(c.min_order_amount);
    setMaxDiscountAmount(c.max_discount_amount || undefined);
    setUsageLimit(c.usage_limit || undefined);
    setUserLimit(c.user_limit);
    setIsActive(c.is_active);
    setShowModal(true);
  };

  const handleSave = async () => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode || discountValue <= 0) {
      showToast("कृपया वैध कूपन कोड और छूट राशि दर्ज करें", "error");
      return;
    }

    setIsSubmitting(true);
    if (editingCoupon) {
      const res = await updateCoupon(editingCoupon.id, {
        description,
        discount_type: discountType,
        discount_value: discountValue,
        min_order_amount: minOrderAmount,
        max_discount_amount: maxDiscountAmount || null,
        usage_limit: usageLimit || null,
        user_limit: userLimit,
        is_active: isActive,
      });
      setIsSubmitting(false);
      if (res.success) {
        showToast("कूपन सफलतापूर्वक अपडेट हो गया!");
        setShowModal(false);
        onRefresh();
      } else {
        showToast(res.error || "अपडेट में त्रुटि हुई", "error");
      }
    } else {
      const res = await createCoupon({
        code: cleanCode,
        description,
        discount_type: discountType,
        discount_value: discountValue,
        min_order_amount: minOrderAmount,
        max_discount_amount: maxDiscountAmount || null,
        usage_limit: usageLimit || null,
        user_limit: userLimit,
        applicable_plans: ["*"],
        is_active: isActive,
      });
      setIsSubmitting(false);
      if (res.success) {
        showToast("नया कूपन कोड सक्रिय कर दिया गया!");
        setShowModal(false);
        onRefresh();
      } else {
        showToast(res.error || "कूपन बनाने में त्रुटि हुई", "error");
      }
    }
  };

  const handleDelete = async (c: CouponRecord) => {
    if (!window.confirm(`क्या आप वाकई कूपन "${c.code}" हटाना चाहते हैं?`)) return;
    const res = await deleteCoupon(c.id);
    if (res.success) {
      showToast("कूपन हटा दिया गया");
      onRefresh();
    } else {
      showToast(res.error || "हटाने में त्रुटि हुई", "error");
    }
  };

  const handleToggle = async (c: CouponRecord) => {
    const res = await updateCoupon(c.id, { is_active: !c.is_active });
    if (res.success) {
      showToast(`कूपन ${!c.is_active ? "सक्रिय" : "निष्क्रिय"} कर दिया गया`);
      onRefresh();
    } else {
      showToast("स्थिति बदलने में त्रुटि हुई", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Tag className="w-5 h-5 text-amber-500" />
            Coupons & Promotional Offers Engine
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create percentage or flat discount promo codes, set usage limits, and monitor student redemptions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Promo Code
          </button>
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48] rounded-xl border border-slate-200 dark:border-[#31275E] transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
          </button>
        </div>
      </div>

      {/* Coupons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {coupons.map((c) => (
          <div
            key={c.id}
            className={`p-5 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] ${
              c.is_active
                ? "bg-white dark:bg-[#1B1536] border-slate-200 dark:border-[#31275E] shadow-xs"
                : "bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-60"
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="font-mono text-base font-black text-slate-900 dark:text-white bg-slate-100 dark:bg-[#130E26] px-3 py-1 rounded-xl border border-dashed border-slate-300 dark:border-[#31275E]">
                {c.code}
              </span>
              <button
                onClick={() => handleToggle(c)}
                className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full cursor-pointer ${
                  c.is_active
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {c.is_active ? "Active" : "Disabled"}
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">{c.description || "No description"}</p>

            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-2xl font-black text-[#7045D8]">
                {c.discount_type === "PERCENTAGE" ? `${c.discount_value}% OFF` : `₹${c.discount_value} OFF`}
              </span>
              {c.max_discount_amount && (
                <span className="text-[11px] text-slate-400">up to ₹{c.max_discount_amount}</span>
              )}
            </div>

            <div className="space-y-1 text-[11px] text-slate-500 border-t border-slate-100 dark:border-[#2D2355] pt-2.5 mb-4">
              <div>Min Order: ₹{c.min_order_amount}</div>
              <div>Redeemed: <strong>{c.times_used}</strong> {c.usage_limit ? `/ ${c.usage_limit}` : "(unlimited)"} times</div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#2D2355]">
              <button
                onClick={() => openEdit(c)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
                title="Edit Coupon"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDelete(c)}
                className="p-1.5 text-rose-500 hover:text-rose-700 rounded-lg cursor-pointer"
                title="Delete Coupon"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-md rounded-3xl border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Tag className="w-5 h-5 text-amber-500" />
              {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : "Create New Promo Coupon"}
            </h3>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Coupon Code
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. SELECTION20"
                disabled={Boolean(editingCoupon)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white font-mono uppercase"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Description / Title
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Flat 20% discount on all passes"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Discount Type
                </label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FLAT">Flat (₹)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Value ({discountType === "PERCENTAGE" ? "%" : "₹"})
                </label>
                <input
                  type="number"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Min Order Amount (₹)
                </label>
                <input
                  type="number"
                  value={minOrderAmount}
                  onChange={(e) => setMinOrderAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Max Cap (₹, optional)
                </label>
                <input
                  type="number"
                  value={maxDiscountAmount || ""}
                  onChange={(e) => setMaxDiscountAmount(e.target.value ? Number(e.target.value) : undefined)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Usage Limit (Total)
                </label>
                <input
                  type="number"
                  value={usageLimit || ""}
                  onChange={(e) => setUsageLimit(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="Unlimited if blank"
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Per-User Limit
                </label>
                <input
                  type="number"
                  value={userLimit}
                  onChange={(e) => setUserLimit(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSubmitting}
                className="px-5 py-2 bg-[#7045D8] hover:bg-[#5E37BD] text-white text-xs font-bold rounded-xl shadow-md cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? "Saving..." : "Save Coupon"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
