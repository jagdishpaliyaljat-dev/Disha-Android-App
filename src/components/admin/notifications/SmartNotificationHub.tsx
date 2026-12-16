import React, { useState } from 'react';
import {
  BarChart3,
  Send,
  Activity,
  Sliders,
  Bell,
  Plus,
} from 'lucide-react';
import { NotificationAdminRole } from '../../../types/smartNotifications';
import { getNotificationAdminPermissions } from '../../../services/notifications/smartNotificationService';
import { triggerHaptic } from '../../../utils/audioFeedback';

import { NotificationDashboardTab } from './NotificationDashboardTab';
import { CampaignManagerTab } from './CampaignManagerTab';
import { DeliveryMonitorTab } from './DeliveryMonitorTab';
import { NotificationGovernanceTab } from './NotificationGovernanceTab';

interface SmartNotificationHubProps {
  adminEmail?: string;
  adminRole?: NotificationAdminRole;
}

// Mobile-first hub: Campaigns is the default landing tab (sending a
// notification is the primary job). Segments was removed — the segment
// picker + live audience count already live inside the campaign builder.
type HubTab = 'campaigns' | 'dashboard' | 'delivery' | 'governance';

const HUB_TABS: Array<{ id: HubTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'campaigns', label: 'Campaigns', icon: Send },
  { id: 'dashboard', label: 'Overview', icon: BarChart3 },
  { id: 'delivery', label: 'Logs', icon: Activity },
  { id: 'governance', label: 'Settings', icon: Sliders },
];

export const SmartNotificationHub: React.FC<SmartNotificationHubProps> = ({
  adminEmail = 'Admin',
  adminRole: initialRole = 'super_admin',
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>('campaigns');
  const [adminRole] = useState<NotificationAdminRole>(initialRole);
  const [composeSignal, setComposeSignal] = useState(0);

  const perms = getNotificationAdminPermissions(adminRole);

  const handleNewCampaign = () => {
    triggerHaptic('light');
    setActiveTab('campaigns');
    setComposeSignal((s) => s + 1);
  };

  return (
    <div className="space-y-3">
      {/* Compact header: short title so nothing truncates on mobile. */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight leading-tight">
              Alerts
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {adminRole.replace('_', ' ')} · छात्रों को नोटिफिकेशन भेजें
            </p>
          </div>
        </div>

        {perms.canCreateEditCampaign && (
          <button
            type="button"
            onClick={handleNewCampaign}
            className="min-h-[44px] px-3.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer active:scale-95 transition-ui shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Campaign</span>
          </button>
        )}
      </div>

      {/* Single-row tab bar: horizontally scrollable, 44px targets, sticky
          so switching sections never needs a long scroll back up. */}
      <nav
        aria-label="Alerts sections"
        className="sticky top-2 z-20 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-1.5 flex gap-1 overflow-x-auto"
      >
        {HUB_TABS.map((t) => {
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
              className={`flex-1 min-w-[76px] flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-bold transition-ui cursor-pointer min-h-[44px] active:scale-[0.98] whitespace-nowrap ${
                active
                  ? 'bg-disha-purple text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-disha-purple/10 dark:hover:bg-disha-purple-light/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB CONTENT */}
      {activeTab === 'campaigns' && (
        <CampaignManagerTab
          adminEmail={adminEmail}
          adminRole={adminRole}
          readOnly={!perms.canCreateEditCampaign}
          canDispatch={perms.canDispatchCampaign}
          composeSignal={composeSignal}
        />
      )}

      {activeTab === 'dashboard' && (
        <NotificationDashboardTab
          onNewCampaign={handleNewCampaign}
          onViewLogs={() => setActiveTab('delivery')}
        />
      )}

      {activeTab === 'delivery' && <DeliveryMonitorTab />}

      {activeTab === 'governance' && (
        <NotificationGovernanceTab adminEmail={adminEmail} adminRole={adminRole} />
      )}
    </div>
  );
};
