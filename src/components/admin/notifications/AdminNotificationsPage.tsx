import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  RotateCcw,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../../lib/supabase";
import {
  BroadcastNotification,
  deleteBroadcastNotification,
  fetchActiveBroadcasts,
  normalizeAndValidateHttpUrl,
  sendBroadcastNotification,
} from "../../../utils/broadcastNotificationService";
import {
  searchStudentDirectory,
  sendDirectStudentNotification,
} from "../../../services/admin/studentCrmService";
import type { CrmAdminRole, StudentDirectoryRow } from "../../../types/studentCrm";
import { triggerAdminToast } from "../../../utils/adminToast";
import { triggerHaptic } from "../../../utils/audioFeedback";

import {
  NOTIFICATION_DESTINATION_GROUPS,
  TapActionTarget,
  buildNotificationDeepLink,
  getActionDataForTarget,
  getNotificationDestination,
  getNotificationDestinationLabel,
} from "../../../utils/notificationDestinations";

export type NotificationsPageTab = "send" | "history";
type TargetAudience = "all" | "direct";
type NotifCategory = "general" | "test" | "exam" | "update";
type TemplateFilterGroup = "all" | "tests" | "study" | "exam" | "vip";

interface QuickTemplate {
  id: string;
  label: string;
  group: Exclude<TemplateFilterGroup, "all">;
  title: string;
  message: string;
  category: NotifCategory;
  tapAction: TapActionTarget;
}

const TEMPLATE_GROUP_TABS: Array<{ id: TemplateFilterGroup; label: string }> = [
  { id: "all", label: "All" },
  { id: "tests", label: "Tests" },
  { id: "study", label: "Study" },
  { id: "exam", label: "Exam" },
  { id: "vip", label: "VIP & Help" },
];

