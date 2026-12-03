import React, { useState, useEffect } from "react";
import { AppSettings, UserProfile, ActiveTab } from "../types";
import {
  X,
  Shuffle,
  Volume2,
  Smartphone,
  Type,
  Sparkles,
  Zap,
  Database,
  Download,
  Upload,
  SlidersHorizontal,
  Eye,
  EyeOff,
  CheckCircle2,
} from "lucide-react";
import {
  exportStudentBackupToFile,
  restoreStudentBackupFromJSON,
} from "../utils/studentBackupService";
import {
  playCorrectSound,
  playClickSound,
  triggerHaptic,
} from "../utils/audioFeedback";

export const POPULAR_TARGET_EXAMS = [
  "RPSC RAS (Prelims & Mains)",
  "RPSC Sub Inspector (SI)",
  "RSMSSB CET (Graduate / 12th)",
  "REET (Level 1 & 2)",
  "Rajasthan Patwar",
  "RPSC 1st & 2nd Grade Teacher",
  "RPSC Assistant Professor",
  "Rajasthan Police Constable",
];

type SettingsSection = "practice" | "ai" | "backup";

export interface AppSettingsModalProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onClose: () => void;
  userProfile?: UserProfile | null;
  onUpdateProfile?: (updated: Partial<UserProfile>) => void;
  initialTab?: string;
  onNavigateTab?: (tab: ActiveTab) => void;
  onOpenAbout?: () => void;
}

const normalizeInitialTab = (tab?: string): SettingsSection => {
  if (tab === "practice" || tab === "ai" || tab === "backup") return tab;
  return "practice";
};

