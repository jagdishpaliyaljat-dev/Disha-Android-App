import React, { useState, useEffect } from "react";
import {
  Sliders,
  ShieldAlert,
  Save,
  CheckCircle2,
  Clock,
  Zap,
  Activity,
  Layers,
  HelpCircle,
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
  const [maxTestsPerHour, setMaxTestsPerHour] = useState(5);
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
          setMaxTestsPerHour(data.value.maxTestsPerHour ?? 5);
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
        maxTestsPerHour,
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
    <div className="space-y-6">
      {/* Banner */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent border border-amber-500/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-[20px] bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-800 dark:text-white">
              ग्लोबल यूसेज व बर्स्ट लिमिट सेटिंग्स (Usage Limits & Rate Throttling)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              डेटा स्क्रैपिंग, अत्यधिक बॉट रिक्वेस्ट्स और अनधिकृत स्क्रीन रिकॉर्डिंग से सुरक्षा हेतु सुरक्षा सीमाएं।
            </p>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={isSaving}
          className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-500/20 flex items-center gap-2 cursor-pointer transition-ui disabled:opacity-50 shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? "सहेज रहे हैं..." : "सीमाएं सहेजें (Save)"}</span>
        </button>
      </div>

      {saveSuccess && (
        <div className="p-4 rounded-[20px] bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>यूसेज लिमिट सेटिंग्स Supabase Cloud पर सफलतापूर्वक सुरक्षित हो गईं!</span>
        </div>
      )}

      {/* Settings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Anti-Scraping Daily Question Limit */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                अधिकतम दैनिक प्रश्न सीमा (Anti-Scraping Cap)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                किसी भी उपयोगकर्ता (VIP सहित) के लिए 24 घंटे में अधिकतम अनुमत प्रश्न
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <input
              type="number"
              min="50"
              max="5000"
              value={maxDailyQuestions}
              onChange={(e) => setMaxDailyQuestions(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-bold text-slate-800 dark:text-white"
            />
            <p className="text-[11px] text-slate-400">
              अनुशंसा: 200 से 500 प्रश्न/दिन। इससे सामान्य छात्रों की पढ़ाई पर कोई असर नहीं पड़ता, किंतु बॉट्स रुकते हैं।
            </p>
          </div>
        </div>

        {/* Burst Test Attempts Limit */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                बर्स्ट टेस्ट सुरक्षा (Burst Rate Protection)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                1 घंटे के भीतर अधिकतम टेस्ट शुरू करने की अनुमति
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <input
              type="number"
              min="1"
              max="30"
              value={maxTestsPerHour}
              onChange={(e) => setMaxTestsPerHour(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-bold text-slate-800 dark:text-white"
            />
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={enableBurstProtection}
                onChange={(e) => setEnableBurstProtection(e.target.checked)}
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                अत्यधिक टेस्ट शुरू करने पर 15 मिनट का कूलडाउन सक्रिय करें
              </span>
            </label>
          </div>
        </div>

        {/* Daily Quota Reset Cycle */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                दैनिक कोटा रीसेट समय (Quota Reset Cycle)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                दैनिक सीमाएं किस समय स्वतः रीसेट होंगी
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <select
              value={resetTimeHour}
              onChange={(e) => setResetTimeHour(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-ink-700 text-xs text-slate-800 dark:text-white focus:outline-hidden focus:border-violet-500"
            >
              <option value="0">12:00 AM Midnight (मध्यरात्रि IST - डिफ़ॉल्ट)</option>
              <option value="4">04:00 AM Early Morning (प्रातः 4 बजे IST)</option>
              <option value="6">06:00 AM Morning (प्रातः 6 बजे IST)</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
