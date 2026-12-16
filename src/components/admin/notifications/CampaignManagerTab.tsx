import React, { useState, useEffect } from 'react';
import {
  Send,
  Plus,
  Copy,
  Pause,
  Play,
  XCircle,
  FlaskConical,
  Smartphone,
  Users,
  Edit3,
  Search,
  MoreHorizontal,
  FileText,
  ChevronDown,
  X,
} from 'lucide-react';
import {
  NotificationCampaign,
  NotificationChannel,
  NotificationPriority,
  DeepLinkScreen,
  StudentSegmentType,
  NotificationAdminRole,
  ChannelCapabilityStatus,
  NotificationTemplate,
} from '../../../types/smartNotifications';
import {
  fetchCampaigns,
  saveCampaign,
  duplicateCampaign,
  updateCampaignStatus,
  dispatchCampaign,
  estimateSegmentAudience,
  renderTemplateText,
  fetchChannelCapabilities,
  fetchTemplates,
} from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface CampaignManagerTabProps {
  adminEmail?: string;
  adminRole?: NotificationAdminRole;
  readOnly?: boolean;
  canDispatch?: boolean;
  initialDraft?: Partial<NotificationCampaign> | null;
  onClearDraft?: () => void;
  /** Increment to open a fresh campaign builder (hub "New Campaign" CTA). */
  composeSignal?: number;
}

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_app: 'App के अंदर',
  web_push: 'Browser Push',
  android_push: 'Android Push',
  email: 'Email',
};

const BUILDER_CATEGORIES = ['study', 'revision', 'test', 'exam', 'membership', 'offer'];

const inputCls =
  'w-full min-h-[48px] px-3 py-2.5 rounded-xl text-base sm:text-sm bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700';
const selectCls =
  'w-full min-h-[48px] px-3 py-2.5 rounded-xl text-base sm:text-sm font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700';
const labelCls = 'text-xs font-bold text-slate-500 dark:text-slate-400 block mb-1.5';

const SAMPLE_VARS = {
  student_name: 'रोहित शर्मा',
  exam_name: 'RPSC RAS / CET',
  test_name: 'मॉक टेस्ट #12',
  score: '88%',
  revision_count: '12',
  expiry_date: '31 Dec 2026',
};

type ConfirmSend =
  | { kind: 'builder' }
  | { kind: 'existing'; campaign: NotificationCampaign }
  | null;

