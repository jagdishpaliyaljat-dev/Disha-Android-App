import React, { useEffect, useState } from "react";
import { AlertTriangle, EyeOff, Megaphone, ShieldAlert, ShieldCheck } from "lucide-react";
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

export const AppStatusControlPage: React.FC<Props> = ({ adminEmail = "admin" }) => {
  const { config, loading, refresh } = useUsersAppControl();
  const [draft, setDraft] = useState<UsersAppControlConfig>(config);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notifyOnSave, setNotifyOnSave] = useState(false);
  const [notifyTitle, setNotifyTitle] = useState("ऐप स्टेटस अपडेट");
  const [notifyMessage, setNotifyMessage] = useState("ऐप की सेवाओं में नया अपडेट किया गया है।");

  useEffect(() => {
    setDraft(config);
    setIsDirty(false);
  }, [config]);

  const updateStatus = (patch: Partial<UsersAppControlConfig["status"]>) => {
    setDraft((prev) => ({
      ...prev,
      status: { ...prev.status, ...patch },
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveUsersAppControl(
      draft,
      adminEmail,
      `App Status updated (Maintenance: ${draft.status.maintenanceMode ? "ON" : "OFF"}, ReadOnly: ${draft.status.readOnlyMode ? "ON" : "OFF"})`,
      notifyOnSave ? { enabled: true, title: notifyTitle, message: notifyMessage } : undefined
    );
    setIsSaving(false);
    if (res.success) {
      setIsDirty(false);
      triggerAdminToast("success", "App Status Saved", "Users App status updated live.");
    } else {
      triggerAdminToast("error", "Save Failed", res.error || "Could not sync to cloud.");
    }
  };

  return (
    <UsersAppControlLayout
      title="App Status & Emergency Control"
      subtitle="पूरे यूज़र ऐप का Maintenance Mode, Read-Only Mode और Top Notice Strip कंट्रोल करें"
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
        {/* 1. Global Maintenance Mode */}
        <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
 draft.status.maintenanceMode
 ? "bg-[#FCEEEB] text-[#B8422B]"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
              >
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111110]">
                  Global Maintenance Mode
                </h3>
                <p className="text-xs text-[#7D7C76]">
                  ON करने पर सभी यूज़र्स के लिए पूरा ऐप लॉक हो जाएगा
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateStatus({ maintenanceMode: !draft.status.maintenanceMode })}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-bold cursor-pointer transition-colors shrink-0 ${
 draft.status.maintenanceMode
 ? "bg-[#B8422B] text-white"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
            >
              {draft.status.maintenanceMode ? "ON (Locked)" : "OFF"}
            </button>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#F1EFEA]">
            <div>
              <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                Maintenance Title
              </label>
              <input
                type="text"
                value={draft.status.maintenanceTitle}
                onChange={(e) => updateStatus({ maintenanceTitle: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                Maintenance Message (यूज़र्स को दिखने वाला संदेश)
              </label>
              <textarea
                rows={3}
                value={draft.status.maintenanceMessage}
                onChange={(e) => updateStatus({ maintenanceMessage: e.target.value })}
                className="w-full p-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Estimated End Time (Optional)
                </label>
                <input
                  type="text"
                  value={draft.status.estimatedEndTime}
                  onChange={(e) => updateStatus({ estimatedEndTime: e.target.value })}
                  placeholder="e.g. रात 10:00 बजे तक"
                  className="w-full min-h-[44px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
                />
              </div>

              <label className="flex items-center justify-between gap-2 p-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] cursor-pointer">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#0E5A46] shrink-0" />
                  <span className="text-xs font-semibold text-[#4A4A46] truncate">
                    Admin Bypass Allow
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.status.allowAdminBypass}
                  onChange={(e) => updateStatus({ allowAdminBypass: e.target.checked })}
                  className="w-5 h-5 accent-[#111110] cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* 2. Read-Only Mode & Top Notice Strip */}
        <div className="space-y-4">
          {/* Read-Only Mode */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
 draft.status.readOnlyMode
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
              >
                <EyeOff className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#111110]">
                  Read-Only Mode
                </h3>
                <p className="text-xs text-[#7D7C76]">
                  यूज़र सिर्फ PYQ/News पढ़ पाएंगे, टेस्ट सबमिट या AI चैट बंद रहेगा
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateStatus({ readOnlyMode: !draft.status.readOnlyMode })}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-bold cursor-pointer shrink-0 ${
 draft.status.readOnlyMode
 ? "bg-[#9E6312] text-white"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
            >
              {draft.status.readOnlyMode ? "ON" : "OFF"}
            </button>
          </div>

          {/* Emergency / Top Notice Strip */}
          <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-[#111110]">
                    Top Notice Strip
                  </h3>
                  <p className="text-xs text-[#7D7C76]">
                    होम स्क्रीन के सबसे ऊपर दिखने वाली सूचना पट्टी
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updateStatus({ noticeStripEnabled: !draft.status.noticeStripEnabled })}
                className={`min-h-[40px] px-4 rounded-xl text-sm font-bold cursor-pointer shrink-0 ${
 draft.status.noticeStripEnabled
 ? "bg-[#111110] text-white"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
              >
                {draft.status.noticeStripEnabled ? "Visible" : "Hidden"}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              {(["info", "success", "warning", "critical"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateStatus({ noticeStripType: t })}
                  className={`min-h-[40px] rounded-xl text-xs font-bold uppercase cursor-pointer border ${
 draft.status.noticeStripType === t
 ? "border-[#0E5A46] bg-[#EAF2EF] text-[#0E5A46]"
 : "border-[#E8E5DF] text-[#4A4A46]"
 }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                Notice Text
              </label>
              <input
                type="text"
                value={draft.status.noticeStripText}
                onChange={(e) => updateStatus({ noticeStripText: e.target.value })}
                placeholder="जैसे: आज रात 8 बजे Mega Live Test शुरू होगा!"
                className="w-full min-h-[44px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                Click Action (टैप करने पर कहाँ खुले)
              </label>
              <select
                value={draft.status.noticeStripActionTab}
                onChange={(e) => updateStatus({ noticeStripActionTab: e.target.value })}
                className="w-full min-h-[44px] px-3 rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] text-sm text-[#111110]"
              >
                <option value="home">Home Screen</option>
                <option value="live_tests">Live Tests Hub</option>
                <option value="pyq_vault">PYQ Vault</option>
                <option value="profile">Profile / VIP</option>
              </select>
            </div>
          </div>

          {draft.status.maintenanceMode && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FCEEEB] border border-[#EBC8C0] text-[#B8422B] text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                सावधान: <strong>Maintenance Mode ON</strong> है। Save & Publish दबाते ही सभी सामान्य यूज़र्स का ऐप लॉक हो जाएगा।
              </span>
            </div>
          )}
        </div>
      </div>
    </UsersAppControlLayout>
  );
};