const QUICK_TEMPLATES: QuickTemplate[] = [
  // Existing 6 templates (kept with improved landing for VIP Offer)
  {
    id: "live_test",
    label: "Live Test",
    group: "tests",
    title: "नया लाइव टेस्ट शुरू हो गया है!",
    message: "अभी टेस्ट दें और राजस्थान के छात्रों के बीच अपनी रैंक जांचें।",
    category: "test",
    tapAction: "live_tests",
  },
  {
    id: "new_pyq",
    label: "New PYQ Set",
    group: "study",
    title: "नया PYQ पेपर सेट जोड़ा गया",
    message: "आधिकारिक प्रश्न पत्र अब प्रैक्टिस के लिए उपलब्ध है। अभी हल करें।",
    category: "update",
    tapAction: "pyq_vault",
  },
  {
    id: "exam_alert",
    label: "Exam Alert",
    group: "exam",
    title: "महत्वपूर्ण परीक्षा अपडेट",
    message: "परीक्षा तिथि और सिलेबस से जुड़ा नया अपडेट देखें।",
    category: "exam",
    tapAction: "news",
  },
  {
    id: "revision",
    label: "Revision",
    group: "study",
    title: "आज का रिवीज़न पूरा करें",
    message: "गलत हुए प्रश्नों को दोहराएं और अपनी सटीकता बढ़ाएं।",
    category: "update",
    tapAction: "wrong",
  },
  {
    id: "vip_offer",
    label: "VIP Offer",
    group: "vip",
    title: "Disha VIP अनलॉक करें",
    message: "सभी प्रीमियम टेस्ट सीरीज़ और अनलिमिटेड प्रैक्टिस का लाभ लें।",
    category: "general",
    tapAction: "pricing",
  },
  {
    id: "comeback",
    label: "Comeback",
    group: "study",
    title: "आपकी तैयारी इंतज़ार कर रही है",
    message: "आज कम से कम 20 PYQ प्रश्न हल करके अपनी स्ट्रीक बनाए रखें।",
    category: "update",
    tapAction: "pyq_vault",
  },
  // 18 New readymade templates covering every major feature & page
  {
    id: "test_series_launch",
    label: "Test Series Launch",
    group: "tests",
    title: "नई टेस्ट सीरीज़ लाइव हो गई!",
    message: "फुल सिलेबस और टॉपिक-वाइज़ मॉक टेस्ट अभी शुरू करें और तैयारी मजबूत करें।",
    category: "test",
    tapAction: "test_series",
  },
  {
    id: "live_battle",
    label: "1v1 Live Battle",
    group: "tests",
    title: "1v1 लाइव क्विज़ बैटल में हिस्सा लें!",
    message: "अन्य अभ्यर्थियों के साथ लाइव मुकाबला करें और अपनी स्पीड व सटीकता जांचें।",
    category: "test",
    tapAction: "live_battle",
  },
  {
    id: "full_exam_sim",
    label: "Full Exam Simulator",
    group: "tests",
    title: "फुल एग्जाम सिम्युलेटर तैयार है",
    message: "असली परीक्षा जैसे टाइमर और पैटर्न के साथ आज एक पूरा पेपर हल करें।",
    category: "test",
    tapAction: "full_exam",
  },
  {
    id: "custom_20_20",
    label: "Custom 20-20 Test",
    group: "tests",
    title: "अपना 20-20 कस्टम टेस्ट बनाएं",
    message: "अपनी पसंद के विषय और प्रश्न संख्या चुनकर तुरंत मिनी टेस्ट दें।",
    category: "test",
    tapAction: "custom_test",
  },
  {
    id: "weekly_leaderboard",
    label: "Weekly Leaderboard",
    group: "tests",
    title: "साप्ताहिक लीडरबोर्ड अपडेट हुआ!",
    message: "देखें इस सप्ताह राजस्थान के टॉप अभ्यर्थियों में आपकी रैंक क्या है।",
    category: "test",
    tapAction: "leaderboard",
  },
  {
    id: "topic_practice",
    label: "Topic Practice",
    group: "study",
    title: "टॉपिक-वाइज़ अभ्यास शुरू करें",
    message: "आज एक कमजोर टॉपिक चुनें और उसके सभी महत्वपूर्ण प्रश्न हल करें।",
    category: "update",
    tapAction: "topics",
  },
  {
    id: "streak_saver",
    label: "Streak Saver",
    group: "study",
    title: "अपनी स्टडी स्ट्रीक टूटने न दें!",
    message: "सिर्फ 5 मिनट में आज के 10 प्रश्न हल करके अपनी स्ट्रीक सुरक्षित रखें।",
    category: "update",
    tapAction: "topics",
  },
  {
    id: "ai_video_notes",
    label: "AI Video Notes",
    group: "study",
    title: "YouTube लेक्चर से तुरंत नोट्स बनाएं",
    message: "AI Video Notes से किसी भी वीडियो के शॉर्ट नोट्स, MCQ और PDF पाएं।",
    category: "update",
    tapAction: "ai_notes",
  },
  {
    id: "pdf_export",
    label: "PDF Export Ready",
    group: "study",
    title: "अपने प्रश्नों की PDF डाउनलोड करें",
    message: "ऑफलाइन रिवीज़न के लिए प्रिंट-फ्रेंडली प्रश्न बैंक PDF अभी एक्सपोर्ट करें।",
    category: "update",
    tapAction: "pdf_export",
  },
  {
    id: "weak_topic_check",
    label: "Weak Topic Check",
    group: "study",
    title: "अपनी परफॉर्मेंस रिपोर्ट देखें",
    message: "एनालिटिक्स में जानें कौन से विषयों में आपको ज्यादा अभ्यास की ज़रूरत है।",
    category: "update",
    tapAction: "analytics",
  },
  {
    id: "current_affairs",
    label: "Current Affairs",
    group: "exam",
    title: "आज का करंट अफेयर्स अपडेट",
    message: "राजस्थान व राष्ट्रीय परीक्षा-उपयोगी मुख्य घटनाएं और क्विज़ अभी पढ़ें।",
    category: "exam",
    tapAction: "current_affairs",
  },
  {
    id: "admit_card_result",
    label: "Admit Card / Result",
    group: "exam",
    title: "एडमिट कार्ड / रिज़ल्ट अपडेट",
    message: "नवीनतम आधिकारिक सूचना और डाउनलोड जानकारी न्यूज़ सेक्शन में देखें।",
    category: "exam",
    tapAction: "news",
  },
  {
    id: "omr_scanner",
    label: "Paper / OMR Scan",
    group: "exam",
    title: "अपना पेपर या OMR शीट स्कैन करें",
    message: "कैमरे से प्रश्न पत्र स्कैन करके तुरंत विश्लेषण और अभ्यास शुरू करें।",
    category: "exam",
    tapAction: "analyzer",
  },
  {
    id: "ai_doubt_help",
    label: "Disha AI Doubt Help",
    group: "exam",
    title: "किसी प्रश्न में डाउट है?",
    message: "Disha AI Tutor से तुरंत सरल हिंदी में व्याख्या और समाधान पूछें।",
    category: "update",
    tapAction: "ai_tutor",
  },
  {
    id: "vip_expiry",
    label: "VIP Expiry Reminder",
    group: "vip",
    title: "आपका VIP पास जल्द समाप्त हो रहा है",
    message: "बिना किसी रुकावट के विज्ञापन-मुक्त तैयारी जारी रखने के लिए अभी रिन्यू करें।",
    category: "general",
    tapAction: "pricing",
  },
  {
    id: "checkout_pending",
    label: "Checkout Pending",
    group: "vip",
    title: "अपना VIP पास एक्टिवेशन पूरा करें",
    message: "आपका चुना हुआ प्लान तैयार है। चेकआउट पूरा करके सभी टेस्ट अनलॉक करें।",
    category: "general",
    tapAction: "checkout",
  },
  {
    id: "welcome_aspirant",
    label: "Welcome Aspirant",
    group: "vip",
    title: "Disha PYQ में आपका स्वागत है!",
    message: "आज ही अपना लक्ष्य चुनें और आधिकारिक PYQ प्रश्नों के साथ तैयारी शुरू करें।",
    category: "general",
    tapAction: "home",
  },
  {
    id: "help_support",
    label: "Help & Support",
    group: "vip",
    title: "कोई सवाल या समस्या है?",
    message: "हमारी सहायता टीम आपकी मदद के लिए तैयार है। Contact Us पर संदेश भेजें।",
    category: "general",
    tapAction: "contact",
  },
];

