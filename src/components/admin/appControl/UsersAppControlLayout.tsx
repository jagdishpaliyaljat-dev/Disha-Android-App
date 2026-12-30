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
      {/* Compact Control Toolbar */}
      <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex flex-wrap items-center gap-2">
            {isMaintenance ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FCEEEB] text-[#B8422B]">
                <ShieldAlert className="w-3.5 h-3.5" />
                MAINTENANCE
              </span>
            ) : isReadOnly ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#FBF2E1] text-[#9E6312]">
                READ-ONLY
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#EAF2EF] text-[#093E30]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                APP LIVE · v{config.version}
              </span>
            )}
            <span className="text-xs text-[#7D7C76] truncate hidden sm:inline">
              {subtitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading || isSaving}
              aria-label="Refresh settings"
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-[#4A4A46] hover:bg-[#F1EFEA] flex items-center justify-center gap-1.5 text-sm font-medium cursor-pointer disabled:opacity-50"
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
 ? "bg-[#111110] hover:bg-[#1B4332]"
 : "bg-[#111110] hover:bg-[#4A4A46]"
 }`}
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? "Saving..." : isDirty ? "Save & Publish" : "Saved"}</span>
            </button>
          </div>
        </div>

        {/* Optional Fundamental Notification Trigger on Save */}
        {typeof notifyOnSave === "boolean" && onToggleNotifyOnSave && (
          <div className="pt-3 border-t border-[#F1EFEA]">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111110]">
                    Notify Users on Save (Push Alert)
                  </p>
                  <p className="text-xs text-[#7D7C76]">
                    Save करते ही सभी यूज़र्स को इस बदलाव की नोटिफिकेशन भेजें
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifyOnSave}
                onChange={(e) => onToggleNotifyOnSave(e.target.checked)}
                className="w-5 h-5 accent-[#111110] rounded cursor-pointer shrink-0"
              />
            </label>

            {notifyOnSave && onChangeNotifyTitle && onChangeNotifyMessage && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={notifyTitle || ""}
                  onChange={(e) => onChangeNotifyTitle(e.target.value)}
                  placeholder="Notification Title (e.g. नया अपडेट)"
                  className="w-full min-h-[42px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
                />
                <input
                  type="text"
                  value={notifyMessage || ""}
                  onChange={(e) => onChangeNotifyMessage(e.target.value)}
                  placeholder="Short message for students..."
                  className="w-full min-h-[42px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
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
