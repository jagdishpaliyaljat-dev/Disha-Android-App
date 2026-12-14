import * as React from "react";
import {
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  RefreshCw,
  Search,
  Copy,
  ChevronDown,
  ChevronUp,
  Radio,
  Sparkles,
} from "lucide-react";
import {
  sendBroadcastNotification,
  fetchActiveBroadcasts,
  deleteBroadcastNotification,
  normalizeAndValidateHttpUrl,
  BroadcastNotification,
} from "../../utils/broadcastNotificationService";

interface PresetTemplate {
  name: string;
  hindiTitle: string;
  title: string;
  hindiMessage: string;
  message: string;
  category: "exam" | "test" | "update" | "streak" | "general";
  priority: "low" | "normal" | "high" | "urgent";
  targetExam: string;
  actionType: "none" | "open_link" | "open_tab" | "start_test" | "open_practice";
  actionPayload?: Record<string, any>;
}

const PRESET_TEMPLATES: PresetTemplate[] = [
  {
    name: "Live Test",
    hindiTitle: "🔴 राज्य स्तरीय महा-मॉक टेस्ट लाइव हो चुका है!",
    title: "State-Wide Live Mock Test is Now Active!",
    hindiMessage:
      "RPSC / RSMSSB नवीनतम पैटर्न पर आधारित लाइव टेस्ट शुरू हो गया है। अपनी स्टेट मेरिट रैंक व विस्तृत विश्लेषण जानने के लिए अभी भाग लें।",
    message:
      "The new state-level live test is now live. Attempt now to view your real-time leaderboard ranking and deep analytics.",
    category: "test",
    priority: "high",
    targetExam: "all",
    actionType: "open_tab",
    actionPayload: { tab: "live_tests" },
  },
  {
    name: "New PYQ",
    hindiTitle: "📚 नया ओरिजिनल PYQ पेपर बैंक में जुड़ा",
    title: "New Official PYQ Paper Added to Bank",
    hindiMessage:
      "विगत परीक्षा का प्रामाणिक प्रश्न पत्र 100% सत्यापित उत्तर कुंजी एवं व्याख्या सहित अब उपलब्ध है। अभी अभ्यास शुरू करें।",
    message:
      "Authentic previous year exam paper with 100% verified answers and explanations is now live.",
    category: "exam",
    priority: "normal",
    targetExam: "all",
    actionType: "open_practice",
    actionPayload: { tab: "topics" },
  },
  {
    name: "Exam Date",
    hindiTitle: "📢 आवश्यक परीक्षा तिथि एवं प्रवेश पत्र अलर्ट",
    title: "Official Exam Date & Admit Card Notice",
    hindiMessage:
      "आगामी भर्ती परीक्षा की आधिकारिक तिथि एवं दिशा-निर्देश बोर्ड द्वारा जारी कर दिए गए हैं। आधिकारिक प्रेस नोट तुरंत देखें।",
    message:
      "Important exam date notification and guidelines have been announced by the board.",
    category: "exam",
    priority: "urgent",
    targetExam: "all",
    actionType: "none",
  },
  {
    name: "Daily Streak",
    hindiTitle: "🔥 आज का दैनिक PYQ अभ्यास पूरा करें",
    title: "Maintain Your Daily Study Streak!",
    hindiMessage:
      "सफलता निरंतरता से मिलती है! आज के 20 महत्वपूर्ण प्रश्न हल करके अपनी दैनिक स्ट्रीक बनाए रखें और रैंक सुधारें।",
    message:
      "Solve today's 20 essential questions to keep your learning streak alive and boost your accuracy.",
    category: "streak",
    priority: "normal",
    targetExam: "all",
    actionType: "open_practice",
    actionPayload: { tab: "topics" },
  },
  {
    name: "Leaderboard",
    hindiTitle: "🏆 साप्ताहिक मेरिट लीडरबोर्ड जारी हो चुका है",
    title: "Weekly Merit Leaderboard Declared!",
    hindiMessage:
      "इस सप्ताह के टॉप 10 मेधावी अभ्यर्थियों की सूची जारी हो चुकी है। अपनी स्टेट रैंक व स्कोरकार्ड तुरंत चेक करें।",
    message:
      "The top 10 performing students for this week have been announced. Check your rank and score.",
    category: "test",
    priority: "normal",
    targetExam: "all",
    actionType: "open_tab",
    actionPayload: { tab: "live_tests" },
  },
  {
    name: "App Update",
    hindiTitle: "⚡ DishaPYQ ऐप का नया अपडेट उपलब्ध है",
    title: "DishaPYQ New Feature Update Available",
    hindiMessage:
      "बेहतर स्पीड, नए प्रश्न बैंक और नए टूल्स के साथ नया अपडेट आ चुका है। नवीनतम सुविधाओं के लिए ऐप अपडेट रखें।",
    message:
      "New version is available with faster performance and latest questions bank.",
    category: "update",
    priority: "normal",
    targetExam: "all",
    actionType: "none",
  },
];

