import React, { useState, useEffect } from "react";
import {
  Save,
  Shield,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Clock,
  BookOpen,
  Bookmark,
  Zap,
  Eye,
  Rocket,
  History,
  RefreshCw,
} from "lucide-react";
import { FreePlanConfig, FreePlanVersionRecord } from "../../../types/planManagement";
import {
  fetchFreePlanVersions,
  rollbackFreePlanVersion,
  getFreePlanSyncMeta,
} from "../../../services/payment/planManagementService";
import { canAccess } from "../../../services/payment/featureAccessService";
import { triggerHaptic, playClickSound } from "../../../utils/audioFeedback";
import { triggerAdminToast } from "../../../utils/adminToast";

interface FreePlanEditorTabProps {
  config: FreePlanConfig;
  adminEmail?: string;
  onSave: (config: FreePlanConfig, options?: { publish?: boolean; releaseNotes?: string }) => Promise<boolean>;
  onReload?: () => void;
}

export const ALL_DISHA_FEATURE_OPTIONS = [
  { key: "pyq_practice", label: "PYQ प्रश्न अभ्यास (PYQ Vault)" },
  { key: "mcq_practice", label: "MCQ सामान्य अभ्यास (MCQ Sessions)" },
  { key: "topic_tests", label: "टॉपिक-वाइज़ टेस्ट पेपर्स" },
  { key: "chapter_tests", label: "अध्याय-वाइज़ टेस्ट पेपर्स" },
  { key: "subject_tests", label: "सब्जेक्ट-वाइज़ टेस्ट्स" },
  { key: "mock_tests", label: "RPSC व RSMSSB लाइव मॉक टेस्ट" },
  { key: "full_length_tests", label: "फुल-लेंथ परीक्षा सिमुलेटर" },
  { key: "mistake_bank", label: "मिस्टेक बैंक रिवीज़न" },
  { key: "bookmarks", label: "बुकमार्क्स (सहेजे गए प्रश्न)" },
  { key: "revision_tracker", label: "स्मार्ट रिवीज़न ट्रैकर" },
  { key: "test_history", label: "टेस्ट इतिहास व पिछले परिणाम" },
  { key: "performance_analytics", label: "परफॉर्मेंस एनालिटिक्स व हीटमैप" },
  { key: "leaderboard", label: "साप्ताहिक व सत्र लीडरबोर्ड" },
  { key: "live_battle", label: "1v1 लाइव क्विज़ मुकाबला" },
  { key: "custom_test", label: "कस्टम स्मार्ट टेस्ट क्रिएटर" },
  { key: "omr_scanner", label: "स्मार्ट OMR शीट स्कैनर" },
  { key: "pyq_solutions", label: "विस्तृत प्रश्न हल व शॉर्ट ट्रिक्स" },
  { key: "state_merit_rank", label: "All-Rajasthan मेरिट रैंकिंग" },
  { key: "pdf_export", label: "PDF टेस्ट पेपर डाउनलोड" },
  { key: "ad_free", label: "विज्ञापन-मुक्त अनुभव" },
  { key: "ai_tutor", label: "दिशा AI ट्यूटर (24x7 डाउट सॉल्वर)" },
];

/**
 * Android-friendly numeric limit input: allows clearing/typing without snapping back to 0/1 mid-edit.
 */
const NumericLimitInput: React.FC<{
  value: number;
  min: number;
  max: number;
  onCommit: (val: number) => void;
}> = ({ value, min, max, onCommit }) => {
  const [draft, setDraft] = useState<string>(() => String(value ?? min));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value ?? min));
    }
  }, [value, min, focused]);

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9]/g, "");
        setDraft(cleaned);
        if (cleaned !== "") {
          const parsed = parseInt(cleaned, 10);
          if (Number.isFinite(parsed)) {
            onCommit(Math.max(min, Math.min(max, parsed)));
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = parseInt(draft, 10);
        const finalVal = Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : min;
        setDraft(String(finalVal));
        onCommit(finalVal);
      }}
      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/40"
    />
  );
};

