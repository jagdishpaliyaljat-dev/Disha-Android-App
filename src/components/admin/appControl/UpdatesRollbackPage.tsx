import React, { useEffect, useState } from "react";
import { Globe, History, RotateCcw, Smartphone } from "lucide-react";
import {
  fetchUsersAppControlHistory,
  rollbackUsersAppControl,
  saveUsersAppControl,
  useUsersAppControl,
} from "../../../services/admin/usersAppControlService";
import {
  PlatformUpdateConfig,
  UsersAppControlConfig,
  UsersAppControlHistoryEntry,
} from "../../../types/usersAppControl";
import { triggerAdminToast } from "../../../utils/adminToast";
import { UsersAppControlLayout } from "./UsersAppControlLayout";

interface Props {
  adminEmail?: string;
}

export const UpdatesRollbackPage: React.FC<Props> = ({ adminEmail = "admin" }) => {
  const { config, loading, refresh } = useUsersAppControl();
  const [draft, setDraft] = useState<UsersAppControlConfig>(config);
  const [history, setHistory] = useState<UsersAppControlHistoryEntry[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notifyOnSave, setNotifyOnSave] = useState(false);
  const [notifyTitle, setNotifyTitle] = useState("नया ऐप अपडेट उपलब्ध!");
  const [notifyMessage, setNotifyMessage] = useState("बेहतर अनुभव के लिए Disha PYQ का नया वर्ज़न अपडेट करें।");

  useEffect(() => {
    setDraft(config);
    setIsDirty(false);
    fetchUsersAppControlHistory().then(setHistory);
  }, [config]);

  const updatePlatform = (
    platform: "android" | "web",
    patch: Partial<PlatformUpdateConfig>
  ) => {
    setDraft((prev) => ({
      ...prev,
      updates: {
        ...prev.updates,
        [platform]: { ...prev.updates[platform], ...patch },
      },
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveUsersAppControl(
      draft,
      adminEmail,
      `Updated Version Gate (Android: ${draft.updates.android.latestVersion}, Force: ${draft.updates.android.forceUpdate ? "YES" : "NO"})`,
      notifyOnSave ? { enabled: true, title: notifyTitle, message: notifyMessage } : undefined
    );
    setIsSaving(false);
    if (res.success) {
      setIsDirty(false);
      fetchUsersAppControlHistory().then(setHistory);
      triggerAdminToast("success", "Updates Saved", "App version rules updated.");
    } else {
      triggerAdminToast("error", "Save Failed", res.error || "Could not save updates.");
    }
  };

  const handleRollback = async (entry: UsersAppControlHistoryEntry) => {
    setIsSaving(true);
    const res = await rollbackUsersAppControl(entry, adminEmail);
    setIsSaving(false);
    if (res.success) {
      fetchUsersAppControlHistory().then(setHistory);
      triggerAdminToast("success", "Rolled Back", `Restored to v${entry.version}.`);
    } else {
      triggerAdminToast("error", "Rollback Failed", res.error || "Failed to rollback.");
    }
  };

  const renderPlatformCard = (
    platform: "android" | "web",
    title: string,
    Icon: React.ComponentType<{ className?: string }>
  ) => {
    const p = draft.updates[platform];
    return (
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Icon className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          </div>
          <button
            type="button"
            onClick={() => updatePlatform(platform, { forceUpdate: !p.forceUpdate })}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
              p.forceUpdate
                ? "bg-rose-600 text-white"
                : "bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200"
            }`}
          >
            {p.forceUpdate ? "Force Update: ON" : "Soft Update"}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Latest Version
            </label>
            <input
              type="text"
              value={p.latestVersion}
              onChange={(e) => updatePlatform(platform, { latestVersion: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Min Supported
            </label>
            <input
              type="text"
              value={p.minSupportedVersion}
              onChange={(e) => updatePlatform(platform, { minSupportedVersion: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <input
          type="text"
          value={p.updateTitle}
          onChange={(e) => updatePlatform(platform, { updateTitle: e.target.value })}
          placeholder="Update Popup Title"
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
        />
        <textarea
          rows={2}
          value={p.updateMessage}
          onChange={(e) => updatePlatform(platform, { updateMessage: e.target.value })}
          placeholder="Update Message..."
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
        />
        <input
          type="url"
          value={p.storeUrl}
          onChange={(e) => updatePlatform(platform, { storeUrl: e.target.value })}
          placeholder="Play Store / APK / Web URL"
          className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
        />
      </div>
    );
  };

  return (
    <UsersAppControlLayout
      title="App Updates & Rollback History"
      subtitle="Android व Web का वर्ज़न कंट्रोल (Force Update) और पिछली सेटिंग्स पर 1-Click Rollback"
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {renderPlatformCard("android", "Android App Version Gate", Smartphone)}
        {renderPlatformCard("web", "Web / PWA Version Gate", Globe)}
      </div>

      {/* Change History & One-Tap Rollback */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <History className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Change History & One-Tap Rollback
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              पिछले 25 बदलावों का रिकॉर्ड — किसी भी पुराने वर्ज़न पर तुरंत वापस लौटें
            </p>
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
            अभी तक कोई बदलाव सेव नहीं हुआ है।
          </p>
        ) : (
          <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl border border-slate-100 dark:border-ink-700 bg-slate-50 dark:bg-ink-900"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">
                      v{entry.version}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {new Date(entry.changedAt).toLocaleString()} · {entry.changedBy}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100 mt-1">
                    {entry.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleRollback(entry)}
                  disabled={isSaving}
                  className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </UsersAppControlLayout>
  );
};
