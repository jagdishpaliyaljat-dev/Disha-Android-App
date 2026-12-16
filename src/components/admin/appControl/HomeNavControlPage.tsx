import React, { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, LayoutGrid, Navigation, Plus, X } from "lucide-react";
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

export const HomeNavControlPage: React.FC<Props> = ({ adminEmail = "admin" }) => {
  const { config, loading, refresh } = useUsersAppControl();
  const [draft, setDraft] = useState<UsersAppControlConfig>(config);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [newExam, setNewExam] = useState("");

  useEffect(() => {
    setDraft(config);
    setIsDirty(false);
  }, [config]);

  const moveItem = <T extends { order: number }>(
    list: T[],
    index: number,
    dir: -1 | 1
  ): T[] => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return list;
    const copy = [...list];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    return copy.map((item, idx) => ({ ...item, order: idx + 1 }));
  };

  const toggleBottomTab = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        bottomNavTabs: prev.layout.bottomNavTabs.map((t) =>
          t.id === id ? { ...t, enabled: !t.enabled } : t
        ),
      },
    }));
    setIsDirty(true);
  };

  const reorderBottomTab = (index: number, dir: -1 | 1) => {
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        bottomNavTabs: moveItem(prev.layout.bottomNavTabs, index, dir),
      },
    }));
    setIsDirty(true);
  };

  const toggleHomeSection = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        homeSections: prev.layout.homeSections.map((s) =>
          s.id === id ? { ...s, enabled: !s.enabled } : s
        ),
      },
    }));
    setIsDirty(true);
  };

  const reorderHomeSection = (index: number, dir: -1 | 1) => {
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        homeSections: moveItem(prev.layout.homeSections, index, dir),
      },
    }));
    setIsDirty(true);
  };

  const addFeaturedExam = () => {
    const trimmed = newExam.trim();
    if (!trimmed) return;
    if (draft.layout.featuredExams.includes(trimmed)) {
      setNewExam("");
      return;
    }
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        featuredExams: [...prev.layout.featuredExams, trimmed],
      },
    }));
    setNewExam("");
    setIsDirty(true);
  };

  const removeFeaturedExam = (exam: string) => {
    setDraft((prev) => ({
      ...prev,
      layout: {
        ...prev.layout,
        featuredExams: prev.layout.featuredExams.filter((e) => e !== exam),
      },
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveUsersAppControl(
      draft,
      adminEmail,
      "Updated Home Screen & Bottom Navigation layout"
    );
    setIsSaving(false);
    if (res.success) {
      setIsDirty(false);
      triggerAdminToast("success", "Layout Saved", "Home & Bottom Nav updated.");
    } else {
      triggerAdminToast("error", "Save Failed", res.error || "Could not save layout.");
    }
  };

  return (
    <UsersAppControlLayout
      title="Home & Bottom Nav Layout"
      subtitle="यूज़र ऐप के Bottom Navigation Tabs, Home Sections का क्रम और Featured Exams कंट्रोल करें"
      config={config}
      isDirty={isDirty}
      isSaving={isSaving}
      isLoading={loading}
      onRefresh={refresh}
      onSave={handleSave}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Bottom Navigation Tabs */}
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Navigation className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Bottom Navigation Tabs
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                नीचे दिखने वाले मुख्य टैब्स को दिखाएं/छिपाएं और क्रम बदलें
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {draft.layout.bottomNavTabs.map((tab, idx) => (
              <div
                key={tab.id}
                className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-ink-700 bg-slate-50 dark:bg-ink-900"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-ink-700 text-xs font-bold flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {tab.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => reorderBottomTab(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderBottomTab(idx, 1)}
                    disabled={idx === draft.layout.bottomNavTabs.length - 1}
                    aria-label="Move down"
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBottomTab(tab.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      tab.enabled
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {tab.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{tab.enabled ? "Show" : "Hide"}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Home Screen Sections */}
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Home Screen Sections Order
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                होम स्क्रीन पर कौन-सा सेक्शन ऊपर या नीचे दिखेगा
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {draft.layout.homeSections.map((sec, idx) => (
              <div
                key={sec.id}
                className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-100 dark:border-ink-700 bg-slate-50 dark:bg-ink-900"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-ink-700 text-xs font-bold flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {sec.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => reorderHomeSection(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderHomeSection(idx, 1)}
                    disabled={idx === draft.layout.homeSections.length - 1}
                    aria-label="Move down"
                    className="w-9 h-9 rounded-lg border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHomeSection(sec.id)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                      sec.enabled
                        ? "bg-disha-purple text-white"
                        : "bg-slate-200 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {sec.enabled ? "ON" : "OFF"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Featured Exams & Special Tag */}
        <div className="lg:col-span-2 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Featured Exams & Special Event Tag
          </h3>
          <div className="flex flex-wrap gap-2">
            {draft.layout.featuredExams.map((exam) => (
              <span
                key={exam}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-xs font-semibold"
              >
                {exam}
                <button
                  type="button"
                  onClick={() => removeFeaturedExam(exam)}
                  aria-label={`Remove ${exam}`}
                  className="hover:text-rose-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="flex gap-2">
              <input
                type="text"
                value={newExam}
                onChange={(e) => setNewExam(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addFeaturedExam()}
                placeholder="Add exam (e.g. VDO, LDC)"
                className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={addFeaturedExam}
                className="min-h-[42px] px-4 rounded-xl bg-slate-800 dark:bg-slate-700 text-white text-sm font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
            <input
              type="text"
              value={draft.layout.specialBannerTag}
              onChange={(e) => {
                setDraft((prev) => ({
                  ...prev,
                  layout: { ...prev.layout, specialBannerTag: e.target.value },
                }));
                setIsDirty(true);
              }}
              placeholder="Special Event Tag (e.g. REET 2026 Special)"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>
    </UsersAppControlLayout>
  );
};