export const FreePlanEditorTab: React.FC<FreePlanEditorTabProps> = ({
  config,
  adminEmail = "admin",
  onSave,
  onReload,
}) => {
  const [formData, setFormData] = useState<FreePlanConfig>(() => ({ ...config }));
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [releaseNotes, setReleaseNotes] = useState("");
  const [versions, setVersions] = useState<FreePlanVersionRecord[]>([]);
  const [previewFeatureKey, setPreviewFeatureKey] = useState("mock_tests");
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  useEffect(() => {
    // Do not wipe unsaved admin ticks when background Realtime/30s sync refreshes `config`
    if (!isDirty) {
      setFormData({ ...config });
    }
  }, [config, isDirty]);

  const loadVersions = async () => {
    const list = await fetchFreePlanVersions(15);
    setVersions(list);
  };

  useEffect(() => {
    loadVersions();
  }, []);

  const enabledKeys = new Set(formData.accessibleFeatures || []);
  const enabledCount = ALL_DISHA_FEATURE_OPTIONS.filter((f) => enabledKeys.has(f.key)).length;
  const disabledCount = ALL_DISHA_FEATURE_OPTIONS.length - enabledCount;
  const syncMeta = getFreePlanSyncMeta();

  const handleToggleAccessibleFeature = (key: string) => {
    triggerHaptic("light");
    setIsDirty(true);
    setFormData((prev) => {
      const currentList = Array.isArray(prev.accessibleFeatures) ? prev.accessibleFeatures : [];
      const exists = currentList.includes(key);
      const updated = exists ? currentList.filter((k) => k !== key) : [...currentList, key];
      return { ...prev, accessibleFeatures: updated };
    });
  };

  const handleSelectAllAccessible = (enableAll: boolean) => {
    triggerHaptic("light");
    setIsDirty(true);
    setFormData((prev) => ({
      ...prev,
      accessibleFeatures: enableAll ? ALL_DISHA_FEATURE_OPTIONS.map((f) => f.key) : [],
    }));
  };

  const handleToggleUnlimitedFeature = (key: string) => {
    triggerHaptic("light");
    setIsDirty(true);
    setFormData((prev) => {
      const limits = { ...(prev.featureLimits || {}) };
      const currentUnlimited = Boolean(limits[key]?.unlimited);
      limits[key] = { ...limits[key], unlimited: !currentUnlimited };
      return { ...prev, featureLimits: limits };
    });
  };

  const handleSaveAction = async (publish: boolean) => {
    triggerHaptic("medium");
    playClickSound();
    setIsSaving(true);
    setSaveFeedback(null);

    let success = false;
    try {
      success = await onSave(formData, {
        publish,
        releaseNotes: releaseNotes.trim() || (publish ? "Published Free Plan settings" : "Saved Free Plan draft"),
      });
    } catch {
      success = false;
    } finally {
      setIsSaving(false);
    }

    if (success) {
      setIsDirty(false);
      setReleaseNotes("");
      await loadVersions();
      setSaveFeedback({
        type: "success",
        text: publish
          ? "मुफ़्त प्लान सेटिंग्स सहेजी गईं और सभी Student Apps में लाइव प्रकाशित (Published) कर दी गईं!"
          : "ड्राफ्ट (Draft) सुरक्षित हो गया है। लाइव करने हेतु Publish बटन दबाएं।",
      });
      setTimeout(() => setSaveFeedback(null), 4500);
    } else {
      setSaveFeedback({
        type: "error",
        text: "कॉन्फ़िगरेशन सहेजने में त्रुटि हुई। अपनी एडमिन अनुमतियां जांचें।",
      });
    }
  };

  const handleRollback = async (ver: FreePlanVersionRecord) => {
    setRollingBackId(ver.id);
    const res = await rollbackFreePlanVersion(ver.id, `Rollback to v${ver.versionNumber}`, adminEmail);
    setRollingBackId(null);
    if (res.success && res.config) {
      setIsDirty(false);
      setFormData(res.config);
      await loadVersions();
      onReload?.();
      triggerAdminToast(`Free Plan rolled back to v${ver.versionNumber}`, "success");
    } else {
      triggerAdminToast(res.error || "Rollback failed", "error");
    }
  };

  // Live "Preview as Free Student" entitlement test
  const simulatedFreeStudent = {
    id: "preview_free_student",
    name: "Preview Free Student",
    email: "preview.free@dishapyq.in",
    role: "student" as const,
    isPremium: false,
    createdAt: new Date().toISOString(),
  };
  const simulatedAccess = canAccess(previewFeatureKey, simulatedFreeStudent, {
    freePlanOverride: formData,
  });

  return (
    <div className="space-y-6">
      {/* Status & Publish Control Header */}
      <div className="p-5 rounded-3xl bg-gradient-to-r from-disha-purple/10 via-disha-purple/5 to-transparent border border-disha-purple/20 space-y-4">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-[20px] bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-800 dark:text-white">
                  Dedicated Free Tier Control
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-600">
                  {formData.status || syncMeta.status} • v{formData.configVersion || syncMeta.version}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-disha-purple/15 text-disha-purple">
                  Sync: {formData.syncSource === "cloud" ? "Supabase Live" : "Synced Local + Cloud"}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Enabled: <strong className="text-emerald-600">{enabledCount}</strong> • Disabled (Locked for Free):{" "}
                <strong className="text-rose-600">{disabledCount}</strong> • Total: {ALL_DISHA_FEATURE_OPTIONS.length}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Last Saved: {formData.updatedAt ? new Date(formData.updatedAt).toLocaleString() : "Baseline"} •
                Last Published: {formData.lastPublishedAt ? new Date(formData.lastPublishedAt).toLocaleString() : "Live"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto">
            <button
              type="button"
              onClick={() => handleSaveAction(false)}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-ink-600 bg-white dark:bg-ink-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              onClick={() => handleSaveAction(true)}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold shadow-md shadow-disha-purple/20 flex items-center gap-2 cursor-pointer transition-ui disabled:opacity-50"
            >
              <Rocket className="w-4 h-4" />
              <span>{isSaving ? "Saving & Publishing..." : "Save & Publish to Student Apps"}</span>
            </button>
          </div>
        </div>

        <input
          type="text"
          value={releaseNotes}
          onChange={(e) => setReleaseNotes(e.target.value)}
          placeholder="Optional change note for audit & rollback history (e.g. Restricted mock tests to 1/day)..."
          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-white/80 dark:bg-ink-900 text-xs"
        />
      </div>

      {saveFeedback && (
        <div
          className={`p-4 rounded-[20px] border flex items-center gap-2 text-xs font-bold ${
            saveFeedback.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
              : "bg-rose-500/10 border-rose-500/20 text-rose-600"
          }`}
        >
          {saveFeedback.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span>{saveFeedback.text}</span>
        </div>
      )}

      {/* Grid of Limits */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Daily & Monthly Question Limits */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">प्रश्न सीमा (Questions Cap)</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">दैनिक व मासिक प्रश्न अभ्यास सीमा</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">दैनिक प्रश्न (Daily)</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.questionLimitDaily === null}
                    onChange={(e) => {
                      setIsDirty(true);
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        questionLimitDaily: checked ? null : 30,
                      }));
                    }}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <span>असीमित (Unlimited)</span>
                </label>
              </div>
              {formData.questionLimitDaily !== null ? (
                <NumericLimitInput
                  value={formData.questionLimitDaily}
                  min={1}
                  max={1000}
                  onCommit={(val) => {
                    setIsDirty(true);
                    setFormData((prev) => ({ ...prev, questionLimitDaily: val }));
                  }}
                />
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ∞ असीमित दैनिक प्रश्न (Unlimited)
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">मासिक प्रश्न (Monthly)</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.questionLimitMonthly === null}
                    onChange={(e) => {
                      setIsDirty(true);
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        questionLimitMonthly: checked ? null : 600,
                      }));
                    }}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <span>असीमित (Unlimited)</span>
                </label>
              </div>
              {formData.questionLimitMonthly !== null ? (
                <NumericLimitInput
                  value={formData.questionLimitMonthly}
                  min={1}
                  max={50000}
                  onCommit={(val) => {
                    setIsDirty(true);
                    setFormData((prev) => ({ ...prev, questionLimitMonthly: val }));
                  }}
                />
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ∞ असीमित मासिक प्रश्न (Unlimited)
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mock Test Limits */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">मॉक टेस्ट सीमा (Mock Tests)</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">मुफ़्त छात्र कितने टेस्ट दे सकते हैं</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">दैनिक मॉक टेस्ट (Daily)</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.mockTestLimitDaily === null}
                    onChange={(e) => {
                      setIsDirty(true);
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        mockTestLimitDaily: checked ? null : 1,
                      }));
                    }}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <span>असीमित</span>
                </label>
              </div>
              {formData.mockTestLimitDaily !== null ? (
                <NumericLimitInput
                  value={formData.mockTestLimitDaily}
                  min={0}
                  max={50}
                  onCommit={(val) => {
                    setIsDirty(true);
                    setFormData((prev) => ({ ...prev, mockTestLimitDaily: val }));
                  }}
                />
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ∞ असीमित दैनिक टेस्ट्स
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">मासिक मॉक टेस्ट (Monthly)</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.mockTestLimitMonthly === null}
                    onChange={(e) => {
                      setIsDirty(true);
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        mockTestLimitMonthly: checked ? null : 5,
                      }));
                    }}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <span>असीमित</span>
                </label>
              </div>
              {formData.mockTestLimitMonthly !== null ? (
                <NumericLimitInput
                  value={formData.mockTestLimitMonthly}
                  min={0}
                  max={200}
                  onCommit={(val) => {
                    setIsDirty(true);
                    setFormData((prev) => ({ ...prev, mockTestLimitMonthly: val }));
                  }}
                />
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ∞ असीमित मासिक टेस्ट्स
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bookmarks & Test History Retention */}
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Bookmark className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">बुकमार्क्स व टेस्ट इतिहास</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">डेटा रिटेंशन व सेव करने की सीमा</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">अधिकतम बुकमार्क (Max Bookmarks)</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.bookmarksMax === null}
                    onChange={(e) => {
                      setIsDirty(true);
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        bookmarksMax: checked ? null : 50,
                      }));
                    }}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <span>असीमित</span>
                </label>
              </div>
              {formData.bookmarksMax !== null ? (
                <NumericLimitInput
                  value={formData.bookmarksMax}
                  min={0}
                  max={5000}
                  onCommit={(val) => {
                    setIsDirty(true);
                    setFormData((prev) => ({ ...prev, bookmarksMax: val }));
                  }}
                />
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ∞ असीमित बुकमार्क्स
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">टेस्ट इतिहास रिटेंशन (दिन)</span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.testHistoryRetentionDays === null}
                    onChange={(e) => {
                      setIsDirty(true);
                      const checked = e.target.checked;
                      setFormData((prev) => ({
                        ...prev,
                        testHistoryRetentionDays: checked ? null : 14,
                      }));
                    }}
                    className="rounded border-slate-300 text-violet-600"
                  />
                  <span>आजीवन (Lifetime)</span>
                </label>
              </div>
              {formData.testHistoryRetentionDays !== null ? (
                <NumericLimitInput
                  value={formData.testHistoryRetentionDays}
                  min={1}
                  max={3650}
                  onCommit={(val) => {
                    setIsDirty(true);
                    setFormData((prev) => ({ ...prev, testHistoryRetentionDays: val }));
                  }}
                />
              ) : (
                <div className="px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  ∞ आजीवन सुरक्षित (Lifetime Retention)
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Accessible Features Checklist */}
      <div className="p-6 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">
              मुफ़्त प्लान में सुलभ फ़ीचर्स (Accessible Features for Free Students)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              टिक हटाए गए फ़ीचर्स मुफ़्त छात्रों के लिए पूरी तरह बंद (VIP Locked) रहते हैं।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectAllAccessible(true)}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
            >
              सभी चुनें
            </button>
            <button
              type="button"
              onClick={() => handleSelectAllAccessible(false)}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              सभी बंद करें
            </button>
            <span className="text-xs font-bold text-violet-600 dark:text-violet-400 bg-violet-500/10 px-3 py-1 rounded-full">
              {enabledCount} Enabled / {disabledCount} Disabled
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_DISHA_FEATURE_OPTIONS.map((f) => {
            const isAccessible = enabledKeys.has(f.key);
            const isUnlimited = Boolean(formData.featureLimits?.[f.key]?.unlimited);

            return (
              <div
                key={f.key}
                className={`flex items-center justify-between p-3 rounded-[20px] border transition-[border-color,background-color,box-shadow,transform] ${
                  isAccessible
                    ? "bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10"
                    : "bg-slate-100/50 dark:bg-white/[0.01] border-dashed border-slate-200 dark:border-white/5 opacity-60"
                }`}
              >
                <label className="flex items-center gap-3 py-0.5 cursor-pointer flex-1 min-w-0 select-none">
                  <input
                    type="checkbox"
                    checked={isAccessible}
                    onChange={() => handleToggleAccessibleFeature(f.key)}
                    className="w-5 h-5 rounded border-slate-300 text-disha-purple focus:ring-disha-purple shrink-0 cursor-pointer"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                    {f.label}
                  </span>
                </label>

                {isAccessible && (
                  <button
                    type="button"
                    onClick={() => handleToggleUnlimitedFeature(f.key)}
                    className={`ml-2 px-2 py-0.5 rounded-lg text-[10px] font-bold transition-ui cursor-pointer ${
                      isUnlimited
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400"
                    }`}
                    title="Toggle unlimited free access"
                  >
                    {isUnlimited ? "∞ Unlimited" : "सीमित"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Preview as Free Student & Test Access Permission + Version History / Rollback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase text-slate-700 dark:text-white flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-disha-purple" /> Preview as Free Student (Live Test Access)
            </h4>
          </div>
          <select
            value={previewFeatureKey}
            onChange={(e) => setPreviewFeatureKey(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
          >
            {ALL_DISHA_FEATURE_OPTIONS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label} ({f.key})
              </option>
            ))}
          </select>
          <div
            className={`p-3.5 rounded-[20px] border text-xs space-y-1 ${
              simulatedAccess.allowed
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
            }`}
          >
            <p className="font-black">
              Result: {simulatedAccess.allowed ? "ALLOWED (Free Student Can Access)" : "DENIED (Blocked + Upgrade Gate)"}
            </p>
            <p className="font-mono text-[11px]">Reason Code: {simulatedAccess.reason}</p>
            {simulatedAccess.allowed && (
              <p className="text-[11px]">
                Daily Cap: {simulatedAccess.isUnlimited || simulatedAccess.dailyLimit === null ? "∞ Unlimited" : `${simulatedAccess.dailyLimit}`} •
                Monthly Cap: {simulatedAccess.isUnlimited || simulatedAccess.monthlyLimit === null ? "∞ Unlimited" : `${simulatedAccess.monthlyLimit}`}
              </p>
            )}
            {simulatedAccess.message && <p className="text-[11px] opacity-90">{simulatedAccess.message}</p>}
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase text-slate-700 dark:text-white flex items-center gap-1.5">
              <History className="w-4 h-4 text-disha-purple" /> Free Plan Change History &amp; Rollback
            </h4>
            <button type="button" onClick={loadVersions} className="p-1.5 rounded-lg border border-slate-200 dark:border-ink-600 cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          {versions.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">Save or publish a change to record version history.</p>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {versions.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold">
                      v{v.versionNumber} <span className="text-[10px] uppercase text-disha-purple">({v.status})</span>
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{v.releaseNotes}</p>
                  </div>
                  {v.status !== "published" && (
                    <button
                      type="button"
                      disabled={rollingBackId === v.id}
                      onClick={() => handleRollback(v)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-ink-600 hover:border-disha-purple text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" /> Rollback
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
