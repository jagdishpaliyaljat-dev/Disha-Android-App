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
  const [saveError, setSaveError] = useState<string | null>(null);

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
    setSaveError(null);

    try {
      const payload = {
        maxDailyQuestions,
        resetTimeHour,
        enableBurstProtection,
        updatedAt: new Date().toISOString(),
        updatedBy: adminEmail,
      };

      if (isSupabaseConfigured()) {
        const { error: upsertErr } = await supabase.from("app_settings").upsert(
          {
            key: "global_usage_limit_config",
            value: payload,
            description: "Global anti-abuse and usage rate limits",
            updated_at: new Date().toISOString(),
            updated_by: adminEmail,
          },
          { onConflict: "key" }
        );
        if (upsertErr) {
          setSaveError(upsertErr.message || "Failed to save usage limits to cloud.");
          return;
        }
      }

      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem("disha_global_usage_limit_config", JSON.stringify(payload));
        } catch {}
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("disha_global_usage_config_updated", { detail: payload }));
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err: any) {
      setSaveError(err?.message || "Unexpected error while saving usage limits.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact Action Bar */}
      <div className="p-4 rounded-2xl bg-white border-[0.75px] border-[#E8E5DF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#FBF2E1] text-[#9E6312]">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#111110]">
              Global Usage Limits & Anti-Abuse
            </h3>
            <p className="text-xs text-[#7D7C76]">
              Daily scraping cap, burst cooldown, and quota reset schedule.
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="h-9 px-4 rounded-xl bg-[#9E6312] hover:bg-[#9E6312] text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition-ui disabled:opacity-50 shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? "Saving..." : "Save Limits"}</span>
        </button>
      </div>

      {saveError && (
        <div className="p-3 rounded-xl bg-[#FBEAE9] border border-[#F3C5C2] flex items-center gap-2 text-[#B42318] text-xs font-semibold">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3 rounded-xl bg-[#EAF2EF] border border-[#C9DDD5] flex items-center gap-2 text-[#0E5A46] text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>Usage limits saved to cloud.</span>
        </div>
      )}

      {/* Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Anti-Scraping Daily Question Limit */}
        <div className="p-4 rounded-2xl bg-white border-[0.75px] border-[#E8E5DF] space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#EAF2EF] text-[#0E5A46]">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#111110]">
                Daily Question Cap
              </h4>
              <p className="text-[11px] text-[#7D7C76]">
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
            className="w-full px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-xs font-bold text-[#111110]"
          />
          <p className="text-[11px] text-[#AAA8A1]">Recommended: 200–500 / day.</p>
        </div>

        {/* Burst Protection */}
        <div className="p-4 rounded-2xl bg-white border-[0.75px] border-[#E8E5DF] space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#FBF2E1] text-[#9E6312]">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#111110]">
                Burst Protection
              </h4>
              <p className="text-[11px] text-[#7D7C76]">
                Cooldown on rapid requests
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={enableBurstProtection}
              onChange={(e) => setEnableBurstProtection(e.target.checked)}
              className="rounded border-[#E6E3DC] text-[#9E6312] focus:ring-[#9E6312]"
            />
            <span className="text-xs font-medium text-[#4A4A46]">
              Enable 15-min burst cooldown
            </span>
          </label>
        </div>

        {/* Daily Quota Reset Cycle */}
        <div className="p-4 rounded-2xl bg-white border-[0.75px] border-[#E8E5DF] space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#EAF2EF] text-[#0E5A46]">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#111110]">
                Quota Reset Time
              </h4>
              <p className="text-[11px] text-[#7D7C76]">
                Daily reset hour (IST)
              </p>
            </div>
          </div>

          <select
            value={resetTimeHour}
            onChange={(e) => setResetTimeHour(Number(e.target.value))}
            className="w-full px-3 py-2 rounded-xl border-[0.75px] border-[#E8E5DF] bg-white text-xs text-[#111110] focus:outline-hidden focus:border-[#0E5A46]"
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