const CATEGORY_LABELS: Record<NotifCategory, string> = {
  general: "General",
  test: "Test",
  exam: "Exam",
  update: "Study",
};

interface DirectHistoryRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  read_at: string | null;
  push_status?: string | null;
  created_at: string;
}

export interface AdminNotificationsPageProps {
  adminEmail?: string;
  adminRole?: CrmAdminRole;
  activeTab?: NotificationsPageTab;
  onTabChange?: (tab: NotificationsPageTab) => void;
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const AdminNotificationsPage: React.FC<AdminNotificationsPageProps> = ({
  adminEmail = "admin",
  adminRole = "super_admin",
  activeTab: controlledTab,
  onTabChange,
}) => {
  const [internalTab, setInternalTab] = useState<NotificationsPageTab>("send");
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: NotificationsPageTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  // Compose state
  const [target, setTarget] = useState<TargetAudience>("all");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<NotifCategory>("general");
  const [tapAction, setTapAction] = useState<TapActionTarget>("none");
  const [customUrl, setCustomUrl] = useState("");
  const [sendPush, setSendPush] = useState(true);
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);
  const [templateGroup, setTemplateGroup] = useState<TemplateFilterGroup>("all");

  const filteredTemplates = useMemo(
    () =>
      templateGroup === "all"
        ? QUICK_TEMPLATES
        : QUICK_TEMPLATES.filter((t) => t.group === templateGroup),
    [templateGroup]
  );

