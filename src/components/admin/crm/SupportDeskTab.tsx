import React, { useState, useEffect } from 'react';
import { LifeBuoy, Plus, Send, Clock, CheckCircle2, MessageSquare, Lock, RefreshCw } from 'lucide-react';
import {
  CrmAdminRole,
  StudentSupportTicket,
  StudentSupportMessage,
} from '../../../types/studentCrm';
import {
  fetchSupportTickets,
  createSupportTicket,
  updateSupportTicketMetadata,
  fetchTicketMessages,
  replyToSupportTicket,
  computeResolutionMinutes,
  hasCrmPermission,
} from '../../../services/admin/studentCrmService';
import { triggerAdminToast } from '../../../utils/adminToast';

interface Props {
  role: CrmAdminRole;
}

export const SupportDeskTab: React.FC<Props> = ({ role }) => {
  const canManage = hasCrmPermission(role, 'manage_support_tickets');

  const [tickets, setTickets] = useState<StudentSupportTicket[]>([]);
  const [selected, setSelected] = useState<StudentSupportTicket | null>(null);
  const [messages, setMessages] = useState<StudentSupportMessage[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Create Ticket modal/form
  const [showCreate, setShowCreate] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<StudentSupportTicket['category']>('general');
  const [newPriority, setNewPriority] = useState<StudentSupportTicket['priority']>('medium');

  // Reply box
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sending, setSending] = useState(false);

  const loadTickets = async () => {
    setLoading(true);
    try {
      const list = await fetchSupportTickets({
        status: statusFilter,
        priority: priorityFilter,
        search,
      });
      setTickets(list);
      if (list.length > 0 && !selected) {
        setSelected(list[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
  }, [statusFilter, priorityFilter]);

  useEffect(() => {
    if (selected?.id) {
      fetchTicketMessages(selected.id).then(setMessages).catch(() => setMessages([]));
    } else {
      setMessages([]);
    }
  }, [selected?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newDesc.trim()) return;
    const res = await createSupportTicket({
      userEmail: newEmail.trim() || null,
      category: newCategory,
      priority: newPriority,
      subject: newSubject,
      description: newDesc,
      role,
    });
    if (res.success && res.ticket) {
      setShowCreate(false);
      setNewSubject('');
      setNewDesc('');
      setNewEmail('');
      await loadTickets();
      setSelected(res.ticket);
      triggerAdminToast(`Created ticket ${res.ticket.ticketNumber}`, 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to create ticket', 'error');
    }
  };

  const handleReply = async (nextStatus?: StudentSupportTicket['status']) => {
    if (!selected || !replyText.trim()) return;
    setSending(true);
    const res = await replyToSupportTicket({
      ticketId: selected.id,
      message: replyText,
      isInternalNote,
      nextStatus,
      role,
    });
    setSending(false);
    if (res.success) {
      setReplyText('');
      await fetchTicketMessages(selected.id).then(setMessages);
      await loadTickets();
      triggerAdminToast(isInternalNote ? 'Internal note logged.' : 'Reply delivered to student inbox!', 'success');
    } else {
      triggerAdminToast(res.error || 'Failed to send reply', 'error');
    }
  };

  const handleMetaUpdate = async (patch: Partial<Pick<StudentSupportTicket, 'status' | 'priority' | 'assignedToEmail'>>) => {
    if (!selected) return;
    const res = await updateSupportTicketMetadata(selected.id, patch, role);
    if (res.success) {
      setSelected({ ...selected, ...patch });
      await loadTickets();
      triggerAdminToast('Ticket updated.', 'success');
    } else {
      triggerAdminToast(res.error || 'Update denied', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadTickets()}
            placeholder="Search ticket # or email..."
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
          >
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_student">Waiting Student</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
          >
            <option value="all">All Priority</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <button
            type="button"
            onClick={loadTickets}
            className="p-2 rounded-xl border border-slate-200 dark:border-[#31275E] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreate((s) => !s)}
            className="px-3.5 py-2 rounded-xl bg-[#7045D8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Support Ticket
          </button>
        )}
      </div>

      {/* Create Ticket Drawer */}
      {showCreate && canManage && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-[#1B1536] border border-[#7045D8]/40 rounded-[20px] p-5 space-y-3"
        >
          <h4 className="text-xs font-black uppercase text-[#7045D8]">Create Student Support Ticket</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Student email (optional)"
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            >
              <option value="general">General</option>
              <option value="payment">Payment / VIP</option>
              <option value="content_error">Question Objection</option>
              <option value="technical">Technical Bug</option>
              <option value="account">Account Access</option>
              <option value="deletion">Data Deletion</option>
            </select>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent Priority</option>
            </select>
          </div>
          <input
            type="text"
            required
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            placeholder="Ticket subject..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
          />
          <textarea
            rows={2}
            required
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Issue details..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-1.5 text-xs font-bold text-slate-500 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#7045D8] text-white text-xs font-bold cursor-pointer">
              Create Ticket
            </button>
          </div>
        </form>
      )}

      {/* Split Ticket Queue & Conversation Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Queue */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-4 space-y-2 max-h-[580px] overflow-y-auto">
          <h4 className="text-xs font-black uppercase text-slate-500 pb-2 border-b border-slate-100 dark:border-[#31275E] flex items-center gap-1.5">
            <LifeBuoy className="w-3.5 h-3.5 text-[#7045D8]" /> Ticket Queue ({tickets.length})
          </h4>
          {tickets.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">No support tickets found.</p>
          ) : (
            tickets.map((t) => {
              const resMins = computeResolutionMinutes(t.createdAt, t.resolvedAt);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelected(t)}
                  className={`w-full text-left p-3 rounded-xl border transition-all space-y-1 cursor-pointer ${
                    selected?.id === t.id
                      ? 'bg-[#7045D8]/10 border-[#7045D8]'
                      : 'bg-slate-50 dark:bg-[#130E26] border-slate-200 dark:border-[#31275E]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-black">
                    <span className="font-mono text-[#7045D8]">{t.ticketNumber}</span>
                    <span className={`uppercase ${
                      t.priority === 'urgent' ? 'text-rose-600' : t.priority === 'high' ? 'text-amber-600' : 'text-slate-500'
                    }`}>
                      {t.priority} • {t.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{t.subject}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {t.userEmail || 'Anonymous'} {resMins !== null ? `• Resolved in ${resMins}m` : ''}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Conversation Detail */}
        <div className="lg:col-span-7 bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 flex flex-col justify-between min-h-[460px]">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs">
              <MessageSquare className="w-8 h-8 mb-2 opacity-40" />
              Select a support ticket to inspect thread and reply.
            </div>
          ) : (
            <>
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-[#31275E] pb-3">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-[#7045D8]">{selected.ticketNumber}</span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">{selected.subject}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">{selected.description}</p>
                  </div>
                  {canManage && (
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={selected.status}
                        onChange={(e) => handleMetaUpdate({ status: e.target.value as any })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-[11px] font-bold"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="waiting_student">Waiting Student</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                      <select
                        value={selected.priority}
                        onChange={(e) => handleMetaUpdate({ priority: e.target.value as any })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-[11px] font-bold"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="urgent">Urgent</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Staff assignment & SLA */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div className="flex items-center gap-2">
                    <span>Assigned Staff:</span>
                    <input
                      type="email"
                      disabled={!canManage}
                      defaultValue={selected.assignedToEmail || ''}
                      onBlur={(e) => {
                        if (e.target.value !== (selected.assignedToEmail || '')) {
                          handleMetaUpdate({ assignedToEmail: e.target.value.trim() || null });
                        }
                      }}
                      placeholder="staff@dishapyq.in"
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-[11px]"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {selected.resolvedAt
                        ? `Resolved in ${computeResolutionMinutes(selected.createdAt, selected.resolvedAt)} mins`
                        : `Opened ${new Date(selected.createdAt).toLocaleString()}`}
                    </span>
                  </div>
                </div>

                {/* Message History */}
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-4">No replies logged yet.</p>
                  ) : (
                    messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-3 rounded-xl text-xs border ${
                          m.isInternalNote
                            ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40'
                            : m.senderType === 'staff'
                              ? 'bg-[#7045D8]/10 border-[#7045D8]/25'
                              : 'bg-slate-50 dark:bg-[#130E26] border-slate-200 dark:border-[#31275E]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                          <span className="flex items-center gap-1">
                            {m.isInternalNote && <Lock className="w-3 h-3 text-amber-600" />}
                            {m.isInternalNote ? 'Internal Staff Note' : m.senderEmail || m.senderType}
                          </span>
                          <span>{new Date(m.createdAt).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-800 dark:text-slate-100">{m.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Reply Input */}
              {canManage && (
                <div className="pt-4 border-t border-slate-100 dark:border-[#31275E] space-y-2.5 mt-4">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isInternalNote}
                        onChange={(e) => setIsInternalNote(e.target.checked)}
                        className="rounded accent-amber-500"
                      />
                      <span className={isInternalNote ? 'text-amber-600' : 'text-slate-500'}>
                        Internal Staff Note (Hidden from Student)
                      </span>
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={isInternalNote ? 'Write internal staff note...' : 'Reply to student via In-App Inbox...'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => handleReply()}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-[#7045D8] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> {isInternalNote ? 'Save Note' : 'Send Reply'}
                    </button>
                    {!isInternalNote && (
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => handleReply('resolved')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Reply &amp; Resolve
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
