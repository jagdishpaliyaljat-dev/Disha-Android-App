import React, { useState, useEffect } from "react";
import {
  ShieldAlert,
  Save,
  CheckCircle2,
  Clock,
  Zap,
  Activity,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../../lib/supabase";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";

interface UsageLimitConfigTabProps {
  adminEmail?: string;
}

export const UsageLimitConfigTab: React.FC<UsageLimitConfigTabProps> = ({
  adminEmail = "admin",
}) => {
  const [maxDailyQuestions, setMaxDailyQuestions] = useState(200);
  const [resetTimeHour, setResetTimeHour] = useState(0); // 0 = Midnight IST
  const [enableBurstProtection, setEnableBurstProtection] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    async function loadConfig() {
      try {
        const { data } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "global_usage_limit_config")
          .maybeSingle();

        if (data?.value) {
          setMaxDailyQuestions(data.value.maxDailyQuestions ?? 200);
          setResetTimeHour(data.value.resetTimeHour ?? 0);
          setEnableBurstProtection(data.value.enableBurstProtection !== false);
        }
      } catch {}
    }
    loadConfig();
  }, []);

  const handleSave = async () => {
    triggerHaptic("medium");
    playClickSound();
    setIsSaving(true);
    setSaveSuccess(false);

    try {
      const payload = {
        maxDailyQuestions,
        resetTimeHour,
        enableBurstProtection,
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail,
      };

      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem("disha_global_usage_limit_config", JSON.stringify(payload));
        } catch {}
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha_global_usage_config_updated", { detail: payload }));
      }
      if (isSupabaseConfigured()) {
        await supabase.from("app_settings").upsert(
          {
            key: "global_usage_limit_config",
            value: payload,
            description: "Global anti-abuse and usage rate limits",
            updated_at: new Date().toISOString(),
            updated_by: adminEmail,
          },
          { onConflict: "key" }
        );
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch {
      // ignore
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Action Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Global Usage Limits & Anti-Abuse
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily scraping cap, burst cooldown, and quota reset schedule.
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition-ui disabled:opacity-50 shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? "Saving..." : "Save Limits"}</span>
        </button>
      </div>

      {saveSuccess && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Usage limits saved to cloud.</span>
        </div>
      )}

      {/* Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Anti-Scraping Daily Question Limit */}
        <div className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                Daily Question Cap
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Max questions per user in 24h
              </p>
            </div>
          </div>

          <input
            type="number"
            min="50"
            max="5000"
            value={maxDailyQuestions}
            onChange={(e) => setMaxDailyQuestions(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-bold text-slate-800 dark:text-white"
          />
          <p className="text-[11px] text-slate-400">Recommended: 200–500 / day.</p>
        </div>

        {/* Burst Protection */}
        <div className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                Burst Protection
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Cooldown on rapid requests
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={enableBurstProtection}
              onChange={(e) => setEnableBurstProtection(e.target.checked)}
              className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
            />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Enable 15-min burst cooldown
            </span>
          </label>
        </div>

        {/* Daily Quota Reset Cycle */}
        <div className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                Quota Reset Time
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Daily reset hour (IST)
              </p>
            </div>
          </div>

          <select
            value={resetTimeHour}
            onChange={(e) => setResetTimeHour(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ink-700 text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
          >
            <option value="0">12:00 AM Midnight IST</option>
            <option value="4">04:00 AM IST</option>
            <option value="6">06:00 AM IST</option>
          </select>
        </div>
      </div>
    </div>
  );
};
