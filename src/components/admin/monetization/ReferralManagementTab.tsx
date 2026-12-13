import React, { useState } from "react";
import {
  Users,
  Trophy,
  Gift,
  CheckCircle2,
  Clock,
  Sparkles,
  RefreshCw,
  Search,
  Award,
} from "lucide-react";
import { ReferralRecord } from "../../../types/monetization";
import { updateReferralReward } from "../../../services/payment/monetizationService";

interface ReferralManagementTabProps {
  referrals: ReferralRecord[];
  isLoading: boolean;
  onRefresh: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
}

export const ReferralManagementTab: React.FC<ReferralManagementTabProps> = ({
  referrals,
  isLoading,
  onRefresh,
  showToast,
}) => {
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const totalReferrals = referrals.length;
  const converted = referrals.filter((r) => r.status === "CONVERTED" || r.status === "REWARDED").length;
  const conversionRate = totalReferrals > 0 ? Math.round((converted / totalReferrals) * 100) : 0;
  const totalRewardedDays = referrals
    .filter((r) => r.reward_status === "GRANTED")
    .reduce((sum, r) => sum + (r.reward_value || 0), 0);

  // Group by referrer for leaderboard
  const referrerMap: Record<string, { count: number; code: string }> = {};
  for (const r of referrals) {
    const key = r.referrer_email || r.referrer_id;
    if (!referrerMap[key]) referrerMap[key] = { count: 0, code: r.referral_code };
    if (r.status === "CONVERTED" || r.status === "REWARDED") {
      referrerMap[key].count += 1;
    }
  }
  const topReferrers = Object.entries(referrerMap)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5);

  const handleGrantReward = async (rfd: ReferralRecord) => {
    setUpdatingId(rfd.id);
    const res = await updateReferralReward(rfd.id, "GRANTED");
    setUpdatingId(null);
    if (res.success) {
      showToast("रेफरल इनाम स्वीकृत!");
      onRefresh();
    } else {
      showToast(res.error || "इनाम स्वीकृत करने में त्रुटि हुई", "error");
    }
  };

  const filteredReferrals = referrals.filter((r) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      r.referral_code.toLowerCase().includes(term) ||
      (r.referrer_email || "").toLowerCase().includes(term) ||
      (r.referee_email || "").toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Gift className="w-5 h-5 text-amber-500" />
            Student Referral & Affiliate Program Desk
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Aspirant-to-aspirant organic growth engine. Reward advocates with free VIP days upon friend conversions.
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={isLoading}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-xl hover:bg-slate-50 dark:hover:bg-[#241D48] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-[#7045D8]" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Total Referrals</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{totalReferrals}</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Converted (Paid)</div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{converted}</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">Conversion Rate</div>
          <div className="text-2xl font-black text-[#7045D8] mt-1">{conversionRate}%</div>
        </div>
        <div className="p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <div className="text-xs font-semibold text-slate-400">VIP Days Granted</div>
          <div className="text-2xl font-black text-amber-500 mt-1">{totalRewardedDays}d</div>
        </div>
      </div>

      {/* Top Advocates Leaderboard */}
      {topReferrers.length > 0 && (
        <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
            <Trophy className="w-4 h-4 text-amber-500" />
            Top Student Advocates (Leaderboard)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {topReferrers.map(([user, data], rank) => (
              <div
                key={user}
                className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-200/60 dark:border-[#31275E]/60 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    #{rank + 1} {user.slice(0, 18)}
                  </div>
                  <div className="text-[10px] text-[#7045D8] font-mono mt-0.5">Code: {data.code}</div>
                </div>
                <div className="text-right">
                  <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                    {data.count}
                  </span>
                  <div className="text-[9px] text-slate-400">conversions</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Referrals List */}
      <div className="bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-[#31275E]">
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by code, referrer, referee..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#130E26] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#31275E] uppercase font-semibold">
              <tr>
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Referrer</th>
                <th className="py-3 px-4">Referee / Friend</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Reward</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#241D48]">
              {filteredReferrals.length > 0 ? (
                filteredReferrals.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-[#1B1536]">
                    <td className="py-3 px-4 font-mono font-bold text-[#7045D8]">{r.referral_code}</td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {r.referrer_email || r.referrer_id.slice(0, 12)}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {r.referee_email || r.referee_id?.slice(0, 12) || "Pending sign-up"}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.status === "CONVERTED" || r.status === "REWARDED"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                      +{r.reward_value} VIP Days ({r.reward_status})
                    </td>
                    <td className="py-3 px-4 text-right">
                      {r.reward_status === "PENDING" && r.status === "CONVERTED" && (
                        <button
                          onClick={() => handleGrantReward(r)}
                          disabled={updatingId === r.id}
                          className="px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                        >
                          {updatingId === r.id ? "Granting..." : "Grant +7d"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-400">
                    No referral records registered.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