export const CampaignManagerTab: React.FC<CampaignManagerTabProps> = ({
  adminEmail = 'admin',
  adminRole = 'super_admin',
  readOnly = false,
  canDispatch = true,
  initialDraft,
  onClearDraft,
  composeSignal = 0,
}) => {
  const [campaigns, setCampaigns] = useState<NotificationCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBuilder, setShowBuilder] = useState(false);

  // Builder state (English title/message are kept internally for backend
  // compatibility; the UI only edits Hindi, English falls back to Hindi.)
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [hindiTitle, setHindiTitle] = useState('');
  const [title, setTitle] = useState('');
  const [hindiMessage, setHindiMessage] = useState('');
  const [message, setMessage] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [category, setCategory] = useState('study');
  const [priority, setPriority] = useState<NotificationPriority>('normal');
  const [channels, setChannels] = useState<NotificationChannel[]>(['in_app', 'web_push']);
  const [channelCaps, setChannelCaps] = useState<Record<NotificationChannel, ChannelCapabilityStatus> | null>(null);
  const [deepLinkScreen, setDeepLinkScreen] = useState<DeepLinkScreen>('pyq_vault');
  const [actionButtonLabel, setActionButtonLabel] = useState('अभ्यास शुरू करें');
  const [segmentType, setSegmentType] = useState<StudentSegmentType>('all');
  const [targetExam, setTargetExam] = useState('all');
  const [estimatedAudience, setEstimatedAudience] = useState<number>(0);
  const [scheduledAt, setScheduledAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);

  // Mobile builder UX state
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateCategory, setTemplateCategory] = useState('all');
  const [appliedTemplateName, setAppliedTemplateName] = useState<string | null>(null);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [actionSheetCampaign, setActionSheetCampaign] = useState<NotificationCampaign | null>(null);
  const [cancelArmedId, setCancelArmedId] = useState<string | null>(null);
  const [confirmSend, setConfirmSend] = useState<ConfirmSend>(null);

  useEffect(() => {
    let cancelled = false;
    fetchChannelCapabilities()
      .then((caps) => {
        if (cancelled) return;
        setChannelCaps(caps);
        setChannels((prev) => {
          const filtered = prev.filter((ch) => caps[ch]?.configured);
          return filtered.length > 0 ? filtered : ['in_app'];
        });
      })
      .catch(() => {});
    fetchTemplates()
      .then((tpls) => {
        if (!cancelled) setTemplates(tpls.filter((t) => t.isActive !== false));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleChannels = (['in_app', 'web_push', 'android_push', 'email'] as NotificationChannel[]).filter(
    (ch) => ch === 'in_app' || channelCaps?.[ch]?.configured
  );

  const loadList = async () => {
    setLoading(true);
    const list = await fetchCampaigns();
    setCampaigns(list);
    setLoading(false);
  };

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (initialDraft) {
      setEditingId(initialDraft.id);
      setName(initialDraft.name || '');
      setHindiTitle(initialDraft.hindiTitle || '');
      setTitle(initialDraft.title || '');
      setHindiMessage(initialDraft.hindiMessage || '');
      setMessage(initialDraft.message || '');
      setCategory(initialDraft.category || 'study');
      setDeepLinkScreen(initialDraft.deepLinkScreen || 'home');
      setActionButtonLabel(initialDraft.actionButtonLabel || 'अभी देखें');
      if (initialDraft.targetSegment?.segmentType) {
        setSegmentType(initialDraft.targetSegment.segmentType);
      }
      if (initialDraft.targetSegment?.targetExam) {
        setTargetExam(initialDraft.targetSegment.targetExam);
      }
      setAppliedTemplateName(null);
      setShowBuilder(true);
      onClearDraft?.();
    }
  }, [initialDraft]);

  useEffect(() => {
    if (!showBuilder) return;
    estimateSegmentAudience({ segmentType, targetExam }).then((res) => {
      setEstimatedAudience(res.estimatedCount);
    });
  }, [segmentType, targetExam, showBuilder]);

  useEffect(() => {
    if (composeSignal > 0) {
      resetBuilder();
      setShowBuilder(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composeSignal]);

  const [listSearch, setListSearch] = useState('');
  const [listStatus, setListStatus] = useState<string>('all');
  const visibleCampaigns = campaigns.filter((c) => {
    if (listStatus !== 'all' && c.status !== listStatus) return false;
    const q = listSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.hindiTitle || '').toLowerCase().includes(q) ||
      (c.title || '').toLowerCase().includes(q)
    );
  });

  const handleEditCampaign = (c: NotificationCampaign) => {
    setEditingId(c.id);
    setName(c.name || '');
    setHindiTitle(c.hindiTitle || '');
    setTitle(c.title || '');
    setHindiMessage(c.hindiMessage || '');
    setMessage(c.message || '');
    setImageUrl(c.imageUrl || '');
    setCategory(c.category || 'study');
    setPriority(c.priority || 'normal');
    setChannels(
      c.channels?.length
        ? channelCaps
          ? c.channels.filter((ch) => ch === 'in_app' || channelCaps[ch]?.configured)
          : c.channels
        : ['in_app', 'web_push']
    );
    setDeepLinkScreen(c.deepLinkScreen || 'home');
    setActionButtonLabel(c.actionButtonLabel || 'अभी देखें');
    setSegmentType(c.targetSegment?.segmentType || 'all');
    setTargetExam(c.targetSegment?.targetExam || 'all');
    setScheduledAt(c.scheduledAt ? c.scheduledAt.slice(0, 16) : '');
    setShowSchedule(Boolean(c.scheduledAt));
    setExpiresAt(c.expiresAt ? c.expiresAt.slice(0, 16) : '');
    setAppliedTemplateName(null);
    setShowAdvanced(false);
    setShowBuilder(true);
    triggerHaptic('light');
  };

  const resetBuilder = () => {
    setEditingId(undefined);
    setName('');
    setHindiTitle('');
    setTitle('');
    setHindiMessage('');
    setMessage('');
    setImageUrl('');
    setCategory('study');
    setPriority('normal');
    setChannels(['in_app', 'web_push']);
    setDeepLinkScreen('pyq_vault');
    setActionButtonLabel('अभी देखें');
    setSegmentType('all');
    setTargetExam('all');
    setScheduledAt('');
    setExpiresAt('');
    setAppliedTemplateName(null);
    setShowSchedule(false);
    setShowAdvanced(false);
  };

  const toggleChannel = (ch: NotificationChannel) => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
  };

  const applyTemplate = (tpl: NotificationTemplate) => {
    setHindiTitle(tpl.titleHi);
    setHindiMessage(tpl.messageHi);
    setTitle(tpl.titleEn || '');
    setMessage(tpl.messageEn || '');
    if (BUILDER_CATEGORIES.includes(tpl.category)) setCategory(tpl.category);
    if (tpl.defaultDeepLink) setDeepLinkScreen(tpl.defaultDeepLink);
    if (tpl.defaultActionLabel) setActionButtonLabel(tpl.defaultActionLabel);
    if (!name.trim()) setName(tpl.name);
    setAppliedTemplateName(tpl.name);
    setShowTemplates(false);
    triggerHaptic('light');
    triggerAdminToast(`Template लागू: ${tpl.name}`, 'info');
  };

  const handleSave = async (dispatchMode: 'draft' | 'schedule' | 'send_now' | 'test') => {
    if (readOnly) return;
    if (!name.trim() || !hindiTitle.trim() || !hindiMessage.trim()) {
      triggerAdminToast('अभियान का नाम, हिंदी शीर्षक और संदेश भरना आवश्यक है', 'warning');
      return;
    }

    setSaving(true);
    triggerHaptic('medium');

    const status =
      dispatchMode === 'schedule' && scheduledAt
        ? 'SCHEDULED'
        : dispatchMode === 'send_now'
        ? 'RUNNING'
        : 'DRAFT';

    const safeChannels = channelCaps
      ? channels.filter((ch) => ch === 'in_app' || channelCaps[ch]?.configured)
      : channels;
    const saveRes = await saveCampaign(
      {
        id: editingId,
        name,
        title: title || hindiTitle,
        hindiTitle,
        message: message || hindiMessage,
        hindiMessage,
        imageUrl: imageUrl || undefined,
        category,
        priority,
        status,
        channels: safeChannels.length > 0 ? safeChannels : ['in_app'],
        deepLinkScreen,
        actionButtonLabel,
        targetSegment: { segmentType, targetExam },
        estimatedAudience,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
      },
      adminEmail,
      adminRole
    );

    if (!saveRes.success || !saveRes.campaign) {
      setSaving(false);
      triggerAdminToast(saveRes.error || 'अभियान सेव करने में त्रुटि', 'error');
      return;
    }

    if (dispatchMode === 'send_now' || dispatchMode === 'test') {
      const disp = await dispatchCampaign(saveRes.campaign.id, adminEmail, adminRole, {
        isTest: dispatchMode === 'test',
      });
      setSaving(false);
      if (disp.success) {
        triggerAdminToast(
          dispatchMode === 'test'
            ? 'टेस्ट नोटिफिकेशन सफलतापूर्वक भेजा गया!'
            : `अभियान लॉन्च! ${disp.deliveredCount || 0} डिलीवर, ${disp.suppressedCount || 0} नियम-नियंत्रित।`,
          'success'
        );
      } else {
        triggerAdminToast(disp.error || 'डिस्पैच विफल', 'warning');
      }
    } else {
      setSaving(false);
      triggerAdminToast(
        dispatchMode === 'schedule'
          ? 'अभियान भविष्य के लिए सफलतापूर्वक शेड्यूल हो गया!'
          : 'अभियान ड्राफ्ट के रूप में सेव किया गया।',
        'success'
      );
    }

    if (dispatchMode !== 'test') {
      resetBuilder();
      setShowBuilder(false);
    }
    loadList();
  };

  const handleConfirmSend = async () => {
    if (!confirmSend) return;
    const target = confirmSend;
    setConfirmSend(null);
    if (target.kind === 'builder') {
      await handleSave('send_now');
    } else {
      triggerHaptic('medium');
      const disp = await dispatchCampaign(target.campaign.id, adminEmail, adminRole);
      if (disp.success) {
        triggerAdminToast(
          `अभियान लॉन्च! ${disp.deliveredCount || 0} डिलीवर, ${disp.suppressedCount || 0} नियम-नियंत्रित।`,
          'success'
        );
      } else {
        triggerAdminToast(disp.error || 'डिस्पैच विफल', 'warning');
      }
      loadList();
    }
  };

  const handleDuplicate = async (id: string) => {
    setActionSheetCampaign(null);
    const res = await duplicateCampaign(id, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast('अभियान की कॉपी (Duplicate) तैयार हो गई', 'info');
      loadList();
    }
  };

  const handleTogglePause = async (c: NotificationCampaign) => {
    setActionSheetCampaign(null);
    const nextStatus = c.status === 'PAUSED' ? 'SCHEDULED' : 'PAUSED';
    const res = await updateCampaignStatus(c.id, nextStatus, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast(`अभियान स्थिति: ${nextStatus}`, 'info');
      loadList();
    }
  };

  const handleCancelCampaign = async (c: NotificationCampaign) => {
    setActionSheetCampaign(null);
    setCancelArmedId(null);
    await updateCampaignStatus(c.id, 'CANCELLED', adminEmail, adminRole).then(() => loadList());
  };

  const previewVars = {
    ...SAMPLE_VARS,
    exam_name: targetExam === 'all' ? SAMPLE_VARS.exam_name : targetExam,
    test_name: name || SAMPLE_VARS.test_name,
  };
  const previewTitle = renderTemplateText(hindiTitle || 'नोटिफिकेशन शीर्षक पूर्वावलोकन', previewVars);
  const previewBody = renderTemplateText(
    hindiMessage || 'छात्रों को दिखने वाला संदेश यहां दिखाई देगा…',
    previewVars
  );

  const templateCategories = ['all', ...Array.from(new Set(templates.map((t) => t.category)))];
  const visibleTemplates = templates.filter(
    (t) => templateCategory === 'all' || t.category === templateCategory
  );

  const sheetBtnCls =
    'w-full min-h-[52px] px-4 rounded-2xl text-sm font-bold flex items-center gap-2.5 cursor-pointer active:scale-[0.99] transition-ui text-left';

  return (
    <div className="space-y-3">
      {/* HEADER BAR */}
      <div className="flex items-center justify-between gap-3 p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Send className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
              Campaign Manager
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              ड्राफ्ट बनाएँ, शेड्यूल करें, भेजें
            </p>
          </div>
        </div>

        {!readOnly && (
          <button
            onClick={() => {
              if (!showBuilder) resetBuilder();
              setShowBuilder(!showBuilder);
            }}
            className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold bg-disha-purple text-white flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition-ui"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {showBuilder ? 'बिल्डर बंद करें' : 'नया अभियान बनाएं'}
          </button>
        )}
      </div>

      {/* CAMPAIGN BUILDER */}
      {showBuilder && !readOnly && (
        <div className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-5">
          {/* Template picker entry */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setShowTemplates(true);
              }}
              className="w-full min-h-[48px] px-4 rounded-2xl border-2 border-dashed border-disha-purple/40 text-disha-purple dark:text-disha-purple-light text-sm font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-ui"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              तैयार Template चुनें
            </button>
            {appliedTemplateName && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-disha-purple/10 px-3 py-2">
                <span className="text-[11px] font-bold text-disha-purple dark:text-disha-purple-light truncate">
                  Template: {appliedTemplateName}
                </span>
                <button
                  type="button"
                  aria-label="Applied template हटाएँ"
                  onClick={() => setAppliedTemplateName(null)}
                  className="min-w-[44px] min-h-[44px] -my-2 flex items-center justify-center text-disha-purple cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* 1. MESSAGE */}
          <section className="space-y-3" aria-label="संदेश">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              1. संदेश (Message)
            </h4>
            <div>
              <label className={labelCls} htmlFor="camp-name">Campaign Name</label>
              <input
                id="camp-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="उदा. CET 2026 Mega Test Alert"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="camp-title">
                हिंदी शीर्षक {'{{student_name}}'}, {'{{exam_name}}'} चलता है
              </label>
              <input
                id="camp-title"
                type="text"
                value={hindiTitle}
                onChange={(e) => setHindiTitle(e.target.value)}
                placeholder="उदा. 📚 {{student_name}}, आज का लाइव टेस्ट शुरू हो गया है!"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="camp-message">हिंदी संदेश</label>
              <textarea
                id="camp-message"
                rows={3}
                value={hindiMessage}
                onChange={(e) => setHindiMessage(e.target.value)}
                placeholder="विस्तृत संदेश दर्ज करें…"
                className={inputCls}
              />
            </div>

            {/* Compact live preview */}
            <div className="p-3.5 rounded-2xl bg-slate-900 text-white space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1.5 font-bold">
                  <Smartphone className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                  छात्रों को ऐसा दिखेगा
                </span>
                <span>{deepLinkScreen}</span>
              </div>
              <div className="text-[10px] font-bold text-amber-300">DISHA PYQ • अभी</div>
              <h5 className="text-xs font-black leading-snug">{previewTitle}</h5>
              <p className="text-[11px] text-slate-300 leading-relaxed line-clamp-3">{previewBody}</p>
              <span className="inline-block px-3 py-1.5 rounded-lg bg-disha-purple text-[10px] font-black">
                {actionButtonLabel || 'अभी देखें'}
              </span>
            </div>
          </section>

          {/* 2. AUDIENCE */}
          <section className="space-y-3" aria-label="श्रोता">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              2. श्रोता (Audience)
            </h4>
            <div>
              <label className={labelCls} htmlFor="camp-segment">किसे भेजें (Segment)</label>
              <select
                id="camp-segment"
                value={segmentType}
                onChange={(e) => setSegmentType(e.target.value as StudentSegmentType)}
                className={selectCls}
              >
                <option value="all">सभी छात्र (All Students)</option>
                <option value="new_users">नए पंजीकृत (New &lt;7d)</option>
                <option value="active_users">सक्रिय छात्र (Active 3d)</option>
                <option value="inactive_users">निष्क्रिय छात्र (Inactive)</option>
                <option value="free_users">फ्री यूजर्स (Free Tier)</option>
                <option value="premium_users">VIP सदस्य (Premium)</option>
                <option value="expiring_premium">समाप्त होने वाले VIP (&lt;5d)</option>
                <option value="expired_premium">एक्सपायर्ड VIP (Expired)</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="camp-exam">लक्ष्य परीक्षा</label>
              <select
                id="camp-exam"
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                className={selectCls}
              >
                <option value="all">सभी परीक्षाएँ (All Rajasthan Exams)</option>
                <option value="RAS">RPSC RAS</option>
                <option value="CET">Rajasthan CET</option>
                <option value="REET">REET / Teacher</option>
                <option value="Patwar">Patwar / VDO</option>
                <option value="Police">Rajasthan Police</option>
              </select>
            </div>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <Users className="w-4 h-4" aria-hidden="true" />
              Live Segment Count: {estimatedAudience} Real Students
            </div>
          </section>

          {/* 3. DELIVERY */}
          <section className="space-y-3" aria-label="वितरण">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
              3. वितरण (Delivery)
            </h4>
            <div>
              <label className={labelCls} htmlFor="camp-link">नोटिफिकेशन कहाँ खोले (Destination)</label>
              <select
                id="camp-link"
                value={deepLinkScreen}
                onChange={(e) => setDeepLinkScreen(e.target.value as DeepLinkScreen)}
                className={selectCls}
              >
                <option value="home">Home Dashboard</option>
                <option value="revision">Today's Revision</option>
                <option value="live_tests">Live Mock Tests</option>
                <option value="pyq_vault">PYQ Bank</option>
                <option value="topics">Topic Practice</option>
                <option value="membership">Membership Upgrade</option>
                <option value="analytics">Student Analytics</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="camp-btn">बटन का पाठ</label>
              <input
                id="camp-btn"
                type="text"
                value={actionButtonLabel}
                onChange={(e) => setActionButtonLabel(e.target.value)}
                placeholder="बटन टेक्स्ट"
                className={inputCls}
              />
            </div>
            <div>
              <span className={labelCls}>कैसे भेजें (Channels)</span>
              <div className="grid grid-cols-2 gap-2">
                {visibleChannels.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    aria-pressed={channels.includes(ch)}
                    onClick={() => toggleChannel(ch)}
                    className={`min-h-[48px] px-3 rounded-xl text-xs font-black cursor-pointer active:scale-[0.98] transition-ui ${
                      channels.includes(ch)
                        ? 'bg-disha-purple text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {CHANNEL_LABELS[ch]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <button
                type="button"
                aria-expanded={showSchedule}
                onClick={() => setShowSchedule((s) => !s)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-between cursor-pointer"
              >
                <span>बाद में भेजें (Schedule) {scheduledAt ? `· ${scheduledAt.replace('T', ' ')}` : '· अभी'}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${showSchedule ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {showSchedule && (
                <input
                  type="datetime-local"
                  aria-label="Schedule date and time"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className={`${inputCls} mt-2`}
                />
              )}
            </div>

            {/* Advanced */}
            <div>
              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced((s) => !s)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-between cursor-pointer"
              >
                <span>Advanced — श्रेणी व प्राथमिकता</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {showAdvanced && (
                <div className="grid grid-cols-1 gap-3 mt-3">
                  <div>
                    <label className={labelCls} htmlFor="camp-category">Category</label>
                    <select
                      id="camp-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className={selectCls}
                    >
                      <option value="study">Study Reminder</option>
                      <option value="revision">Revision</option>
                      <option value="test">Mock Test</option>
                      <option value="exam">Exam News</option>
                      <option value="membership">Membership</option>
                      <option value="offer">Offer</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="camp-priority">Priority</label>
                    <select
                      id="camp-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as NotificationPriority)}
                      className={selectCls}
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent (Bypass)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Sticky action bar — above the admin mobile bottom nav */}
          <div className="sticky bottom-[84px] lg:bottom-2 z-20 -mx-1 px-1 py-2 rounded-2xl bg-white/95 dark:bg-ink-800/95 backdrop-blur border border-slate-200 dark:border-slate-700 flex gap-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('test')}
              className="flex-1 min-h-[48px] px-2 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 cursor-pointer flex items-center justify-center gap-1 active:scale-[0.98]"
            >
              <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Send Test
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(scheduledAt ? 'schedule' : 'draft')}
              className="flex-1 min-h-[48px] px-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer active:scale-[0.98]"
            >
              {scheduledAt ? 'Schedule' : 'Save Draft'}
            </button>
            {canDispatch && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmSend({ kind: 'builder' })}
                className="flex-[1.3] min-h-[48px] px-2 rounded-xl text-xs font-black bg-disha-purple text-white cursor-pointer flex items-center justify-center gap-1 active:scale-[0.98]"
              >
                <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> Send Now
              </button>
            )}
          </div>
        </div>
      )}

      {/* EXISTING CAMPAIGNS LIST */}
      <div className="space-y-3">
        {!loading && campaigns.length > 0 && (
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search campaigns by name or title…"
                aria-label="Search campaigns"
                className="w-full min-h-[48px] pl-10 pr-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-base sm:text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
              />
            </div>
            <select
              value={listStatus}
              onChange={(e) => setListStatus(e.target.value)}
              aria-label="Filter by status"
              className={selectCls}
            >
              <option value="all">All — सभी स्थितियाँ</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="RUNNING">Running</option>
              <option value="PAUSED">Paused</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        )}
        {loading ? (
          <div className="p-6 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-center text-xs text-slate-500">
            अभियान लोड हो रहे हैं…
          </div>
        ) : campaigns.length === 0 ? (
          <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 text-center text-xs text-slate-500">
            कोई अभियान मौजूद नहीं है। ऊपर "नया अभियान बनाएं" बटन दबाएँ।
          </div>
        ) : visibleCampaigns.length === 0 ? (
          <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 text-center text-xs text-slate-500">
            No campaigns match your search/filter.
          </div>
        ) : (
          visibleCampaigns.map((c) => (
            <div
              key={c.id}
              className="p-3.5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">{c.name}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate">{c.hindiTitle}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  <span className="px-2 py-1 text-[9px] font-black rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light uppercase">
                    {c.status}
                  </span>
                  {c.abTestEnabled && (
                    <span className="px-2 py-1 text-[9px] font-black rounded-full bg-purple-500/10 text-purple-600">
                      A/B Test
                    </span>
                  )}
                </div>
              </div>
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Sent {c.sentCount} • Delivered {c.sentCount > 0 ? Math.round((c.deliveredCount / c.sentCount) * 100) : 0}% • Read {c.readCount || 0} • Clicks {c.clickCount || 0}
              </div>
              <div className="text-[10px] font-bold text-slate-400 truncate">
                {c.targetSegment.segmentType} · {(c.channels || []).map((ch) => CHANNEL_LABELS[ch] || ch).join(', ')}
              </div>

              {!readOnly && (
                <div className="flex items-center gap-2 pt-1">
                  {(c.status === 'DRAFT' || c.status === 'SCHEDULED' || c.status === 'PAUSED') && (
                    <button
                      type="button"
                      onClick={() => handleEditCampaign(c)}
                      aria-label={`Edit ${c.name}`}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer flex items-center gap-1.5 active:scale-[0.98]"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                    </button>
                  )}
                  {c.status !== 'COMPLETED' && c.status !== 'CANCELLED' && canDispatch && (
                    <button
                      type="button"
                      onClick={() => setConfirmSend({ kind: 'existing', campaign: c })}
                      className="min-h-[44px] px-4 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer flex items-center gap-1 active:scale-[0.98]"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" /> Send
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActionSheetCampaign(c);
                      setCancelArmedId(null);
                    }}
                    aria-label={`More actions for ${c.name}`}
                    className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer flex items-center gap-1.5 active:scale-[0.98]"
                  >
                    <MoreHorizontal className="w-4 h-4" aria-hidden="true" /> More
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* TEMPLATE PICKER SHEET */}
      {showTemplates && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-label="Template चुनें">
          <button
            type="button"
            aria-label="Template picker बंद करें"
            onClick={() => setShowTemplates(false)}
            className="absolute inset-0 bg-black/50 cursor-pointer"
          />
          <div className="relative w-full max-w-lg max-h-[85vh] flex flex-col bg-white dark:bg-ink-800 rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">तैयार Template चुनें</h4>
              <button
                type="button"
                aria-label="बंद करें"
                onClick={() => setShowTemplates(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto px-4 py-3">
              {templateCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={templateCategory === cat}
                  onClick={() => setTemplateCategory(cat)}
                  className={`min-h-[44px] px-3.5 rounded-xl text-[11px] font-black uppercase cursor-pointer shrink-0 ${
                    templateCategory === cat
                      ? 'bg-disha-purple text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 capitalize'
                  }`}
                >
                  {cat === 'all' ? 'सभी' : cat}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto px-4 pb-4 space-y-2.5">
              {visibleTemplates.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  इस श्रेणी में कोई template नहीं मिला।
                </p>
              ) : (
                visibleTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {tpl.name}
                      </span>
                      <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-disha-purple/10 text-disha-purple uppercase shrink-0">
                        {tpl.category}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {renderTemplateText(tpl.titleHi, SAMPLE_VARS)}
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2">
                      {renderTemplateText(tpl.messageHi, SAMPLE_VARS)}
                    </p>
                    <button
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      aria-label={`Use template ${tpl.name}`}
                      className="w-full min-h-[44px] mt-1 rounded-xl bg-disha-purple text-white text-xs font-black cursor-pointer active:scale-[0.99]"
                    >
                      Use करें — {tpl.defaultActionLabel}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CAMPAIGN ACTION SHEET */}
      {actionSheetCampaign && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center" role="dialog" aria-label="Campaign actions">
          <button
            type="button"
            aria-label="Actions बंद करें"
            onClick={() => setActionSheetCampaign(null)}
            className="absolute inset-0 bg-black/50 cursor-pointer"
          />
          <div className="relative w-full max-w-lg bg-white dark:bg-ink-800 rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-2">
            <div className="flex items-center justify-between gap-2 pb-1">
              <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                {actionSheetCampaign.name}
              </h4>
              <button
                type="button"
                aria-label="बंद करें"
                onClick={() => setActionSheetCampaign(null)}
                className="min-w-[44px] min-h-[44px] -my-2 flex items-center justify-center rounded-xl cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            {actionSheetCampaign.status !== 'CANCELLED' && (
              <button
                type="button"
                aria-label={`Send test alert for ${actionSheetCampaign.name}`}
                onClick={() => {
                  const target = actionSheetCampaign;
                  setActionSheetCampaign(null);
                  dispatchCampaign(target.id, adminEmail, adminRole, { isTest: true }).then(() => loadList());
                }}
                className={`${sheetBtnCls} bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30`}
              >
                <FlaskConical className="w-4 h-4" aria-hidden="true" /> टेस्ट भेजें (Send Test)
              </button>
            )}
            {(actionSheetCampaign.status === 'SCHEDULED' || actionSheetCampaign.status === 'PAUSED') && (
              <button
                type="button"
                onClick={() => handleTogglePause(actionSheetCampaign)}
                className={`${sheetBtnCls} bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300`}
              >
                {actionSheetCampaign.status === 'PAUSED' ? (
                  <><Play className="w-4 h-4" aria-hidden="true" /> फिर शुरू करें (Resume)</>
                ) : (
                  <><Pause className="w-4 h-4" aria-hidden="true" /> रोकें (Pause)</>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDuplicate(actionSheetCampaign.id)}
              className={`${sheetBtnCls} bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300`}
            >
              <Copy className="w-4 h-4" aria-hidden="true" /> कॉपी बनाएँ (Duplicate)
            </button>
            {actionSheetCampaign.status !== 'CANCELLED' && (
              <button
                type="button"
                aria-label={`Cancel ${actionSheetCampaign.name}`}
                onClick={() => {
                  if (cancelArmedId === actionSheetCampaign.id) {
                    handleCancelCampaign(actionSheetCampaign);
                  } else {
                    setCancelArmedId(actionSheetCampaign.id);
                  }
                }}
                className={`${sheetBtnCls} ${
                  cancelArmedId === actionSheetCampaign.id
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-500/10 text-rose-600 border border-rose-500/30'
                }`}
              >
                <XCircle className="w-4 h-4" aria-hidden="true" />
                {cancelArmedId === actionSheetCampaign.id ? 'पक्का करें — अभियान रद्द करें' : 'अभियान रद्द करें (Cancel)'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* SEND CONFIRMATION SHEET */}
      {confirmSend && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-label="भेजने की पुष्टि करें">
          <button
            type="button"
            aria-label="पुष्टि बंद करें"
            onClick={() => setConfirmSend(null)}
            className="absolute inset-0 bg-black/50 cursor-pointer"
          />
          <div className="relative w-full max-w-lg bg-white dark:bg-ink-800 rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-3">
            <h4 className="text-sm font-black text-slate-900 dark:text-white">
              क्या आप वाकई यह नोटिफिकेशन भेजना चाहते हैं?
            </h4>
            <div className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300">
              <div>
                <span className="font-bold text-slate-400">अभियान: </span>
                {confirmSend.kind === 'builder' ? name || '—' : confirmSend.campaign.name}
              </div>
              <div>
                <span className="font-bold text-slate-400">शीर्षक: </span>
                {confirmSend.kind === 'builder'
                  ? renderTemplateText(hindiTitle || '—', previewVars)
                  : confirmSend.campaign.hindiTitle}
              </div>
              <div>
                <span className="font-bold text-slate-400">किसे: </span>
                {confirmSend.kind === 'builder'
                  ? `${segmentType} · ${estimatedAudience.toLocaleString('en-IN')} छात्र`
                  : `${confirmSend.campaign.targetSegment.segmentType} · ${(confirmSend.campaign.estimatedAudience || 0).toLocaleString('en-IN')} छात्र`}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSend(null)}
                className="flex-1 min-h-[52px] rounded-2xl text-sm font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer active:scale-[0.98]"
              >
                रद्द करें
              </button>
              <button
                type="button"
                onClick={handleConfirmSend}
                className="flex-[1.4] min-h-[52px] rounded-2xl text-sm font-black bg-emerald-600 text-white cursor-pointer flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <Send className="w-4 h-4" aria-hidden="true" /> हाँ, भेजें
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