  // Direct student picker state
  const [studentQuery, setStudentQuery] = useState("");
  const [studentResults, setStudentResults] = useState<StudentDirectoryRow[]>([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentDirectoryRow | null>(null);

  // Dispatch state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);

  // History state
  const [broadcasts, setBroadcasts] = useState<BroadcastNotification[]>([]);
  const [directLogs, setDirectLogs] = useState<DirectHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Debounced student search when Direct Student mode is active
  useEffect(() => {
    if (target !== "direct") return;
    const q = studentQuery.trim();
    if (q.length < 2) {
      setStudentResults([]);
      return;
    }
    let cancelled = false;
    setSearchingStudents(true);
    const timer = setTimeout(() => {
      searchStudentDirectory(
        {
          search: q,
          status: "all",
          membership: "all",
          exam: "all",
          sortBy: "created_at",
          sortDir: "desc",
          page: 1,
          pageSize: 6,
        },
        adminRole
      )
        .then((res) => {
          if (!cancelled) setStudentResults(res.students || []);
        })
        .catch(() => {
          if (!cancelled) setStudentResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingStudents(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [target, studentQuery, adminRole]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const list = await fetchActiveBroadcasts();
      setBroadcasts(list);

      if (isSupabaseConfigured()) {
        const { data } = await supabase
          .from("user_direct_notifications")
          .select("id, user_id, title, message, type, is_read, read_at, push_status, created_at")
          .order("created_at", { ascending: false })
          .limit(20);
        if (Array.isArray(data)) {
          setDirectLogs(data as DirectHistoryRow[]);
        }
      }
    } catch {
      // keep existing state
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "history") {
      loadHistory();
    }
  }, [activeTab, loadHistory]);

  const applyTemplate = (tpl: QuickTemplate) => {
    triggerHaptic("light");
    setTitle(tpl.title);
    setMessage(tpl.message);
    setCategory(tpl.category);
    setTapAction(tpl.tapAction);
    setAppliedTemplateId(tpl.id);
  };

  const resetForm = () => {
    setTitle("");
    setMessage("");
    setCategory("general");
    setTapAction("none");
    setCustomUrl("");
    setAppliedTemplateId(null);
    setSelectedStudent(null);
    setStudentQuery("");
  };

  const selectedDestinationSpec = useMemo(
    () => (tapAction !== "none" && tapAction !== "custom_url" ? getNotificationDestination(tapAction) : null),
    [tapAction]
  );

  const resolvedActionUrl = useMemo(
    () => buildNotificationDeepLink(tapAction, customUrl),
    [tapAction, customUrl]
  );

  const handleRequestSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      triggerAdminToast("warning", "Required fields", "Title aur Message dono bharna zaroori hai.");
      return;
    }
    if (target === "direct" && !selectedStudent) {
      triggerAdminToast("warning", "Select student", "Direct alert bhejne ke liye pehle student select karein.");
      return;
    }
    if (tapAction === "custom_url") {
      const check = normalizeAndValidateHttpUrl(customUrl);
      if (!check.valid) {
        triggerAdminToast("warning", "Invalid URL", check.error || "Valid https:// URL enter karein.");
        return;
      }
    }
    setConfirmOpen(true);
  };

  const handleConfirmSend = async () => {
    setSending(true);
    try {
      const cleanTitle = title.trim();
      const cleanMessage = message.trim();

      if (target === "all") {
        const actionType =
          tapAction === "none"
            ? "none"
            : tapAction === "custom_url"
            ? "open_link"
            : tapAction === "live_tests"
            ? "start_test"
            : "open_tab";

        const res = await sendBroadcastNotification(
          {
            title: cleanTitle,
            hindiTitle: cleanTitle,
            message: cleanMessage,
            hindiMessage: cleanMessage,
            category,
            priority: category === "exam" ? "high" : "normal",
            targetExam: "all",
            actionType,
            actionUrl: tapAction === "custom_url" ? customUrl.trim() : undefined,
            actionPayload:
              tapAction !== "none" && tapAction !== "custom_url"
                ? getActionDataForTarget(tapAction)
                : undefined,
            sentBy: adminEmail,
          },
          { skipPush: true }
        );

        if (!res.success) {
          triggerAdminToast("error", "Send failed", res.error || "Notification send nahi ho payi.");
          setSending(false);
          return;
        }

        let pushWarning: string | undefined;
        if (sendPush && isSupabaseConfigured()) {
          try {
            const pushRes = await supabase.functions.invoke("send-fcm-push", {
              body: {
                mode: "broadcast",
                title: cleanTitle,
                message: cleanMessage,
                ...(resolvedActionUrl ? { actionUrl: resolvedActionUrl } : {}),
              },
            });
            if (pushRes?.error) {
              pushWarning = pushRes.error.message || "Push service failed.";
            } else if (pushRes?.data && pushRes.data.pushStatus && pushRes.data.pushStatus !== "sent") {
              pushWarning =
                pushRes.data.error ||
                (pushRes.data.pushStatus === "no_token"
                  ? "No active device push tokens registered yet."
                  : pushRes.data.pushStatus === "not_configured"
                    ? "FCM/VAPID push secrets are not configured on server."
                    : "Push delivery failed.");
            }
          } catch (pushErr: any) {
            pushWarning = pushErr?.message || "Push service unreachable.";
          }
        }

        triggerHaptic("success");
        if (pushWarning) {
          triggerAdminToast(
            "warning",
            "Saved In-App (Push Issue)",
            `In-app broadcast saved, par push delivery me dikkat: ${pushWarning}`
          );
        } else {
          triggerAdminToast("success", "Notification Sent", "Sabhi students ko broadcast bhej diya gaya.");
        }
        setConfirmOpen(false);
        resetForm();
      } else if (selectedStudent) {
        const directType =
          category === "exam" ? "warning" : category === "update" ? "reminder" : "info";
        const res = await sendDirectStudentNotification({
          studentId: selectedStudent.id,
          title: cleanTitle,
          message: cleanMessage,
          type: directType,
          actionUrl: resolvedActionUrl,
          actorEmail: adminEmail,
          actorRole: adminRole,
        });

        if (!res.success) {
          triggerAdminToast("error", "Direct send failed", res.error || "Student ko alert nahi bhej paye.");
          setSending(false);
          return;
        }

        triggerHaptic("success");
        if (res.pushWarning) {
          triggerAdminToast(
            "warning",
            "Saved In-App (Push Issue)",
            `${selectedStudent.displayName || selectedStudent.email} ko in-app alert mila, par push issue: ${res.pushWarning}`
          );
        } else {
          triggerAdminToast(
            "success",
            "Direct Alert Sent",
            `${selectedStudent.displayName || selectedStudent.email} ko notification bhej di gayi.`
          );
        }
        setConfirmOpen(false);
        resetForm();
      }
    } catch (err: any) {
      triggerAdminToast("error", "Error", err?.message || "Unexpected error while sending.");
    } finally {
      setSending(false);
    }
  };

  const handleResend = (item: BroadcastNotification) => {
    setTarget("all");
    setTitle(item.hindiTitle || item.title);
    setMessage(item.hindiMessage || item.message);
    const mappedCat: NotifCategory =
      item.category === "test" || item.category === "exam" || item.category === "update"
        ? item.category
        : "general";
    setCategory(mappedCat);
    if (item.actionType === "open_link" && item.actionUrl) {
      setTapAction("custom_url");
      setCustomUrl(item.actionUrl);
    } else {
      const payloadKey =
        item.actionPayload?.target ||
        item.actionPayload?.modal ||
        item.actionPayload?.tab;
      const spec = getNotificationDestination(payloadKey);
      if (spec) {
        setTapAction(spec.key);
      } else {
        setTapAction("none");
      }
    }
    setActiveTab("send");
    triggerAdminToast("info", "Loaded into composer", "Edit karke dubara send kar sakte hain.");
  };

  const handleDeleteBroadcast = async (id: string) => {
    setDeletingId(id);
    try {
      const ok = await deleteBroadcastNotification(id);
      if (ok) {
        setBroadcasts((prev) => prev.filter((b) => b.id !== id));
        triggerAdminToast("success", "Removed", "Broadcast feed se hata diya gaya.");
      } else {
        triggerAdminToast("error", "Delete failed", "Broadcast remove nahi ho paya.");
      }
    } finally {
      setDeletingId(null);
      setPendingDeleteId(null);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* Minimal Header + Segmented Tabs */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Notifications
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Send alerts & manage sent broadcasts
              </p>
            </div>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Notifications sections"
          className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-ink-900 p-1 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "send"}
            onClick={() => setActiveTab("send")}
            className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              activeTab === "send"
                ? "bg-white dark:bg-ink-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>Send</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            onClick={() => setActiveTab("history")}
            className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              activeTab === "history"
                ? "bg-white dark:bg-ink-800 text-slate-900 dark:text-white shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>History</span>
          </button>
        </div>
      </div>

      {/* TAB 1: SEND */}
      {activeTab === "send" && (
        <form onSubmit={handleRequestSend} className="space-y-4">
          {/* Audience Toggle */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Audience
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTarget("all");
                  setSelectedStudent(null);
                }}
                className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  target === "all"
                    ? "border-disha-purple bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                    : "border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-300"
                }`}
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>All Students</span>
              </button>
              <button
                type="button"
                onClick={() => setTarget("direct")}
                className={`min-h-[44px] px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  target === "direct"
                    ? "border-disha-purple bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                    : "border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-300"
                }`}
              >
                <User className="w-4 h-4" aria-hidden="true" />
                <span>Direct Student</span>
              </button>
            </div>

            {target === "direct" && (
              <div className="pt-1 space-y-2">
                {selectedStudent ? (
                  <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-disha-purple/10 border border-disha-purple/30">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {selectedStudent.displayName || "Student"}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                        {selectedStudent.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Clear selected student"
                      onClick={() => {
                        setSelectedStudent(null);
                        setStudentQuery("");
                      }}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        placeholder="Search student by name or email..."
                        className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-disha-purple"
                      />
                    </div>
                    {searchingStudents && (
                      <p className="text-xs text-slate-500 px-1">Searching...</p>
                    )}
                    {!searchingStudents && studentResults.length > 0 && (
                      <div className="divide-y divide-slate-100 dark:divide-ink-700 border border-slate-200 dark:border-ink-600 rounded-xl overflow-hidden">
                        {studentResults.map((stu) => (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => {
                              setSelectedStudent(stu);
                              setStudentResults([]);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-ink-700/50 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                {stu.displayName || "Unnamed"}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {stu.email}
                              </p>
                            </div>
                            <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 shrink-0">
                              {stu.isPremium ? "VIP" : "Free"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Templates */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-disha-purple" aria-hidden="true" />
                <span>Quick Templates ({filteredTemplates.length})</span>
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                Readymade Hindi presets
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {TEMPLATE_GROUP_TABS.map((grp) => {
                const isSelected = templateGroup === grp.id;
                const count =
                  grp.id === "all"
                    ? QUICK_TEMPLATES.length
                    : QUICK_TEMPLATES.filter((t) => t.group === grp.id).length;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setTemplateGroup(grp.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                      isSelected
                        ? "border-disha-purple bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                        : "border-slate-200 dark:border-ink-600 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {grp.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              {filteredTemplates.map((tpl) => {
                const active = appliedTemplateId === tpl.id;
                const destLabel =
                  tpl.tapAction !== "none" && tpl.tapAction !== "custom_url"
                    ? getNotificationDestination(tpl.tapAction)?.key
                    : undefined;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    title={getNotificationDestinationLabel(tpl.tapAction)}
                    className={`min-h-[38px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? "bg-disha-purple text-white border-disha-purple"
                        : "bg-slate-50 dark:bg-ink-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-ink-600 hover:border-disha-purple/50"
                    }`}
                  >
                    <span>{tpl.label}</span>
                    {destLabel && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-slate-200/70 dark:bg-ink-700 text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {destLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Composer */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="notif-title"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Title
              </label>
              <input
                id="notif-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="e.g., नया लाइव टेस्ट शुरू हो गया है!"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-disha-purple"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="notif-message"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Message
              </label>
              <textarea
                id="notif-message"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={500}
                placeholder="Write a clear, short message for students..."
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-disha-purple resize-y"
              />
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Category
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(Object.keys(CATEGORY_LABELS) as NotifCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      category === cat
                        ? "border-disha-purple bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light"
                        : "border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            {/* Tap Action */}
            <div className="space-y-1.5">
              <label
                htmlFor="notif-action"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                On Tap Open
              </label>
              <select
                id="notif-action"
                value={tapAction}
                onChange={(e) => setTapAction(e.target.value as TapActionTarget)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-base text-slate-900 dark:text-white focus:outline-none focus:border-disha-purple"
              >
                <option value="none">No action (open app)</option>
                {NOTIFICATION_DESTINATION_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.items.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="custom_url">Custom Website URL (https://...)</option>
              </select>

              {selectedDestinationSpec && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light font-semibold">
                    {selectedDestinationSpec.kind === "modal" ? "Modal Overlay" : "App Page"}
                  </span>
                  <span className="font-mono truncate">
                    {selectedDestinationSpec.webPath}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="font-mono truncate">
                    disha://tab/{selectedDestinationSpec.key}
                  </span>
                </div>
              )}

              {tapAction === "custom_url" && (
                <input
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="https://dishapyq.online/..."
                  className="w-full min-h-[44px] px-3.5 mt-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-base text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-disha-purple"
                />
              )}
            </div>

            {/* Push Toggle */}
            <label className="flex items-center justify-between gap-3 pt-1 min-h-[44px] cursor-pointer">
              <div className="flex items-center gap-2.5 min-w-0">
                <Smartphone className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Also send Push (FCM)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Delivers to device tray + in-app bell
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
                className="w-5 h-5 accent-disha-purple rounded cursor-pointer shrink-0"
              />
            </label>
          </div>

          {/* Minimal Live Preview */}
          {(title.trim() || message.trim()) && (
            <div className="bg-slate-50 dark:bg-ink-900/70 border border-slate-200 dark:border-ink-700 rounded-2xl p-3.5 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Student Preview
              </p>
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl p-3 flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-disha-purple/10 text-disha-purple flex items-center justify-center shrink-0 mt-0.5">
                  <Bell className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                    {title.trim() || "Notification Title"}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 break-words">
                    {message.trim() || "Message preview..."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Primary Submit */}
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-disha-purple hover:bg-disha-purple/90 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>
              {target === "direct" ? "Send Direct Alert" : "Send to All Students"}
            </span>
          </button>
        </form>
      )}

      {/* TAB 2: HISTORY */}
      {activeTab === "history" && (
        <div className="space-y-4">
          {/* Active Broadcasts */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Active Broadcasts ({broadcasts.length})
              </h3>
              <button
                type="button"
                onClick={loadHistory}
                disabled={historyLoading}
                className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${historyLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>

            {historyLoading && broadcasts.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">Loading history...</p>
            ) : broadcasts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                Abhi koi active broadcast nahi hai.
              </p>
            ) : (
              <div className="space-y-2.5">
                {broadcasts.map((item) => (
                  <div
                    key={item.id}
                    className="border border-slate-200 dark:border-ink-600 rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                          {item.hindiTitle || item.title}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 break-words">
                          {item.hindiMessage || item.message}
                        </p>
                      </div>
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 shrink-0">
                        {item.category}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {formatShortTime(item.createdAt)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleResend(item)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-ink-600 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-ink-700 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Resend</span>
                        </button>
                        {pendingDeleteId === item.id ? (
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => handleDeleteBroadcast(item.id)}
                            className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            {deletingId === item.id ? "..." : "Confirm"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label="Delete broadcast"
                            onClick={() => setPendingDeleteId(item.id)}
                            className="min-h-[36px] min-w-[36px] px-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Direct Alerts */}
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Direct Alerts ({directLogs.length})
            </h3>
            {directLogs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3 text-center">
                No recent direct alerts.
              </p>
            ) : (
              <div className="space-y-2">
                {directLogs.map((row) => (
                  <div
                    key={row.id}
                    className="border border-slate-200 dark:border-ink-600 rounded-xl p-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {row.title}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5">
                        {row.message}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {formatShortTime(row.created_at)}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0 ${
                        row.is_read
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      {row.is_read ? "Seen" : "Sent"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm notification send"
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-3"
        >
          <div className="w-full max-w-md bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Confirm Send
              </h3>
              <button
                type="button"
                aria-label="Close confirmation"
                onClick={() => !sending && setConfirmOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-ink-900 rounded-xl p-3 space-y-1.5 text-sm">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Target:{" "}
                <span className="text-slate-900 dark:text-white">
                  {target === "all"
                    ? "All Students"
                    : selectedStudent?.displayName || selectedStudent?.email}
                </span>
              </p>
              <p className="font-bold text-slate-900 dark:text-white break-words">{title.trim()}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300 break-words">
                {message.trim()}
              </p>
              <p className="text-xs text-slate-500 pt-1 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Push (FCM): {sendPush ? "ON" : "OFF"}</span>
                {tapAction !== "none" && (
                  <>
                    <span>•</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    <span>{getNotificationDestinationLabel(tapAction)}</span>
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-200 dark:border-ink-600 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleConfirmSend}
                className="min-h-[44px] rounded-xl bg-disha-purple text-white text-sm font-bold cursor-pointer disabled:opacity-60"
              >
                {sending ? "Sending..." : "Send Now"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminNotificationsPage;
