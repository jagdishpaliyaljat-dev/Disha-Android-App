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
    activeClass: "bg-[#0E5A46] text-white border-[#0E5A46]",
  },
  {
    id: "vip_only",
    label: "VIP Only",
    icon: Crown,
    activeClass: "bg-[#9E6312] text-white border-[#9E6312]",
  },
  {
    id: "maintenance",
    label: "Maint.",
    icon: Wrench,
    activeClass: "bg-[#B8422B] text-white border-[#B8422B]",
  },
  {
    id: "hidden",
    label: "Hidden",
    icon: EyeOff,
    activeClass: "bg-[#4A4A46] text-white border-[#4A4A46]",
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
      <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-3.5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#AAA8A1] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="फ़ीचर खोजें (e.g. Live Test, AI, PYQ)..."
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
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
 ? "bg-[#111110] text-white"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBulkAllOn}
            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold bg-[#EAF2EF] text-[#093E30] border border-[#C9DDD5] cursor-pointer shrink-0"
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
            className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#111110] truncate">
                  {mod.label}
                </h3>
                <p className="text-xs font-medium text-[#0E5A46]">
                  {mod.hindiLabel}
                </p>
                <p className="text-xs text-[#7D7C76] mt-0.5">
                  {mod.description}
                </p>
              </div>
              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-[#F1EFEA] text-[#4A4A46] shrink-0">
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
 : "border-[#E8E5DF] bg-[#FAF9F7] text-[#4A4A46] hover:bg-[#F1EFEA]"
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
                className="w-full min-h-[40px] px-3 rounded-xl border border-[#EBC8C0] bg-[#FCEEEB]/50 text-xs text-[#111110]"
              />
            )}
          </div>
        ))}
      </div>
    </UsersAppControlLayout>
  );
};
