import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Send,
  Users,
  Zap,
  Brain,
  FileText,
  Activity,
  Sliders,
  Bell,
  Plus,
  CheckCircle2,
  MousePointer,
  Clock,
} from 'lucide-react';
import {
  NotificationCampaign,
  NotificationAdminRole,
  NotificationAnalyticsSummary,
} from '../../../types/smartNotifications';
import {
  getNotificationAdminPermissions,
  fetchNotificationDashboardAnalytics,
} from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

import { NotificationDashboardTab } from './NotificationDashboardTab';
import { CampaignManagerTab } from './CampaignManagerTab';
import { StudentSegmentationTab } from './StudentSegmentationTab';
import { AutomationRulesTab } from './AutomationRulesTab';
import { NotificationAITab } from './NotificationAITab';
import { TemplateLibraryTab } from './TemplateLibraryTab';
import { DeliveryMonitorTab } from './DeliveryMonitorTab';
import { NotificationGovernanceTab } from './NotificationGovernanceTab';

interface SmartNotificationHubProps {
  adminEmail?: string;
  adminRole?: NotificationAdminRole;
}

type HubTab =
  | 'dashboard'
  | 'campaigns'
  | 'segmentation'
  | 'automation'
  | 'ai_advisor'
  | 'templates'
  | 'delivery'
  | 'governance';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: HubTab; label: string; icon: React.FC<{ className?: string }> }>;
}> = [
  {
    title: 'Send',
    items: [
      { id: 'campaigns', label: 'Campaigns', icon: Send },
      { id: 'segmentation', label: 'Segments', icon: Users },
      { id: 'templates', label: 'Templates', icon: FileText },
      { id: 'ai_advisor', label: 'AI Assist', icon: Brain },
    ],
  },
  {
    title: 'Track & Settings',
    items: [
      { id: 'dashboard', label: 'Overview', icon: BarChart3 },
      { id: 'automation', label: 'Automations', icon: Zap },
      { id: 'delivery', label: 'Logs', icon: Activity },
      { id: 'governance', label: 'Access', icon: Sliders },
    ],
  },
];

export const SmartNotificationHub: React.FC<SmartNotificationHubProps> = ({
  adminEmail = 'Admin',
  adminRole: initialRole = 'super_admin',
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('dashboard');
  const [adminRole, setAdminRole] = useState<NotificationAdminRole>(initialRole);
  const [campaignDraft, setCampaignDraft] = useState<Partial<NotificationCampaign> | null>(null);
  const [composeSignal, setComposeSignal] = useState(0);
  const [kpi, setKpi] = useState<NotificationAnalyticsSummary | null>(null);

  const perms = getNotificationAdminPermissions(adminRole);

  useEffect(() => {
    let cancelled = false;
    fetchNotificationDashboardAnalytics('all')
      .then((s) => {
        if (!cancelled) setKpi(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleMoveToCampaign = (draft: Partial<NotificationCampaign>) => {
    setCampaignDraft(draft);
    setActiveTab('campaigns');
  };

  const handleNewCampaign = () => {
    triggerHaptic('light');
    setActiveTab('campaigns');
    setComposeSignal((s) => s + 1);
  };

  const deliveredPct = kpi && kpi.totalSent > 0 ? Math.round((kpi.totalDelivered / kpi.totalSent) * 100) : 0;

  const kpiItems = kpi
    ? [
        { label: 'Sent', value: kpi.totalSent.toLocaleString('en-IN'), icon: Send },
        { label: 'Delivered', value: `${deliveredPct}%`, icon: CheckCircle2 },
        { label: 'CTR', value: `${(kpi.ctrPercent || 0).toFixed(1)}%`, icon: MousePointer },
        { label: 'Scheduled', value: String(kpi.activeScheduledCount || 0), icon: Clock },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Minimalist Header */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                Notifications
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black uppercase tracking-wider shrink-0">
                {adminRole.replace('_', ' ')}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Campaigns, segments, automation aur delivery
            </p>
          </div>
        </div>

        {perms.canCreateEditCampaign && (
          <button
            type="button"
            onClick={handleNewCampaign}
            className="h-9 px-3.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-ui shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Campaign</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      {kpiItems.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5" aria-label="Notification overview">
          {kpiItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] px-3.5 py-3 flex items-center gap-2.5"
              >
                <span className="w-8 h-8 rounded-lg bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-black text-slate-900 dark:text-white truncate">{item.value}</span>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">{item.label}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Grouped Navigation: Send tools aur Track/Settings tools alag-alag */}
      <nav
        aria-label="Alerts sections"
        className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3 flex flex-col lg:flex-row gap-3 lg:gap-5"
      >
        {NAV_GROUPS.map((group, gi) => (
          <React.Fragment key={group.title}>
            {gi > 0 && (
              <div className="hidden lg:block w-px self-stretch bg-slate-200 dark:bg-ink-600" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500 px-1 pb-1.5">
                {group.title}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                {group.items.map((t) => {
                  const Icon = t.icon;
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={t.label}
                      onClick={() => {
                        triggerHaptic('light');
                        setActiveTab(t.id);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-ui cursor-pointer min-h-[36px] ${
                        active
                          ? 'bg-disha-purple text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </React.Fragment>
        ))}
      </nav>

      {/* TAB CONTENT */}
      {activeTab === 'dashboard' && (
        <NotificationDashboardTab
          onNewCampaign={handleNewCampaign}
          onOpenTemplates={() => setActiveTab('templates')}
          onOpenAI={() => setActiveTab('ai_advisor')}
          onViewLogs={() => setActiveTab('delivery')}
        />
      )}

      {activeTab === 'campaigns' && (
        <CampaignManagerTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          readOnly={!perms.canCreateEditCampaign}
          canDispatch={perms.canDispatchCampaign}
          initialDraft={campaignDraft}
          onClearDraft={() => setCampaignDraft(null)}
          composeSignal={composeSignal}
        />
      )}

      {activeTab === 'segmentation' && (
        <StudentSegmentationTab onCreateCampaignWithSegment={handleMoveToCampaign} />
      )}

      {activeTab === 'automation' && (
        <AutomationRulesTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          readOnly={!perms.canManageAutomation}
        />
      )}

      {activeTab === 'ai_advisor' && (
        <NotificationAITab
          canApprove={perms.canApproveAI}
          onDraftSuggestedCampaign={handleMoveToCampaign}
        />
      )}

      {activeTab === 'templates' && (
        <TemplateLibraryTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          readOnly={!perms.canManageTemplates}
          onUseTemplate={handleMoveToCampaign}
        />
      )}

      {activeTab === 'delivery' && <DeliveryMonitorTab />}

      {activeTab === 'governance' && (
        <NotificationGovernanceTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          onRoleChange={setAdminRole}
        />
      )}
    </div>
  );
};
