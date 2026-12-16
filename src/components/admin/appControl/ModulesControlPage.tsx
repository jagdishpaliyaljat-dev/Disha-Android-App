import React, { useEffect, useState } from "react";
import { CheckCircle2, Crown, EyeOff, Search, Wrench } from "lucide-react";
import {
  saveUsersAppControl,
  useUsersAppControl,
} from "../../../services/admin/usersAppControlService";
import {
  ModuleAccessState,
  ModuleControlItem,
  ModuleKey,
  UsersAppControlConfig,
} from "../../../types/usersAppControl";
import { triggerAdminToast } from "../../../utils/adminToast";
import { UsersAppControlLayout } from "./UsersAppControlLayout";

interface Props {
  adminEmail?: string;
}

const STATE_OPTIONS: Array<{
  id: ModuleAccessState;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
}> = [
  {
    id: "on",
    label: "ON",
    icon: CheckCircle2,
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
  {
    id: "vip_only",
    label: "VIP Only",
    icon: Crown,
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  {
    id: "maintenance",
    label: "Maint.",
    icon: Wrench,
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
  {
    id: "hidden",
    label: "Hidden",
    icon: EyeOff,
    activeClass: "bg-slate-700 text-white border-slate-700",
  },
];

export const ModulesControlPage: React.FC<Props> = ({ adminEmail = "admin" }) => {
  const { config, loading, refresh } = useUsersAppControl();
  const [draft, setDraft] = useState<UsersAppControlConfig>(config);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [notifyOnSave, setNotifyOnSave] = useState(false);
  const [notifyTitle, setNotifyTitle] = useState("ऐप फ़ीचर्स अपडेट");
  const [notifyMessage, setNotifyMessage] = useState("Disha PYQ में फ़ीचर्स अपडेट किए गए हैं।");

  useEffect(() => {
    setDraft(config);
    setIsDirty(false);
  }, [config]);

  const setModuleState = (key: ModuleKey, state: ModuleAccessState) => {
    setDraft((prev) => ({
      ...prev,
      modules: {
        ...prev.modules,
        [key]: { ...prev.modules[key], state },
      },
    }));
    setIsDirty(true);
  };

  const setModuleMessage = (key: ModuleKey, maintenanceMessage: string) => {
    setDraft((prev) => ({
      ...prev,
      modules: {
        ...prev.modules,
        [key]: { ...prev.modules[key], maintenanceMessage },
      },
    }));
    setIsDirty(true);
  };

  const handleBulkAllOn = () => {
    setDraft((prev) => {
      const next = { ...prev.modules };
      (Object.keys(next) as ModuleKey[]).forEach((k) => {
        next[k] = { ...next[k], state: "on" };
      });
      return { ...prev, modules: next };
    });
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveUsersAppControl(
      draft,
      adminEmail,
      "Updated Modules & Feature Access states",
      notifyOnSave ? { enabled: true, title: notifyTitle, message: notifyMessage } : undefined
    );
    setIsSaving(false);
    if (res.success) {
      setIsDirty(false);
      triggerAdminToast("success", "Modules Saved", "All module states updated live.");
    } else {
      triggerAdminToast("error", "Save Failed", res.error || "Could not save modules.");
    }
  };

  const modulesList = (Object.values(draft.modules) as ModuleControlItem[]).filter((m) => {
    if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.label.toLowerCase().includes(q) ||
      m.hindiLabel.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    );
  });

  return (
    <UsersAppControlLayout
      title="Modules & Features Control"
      subtitle="हर फ़ीचर को ON, VIP Only, Maintenance या पूरी तरह Hidden सेट करें"
      config={config}
      isDirty={isDirty}
      isSaving={isSaving}
      isLoading={loading}
      onRefresh={refresh}
      onSave={handleSave}
      notifyOnSave={notifyOnSave}
      onToggleNotifyOnSave={setNotifyOnSave}
      notifyTitle={notifyTitle}
      onChangeNotifyTitle={setNotifyTitle}
      notifyMessage={notifyMessage}
      onChangeNotifyMessage={setNotifyMessage}
    >
      {/* Search + Category Filter + Bulk ON */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="फ़ीचर खोजें (e.g. Live Test, AI, PYQ)..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {["all", "exams", "practice", "ai", "community"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold capitalize cursor-pointer shrink-0 ${
                categoryFilter === cat
                  ? "bg-disha-purple text-white"
                  : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBulkAllOn}
            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-pointer shrink-0"
          >
            All ON
          </button>
        </div>
      </div>

      {/* Modules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {modulesList.map((mod) => (
          <div
            key={mod.key}
            className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {mod.label}
                </h3>
                <p className="text-xs font-medium text-disha-purple dark:text-disha-purple-light">
                  {mod.hindiLabel}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {mod.description}
                </p>
              </div>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 shrink-0">
                {mod.category}
              </span>
            </div>

            {/* 4-State Touch-Friendly Segmented Buttons */}
            <div className="grid grid-cols-4 gap-1.5">
              {STATE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mod.state === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setModuleState(mod.key, opt.id)}
                    className={`min-h-[40px] px-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? opt.activeClass
                        : "border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {mod.state === "maintenance" && (
              <input
                type="text"
                value={mod.maintenanceMessage}
                onChange={(e) => setModuleMessage(mod.key, e.target.value)}
                placeholder="Maintenance message for users..."
                className="w-full min-h-[40px] px-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/30 text-xs text-slate-900 dark:text-white"
              />
            )}
          </div>
        ))}
      </div>
    </UsersAppControlLayout>
  );
};
