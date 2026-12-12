import React, { useState } from "react";
import {
  Megaphone,
  Plus,
  Tag,
  Target,
  TrendingUp,
  Percent,
  Calendar,
  Sparkles,
  CheckCircle2,
  Trash2,
  Edit,
  Eye,
  MousePointer,
  ShoppingBag,
  ExternalLink,
} from "lucide-react";
import { OfferCampaign } from "../../../types/monetizationIntelligence";
import { CouponRecord } from "../../../types/monetization";
import { supabase, isSupabaseConfigured } from "../../../lib/supabase";

interface OfferCampaignIntelligenceTabProps {
  campaigns: OfferCampaign[];
  coupons: CouponRecord[];
  onRefreshCampaigns: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail?: string;
}

export const OfferCampaignIntelligenceTab: React.FC<OfferCampaignIntelligenceTabProps> = ({
  campaigns,
  coupons,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<"all" | "active" | "cet" | "rpsc">("all");
  const [showCreateModal, setShowCreateModal] = useState(false);

  // New Campaign Form
  const [newCampaign, setNewCampaign] = useState({
    name: "",
    description: "",
    examTarget: "CET",
    couponCode: "DISHA20",
    discountType: "PERCENTAGE" as "PERCENTAGE" | "FLAT",
    discountValue: 20,
    bannerTitle: "🎯 राजस्थान CET 2026 स्पेशल ऑफर",
    bannerSubtitle: "सभी PYQs, मॉडल टेस्ट और व्याख्याओं पर 20% की विशेष छूट",
    startsAt: new Date().toISOString().split("T")[0],
    endsAt: "",
  });

  const [localCampaigns, setLocalCampaigns] = useState<OfferCampaign[]>(campaigns);
  React.useEffect(() => {
    setLocalCampaigns(campaigns);
  }, [campaigns]);

  const filteredCampaigns = localCampaigns.filter((c) => {
    if (activeTab === "active" && !c.isActive) return false;
    if (activeTab === "cet" && c.examTarget !== "CET") return false;
    if (activeTab === "rpsc" && c.examTarget !== "RPSC") return false;
    return true;
  });

  const totalCampaignRevenue = localCampaigns.reduce((sum, c) => sum + c.revenueGenerated, 0);
  const totalConversions = localCampaigns.reduce((sum, c) => sum + c.conversions, 0);
  const avgCtr = localCampaigns.length > 0
    ? Math.round((localCampaigns.reduce((sum, c) => sum + (c.ctr || 0), 0) / localCampaigns.length) * 10) / 10
    : 0;
  const avgRoi = localCampaigns.length > 0
    ? Math.round(localCampaigns.reduce((sum, c) => sum + (c.roi || 0), 0) / localCampaigns.length)
    : 0;

  const handleCreateCampaign = async () => {
    if (!newCampaign.name.trim()) {
      showToast("Please enter a campaign name", "error");
      return;
    }
    const row = {
      name: newCampaign.name.trim(),
      description: newCampaign.description.trim(),
      exam_target: newCampaign.examTarget,
      coupon_code: newCampaign.couponCode.trim().toUpperCase(),
      discount_type: newCampaign.discountType,
      discount_value: Number(newCampaign.discountValue) || 0,
      banner_title: newCampaign.bannerTitle.trim() || newCampaign.name.trim(),
      banner_subtitle: newCampaign.bannerSubtitle.trim(),
      starts_at: newCampaign.startsAt || new Date().toISOString(),
      ends_at: newCampaign.endsAt || null,
      is_active: true,
    };
    try {
      if (isSupabaseConfigured()) {
        const { data, error } = await supabase
          .from("monetization_campaigns")
          .insert(row)
          .select("*")
          .single();
        if (error) throw error;
        if (data) {
          setLocalCampaigns((prev) => [
            {
              id: data.id,
              name: data.name,
              description: data.description || "",
              examTarget: data.exam_target || "ALL",
              couponCode: data.coupon_code || "",
              discountType: data.discount_type || "PERCENTAGE",
              discountValue: Number(data.discount_value || 0),
              applicablePlans: data.applicable_plans || [],
              bannerTitle: data.banner_title || data.name,
              bannerSubtitle: data.banner_subtitle || "",
              badgeText: data.badge_text || "OFFER",
              startsAt: data.starts_at,
              endsAt: data.ends_at || undefined,
              isActive: Boolean(data.is_active),
              impressions: 0,
              clicks: 0,
              conversions: 0,
              revenueGenerated: 0,
              ctr: 0,
              conversionRate: 0,
              roi: 0,
              createdBy: "ADMIN",
              createdAt: data.created_at,
            },
            ...prev,
          ]);
        }
      }
      showToast("Campaign created successfully!");
      setShowCreateModal(false);
    } catch (err: any) {
      showToast(err?.message || "Failed to save campaign", "error");
    }
  };

  const handleToggleCampaign = async (camp: OfferCampaign) => {
    const nextActive = !camp.isActive;
    try {
      if (isSupabaseConfigured()) {
        const { error } = await supabase
          .from("monetization_campaigns")
          .update({ is_active: nextActive })
          .eq("id", camp.id);
        if (error) throw error;
      }
      setLocalCampaigns((prev) =>
        prev.map((c) => (c.id === camp.id ? { ...c, isActive: nextActive } : c))
      );
      showToast(nextActive ? "Campaign activated" : "Campaign paused");
    } catch (err: any) {
      showToast(err?.message || "Failed to update campaign", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-purple-900/10 via-pink-900/10 to-transparent rounded-[20px] border border-pink-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-pink-600 text-white rounded-lg">
              <Megaphone className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Offer & Exam Campaign Intelligence
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Create exam-targeted promotions (Rajasthan CET, RPSC, REET), monitor banner CTRs, and track promo ROI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[#7045D8] text-white text-xs font-bold rounded-xl hover:bg-[#6035C8] transition-all cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create New Campaign</span>
          </button>
        </div>
      </div>

      {/* Campaign KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Total Campaign Revenue</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            ₹{totalCampaignRevenue.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-emerald-600 font-semibold mt-1">
            Driven by targeted promotions
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Campaign Conversions</div>
          <div className="text-2xl font-black text-[#7045D8] mt-1">
            {totalConversions}
          </div>
          <div className="text-[11px] text-purple-600 font-semibold mt-1">
            Paid VIP subscribers
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Average Promo CTR</div>
          <div className="text-2xl font-black text-blue-600 mt-1">
            {avgCtr}%
          </div>
          <div className="text-[11px] text-blue-600 font-semibold mt-1">
            Aspirant engagement rate
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Marketing ROI</div>
          <div className="text-2xl font-black text-amber-500 mt-1">
            {avgRoi}%
          </div>
          <div className="text-[11px] text-amber-600 font-semibold mt-1">
            Revenue vs Discount cost
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 p-1 bg-white dark:bg-[#1B1536] rounded-xl border border-slate-200 dark:border-[#31275E] shadow-xs overflow-x-auto no-scrollbar">
        {[
          { id: "all", label: "All Campaigns" },
          { id: "active", label: "Active Live" },
          { id: "cet", label: "CET 2026 Only" },
          { id: "rpsc", label: "RPSC 1st & 2nd Grade" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? "bg-[#7045D8] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Campaigns Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCampaigns.map((camp) => (
          <div
            key={camp.id}
            className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 bg-purple-100 dark:bg-purple-950/60 text-[#7045D8] dark:text-[#a88bf8] text-[10px] font-bold rounded-md">
                {camp.badgeText || "SPECIAL OFFER"}
              </span>
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1">
                <Target className="w-3.5 h-3.5" />
                Target: {camp.examTarget}
              </span>
            </div>

            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {camp.name}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {camp.bannerSubtitle || camp.description}
              </p>
            </div>

            {/* Campaign Metrics Strip */}
            <div className="grid grid-cols-4 gap-2 text-center p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#2D2355]">
              <div>
                <div className="text-[10px] text-slate-400">Views</div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                  {camp.impressions}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Clicks</div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                  {camp.clicks} ({camp.ctr}%)
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Sales</div>
                <div className="text-xs font-bold text-emerald-600 mt-0.5">
                  {camp.conversions}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Revenue</div>
                <div className="text-xs font-bold text-[#7045D8] mt-0.5">
                  ₹{camp.revenueGenerated}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-[#2D2355]">
              <div className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-purple-600" />
                <span className="font-mono font-bold text-purple-600">
                  {camp.couponCode || "DISHA20"}
                </span>
                <span className="text-slate-400">({camp.discountValue}% OFF)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handleToggleCampaign(camp)}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-[#251C48] text-slate-700 dark:text-slate-200 rounded-lg font-bold text-[11px] hover:bg-slate-200 cursor-pointer"
                >
                  {camp.isActive ? "Pause" : "Activate"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create Campaign Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-lg rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#7045D8]" />
              Create Exam-Specific Monetization Campaign
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Campaign Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rajasthan CET 2026 Selection Offer"
                  value={newCampaign.name}
                  onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Target Exam
                  </label>
                  <select
                    value={newCampaign.examTarget}
                    onChange={(e) => setNewCampaign({ ...newCampaign, examTarget: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white outline-none"
                  >
                    <option value="CET">Rajasthan CET (10+2 / Graduation)</option>
                    <option value="RPSC">RPSC 1st & 2nd Grade Teacher</option>
                    <option value="REET">REET Level 1 & 2</option>
                    <option value="PATWAR">Rajasthan Patwar / VDO</option>
                    <option value="POLICE">Rajasthan Police Constable / SI</option>
                    <option value="ALL">All Rajasthan & National Exams</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Coupon Code
                  </label>
                  <input
                    type="text"
                    value={newCampaign.couponCode}
                    onChange={(e) => setNewCampaign({ ...newCampaign, couponCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl font-mono text-purple-600 font-bold outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Promotional Banner Copy (Hindi)
                </label>
                <input
                  type="text"
                  value={newCampaign.bannerTitle}
                  onChange={(e) => setNewCampaign({ ...newCampaign, bannerTitle: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#2D2355]">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateCampaign}
                className="px-4 py-2 bg-[#7045D8] hover:bg-[#6035C8] text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
              >
                Launch Campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
