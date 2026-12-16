import React from "react";
import { Bell, CheckCircle2, RefreshCw, Save, ShieldAlert } from "lucide-react";
import { UsersAppControlConfig } from "../../../types/usersAppControl";

interface UsersAppControlLayoutProps {
  title: string;
  subtitle: string;
  config: UsersAppControlConfig;
  isDirty: boolean;
  isSaving: boolean;
  isLoading: boolean;
  onRefresh: () => void;
  onSave: () => void;
  notifyOnSave?: boolean;
  onToggleNotifyOnSave?: (val: boolean) => void;
  notifyTitle?: string;
  onChangeNotifyTitle?: (val: string) => void;
  notifyMessage?: string;
  onChangeNotifyMessage?: (val: string) => void;
  children: React.ReactNode;
}

export const UsersAppControlLayout: React.FC<UsersAppControlLayoutProps> = ({
  title,
  subtitle,
  config,
  isDirty,
  isSaving,
  isLoading,
  onRefresh,
  onSave,
  notifyOnSave,
  onToggleNotifyOnSave,
  notifyTitle,
  onChangeNotifyTitle,
  notifyMessage,
  onChangeNotifyMessage,
  children,
}) => {
  const isMaintenance = config.status.maintenanceMode;
  const isReadOnly = config.status.readOnlyMode;

  return (
    <div className="space-y-4 pb-8">
      {/* Top Control Header */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                {title}
              </h2>
              {isMaintenance ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  MAINTENANCE
                </span>
              ) : isReadOnly ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                  READ-ONLY
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  APP LIVE · v{config.version}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading || isSaving}
              aria-label="Refresh settings"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center gap-1.5 text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              className={`min-h-[44px] px-4 rounded-xl flex items-center justify-center gap-2 text-sm font-semibold text-white cursor-pointer transition-colors disabled:opacity-50 ${
                isDirty
                  ? "bg-disha-purple hover:bg-disha-purple/90 shadow-sm"
                  : "bg-slate-800 dark:bg-slate-700 hover:bg-slate-700"
              }`}
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : isDirty ? "Save & Publish" : "Saved"}</span>
            </button>
          </div>
        </div>

        {/* Optional Fundamental Notification Trigger on Save */}
        {typeof notifyOnSave === "boolean" && onToggleNotifyOnSave && (
          <div className="pt-3 border-t border-slate-100 dark:border-ink-700">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Notify Users on Save (Push Alert)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Save करते ही सभी यूज़र्स को इस बदलाव की नोटिफिकेशन भेजें
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifyOnSave}
                onChange={(e) => onToggleNotifyOnSave(e.target.checked)}
                className="w-5 h-5 accent-disha-purple rounded cursor-pointer shrink-0"
              />
            </label>

            {notifyOnSave && onChangeNotifyTitle && onChangeNotifyMessage && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={notifyTitle || ""}
                  onChange={(e) => onChangeNotifyTitle(e.target.value)}
                  placeholder="Notification Title (e.g. नया अपडेट)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={notifyMessage || ""}
                  onChange={(e) => onChangeNotifyMessage(e.target.value)}
                  placeholder="Short message for students..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Page Body */}
      {children}
    </div>
  );
};
