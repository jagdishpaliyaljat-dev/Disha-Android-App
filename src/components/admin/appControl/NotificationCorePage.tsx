import React, { useEffect, useState } from "react";
import { Bell, BellOff, Clock, MessageSquarePlus, Send, Sparkles } from "lucide-react";
import {
  saveUsersAppControl,
  useUsersAppControl,
} from "../../../services/admin/usersAppControlService";
import { UsersAppControlConfig } from "../../../types/usersAppControl";
import { sendBroadcastNotification } from "../../../utils/broadcastNotificationService";
import { triggerAdminToast } from "../../../utils/adminToast";
import { UsersAppControlLayout } from "./UsersAppControlLayout";

interface Props {
  adminEmail?: string;
}

export const NotificationCorePage: React.FC<Props> = ({ adminEmail = "admin" }) => {
  const { config, loading, refresh } = useUsersAppControl();
  const [draft, setDraft] = useState<UsersAppControlConfig>(config);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Quick Emergency Broadcast state
  const [quickTitle, setQuickTitle] = useState("");
  const [quickMessage, setQuickMessage] = useState("");
  const [quickTab, setQuickTab] = useState("home");
  const [sendingQuick, setSendingQuick] = useState(false);

  useEffect(() => {
    setDraft(config);
    setIsDirty(false);
  }, [config]);

  const updateNotif = (patch: Partial<UsersAppControlConfig["notifications"]>) => {
    setDraft((prev) => ({
      ...prev,
      notifications: { ...prev.notifications, ...patch },
    }));
    setIsDirty(true);
  };

  const updateChannel = (key: keyof UsersAppControlConfig["notifications"]["channels"]) => {
    setDraft((prev) => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        channels: {
          ...prev.notifications.channels,
          [key]: !prev.notifications.channels[key],
        },
      },
    }));
    setIsDirty(true);
  };

  const updatePopup = (patch: Partial<UsersAppControlConfig["notifications"]["inAppPopup"]>) => {
    setDraft((prev) => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        inAppPopup: { ...prev.notifications.inAppPopup, ...patch },
      },
    }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    const res = await saveUsersAppControl(
      draft,
      adminEmail,
      `Notification Core updated (Master: ${draft.notifications.masterEnabled ? "ON" : "OFF"})`
    );
    setIsSaving(false);
    if (res.success) {
      setIsDirty(false);
      triggerAdminToast("success", "Notification Core Saved", "Notification rules updated.");
    } else {
      triggerAdminToast("error", "Save Failed", res.error || "Failed to save.");
    }
  };

  const handleQuickBroadcast = async () => {
    if (!quickTitle.trim() || !quickMessage.trim()) {
      triggerAdminToast("error", "Missing Fields", "Title और Message दोनों लिखें।");
      return;
    }
    setSendingQuick(true);
    try {
      const res = await sendBroadcastNotification({
        title: quickTitle.trim(),
        hindiTitle: quickTitle.trim(),
        message: quickMessage.trim(),
        hindiMessage: quickMessage.trim(),
        category: "general",
        priority: "high",
        targetExam: "all",
        actionType: "open_tab",
        actionPayload: { tab: quickTab },
        sentBy: adminEmail,
      });
      if (!res.success) {
        triggerAdminToast("error", "Send Failed", res.error || "Broadcast भेजने में समस्या आई।");
        return;
      }
      setQuickTitle("");
      setQuickMessage("");
      if (res.pushWarning) {
        triggerAdminToast(
          "warning",
          "Saved In-App (Push Issue)",
          `In-app alert saved, par push issue: ${res.pushWarning}`
        );
      } else {
        triggerAdminToast("success", "Broadcast Sent", "सभी यूज़र्स को अलर्ट भेज दिया गया।");
      }
    } catch {
      triggerAdminToast("error", "Send Failed", "Broadcast भेजने में समस्या आई।");
    } finally {
      setSendingQuick(false);
    }
  };

  const channelList: Array<{
    key: keyof UsersAppControlConfig["notifications"]["channels"];
    title: string;
    desc: string;
  }> = [
    { key: "examAlerts", title: "Exam & Syllabus Alerts", desc: "नई परीक्षा तिथि व सिलेबस अपडेट" },
    { key: "liveTestReminders", title: "Live Test Reminders", desc: "लाइव टेस्ट शुरू होने से पहले अलर्ट" },
    { key: "dailyRevision", title: "Daily Revision & Streak", desc: "रोज़ाना प्रैक्टिस और गलत सवालों का रिमाइंडर" },
    { key: "vipOffers", title: "VIP & Offer Alerts", desc: "VIP प्लान और स्पेशल ऑफ़र की सूचना" },
  ];

  return (
    <UsersAppControlLayout
      title="Fundamental Notification Core"
      subtitle="पूरे यूज़र ऐप के Push Notifications, Channels, Quiet Hours और In-App Popup को यहाँ से कंट्रोल करें"
      config={config}
      isDirty={isDirty}
      isSaving={isSaving}
      isLoading={loading}
      onRefresh={refresh}
      onSave={handleSave}
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Master Kill Switch & Auto-Notify */}
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  draft.notifications.masterEnabled
                    ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300"
                }`}
              >
                {draft.notifications.masterEnabled ? (
                  <Bell className="w-5 h-5" />
                ) : (
                  <BellOff className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Notification Master Switch
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  OFF करने पर पूरे यूज़र ऐप के सभी Push व In-App अलर्ट रुक जाएंगे
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateNotif({ masterEnabled: !draft.notifications.masterEnabled })}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-bold cursor-pointer shrink-0 ${
                draft.notifications.masterEnabled
                  ? "bg-emerald-600 text-white"
                  : "bg-rose-600 text-white"
              }`}
            >
              {draft.notifications.masterEnabled ? "ACTIVE" : "KILLED"}
            </button>
          </div>

          <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 cursor-pointer">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Auto-Notify on Feature Change
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                नया फ़ीचर ON करने पर यूज़र्स को डिफ़ॉल्ट रूप से अलर्ट भेजने का विकल्प दिखाएं
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.notifications.autoNotifyOnControlChange}
              onChange={(e) => updateNotif({ autoNotifyOnControlChange: e.target.checked })}
              className="w-5 h-5 accent-disha-purple cursor-pointer shrink-0"
            />
          </label>

          {/* Channel Toggles */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-ink-700">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Notification Channels (श्रेणियाँ)
            </p>
            {channelList.map((ch) => {
              const enabled = draft.notifications.channels[ch.key];
              return (
                <div
                  key={ch.key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 dark:border-ink-700 bg-slate-50/70 dark:bg-ink-900/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {ch.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{ch.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateChannel(ch.key)}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                      enabled
                        ? "bg-disha-purple text-white"
                        : "bg-slate-200 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {enabled ? "ON" : "OFF"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Quiet Hours, Cap & In-App Popup Modal */}
        <div className="space-y-4">
          {/* Quiet Hours & Daily Cap */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Quiet Hours & Frequency Cap
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    रात में नोटिफिकेशन रोकें और रोज़ाना की अधिकतम सीमा तय करें
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.notifications.quietHoursEnabled}
                onChange={(e) => updateNotif({ quietHoursEnabled: e.target.checked })}
                className="w-5 h-5 accent-disha-purple cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Quiet Start (Hr)
                </label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={draft.notifications.quietStartHour}
                  onChange={(e) =>
                    updateNotif({ quietStartHour: Math.max(0, Math.min(23, Number(e.target.value))) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Quiet End (Hr)
                </label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={draft.notifications.quietEndHour}
                  onChange={(e) =>
                    updateNotif({ quietEndHour: Math.max(0, Math.min(23, Number(e.target.value))) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Max / Day
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={draft.notifications.dailyMaxPerUser}
                  onChange={(e) =>
                    updateNotif({ dailyMaxPerUser: Math.max(1, Math.min(20, Number(e.target.value))) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* In-App Popup Modal */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    In-App Popup Alert Card
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ऐप खोलते ही स्क्रीन पर दिखने वाला पॉपअप कार्ड
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => updatePopup({ enabled: !draft.notifications.inAppPopup.enabled })}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold cursor-pointer ${
                  draft.notifications.inAppPopup.enabled
                    ? "bg-disha-purple text-white"
                    : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {draft.notifications.inAppPopup.enabled ? "ON" : "OFF"}
              </button>
            </div>

            <input
              type="text"
              value={draft.notifications.inAppPopup.title}
              onChange={(e) => updatePopup({ title: e.target.value })}
              placeholder="Popup Title"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
            <textarea
              rows={2}
              value={draft.notifications.inAppPopup.message}
              onChange={(e) => updatePopup({ message: e.target.value })}
              placeholder="Popup Message..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={draft.notifications.inAppPopup.ctaText}
                onChange={(e) => updatePopup({ ctaText: e.target.value })}
                placeholder="Button Text"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              />
              <select
                value={draft.notifications.inAppPopup.ctaTab}
                onChange={(e) => updatePopup({ ctaTab: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="live_tests">Live Tests</option>
                <option value="pyq_vault">PYQ Vault</option>
                <option value="news">Exam News</option>
                <option value="profile">Profile / VIP</option>
              </select>
              <select
                value={draft.notifications.inAppPopup.frequency}
                onChange={(e) => updatePopup({ frequency: e.target.value as "once" | "every_open" })}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="once">Show Once</option>
                <option value="every_open">Every App Open</option>
              </select>
            </div>
          </div>

          {/* Quick Emergency Broadcast */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <MessageSquarePlus className="w-5 h-5 text-disha-purple dark:text-disha-purple-light" />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Quick Instant Broadcast
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  सीधे यहीं से सभी यूज़र्स को तुरंत Push Notification भेजें
                </p>
              </div>
            </div>

            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Alert Title (e.g. Mega Live Test Live Now!)"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
            <textarea
              rows={2}
              value={quickMessage}
              onChange={(e) => setQuickMessage(e.target.value)}
              placeholder="Alert Message..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
            />
            <div className="flex items-center gap-2">
              <select
                value={quickTab}
                onChange={(e) => setQuickTab(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-sm text-slate-900 dark:text-white"
              >
                <option value="home">Open Home</option>
                <option value="live_tests">Open Live Tests</option>
                <option value="pyq_vault">Open PYQ Vault</option>
                <option value="news">Open News</option>
              </select>
              <button
                type="button"
                onClick={handleQuickBroadcast}
                disabled={sendingQuick}
                className="min-h-[42px] px-4 rounded-xl bg-disha-purple text-white text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{sendingQuick ? "Sending..." : "Send Now"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </UsersAppControlLayout>
  );
};
