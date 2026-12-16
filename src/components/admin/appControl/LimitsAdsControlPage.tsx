import React, { useEffect, useState } from "react";
import { Crown, Gauge, Megaphone } from "lucide-react";
import {
  saveUsersAppControl,
  useUsersAppControl,
} from "../../../services/admin/usersAppControlService";
import { UsersAppControlConfig } from "../../../types/usersAppControl";
import { triggerAdminToast } from "../../../utils/adminToast";
import { UsersAppControlLayout } from "./UsersAppControlLayout";

interface Props {
  adminEmail?: string;
}

export const LimitsAdsControlPage: React.FC<Props> = ({ adminEmail = "admin" }) => {
  const { config, loading, refresh } = useUsersAppControl();
  const [draft, setDraft] = useState<UsersAppControlConfig>(config);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(config);
    setIsDirty(false);
  }, [config]);

  const updateLimits = (patch: Partial<UsersAppControlConfig["limitsAndAds"]>) => {
    setDraft((prev) => ({
      ...prev,
      limitsAndAds: { ...prev.limitsAndAds, ...patch },
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveUsersAppControl(
      draft,
      adminEmail,
      "Updated Free Limits, VIP Paywall & Ads rules"
    );
    setIsSaving(false);
    if (res.success) {
      setIsDirty(false);
      triggerAdminToast("success", "Limits & Ads Saved", "User limits and ad rules updated.");
    } else {
      triggerAdminToast("error", "Save Failed", res.error || "Could not save rules.");
    }
  };

  const l = draft.limitsAndAds;

  return (
    <UsersAppControlLayout
      title="Limits, VIP & Ads Control"
      subtitle="Free यूज़र्स की डेली सीमा, Guest लिमिट, VIP Paywall और विज्ञापन (Ads) के नियम तय करें"
      config={config}
      isDirty={isDirty}
      isSaving={isSaving}
      isLoading={loading}
      onRefresh={refresh}
      onSave={handleSave}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Free & Guest Usage Limits */}
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Gauge className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Free & Guest Daily Limits
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                बिना VIP वाले यूज़र्स के लिए प्रतिदिन की सीमा
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Free AI Queries / Day
              </label>
              <input
                type="number"
                min={0}
                max={500}
                value={l.freeDailyAiQueries}
                onChange={(e) => updateLimits({ freeDailyAiQueries: Math.max(0, Number(e.target.value)) })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Free Tests / Day
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={l.freeDailyTests}
                onChange={(e) => updateLimits({ freeDailyTests: Math.max(0, Number(e.target.value)) })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Free PDF Exports / Day
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={l.freeDailyPdfExports}
                onChange={(e) => updateLimits({ freeDailyPdfExports: Math.max(0, Number(e.target.value)) })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Guest Max Questions (Before Login)
              </label>
              <input
                type="number"
                min={0}
                max={200}
                value={l.guestMaxQuestions}
                onChange={(e) => updateLimits({ guestMaxQuestions: Math.max(0, Number(e.target.value)) })}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* 2. VIP Paywall & Master Ads */}
        <div className="space-y-4">
          {/* VIP Controls */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    VIP Paywall Switch
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    OFF करने पर सभी लॉक फ़ीचर्स सभी के लिए फ्री हो जाएंगे
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateLimits({ vipPaywallEnabled: !l.vipPaywallEnabled })}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold cursor-pointer shrink-0 ${
                  l.vipPaywallEnabled
                    ? "bg-amber-500 text-white"
                    : "bg-slate-200 dark:bg-ink-700 text-slate-700 dark:text-slate-200"
                }`}
              >
                {l.vipPaywallEnabled ? "ON" : "OFF (All Free)"}
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                VIP Free Trial Days (0 = No Trial)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={l.vipFreeTrialDays}
                onChange={(e) => updateLimits({ vipFreeTrialDays: Math.max(0, Number(e.target.value)) })}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Ads Master Controls */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Megaphone className="w-5 h-5 text-disha-purple dark:text-disha-purple-light shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Master Ads Switch
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    पूरे ऐप के विज्ञापन एक क्लिक में बंद या चालू करें
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateLimits({ adsMasterEnabled: !l.adsMasterEnabled })}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold cursor-pointer shrink-0 ${
                  l.adsMasterEnabled
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-600 text-white"
                }`}
              >
                {l.adsMasterEnabled ? "ADS ON" : "ADS OFF"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <label className="min-h-[48px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Banner Ads
                </span>
                <input
                  type="checkbox"
                  checked={l.bannerAdsEnabled}
                  onChange={(e) => updateLimits({ bannerAdsEnabled: e.target.checked })}
                  className="w-5 h-5 accent-disha-purple cursor-pointer shrink-0"
                />
              </label>

              <label className="min-h-[48px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Rewarded Unlock
                </span>
                <input
                  type="checkbox"
                  checked={l.rewardedUnlockEnabled}
                  onChange={(e) => updateLimits({ rewardedUnlockEnabled: e.target.checked })}
                  className="w-5 h-5 accent-disha-purple cursor-pointer shrink-0"
                />
              </label>

              <label className="min-h-[48px] flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Ad-Free for VIP
                </span>
                <input
                  type="checkbox"
                  checked={l.adFreeForVip}
                  onChange={(e) => updateLimits({ adFreeForVip: e.target.checked })}
                  className="w-5 h-5 accent-disha-purple cursor-pointer shrink-0"
                />
              </label>

              <div className="min-h-[48px] px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Interstitial / Qs
                </span>
                <input
                  type="number"
                  min={5}
                  max={100}
                  value={l.interstitialEveryNQuestions}
                  onChange={(e) =>
                    updateLimits({ interstitialEveryNQuestions: Math.max(5, Number(e.target.value)) })
                  }
                  className="w-16 h-9 px-2 rounded-lg border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-xs text-center text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </UsersAppControlLayout>
  );
};