export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  settings,
  onUpdateSettings,
  onClose,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsSection>(() =>
    normalizeInitialTab(initialTab)
  );
  const [backupNotice, setBackupNotice] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);

  const toggleSetting = (key: keyof AppSettings) => {
    const newVal = !settings[key];
    onUpdateSettings({ [key]: newVal });
    playClickSound(settings.soundEffects !== false);
    triggerHaptic("light", settings.hapticFeedback !== false);
  };

  const updateSetting = (newPartial: Partial<AppSettings>) => {
    onUpdateSettings(newPartial);
    playClickSound(settings.soundEffects !== false);
    triggerHaptic("light", settings.hapticFeedback !== false);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const practiceToggles: Array<{
    key: keyof AppSettings;
    label: string;
    description: string;
    icon: React.ReactNode;
    checked: boolean;
    onToggle: () => void;
  }> = [
    {
      key: "shuffleQuestions",
      label: "Randomize Questions",
      description: "Shuffle question order automatically during practice",
      icon: <Shuffle size={18} />,
      checked: Boolean(settings.shuffleQuestions),
      onToggle: () => toggleSetting("shuffleQuestions"),
    },
    {
      key: "instantExplanation",
      label: "Instant Solutions",
      description: "Show detailed explanation immediately after answering",
      icon: <Zap size={18} />,
      checked: settings.instantExplanation !== false,
      onToggle: () => toggleSetting("instantExplanation"),
    },
    {
      key: "soundEffects",
      label: "Audio Chimes",
      description: "Play sound cues for correct and incorrect answers",
      icon: <Volume2 size={18} />,
      checked: settings.soundEffects !== false,
      onToggle: () => {
        toggleSetting("soundEffects");
        if (!settings.soundEffects) playCorrectSound(true);
      },
    },
    {
      key: "hapticFeedback",
      label: "Haptic Touch",
      description: "Subtle vibration feedback when selecting options",
      icon: <Smartphone size={18} />,
      checked: settings.hapticFeedback !== false,
      onToggle: () => toggleSetting("hapticFeedback"),
    },
  ];

  const tabs: Array<{ id: SettingsSection; label: string }> = [
    { id: "practice", label: "Practice" },
    { id: "ai", label: "AI Tutor" },
    { id: "backup", label: "Backup" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Settings"
      className="fixed inset-0 z-[100] w-full h-full bg-[#F8FAFC] dark:bg-[#130E26] flex flex-col overflow-hidden animate-in fade-in duration-150"
    >
      {/* Top Accent */}
      <div className="h-1 w-full bg-gradient-to-r from-[#7045D8] via-[#8B5CF6] to-[#A78BFA] shrink-0" />

      {/* Header */}
      <header className="px-4 sm:px-6 pt-[calc(14px+env(safe-area-inset-top,0px))] pb-3.5 bg-white dark:bg-[#1B1536] border-b border-slate-200 dark:border-[#31275E] shrink-0">
        <div className="max-w-2xl mx-auto w-full flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
              <SlidersHorizontal size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-50 tracking-tight truncate">
                App Settings
              </h3>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Practice preferences, AI engine &amp; local backup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#241D48] border border-slate-200 dark:border-[#31275E] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#7045D8] dark:hover:text-[#A78BFA] transition-colors cursor-pointer shrink-0 active:scale-95"
          >
            <X size={17} />
          </button>
        </div>
      </header>

      {/* Segmented Filter Bar */}
      <div className="px-4 sm:px-6 py-2.5 bg-white/70 dark:bg-[#171329] border-b border-slate-200 dark:border-[#31275E] shrink-0">
        <div className="max-w-2xl mx-auto w-full grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#130E26] border border-slate-200/70 dark:border-[#31275E]">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic("light", settings.hapticFeedback !== false);
                  setActiveTab(tab.id);
                }}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#7045D8] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
        <div className="max-w-2xl mx-auto w-full space-y-5">
          {/* SECTION 1: PRACTICE & READING */}
          {activeTab === "practice" && (
            <section className="space-y-2.5">
              <h4 className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
                Practice &amp; Reading
              </h4>

              <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-2xs divide-y divide-slate-100 dark:divide-[#31275E]/70 overflow-hidden">
                {/* Question Font Size */}
                <div className="p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                      <Type size={18} />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block">
                        Question Font Size
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                        Adjust text size for questions and options
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "S", label: "Small" },
                        { id: "M", label: "Medium" },
                        { id: "L", label: "Large" },
                      ] as const
                    ).map((size) => {
                      const active = settings.textSize === size.id;
                      return (
                        <button
                          key={size.id}
                          type="button"
                          onClick={() => updateSetting({ textSize: size.id })}
                          className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                            active
                              ? "bg-[#7045D8] text-white border-[#7045D8] shadow-xs"
                              : "bg-slate-50 dark:bg-[#130E26] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#31275E] hover:border-[#7045D8]/60"
                          }`}
                        >
                          {size.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Practice Toggles */}
                {practiceToggles.map((item) => (
                  <div
                    key={item.key}
                    className="p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block truncate">
                          {item.label}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block leading-snug">
                          {item.description}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      aria-label={item.label}
                      onClick={item.onToggle}
                      className={`w-11 h-6 rounded-full transition-colors relative p-0.5 cursor-pointer shrink-0 ${
                        item.checked
                          ? "bg-[#7045D8]"
                          : "bg-slate-200 dark:bg-[#31275E]"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          item.checked ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION 2: AI TUTOR ENGINE */}
          {activeTab === "ai" && (
            <section className="space-y-2.5">
              <h4 className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
                AI Tutor Engine
              </h4>

              <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-2xs p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block">
                      Custom Gemini API Key
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      Optional: use your own key instead of the built-in AI engine
                    </span>
                  </div>
                </div>

                <div className="relative">
                  <input
                    type={showApiKey ? "text" : "password"}
                    placeholder="Paste Gemini API Key (AIzaSy...)"
                    value={settings.geminiApiKey || ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSetting({
                        geminiApiKey: val,
                        useCustomApiKey: val.trim().length > 0,
                      });
                    }}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-slate-900 dark:text-slate-50 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-[#7045D8]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    aria-label={showApiKey ? "Hide API key" : "Show API key"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    {settings.geminiApiKey ? (
                      <>
                        <CheckCircle2 size={13} className="text-emerald-500" />
                        <span>Custom key saved</span>
                      </>
                    ) : (
                      <span>Using Disha Default AI Engine</span>
                    )}
                  </span>
                  {settings.geminiApiKey && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Use Custom
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(settings.useCustomApiKey)}
                        aria-label="Use Custom Gemini API Key"
                        onClick={() =>
                          updateSetting({
                            useCustomApiKey: !settings.useCustomApiKey,
                          })
                        }
                        className={`w-9 h-5 rounded-full transition-colors relative p-0.5 cursor-pointer ${
                          settings.useCustomApiKey
                            ? "bg-[#7045D8]"
                            : "bg-slate-200 dark:bg-[#31275E]"
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                            settings.useCustomApiKey
                              ? "translate-x-4"
                              : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* SECTION 3: DATA BACKUP & RESTORE */}
          {activeTab === "backup" && (
            <section className="space-y-2.5">
              <h4 className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
                Data Backup &amp; Restore
              </h4>

              <div className="bg-white dark:bg-[#1B1536] rounded-2xl border border-slate-200 dark:border-[#31275E] shadow-2xs p-4 space-y-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Database size={18} />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-50 block">
                      Offline JSON Backup
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      Export or restore your bookmarks, notes, and test history
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light", settings.hapticFeedback !== false);
                      exportStudentBackupToFile();
                      setBackupNotice({
                        text: "Backup file exported.",
                        ok: true,
                      });
                    }}
                    className="py-2.5 px-3 rounded-xl bg-[#7045D8] hover:bg-[#5B32BF] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs active:scale-98"
                  >
                    <Download size={15} />
                    <span>Export Backup</span>
                  </button>

                  <label className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#241D48] dark:hover:bg-[#31275E] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-98">
                    <Upload size={15} />
                    <span>Restore Backup</span>
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          const content = event.target?.result as string;
                          if (content) {
                            const res = restoreStudentBackupFromJSON(content);
                            setBackupNotice({
                              text: res.message,
                              ok: res.success !== false,
                            });
                            triggerHaptic(
                              "medium",
                              settings.hapticFeedback !== false
                            );
                          }
                        };
                        reader.readAsText(file);
                      }}
                    />
                  </label>
                </div>

                {backupNotice && (
                  <p
                    className={`text-xs font-bold text-center ${
                      backupNotice.ok
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {backupNotice.text}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="px-4 sm:px-6 pt-3 pb-[calc(14px+env(safe-area-inset-bottom,0px))] bg-white dark:bg-[#1B1536] border-t border-slate-200 dark:border-[#31275E] shrink-0">
        <div className="max-w-2xl mx-auto w-full">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer active:scale-98 transition-all"
          >
            Done
          </button>
        </div>
      </footer>
    </div>
  );
};
