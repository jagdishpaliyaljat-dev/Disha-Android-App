import React from 'react';
import { Globe, ShieldAlert, Megaphone, Phone, Link as LinkIcon, Palette, Languages } from 'lucide-react';
import { AppConfigurationPayload } from '../../../types/appConfigCenter';

interface Props {
  draft: AppConfigurationPayload;
  onChange: (next: AppConfigurationPayload) => void;
  canEdit: boolean;
}

export const GlobalSettingsTab: React.FC<Props> = ({ draft, onChange, canEdit }) => {
  const updateBranding = (patch: Partial<AppConfigurationPayload['branding']>) => {
    onChange({ ...draft, branding: { ...draft.branding, ...patch } });
  };

  const updateAnnouncement = (patch: Partial<AppConfigurationPayload['announcement']>) => {
    onChange({ ...draft, announcement: { ...draft.announcement, ...patch } });
  };

  const updateMaintenance = (patch: Partial<AppConfigurationPayload['maintenance']>) => {
    onChange({ ...draft, maintenance: { ...draft.maintenance, ...patch } });
  };

  return (
    <div className="space-y-6">
      {/* 1. Branding & Identity */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-[#31275E] pb-3">
          <Globe className="w-4 h-4 text-[#7045D8]" />
          <h3 className="text-sm font-black text-slate-900 dark:text-white">App Branding &amp; Legal Identity</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">App Name</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.branding.appName}
              onChange={(e) => updateBranding({ appName: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Tagline</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.branding.appTagline}
              onChange={(e) => updateBranding({ appTagline: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <LinkIcon className="w-3 h-3" /> Logo URL (https://)
            </label>
            <input
              type="url"
              disabled={!canEdit}
              value={draft.branding.logoUrl}
              onChange={(e) => updateBranding({ logoUrl: e.target.value })}
              placeholder="https://..."
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <LinkIcon className="w-3 h-3" /> Default Fallback Banner URL
            </label>
            <input
              type="url"
              disabled={!canEdit}
              value={draft.branding.bannerFallbackUrl}
              onChange={(e) => updateBranding({ bannerFallbackUrl: e.target.value })}
              placeholder="https://..."
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Phone className="w-3 h-3" /> Support Email
            </label>
            <input
              type="email"
              disabled={!canEdit}
              value={draft.branding.supportEmail}
              onChange={(e) => updateBranding({ supportEmail: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Support Phone / Helpline</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.branding.supportPhone}
              onChange={(e) => updateBranding({ supportPhone: e.target.value })}
              placeholder="+91 ..."
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Privacy Policy URL</label>
            <input
              type="url"
              disabled={!canEdit}
              value={draft.branding.privacyPolicyUrl}
              onChange={(e) => updateBranding({ privacyPolicyUrl: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Terms &amp; Conditions URL</label>
            <input
              type="url"
              disabled={!canEdit}
              value={draft.branding.termsUrl}
              onChange={(e) => updateBranding({ termsUrl: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Languages className="w-3 h-3" /> Default Language
            </label>
            <select
              disabled={!canEdit}
              value={draft.branding.defaultLanguage}
              onChange={(e) => updateBranding({ defaultLanguage: e.target.value as 'hi' | 'en' })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="hi">Hindi + Bilingual (Default)</option>
              <option value="en">English Priority</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1">
              <Palette className="w-3 h-3" /> Default Theme
            </label>
            <select
              disabled={!canEdit}
              value={draft.branding.defaultTheme}
              onChange={(e) => updateBranding({ defaultTheme: e.target.value as 'light' | 'dark' | 'system' })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="system">System Preference</option>
              <option value="light">Light Theme</option>
              <option value="dark">Dark Theme</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. Global Announcement */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#31275E] pb-3">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Global Announcement Strip</h3>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.announcement.enabled}
              onChange={(e) => updateAnnouncement({ enabled: e.target.checked })}
              className="rounded accent-[#7045D8]"
            />
            <span>Active on Home Screen</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Severity Type</label>
            <select
              disabled={!canEdit}
              value={draft.announcement.type}
              onChange={(e) => updateAnnouncement({ type: e.target.value as any })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            >
              <option value="info">Info</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Title</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.announcement.title}
              onChange={(e) => updateAnnouncement({ title: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Action Button Text (Optional)</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.announcement.actionText || ''}
              onChange={(e) => updateAnnouncement({ actionText: e.target.value })}
              placeholder="e.g. Open Live Test"
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />
          </div>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase">Announcement Message</label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.announcement.message}
            onChange={(e) => updateAnnouncement({ message: e.target.value })}
            placeholder="Important RPSC / RSMSSB announcement..."
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
        </div>
      </div>

      {/* 3. Maintenance Configuration */}
      <div className="bg-white dark:bg-[#1B1536] border border-rose-200 dark:border-rose-900/40 rounded-[20px] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#31275E] pb-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">Maintenance Window Configuration</h3>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.maintenance.enabled}
              onChange={(e) => updateMaintenance({ enabled: e.target.checked })}
              className="rounded accent-rose-600"
            />
            <span className={draft.maintenance.enabled ? 'text-rose-600 font-black' : ''}>
              {draft.maintenance.enabled ? 'MAINTENANCE ACTIVE' : 'Normal Live Operations'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Maintenance Heading</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.maintenance.title}
              onChange={(e) => updateMaintenance({ title: e.target.value })}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase">Estimated Restore Window</label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.maintenance.estimatedEndTime || ''}
              onChange={(e) => updateMaintenance({ estimatedEndTime: e.target.value })}
              placeholder="e.g. Today 11:30 PM IST"
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
            />
          </div>
        </div>
        <div>
          <label className="text-[11px] font-bold text-slate-500 uppercase">Maintenance Student Notice</label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={draft.maintenance.message}
            onChange={(e) => updateMaintenance({ message: e.target.value })}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={draft.maintenance.allowAdminBypass}
              onChange={(e) => updateMaintenance({ allowAdminBypass: e.target.checked })}
              className="rounded accent-[#7045D8]"
            />
            <span>Allow Admin Emails to Bypass Maintenance Gate</span>
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={draft.maintenance.allowedEmails.join(', ')}
            onChange={(e) =>
              updateMaintenance({
                allowedEmails: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            placeholder="Comma-separated admin bypass emails"
            className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs"
          />
        </div>
      </div>
    </div>
  );
};
