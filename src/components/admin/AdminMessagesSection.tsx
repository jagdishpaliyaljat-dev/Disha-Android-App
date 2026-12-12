import * as React from "react";
import {
  Search,
  Mail,
  Trash2,
  RefreshCw,
  Loader2,
  ArrowLeft,
  Inbox,
  CheckCircle2,
  Archive,
  ExternalLink,
} from "lucide-react";

import {
  fetchContactMessages,
  updateContactMessageStatus,
  deleteContactMessage,
  type ContactMessage,
} from "../../utils/contactStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import { ConfirmDialog } from "./ConfirmDialog";

export const AdminMessagesSection: React.FC<{ onBackToAdmin?: () => void }> = () => {
  const [messages, setMessages] = React.useState<ContactMessage[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [filterStatus, setFilterStatus] = React.useState<string>("all");
  const [selectedMessage, setSelectedMessage] = React.useState<ContactMessage | null>(null);
  const [isDeleting, setIsDeleting] = React.useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = React.useState<string | null>(null);

  const fetchMessages = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const msgs = await fetchContactMessages();
      setMessages(msgs);
    } catch (err) {
      console.error("Failed to fetch messages:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  React.useEffect(() => {
    fetchMessages();
  }, []);

  const handleDelete = (id: string) => {
    setPendingDeleteId(id);
  };

  const confirmDelete = async () => {
    const id = pendingDeleteId;
    if (!id) return;
    setIsDeleting(id);
    try {
      const ok = await deleteContactMessage(id);
      if (!ok) {
        triggerAdminToast(
          "Message could not be deleted. Please check your permissions and try again.",
          "error"
        );
        return;
      }
      const updated = messages.filter((m) => m.id !== id);
      setMessages(updated);
      if (selectedMessage?.id === id) setSelectedMessage(null);
      triggerAdminToast("Message deleted.", "delete");
    } catch (err) {
      console.error("Failed to delete message:", err);
      triggerAdminToast("Failed to delete message. Please try again.", "error");
    } finally {
      setIsDeleting(null);
      setPendingDeleteId(null);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: ContactMessage["status"]) => {
    try {
      const ok = await updateContactMessageStatus(id, newStatus);
      if (!ok) {
        triggerAdminToast(
          "Message status could not be updated. Please check your permissions and try again.",
          "error"
        );
        return;
      }
      const updated = messages.map((m) => (m.id === id ? { ...m, status: newStatus } : m));
      setMessages(updated);
      if (selectedMessage?.id === id) setSelectedMessage({ ...selectedMessage, status: newStatus });
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const filteredMessages = messages.filter((m) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.subject.toLowerCase().includes(q) ||
      m.message.toLowerCase().includes(q);

    const matchesStatus = filterStatus === "all" || m.status === filterStatus;

    return matchesSearch && matchesStatus;
  });

  const newCount = React.useMemo(
    () => messages.filter((m) => m.status === "new").length,
    [messages]
  );

  const formatDate = (date: any) => {
    if (!date) return "N/A";
    try {
      return new Date(date).toLocaleString();
    } catch {
      return "N/A";
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "new":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-500/15 text-blue-600 dark:text-blue-400">
            New
          </span>
        );
      case "read":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-[#130E26] text-slate-500 dark:text-slate-400">
            Read
          </span>
        );
      case "replied":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            Solved
          </span>
        );
      case "archived":
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400">
            Archived
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-[#130E26] text-slate-500">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4 pb-12">
      {/* Minimal Header */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center shrink-0">
            <Inbox className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                Inbox
              </h2>
              {newCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[10px] font-black shrink-0">
                  {newCount} New
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Student inquiries &amp; contact messages ({messages.length})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchMessages(true)}
          disabled={refreshing || loading}
          aria-label="Refresh inbox"
          className="h-9 px-3 bg-slate-100 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-slate-700 dark:text-slate-200 hover:border-[#7045D8] rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-[#7045D8]" : ""}`} />
          <span className="hidden sm:inline">{refreshing ? "Syncing..." : "Refresh"}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Message List (hidden on mobile when a thread is open) */}
        <div className={`lg:col-span-5 space-y-3 ${selectedMessage ? "hidden lg:block" : "block"}`}>
          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-3 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search name, email or subject..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7045D8]"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-[#130E26] rounded-xl">
              {[
                { id: "all", label: "All" },
                { id: "new", label: "New" },
                { id: "replied", label: "Solved" },
                { id: "archived", label: "Archived" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setFilterStatus(st.id)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                    filterStatus === st.id
                      ? "bg-[#7045D8] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] overflow-hidden">
            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2.5">
                <Loader2 className="w-5 h-5 animate-spin text-[#7045D8]" />
                <span className="text-xs font-semibold text-slate-400">Loading inbox...</span>
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-2">
                <Mail className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  No messages found
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#31275E]/60 max-h-[580px] overflow-y-auto">
                {filteredMessages.map((msg) => {
                  const isActive = selectedMessage?.id === msg.id;
                  return (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => {
                        setSelectedMessage(msg);
                        if (msg.status === "new") handleUpdateStatus(msg.id, "read");
                      }}
                      className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                        isActive
                          ? "bg-[#7045D8]/8 dark:bg-[#7045D8]/15 border-l-2 border-[#7045D8]"
                          : "hover:bg-slate-50 dark:hover:bg-[#241D48]/40"
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-black text-xs uppercase ${
                          msg.status === "new"
                            ? "bg-[#7045D8] text-white"
                            : "bg-slate-100 dark:bg-[#130E26] text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {msg.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {msg.name}
                          </p>
                          <span className="text-[10px] font-medium text-slate-400 tabular-nums shrink-0">
                            {formatDate(msg.createdAt).split(",")[0]}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {msg.subject}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                          {getStatusBadge(msg.status)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Message Detail (primary on mobile when selected) */}
        <div className={`lg:col-span-7 ${selectedMessage ? "block" : "hidden lg:block"}`}>
          {selectedMessage ? (
            <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] overflow-hidden">
              {/* Mobile Back Bar */}
              <div className="lg:hidden px-4 py-2.5 border-b border-slate-100 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedMessage(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#7045D8] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Inbox</span>
                </button>
                {getStatusBadge(selectedMessage.status)}
              </div>

              <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-[#31275E] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center font-black text-sm uppercase shrink-0">
                    {selectedMessage.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                      {selectedMessage.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {selectedMessage.email}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(selectedMessage.id)}
                  disabled={Boolean(isDeleting)}
                  className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                  title="Delete Inquiry"
                  aria-label="Delete Inquiry"
                >
                  {isDeleting === selectedMessage.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 dark:text-slate-400">
                    Received:{" "}
                    <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatDate(selectedMessage.createdAt)}
                    </strong>
                  </span>
                  <div className="hidden lg:block">{getStatusBadge(selectedMessage.status)}</div>
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Subject
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedMessage.subject}
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200/80 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-slate-700 dark:text-slate-200 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">
                  {selectedMessage.message}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedMessage.id, "replied")}
                    className="h-9 px-3.5 bg-[#7045D8] hover:bg-[#5B32BF] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Solved</span>
                  </button>

                  {selectedMessage.email && (
                    <a
                      href={`mailto:${encodeURIComponent(selectedMessage.email)}?subject=${encodeURIComponent(`Re: ${selectedMessage.subject}`)}`}
                      className="h-9 px-3.5 bg-slate-100 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-slate-700 dark:text-slate-200 hover:border-[#7045D8] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Reply Email</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(selectedMessage.id, "archived")}
                    className="h-9 px-3.5 bg-slate-100 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300 hover:border-amber-500 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Archive</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[360px] rounded-[20px] border border-dashed border-slate-200 dark:border-[#31275E] bg-white/50 dark:bg-[#1B1536]/50 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-11 h-11 rounded-2xl bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA] flex items-center justify-center mb-3">
                <Mail className="w-5 h-5" />
              </div>
              <p className="text-xs font-black text-slate-800 dark:text-white">
                Select a message
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[220px]">
                Tap any student inquiry from the list to read and resolve it.
              </p>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteId)}
        title="Delete Message"
        message="Are you sure you want to delete this message?"
        isDeleting={Boolean(isDeleting)}
        onConfirm={confirmDelete}
        onClose={() => setPendingDeleteId(null)}
      />
    </div>
  );
};
