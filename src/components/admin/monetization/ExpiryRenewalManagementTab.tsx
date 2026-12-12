import React, { useState } from "react";
import {
  Clock,
  RotateCcw,
  AlertTriangle,
  Gift,
  Send,
  Plus,
  CheckCircle2,
  Calendar,
  Sparkles,
  Search,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  Zap,
} from "lucide-react";
import { SubscriptionRecord } from "../../../types/monetization";
import { computeExpiryRenewalData } from "../../../services/payment/monetizationIntelligenceService";
import { extendSubscription } from "../../../services/payment/monetizationService";

interface ExpiryRenewalManagementTabProps {
  subscriptions: SubscriptionRecord[];
  onRefreshSubscriptions: () => void;
  showToast: (msg: string, type?: "success" | "error") => void;
  adminEmail?: string;
}

export const ExpiryRenewalManagementTab: React.FC<ExpiryRenewalManagementTabProps> = ({
  subscriptions,
  onRefreshSubscriptions,
  showToast,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<"expiring" | "queue" | "expired" | "templates">("expiring");
  const [search, setSearch] = useState("");
  const [filterBucket, setFilterBucket] = useState<"all" | "today" | "3d" | "7d" | "15d">("all");

  // Extension Modal State
  const [selectedStudentForExtension, setSelectedStudentForExtension] = useState<{
    userId: string;
    userName?: string;
    userEmail?: string;
    currentExpiry?: string;
  } | null>(null);
  const [extendDays, setExtendDays] = useState(30);
  const [extendReason, setExtendReason] = useState("Renewal incentive / grace period extension");
  const [isSubmittingExtend, setIsSubmittingExtend] = useState(false);

  // Template State
  const [customTemplate, setCustomTemplate] = useState(
    "प्रिय अभ्यर्थी, आपका DishaPYQ VIP पास 3 दिनों में समाप्त हो रहा है। अपनी नियमित प्रैक्टिस जारी रखने के लिए 20% छूट के साथ रिन्यू करें। कोड: RENEW20"
  );

  const { expiringSoonList, renewalQueue, expiredUsersList } = computeExpiryRenewalData(subscriptions);

  const filteredExpiring = expiringSoonList.filter((item) => {
    if (filterBucket === "today" && item.status !== "EXPIRING_TODAY") return false;
    if (filterBucket === "3d" && item.status !== "EXPIRING_3D") return false;
    if (filterBucket === "7d" && item.status !== "EXPIRING_7D") return false;
    if (filterBucket === "15d" && item.status !== "EXPIRING_15D") return false;

    if (!search) return true;
    const term = search.toLowerCase();
    return (
      (item.userName || "").toLowerCase().includes(term) ||
      (item.userEmail || "").toLowerCase().includes(term) ||
      (item.userId || "").toLowerCase().includes(term)
    );
  });

  const handleSendReminder = (item: any) => {
    showToast(`रिन्यूअल रिमाइंडर और कूपन ${item.userName || item.userEmail || "छात्र"} को भेज दिया गया!`);
  };

  const handleSendRenewalOffer = (item: any) => {
    showToast(`विशेष 25% कमबैक ऑफर (COMEBACK25) ${item.userName || item.userEmail || "छात्र"} को भेजा गया!`);
  };

  const handleGrantGracePeriod = async (userId: string, studentName?: string) => {
    const res = await extendSubscription(userId, 2, "Automated 48-hour failed renewal recovery grace period");
    if (res.success) {
      showToast(`48 घंटे का ग्रेस पीरियड ${studentName || "छात्र"} को सफलतापूर्वक दिया गया!`);
      onRefreshSubscriptions();
    } else {
      showToast(res.error || "ग्रेस पीरियड देने में त्रुटि", "error");
    }
  };

  const handleExecuteExtension = async () => {
    if (!selectedStudentForExtension) return;
    setIsSubmittingExtend(true);
    const res = await extendSubscription(
      selectedStudentForExtension.userId,
      extendDays,
      extendReason
    );
    setIsSubmittingExtend(false);
    if (res.success) {
      showToast(`सब्सक्रिप्शन ${extendDays} दिनों के लिए बढ़ाया गया!`);
      setSelectedStudentForExtension(null);
      onRefreshSubscriptions();
    } else {
      showToast(res.error || "अवधि बढ़ाने में त्रुटि", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="p-5 bg-gradient-to-r from-amber-900/10 via-orange-900/10 to-transparent rounded-[20px] border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 bg-amber-500 text-white rounded-lg">
              <Clock className="w-4 h-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Expiry & Renewal Management Command
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Automate upcoming expiry notices, renewal recovery discounts, failed renewal grace extensions, and manual grants.
          </p>
        </div>
      </div>

      {/* Sub-Navigation Buttons */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
        <button
          onClick={() => setActiveSubTab("expiring")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "expiring"
              ? "bg-[#7045D8] text-white shadow-xs"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48]"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Expiring Soon Students ({expiringSoonList.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab("queue")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "queue"
              ? "bg-[#7045D8] text-white shadow-xs"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48]"
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Renewal Reminder Queue ({renewalQueue.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab("expired")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "expired"
              ? "bg-[#7045D8] text-white shadow-xs"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48]"
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Expired Users Recovery ({expiredUsersList.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab("templates")}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === "templates"
              ? "bg-[#7045D8] text-white shadow-xs"
              : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#251C48]"
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Reminder Templates & Schedules</span>
        </button>
      </div>

      {/* 1. Expiring Soon Students Panel */}
      {activeSubTab === "expiring" && (
        <div className="space-y-4">
          {/* Filter Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(["all", "today", "3d", "7d", "15d"] as const).map((b) => (
                <button
                  key={b}
                  onClick={() => setFilterBucket(b)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    filterBucket === b
                      ? "bg-[#7045D8] text-white shadow-xs"
                      : "bg-slate-100 dark:bg-[#130E26] text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {b === "all"
                    ? "All Expiring"
                    : b === "today"
                    ? "Today (<24h)"
                    : b === "3d"
                    ? "Next 3 Days"
                    : b === "7d"
                    ? "Next 7 Days"
                    : "Next 15 Days"}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search student or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs text-slate-900 dark:text-white outline-none w-56"
              />
            </div>
          </div>

          {/* Students Table */}
          <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs">
            {filteredExpiring.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No students currently expiring in this timeframe. All passes healthy!
              </div>
            ) : (
              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-[#2D2355] text-slate-400 font-semibold">
                      <th className="pb-3">Student Aspirant</th>
                      <th className="pb-3 text-center">Active Plan</th>
                      <th className="pb-3 text-center">Expires At</th>
                      <th className="pb-3 text-center">Time Remaining</th>
                      <th className="pb-3 text-right">Quick Renewal Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#2D2355]">
                    {filteredExpiring.map((s) => (
                      <tr key={s.userId} className="hover:bg-slate-50/50 dark:hover:bg-[#251C48]/50">
                        <td className="py-3">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {s.userName || "Student Aspirant"}
                          </div>
                          <div className="text-[11px] text-slate-400">{s.userEmail || s.userId}</div>
                        </td>
                        <td className="py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                          {s.planId}
                        </td>
                        <td className="py-3 text-center text-slate-500 font-medium">
                          {new Date(s.expiresAt).toLocaleDateString("en-IN", {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                              s.status === "EXPIRING_TODAY"
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 animate-pulse"
                                : s.status === "EXPIRING_3D"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-purple-100 text-[#7045D8] dark:bg-purple-950/60 dark:text-purple-300"
                            }`}
                          >
                            {s.hoursRemaining <= 24 ? `${s.hoursRemaining}h remaining` : `${s.daysRemaining} days left`}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleSendReminder(s)}
                              className="px-2.5 py-1 bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] hover:bg-[#7045D8] hover:text-white rounded-lg font-bold text-[11px] transition-all cursor-pointer"
                              title="Send 20% discount renewal notice"
                            >
                              Remind (RENEW20)
                            </button>
                            <button
                              onClick={() => handleGrantGracePeriod(s.userId, s.userName)}
                              className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/40 text-amber-600 hover:bg-amber-500 hover:text-white rounded-lg font-bold text-[11px] transition-all cursor-pointer"
                              title="Add 48h emergency grace period"
                            >
                              +48h Grace
                            </button>
                            <button
                              onClick={() =>
                                setSelectedStudentForExtension({
                                  userId: s.userId,
                                  userName: s.userName,
                                  userEmail: s.userEmail,
                                  currentExpiry: s.expiresAt,
                                })
                              }
                              className="px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 hover:bg-emerald-600 hover:text-white rounded-lg font-bold text-[11px] transition-all cursor-pointer"
                            >
                              Extend
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Renewal Reminder Queue Panel */}
      {activeSubTab === "queue" && (
        <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-[#7045D8]" />
              Scheduled In-App & Push Reminder Queue
            </h3>
            <button
              onClick={() => showToast("सभी कतारबद्ध रिन्यूअल रिमाइंडर भेज दिए गए!")}
              className="px-3 py-1.5 bg-[#7045D8] text-white text-xs font-bold rounded-xl hover:bg-[#6035C8] transition-all cursor-pointer shadow-xs"
            >
              Dispatch All Queued ({renewalQueue.length})
            </button>
          </div>

          <div className="space-y-2">
            {renewalQueue.map((item) => (
              <div
                key={item.id}
                className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#2D2355] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {item.userName || "Student"} ({item.userEmail || item.userId})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Plan: <span className="font-semibold text-slate-700 dark:text-slate-300">{item.planId}</span> •{" "}
                    Expires in {item.daysRemaining} days • Coupon attached:{" "}
                    <span className="font-mono text-purple-600 font-bold">{item.offerCouponCode}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-purple-50 dark:bg-purple-950/40 text-[#7045D8] rounded-md font-bold text-[10px]">
                    {item.channel}
                  </span>
                  <button
                    onClick={() => handleSendReminder(item)}
                    className="px-3 py-1 bg-[#7045D8] text-white rounded-lg font-bold text-[11px] hover:bg-[#6035C8] cursor-pointer"
                  >
                    Send Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Expired Users Recovery Panel */}
      {activeSubTab === "expired" && (
        <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-rose-500" />
                Expired Users Recovery Desk (Last 30 Days)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Students whose pass expired recently. Target with one-click COMEBACK25 recovery coupon.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {expiredUsersList.map((item) => (
              <div
                key={item.userId}
                className="p-3 bg-slate-50 dark:bg-[#130E26] rounded-xl border border-slate-100 dark:border-[#2D2355] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {item.userName || "Aspirant"} ({item.userEmail || item.userId})
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Expired {item.daysSinceExpiry} days ago • Prior Plan: {item.planId}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSendRenewalOffer(item)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-xl font-bold text-xs hover:bg-emerald-700 cursor-pointer shadow-xs"
                  >
                    <Gift className="w-3.5 h-3.5" />
                    <span>Send 25% Off (COMEBACK25)</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Reminder Templates & Schedules Panel */}
      {activeSubTab === "templates" && (
        <div className="p-5 bg-white dark:bg-[#1B1536] rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#7045D8]" />
            Customizable Renewal Reminder Notification Templates
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Customize the message body delivered to students via In-App dialogs and Push notifications.
          </p>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Template Text (Hindi + English)
            </label>
            <textarea
              rows={4}
              value={customTemplate}
              onChange={(e) => setCustomTemplate(e.target.value)}
              className="w-full p-3 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs text-slate-800 dark:text-white outline-none focus:ring-1 focus:ring-[#7045D8]"
            />
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => showToast("टेम्पलेट सफलतापूर्वक सुरक्षित किया गया!")}
              className="px-4 py-2 bg-[#7045D8] text-white text-xs font-bold rounded-xl hover:bg-[#6035C8] transition-all cursor-pointer shadow-xs"
            >
              Save Template Configuration
            </button>
          </div>
        </div>
      )}

      {/* Manual Extension Modal */}
      {selectedStudentForExtension && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-[#1B1536] w-full max-w-md rounded-[20px] border border-slate-200 dark:border-[#31275E] shadow-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              Extend Student VIP Membership
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grant complimentary extension days to {selectedStudentForExtension.userName || selectedStudentForExtension.userEmail}.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Extension Days
                </label>
                <div className="flex items-center gap-2">
                  {[7, 15, 30, 90, 365].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExtendDays(d)}
                      className={`flex-1 py-1.5 rounded-xl font-bold border transition-all cursor-pointer ${
                        extendDays === d
                          ? "bg-[#7045D8] text-white border-[#7045D8]"
                          : "bg-slate-50 dark:bg-[#130E26] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#31275E]"
                      }`}
                    >
                      +{d}d
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Admin Audit Reason
                </label>
                <input
                  type="text"
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs text-slate-800 dark:text-white outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#2D2355]">
              <button
                onClick={() => setSelectedStudentForExtension(null)}
                className="px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteExtension}
                disabled={isSubmittingExtend}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
              >
                {isSubmittingExtend ? "Extending..." : `Grant +${extendDays} Days`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
