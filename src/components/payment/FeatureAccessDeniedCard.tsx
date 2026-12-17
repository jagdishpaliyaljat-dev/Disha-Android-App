import React from "react";
import { Lock, Crown, Clock } from "lucide-react";
import type { AccessCheckResult } from "../../services/payment/featureAccessService";
import { isVipProgramEnabled } from "../../services/payment/premiumConfigService";

interface FeatureAccessDeniedCardProps {
  title: string;
  access: AccessCheckResult;
  featureKey: string;
  onUpgrade?: () => void;
}

export const FeatureAccessDeniedCard: React.FC<FeatureAccessDeniedCardProps> = ({
  title,
  access,
  featureKey,
  onUpgrade,
}) => {
  const isDailyLimit = access.reason === "daily_limit_exceeded";
  const isMonthlyLimit = access.reason === "monthly_limit_exceeded";
  const isBookmarkCap = access.reason === "bookmark_limit_exceeded";
  const isGlobalDisabled = access.reason === "disabled";

  const activeLimit = isMonthlyLimit ? access.monthlyLimit : access.dailyLimit;
  const activeUsed = isMonthlyLimit ? access.usedMonth ?? 0 : access.usedToday ?? 0;
  const activeRemaining = isMonthlyLimit ? access.remainingMonth ?? 0 : access.remainingToday ?? 0;
  const resetIso = isMonthlyLimit ? access.resetMonthlyAt : access.resetDailyAt;

  const handleUpgrade = () => {
    if (onUpgrade) {
      onUpgrade();
    } else if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: { trigger: featureKey, message: access.message },
        })
      );
    }
  };

  return (
    <div className="bg-white dark:bg-ink-800 border border-amber-300/60 dark:border-amber-700/40 rounded-3xl p-6 text-center space-y-4 shadow-sm">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
        <Lock className="w-6 h-6" />
      </div>

      <div className="space-y-1">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
          {access.message || "यह सुविधा वर्तमान प्लान में प्रतिबंधित है।"}
        </p>
      </div>

      {(isDailyLimit || isMonthlyLimit || isBookmarkCap) &&
        activeLimit !== null &&
        activeLimit !== undefined && (
          <div className="max-w-xs mx-auto p-3 rounded-2xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs space-y-1">
            <div className="flex justify-between font-bold text-slate-700 dark:text-slate-200">
              <span>{isMonthlyLimit ? "Monthly Usage" : isBookmarkCap ? "Saved Bookmarks" : "Daily Usage"}:</span>
              <span className="tabular-nums">{activeUsed} / {activeLimit}</span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Remaining:</span>
              <span className="tabular-nums font-bold text-rose-600 dark:text-rose-400">{activeRemaining}</span>
            </div>
            {resetIso && !isBookmarkCap && (
              <div className="pt-1 border-t border-slate-200 dark:border-ink-600 text-[12px] text-slate-500 flex items-center justify-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Resets: {new Date(resetIso).toLocaleString()}</span>
              </div>
            )}
          </div>
        )}

      {!isGlobalDisabled && isVipProgramEnabled() && (
        <button
          type="button"
          onClick={handleUpgrade}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-disha-purple to-amber-500 text-white text-xs font-semibold shadow-card inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
        >
          <Crown className="w-4 h-4 text-amber-200" />
          <span>VIP पास से अनलॉक करें</span>
        </button>
      )}
    </div>
  );
};
