import React, { useState, useEffect } from 'react';
import {
  Send,
  Plus,
  Copy,
  Pause,
  Play,
  XCircle,
  Eye,
  Clock,
  FlaskConical,
  Smartphone,
  Sparkles,
  CheckCircle2,
  Users,
  Edit3,
  Search,
} from 'lucide-react';
import {
  NotificationCampaign,
  NotificationChannel,
  NotificationPriority,
  DeepLinkScreen,
  StudentSegmentType,
  NotificationAdminRole,
  ChannelCapabilityStatus,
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

  // Builder state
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
  // null = capabilities not loaded yet (only in_app shown until then).
  // Channels whose provider is not configured (web_push/Android/Email
  // secrets missing) are hidden from the builder entirely.
  const [channelCaps, setChannelCaps] = useState<Record<NotificationChannel, ChannelCapabilityStatus> | null>(null);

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
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleChannels = (['in_app', 'web_push', 'android_push', 'email'] as NotificationChannel[]).filter(
    (ch) => ch === 'in_app' || channelCaps?.[ch]?.configured
  );
  const [deepLinkScreen, setDeepLinkScreen] = useState<DeepLinkScreen>('pyq_vault');
  const [actionButtonLabel, setActionButtonLabel] = useState('अभ्यास शुरू करें');
  const [segmentType, setSegmentType] = useState<StudentSegmentType>('all');
  const [targetExam, setTargetExam] = useState('all');
  const [estimatedAudience, setEstimatedAudience] = useState<number>(0);
  const [scheduledAt, setScheduledAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [abEnabled, setAbEnabled] = useState(false);
  const [variantBTitle, setVariantBTitle] = useState('');
  const [variantBMessage, setVariantBMessage] = useState('');
  const [saving, setSaving] = useState(false);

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

  // Hub "New Campaign" CTA: open a fresh builder.
  useEffect(() => {
    if (composeSignal > 0) {
      resetBuilder();
      setShowBuilder(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composeSignal]);

  // Campaign list search + status filter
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
    setExpiresAt(c.expiresAt ? c.expiresAt.slice(0, 16) : '');
    setAbEnabled(Boolean(c.abTestEnabled));
    setVariantBTitle(c.abVariants?.B?.hindiTitle || '');
    setVariantBMessage(c.abVariants?.B?.hindiMessage || '');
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
    setAbEnabled(false);
    setVariantBTitle('');
    setVariantBMessage('');
  };

  const toggleChannel = (ch: NotificationChannel) => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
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

    // Never persist channels whose provider is not configured.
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
        abTestEnabled: abEnabled,
        abVariants: abEnabled
          ? {
              A: { hindiTitle, hindiMessage, actionButtonLabel },
              B: {
                hindiTitle: variantBTitle || hindiTitle,
                hindiMessage: variantBMessage || hindiMessage,
                actionButtonLabel,
              },
            }
          : undefined,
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

  const handleDuplicate = async (id: string) => {
    const res = await duplicateCampaign(id, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast('अभियान की कॉपी (Duplicate) तैयार हो गई', 'info');
      loadList();
    }
  };

  const handleTogglePause = async (c: NotificationCampaign) => {
    const nextStatus = c.status === 'PAUSED' ? 'SCHEDULED' : 'PAUSED';
    const res = await updateCampaignStatus(c.id, nextStatus, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast(`अभियान स्थिति: ${nextStatus}`, 'info');
      loadList();
    }
  };

  // Sample Preview Text
  const previewTitle = renderTemplateText(hindiTitle || 'नोटिफिकेशन शीर्षक पूर्वावलोकन', {
    student_name: 'रोहित शर्मा',
    exam_name: targetExam === 'all' ? 'RPSC RAS / CET' : targetExam,
    test_name: name || 'मॉक टेस्ट #12',
    score: '88%',
    revision_count: '12',
    expiry_date: '31 Dec 2026',
  });
  const previewBody = renderTemplateText(hindiMessage || 'छात्रों को दिखने वाला संदेश यहां दिखाई देगा...', {
    student_name: 'रोहित शर्मा',
    exam_name: targetExam === 'all' ? 'RPSC RAS / CET' : targetExam,
    test_name: name || 'मॉक टेस्ट #12',
    score: '88%',
    revision_count: '12',
    expiry_date: '31 Dec 2026',
  });

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Send className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
              Campaign Manager
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              ड्राफ्ट बनाएं, शेड्यूल करें, A/B टेस्ट करें, प्रीव्यू देखें और टार्गेटेड छात्रों को भेजें।
            </p>
          </div>
        </div>

        {!readOnly && (
          <button
            onClick={() => {
              resetBuilder();
              setShowBuilder(!showBuilder);
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-disha-purple hover:bg-disha-purple text-white flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            {showBuilder ? 'बिल्डर बंद करें' : 'नया अभियान बनाएं'}
          </button>
        )}
      </div>

      {/* CAMPAIGN BUILDER + LIVE PREVIEW */}
      {showBuilder && !readOnly && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 p-5 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">Campaign Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="उदा. CET 2026 Mega Test Alert"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">Category &amp; Priority</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="study">Study Reminder</option>
                    <option value="revision">Revision</option>
                    <option value="test">Mock Test</option>
                    <option value="exam">Exam News</option>
                    <option value="membership">Membership</option>
                    <option value="offer">Offer</option>
                  </select>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as NotificationPriority)}
                    className="px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent (Bypass)</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  हिंदी शीर्षक (Hindi Title — Variables Supported: {'{{student_name}}'}, {'{{exam_name}}'})
                </label>
                <input
                  type="text"
                  value={hindiTitle}
                  onChange={(e) => setHindiTitle(e.target.value)}
                  placeholder="उदा. 📚 {{student_name}}, आज का लाइव टेस्ट शुरू हो गया है!"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-500 block mb-1">हिंदी संदेश (Hindi Body)</label>
                <textarea
                  rows={2}
                  value={hindiMessage}
                  onChange={(e) => setHindiMessage(e.target.value)}
                  placeholder="विस्तृत संदेश दर्ज करें..."
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">Target Segment</label>
                <select
                  value={segmentType}
                  onChange={(e) => setSegmentType(e.target.value as StudentSegmentType)}
                  className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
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
                <label className="text-[11px] font-bold text-slate-500 block mb-1">
                  Deep Link Destination &amp; Button
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={deepLinkScreen}
                    onChange={(e) => setDeepLinkScreen(e.target.value as DeepLinkScreen)}
                    className="px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="home">Home Dashboard</option>
                    <option value="revision">Today's Revision</option>
                    <option value="live_tests">Live Mock Tests</option>
                    <option value="pyq_vault">PYQ Bank</option>
                    <option value="topics">Topic Practice</option>
                    <option value="membership">Membership Upgrade</option>
                    <option value="analytics">Student Analytics</option>
                  </select>
                  <input
                    type="text"
                    value={actionButtonLabel}
                    onChange={(e) => setActionButtonLabel(e.target.value)}
                    placeholder="बटन टेक्स्ट"
                    className="px-2.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">Schedule Future (Optional)</label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-ink-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-500 block mb-1">Channels</label>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {visibleChannels.map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleChannel(ch)}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        channels.includes(ch)
                          ? 'bg-disha-purple text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* A/B TEST VARIANT B TOGGLE */}
            <div className="p-3.5 rounded-[20px] bg-slate-50 dark:bg-ink-800/50 border border-slate-200 dark:border-ink-600 space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-purple-500" />
                  A/B Split Testing सक्षम करें (Compare Titles &amp; Copy)
                </span>
                <input
                  type="checkbox"
                  checked={abEnabled}
                  onChange={(e) => setAbEnabled(e.target.checked)}
                  className="w-4 h-4 accent-disha-purple"
                />
              </label>

              {abEnabled && (
                <div className="grid grid-cols-1 gap-2 pt-2">
                  <input
                    type="text"
                    value={variantBTitle}
                    onChange={(e) => setVariantBTitle(e.target.value)}
                    placeholder="Variant B Title (e.g. Shorter Urgent CTA)"
                    className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={variantBMessage}
                    onChange={(e) => setVariantBMessage(e.target.value)}
                    placeholder="Variant B Body Message"
                    className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <Users className="w-4 h-4" />
                Live Segment Count: {estimatedAudience} Real Students
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('test')}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                >
                  Send Test Alert
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('draft')}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Save Draft
                </button>
                {scheduledAt && canDispatch && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('schedule')}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-disha-purple text-white cursor-pointer"
                  >
                    Schedule
                  </button>
                )}
                {canDispatch && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('send_now')}
                    className="px-4 py-2 rounded-xl text-xs font-black bg-disha-purple hover:bg-disha-purple text-white cursor-pointer flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send Campaign Now
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* LIVE DEVICE PREVIEW CARD */}
          <div className="p-5 rounded-3xl bg-slate-900 text-white space-y-4 shadow-lg self-start">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5 font-bold">
                <Smartphone className="w-4 h-4 text-purple-400" />
                Live Student Preview
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-white/10">Android / PWA</span>
            </div>

            <div className="p-4 rounded-[20px] bg-white/10 border border-white/15 space-y-2">
              <div className="flex items-center justify-between text-[10px] text-slate-300">
                <span className="font-bold text-amber-300">DISHA PYQ • अभी</span>
                <span>{deepLinkScreen}</span>
              </div>
              <h5 className="text-xs font-black text-white leading-snug">{previewTitle}</h5>
              <p className="text-[11px] text-slate-300 leading-relaxed">{previewBody}</p>
              <div className="pt-1">
                <span className="inline-block px-3 py-1 rounded-lg bg-disha-purple text-[10px] font-black text-white">
                  {actionButtonLabel || 'अभी देखें'}
                </span>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">
              * डायनामिक वेरिएबल्स (जैसे छात्र का नाम, लक्ष्य परीक्षा) वास्तविक छात्र डेटा से स्वचालित रूप से प्रतिस्थापित होते हैं।
            </p>
          </div>
        </div>
      )}

      {/* EXISTING CAMPAIGNS LIST */}
      <div className="space-y-3">
        {!loading && campaigns.length > 0 && (
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="Search campaigns by name or title..."
                aria-label="Search campaigns"
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {[
                { id: 'all', label: 'All' },
                { id: 'DRAFT', label: 'Draft' },
                { id: 'SCHEDULED', label: 'Scheduled' },
                { id: 'RUNNING', label: 'Running' },
                { id: 'PAUSED', label: 'Paused' },
                { id: 'COMPLETED', label: 'Completed' },
                { id: 'CANCELLED', label: 'Cancelled' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={listStatus === st.id}
                  onClick={() => setListStatus(st.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-ui cursor-pointer ${
                    listStatus === st.id
                      ? 'bg-disha-purple text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">अभियान लोड हो रहे हैं...</div>
        ) : campaigns.length === 0 ? (
          <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 text-center text-xs text-slate-500">
            कोई अभियान मौजूद नहीं है। ऊपर "नया अभियान बनाएं" बटन दबाएं।
          </div>
        ) : visibleCampaigns.length === 0 ? (
          <div className="p-8 rounded-[20px] bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 text-center text-xs text-slate-500">
            No campaigns match your search/filter.
          </div>
        ) : (
          visibleCampaigns.map((c) => (
            <div
              key={c.id}
              className="p-4 rounded-[20px] bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center flex-wrap gap-2">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">{c.name}</h4>
                  <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light uppercase">
                    {c.status}
                  </span>
                  {c.abTestEnabled && (
                    <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-purple-500/10 text-purple-600">
                      A/B Test
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate">{c.hindiTitle}</p>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300">
                    {c.targetSegment.segmentType}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300">
                    Sent {c.sentCount} • Delivered {c.sentCount > 0 ? Math.round((c.deliveredCount / c.sentCount) * 100) : 0}%
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300">
                    Read {c.readCount || 0} • Clicks {c.clickCount || 0}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300">
                    {(c.channels || []).join(', ')}
                  </span>
                </div>
              </div>

              {!readOnly && (
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  {(c.status === 'DRAFT' || c.status === 'SCHEDULED' || c.status === 'PAUSED') && (
                    <button
                      onClick={() => handleEditCampaign(c)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-disha-purple cursor-pointer"
                      title="Edit Campaign"
                      aria-label={`Edit ${c.name}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {c.status !== 'CANCELLED' && (
                    <button
                      onClick={() =>
                        dispatchCampaign(c.id, adminEmail, adminRole, { isTest: true }).then(() => loadList())
                      }
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-amber-600 cursor-pointer"
                      title="Send Test Alert"
                      aria-label={`Send test alert for ${c.name}`}
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {c.status !== 'COMPLETED' && c.status !== 'CANCELLED' && canDispatch && (
                    <button
                      onClick={() => dispatchCampaign(c.id, adminEmail, adminRole).then(() => loadList())}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" /> Send
                    </button>
                  )}
                  {(c.status === 'SCHEDULED' || c.status === 'PAUSED') && (
                    <button
                      onClick={() => handleTogglePause(c)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-amber-600 cursor-pointer"
                      title={c.status === 'PAUSED' ? 'Resume' : 'Pause'}
                    >
                      {c.status === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                  )}
                  <button
                    onClick={() => handleDuplicate(c.id)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-disha-purple cursor-pointer"
                    title="Duplicate Campaign"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {c.status !== 'CANCELLED' && (
                    <button
                      onClick={() => updateCampaignStatus(c.id, 'CANCELLED', adminEmail, adminRole).then(() => loadList())}
                      className="p-2 rounded-xl border border-rose-500/20 text-rose-500 cursor-pointer"
                      title="Cancel Campaign"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
