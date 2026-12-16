import React, { useState } from 'react';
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
} from 'lucide-react';
import {
  NotificationCampaign,
  NotificationAdminRole,
} from '../../../types/smartNotifications';
import { getNotificationAdminPermissions } from '../../../services/notifications/smartNotificationService';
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

const TABS: Array<{ id: HubTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Overview', icon: BarChart3 },
  { id: 'campaigns', label: 'Campaigns', icon: Send },
  { id: 'segmentation', label: 'Segments', icon: Users },
  { id: 'automation', label: 'Rules', icon: Zap },
  { id: 'ai_advisor', label: 'AI', icon: Brain },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'delivery', label: 'Logs', icon: Activity },
  { id: 'governance', label: 'Access', icon: Sliders },
];

export const SmartNotificationHub: React.FC<SmartNotificationHubProps> = ({
  adminEmail = 'Admin',
  adminRole: initialRole = 'super_admin',
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('dashboard');
  const [adminRole, setAdminRole] = useState<NotificationAdminRole>(initialRole);
  const [campaignDraft, setCampaignDraft] = useState<Partial<NotificationCampaign> | null>(null);

  const perms = getNotificationAdminPermissions(adminRole);

  const handleMoveToCampaign = (draft: Partial<NotificationCampaign>) => {
    setCampaignDraft(draft);
    setActiveTab('campaigns');
  };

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
      </div>

      {/* Responsive Segmented Navigation: 4x2 grid on mobile, single row on desktop */}
      <div className="grid grid-cols-4 lg:grid-cols-8 gap-1 p-1 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setActiveTab(t.id);
              }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] font-bold transition-ui cursor-pointer ${
                active
                  ? 'bg-disha-purple text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT */}
      {activeTab === 'dashboard' && <NotificationDashboardTab />}

      {activeTab === 'campaigns' && (
        <CampaignManagerTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          readOnly={!perms.canCreateEditCampaign}
          canDispatch={perms.canDispatchCampaign}
          initialDraft={campaignDraft}
          onClearDraft={() => setCampaignDraft(null)}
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