export const AdminNotificationBroadcastSection: React.FC = () => {
  const [hindiTitle, setHindiTitle] = React.useState("");
  const [hindiMessage, setHindiMessage] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [showEnglish, setShowEnglish] = React.useState(false);

  const [category, setCategory] = React.useState<
    "exam" | "test" | "update" | "streak" | "general"
  >("exam");
  const [priority, setPriority] = React.useState<
    "low" | "normal" | "high" | "urgent"
  >("normal");
  const [targetExam, setTargetExam] = React.useState("all");
  const [actionType, setActionType] = React.useState<
    "none" | "open_link" | "open_tab" | "start_test" | "open_practice"
  >("none");
  const [actionUrl, setActionUrl] = React.useState("");

  const [isSending, setIsSending] = React.useState(false);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [broadcasts, setBroadcasts] = React.useState<BroadcastNotification[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(true);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [historySearch, setHistorySearch] = React.useState("");
  const [historyFilter, setHistoryFilter] = React.useState<string>("all");

  const composerRef = React.useRef<HTMLFormElement | null>(null);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const showTempSuccess = (msg: string) => {
    setSuccessMsg(msg);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setSuccessMsg(null), 4000);
  };

  const loadBroadcasts = React.useCallback(async () => {
    setLoadingHistory(true);
    try {
      const data = await fetchActiveBroadcasts();
      setBroadcasts(data || []);
    } catch {
      // handled silently
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  React.useEffect(() => {
    loadBroadcasts();
  }, [loadBroadcasts]);

  const applyPreset = (tpl: PresetTemplate) => {
    setHindiTitle(tpl.hindiTitle);
    setHindiMessage(tpl.hindiMessage);
    setTitle(tpl.title);
    setMessage(tpl.message);
    setShowEnglish(true);
    setCategory(tpl.category);
    setPriority(tpl.priority);
    setTargetExam(tpl.targetExam);
    setActionType(tpl.actionType);
    setActionUrl("");
    setErrorMsg(null);
  };

  const handleReuse = (item: BroadcastNotification) => {
    setHindiTitle(item.hindiTitle || item.title || "");
    setHindiMessage(item.hindiMessage || item.message || "");
    const hasEn = Boolean(
      (item.title && item.title !== item.hindiTitle) ||
        (item.message && item.message !== item.hindiMessage)
    );
    setTitle(hasEn ? item.title || "" : "");
    setMessage(hasEn ? item.message || "" : "");
    setShowEnglish(hasEn);
    setCategory(item.category || "exam");
    setPriority(item.priority || "normal");
    setTargetExam(item.targetExam || "all");
    setActionType(item.actionType || "none");
    setActionUrl(item.actionUrl || "");
    setErrorMsg(null);
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    showTempSuccess("Loaded into composer.");
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hindiTitle.trim() && !title.trim()) {
      setErrorMsg("Please enter a notification title.");
      return;
    }
    if (!hindiMessage.trim() && !message.trim()) {
      setErrorMsg("Please enter a notification message.");
      return;
    }

    let validatedUrl = actionUrl.trim();
    if (actionType === "open_link") {
      if (!validatedUrl) {
        setErrorMsg("Please enter an external link URL.");
        return;
      }
      const urlCheck = normalizeAndValidateHttpUrl(validatedUrl);
      if (!urlCheck.valid) {
        setErrorMsg(urlCheck.error || "Please enter a valid HTTP/HTTPS URL.");
        return;
      }
      validatedUrl = urlCheck.normalized || validatedUrl;
    }

    setIsSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const finalHindiTitle = hindiTitle.trim() || title.trim();
      const finalTitle = title.trim() || finalHindiTitle;
      const finalHindiMessage = hindiMessage.trim() || message.trim();
      const finalMessage = message.trim() || finalHindiMessage;

      let actionPayload: Record<string, any> | undefined;
      if (actionType === "open_tab" || actionType === "start_test") {
        actionPayload = { tab: "tests" };
      } else if (actionType === "open_practice") {
        actionPayload = { tab: "academic" };
      }

      const result = await sendBroadcastNotification({
        title: finalTitle,
        hindiTitle: finalHindiTitle,
        message: finalMessage,
        hindiMessage: finalHindiMessage,
        category,
        priority,
        targetExam,
        actionType,
        actionUrl: actionType === "open_link" ? validatedUrl : undefined,
        actionPayload,
        sentBy: "Disha Admin",
      });

      if (result.success) {
        showTempSuccess("Broadcast sent to all student devices.");
        setHindiTitle("");
        setHindiMessage("");
        setTitle("");
        setMessage("");
        setActionUrl("");
        setActionType("none");
        await loadBroadcasts();
      } else {
        setErrorMsg(result.error || "Failed to send broadcast.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Unexpected error while sending.");
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      const ok = await deleteBroadcastNotification(id);
      if (ok) {
        setBroadcasts((prev) => prev.filter((b) => b.id !== id));
      } else {
        setErrorMsg("Failed to delete broadcast.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const filteredBroadcasts = React.useMemo(() => {
    return broadcasts.filter((b) => {
      if (historyFilter !== "all" && b.category !== historyFilter) return false;
      if (historySearch.trim()) {
        const q = historySearch.trim().toLowerCase();
        return (
          (b.hindiTitle || "").toLowerCase().includes(q) ||
          (b.title || "").toLowerCase().includes(q) ||
          (b.hindiMessage || "").toLowerCase().includes(q) ||
          (b.message || "").toLowerCase().includes(q) ||
          (b.targetExam || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [broadcasts, historyFilter, historySearch]);

  const activeCount = broadcasts.filter((b) => b.isActive).length;

  return (
    <div className="space-y-4">
      {/* Minimalist Header */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Radio className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
            Broadcast
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-black shrink-0">
            {activeCount} Active
          </span>
        </div>

        <button
          type="button"
          onClick={loadBroadcasts}
          disabled={loadingHistory}
          aria-label="Refresh broadcasts"
          className="h-9 px-3 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* 1-Tap Quick Presets */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-400 shrink-0 pr-1">
          <Sparkles className="w-3 h-3 text-amber-500" /> Presets:
        </span>
        {PRESET_TEMPLATES.map((tpl) => (
          <button
            key={tpl.name}
            type="button"
            onClick={() => applyPreset(tpl)}
            className="px-3 py-1.5 rounded-full bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple text-[11px] font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer transition-colors shrink-0"
          >
            {tpl.name}
          </button>
        ))}
      </div>

      {/* Responsive 2-Column Desktop / 1-Column Mobile Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Composer */}
        <form
          ref={composerRef}
          onSubmit={handleBroadcast}
          className="lg:col-span-7 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Compose Message
            </h3>
            <button
              type="button"
              onClick={() => setShowEnglish((v) => !v)}
              className="text-[11px] font-bold text-disha-purple dark:text-disha-purple-light flex items-center gap-1 cursor-pointer"
            >
              {showEnglish ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{showEnglish ? "Hide English" : "+ English Translation"}</span>
            </button>
          </div>

          <input
            type="text"
            value={hindiTitle}
            onChange={(e) => setHindiTitle(e.target.value)}
            placeholder="Notification title (Hindi / Primary)..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
          />

          <textarea
            rows={3}
            value={hindiMessage}
            onChange={(e) => setHindiMessage(e.target.value)}
            placeholder="Write your announcement or alert message..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple resize-none"
          />

          {showEnglish && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-ink-600">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="English title (optional)..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
              />
              <textarea
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="English message (optional)..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple resize-none"
              />
            </div>
          )}

          {/* Compact Targeting Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              aria-label="Category"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
            >
              <option value="exam">Exam Alert</option>
              <option value="test">Live Test</option>
              <option value="update">App Update</option>
              <option value="streak">Study Streak</option>
              <option value="general">General</option>
            </select>

            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              aria-label="Priority"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
            >
              <option value="normal">Normal Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent Alert</option>
              <option value="low">Low Priority</option>
            </select>

            <select
              value={targetExam}
              onChange={(e) => setTargetExam(e.target.value)}
              aria-label="Target Exam"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
            >
              <option value="all">All Students</option>
              <option value="RPSC RAS">RPSC RAS</option>
              <option value="CET">CET</option>
              <option value="REET">REET</option>
              <option value="Patwar">Patwar</option>
              <option value="Police SI">Police SI</option>
            </select>
          </div>

          {/* Tap Action */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={actionType}
              onChange={(e) => setActionType(e.target.value as any)}
              aria-label="Tap Action"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
            >
              <option value="none">Tap Action: Open App</option>
              <option value="open_tab">Tap Action: Live Tests</option>
              <option value="open_practice">Tap Action: Practice</option>
              <option value="open_link">Tap Action: External Link</option>
            </select>

            {actionType === "open_link" && (
              <input
                type="url"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="https://..."
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-medium"
              />
            )}
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="w-full py-2.5 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-ui active:scale-[0.99]"
          >
            {isSending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{isSending ? "Sending..." : "Send Broadcast"}</span>
          </button>
        </form>

        {/* RIGHT: Recent Broadcasts */}
        <div className="lg:col-span-5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recent Broadcasts ({filteredBroadcasts.length})
            </h3>
            <select
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value)}
              aria-label="Filter broadcasts"
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-[11px] font-bold"
            >
              <option value="all">All</option>
              <option value="exam">Exam</option>
              <option value="test">Test</option>
              <option value="update">Update</option>
              <option value="streak">Streak</option>
            </select>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search sent broadcasts..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs"
            />
          </div>

          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
            {loadingHistory ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" />
                Loading...
              </div>
            ) : filteredBroadcasts.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No broadcasts found.
              </div>
            ) : (
              filteredBroadcasts.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl border border-slate-100 dark:border-ink-600 bg-slate-50/70 dark:bg-ink-900/70 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">
                      {item.hindiTitle || item.title}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReuse(item)}
                        aria-label="Reuse broadcast"
                        title="Reuse"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-disha-purple hover:bg-disha-purple/10 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => handleDelete(item.id)}
                        aria-label="Delete broadcast"
                        title="Delete"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-40"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                    {item.hindiMessage || item.message}
                  </p>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                    <span className="uppercase font-bold text-disha-purple dark:text-disha-purple-light">
                      {item.category} • {item.targetExam}
                    </span>
                    <span>
                      {item.createdAt
                        ? new Date(item.createdAt).toLocaleDateString()
                        : ""}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
