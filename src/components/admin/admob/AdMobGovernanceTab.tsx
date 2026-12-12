import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  History,
  RotateCcw,
  Lock,
  UserCog,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import {
  AdMobConfigVersion,
  AdminAdMobRole,
} from '../../../types/admob';
import {
  fetchAdMobConfigVersions,
  rollbackAdMobConfigVersion,
  getAdminAdMobPermissions,
} from '../../../services/payment/adOptimizationService';
import { triggerHaptic } from '../../../utils/audioFeedback';
import { triggerAdminToast } from '../../../utils/adminToast';

interface AdMobGovernanceTabProps {
  adminEmail?: string;
  adminRole: AdminAdMobRole;
  onRoleChange?: (role: AdminAdMobRole) => void;
  onRollbackApplied?: () => void;
}

export const AdMobGovernanceTab: React.FC<AdMobGovernanceTabProps> = ({
  adminEmail = 'admin',
  adminRole,
  onRoleChange,
  onRollbackApplied,
}) => {
  const [versions, setVersions] = useState<AdMobConfigVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const perms = getAdminAdMobPermissions(adminRole);

  const loadVersions = async () => {
    setLoading(true);
    const list = await fetchAdMobConfigVersions();
    setVersions(list);
    setLoading(false);
  };

  useEffect(() => {
    loadVersions();
  }, []);

  const handleRollback = async (ver: AdMobConfigVersion) => {
    if (!perms.canRollbackConfig) {
      triggerAdminToast('आपके रोल को रोलबैक की अनुमति नहीं है', 'error');
      return;
    }
    triggerHaptic('medium');
    const res = await rollbackAdMobConfigVersion(ver.id, adminEmail, adminRole);
    if (res.success) {
      triggerAdminToast(`कॉन्फ़िगरेशन v${ver.versionNumber} पर सफलतापूर्वक रोलबैक किया गया!`, 'success');
      loadVersions();
      if (onRollbackApplied) onRollbackApplied();
    } else {
      triggerAdminToast(res.error || 'रोलबैक विफल', 'error');
    }
  };

  const roles: Array<{ id: AdminAdMobRole; label: string; desc: string }> = [
    { id: 'super_admin', label: 'Super Admin', desc: 'पूर्ण नियंत्रण (Kill Switch, Unit IDs, Rollback)' },
    { id: 'monetization_manager', label: 'Monetization Manager', desc: 'प्लेसमेंट, फ्रीक्वेंसी, प्रयोग व राजस्व नियंत्रण' },
    { id: 'analyst', label: 'Analyst (Read-Only)', desc: 'केवल एनालिटिक्स व अलर्ट्स देखने का अधिकार' },
    { id: 'support', label: 'Support Staff', desc: 'कोई वित्तीय या Ad Unit एक्सेस नहीं' },
  ];

  return (
    <div className="space-y-6">
      {/* 1. RBAC ROLE SIMULATOR / ACCESS VIEW */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <UserCog className="w-4 h-4 text-[#7045D8]" />
              एडमिन भूमिका व अनुमति नियंत्रण (RBAC Permissions)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              सुरक्षा ऑडिट और भूमिका-आधारित एक्सेस सत्यापन (वर्तमान सत्र में रोल प्रीव्यू चुनें)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {roles.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                triggerHaptic('light');
                if (onRoleChange) onRoleChange(r.id);
              }}
              className={`p-3.5 rounded-[20px] border text-left transition-[border-color,background-color,box-shadow,transform] cursor-pointer ${
                adminRole === r.id
                  ? 'bg-[#7045D8]/10 border-[#7045D8] shadow-xs'
                  : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700/60 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-black text-slate-900 dark:text-white flex items-center justify-between">
                <span>{r.label}</span>
                {adminRole === r.id && <CheckCircle2 className="w-3.5 h-3.5 text-[#7045D8]" />}
              </div>
              <p className="text-[10px] text-slate-500 mt-1">{r.desc}</p>
            </button>
          ))}
        </div>

        {/* Active Role Permission Matrix */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-[11px]">
          {[
            { label: 'View Analytics', ok: perms.canViewAnalytics },
            { label: 'Edit Placements', ok: perms.canEditPlacements },
            { label: 'Edit Frequency Caps', ok: perms.canEditFrequency },
            { label: 'Modify Ad Unit IDs', ok: perms.canEditUnitIds },
            { label: 'Emergency Kill Switch', ok: perms.canTriggerKillSwitch },
            { label: 'Manage A/B Experiments', ok: perms.canManageExperiments },
            { label: 'Config Rollback', ok: perms.canRollbackConfig },
            { label: 'Resolve Smart Alerts', ok: perms.canManageAlerts },
          ].map((item, i) => (
            <div
              key={i}
              className={`px-3 py-2 rounded-xl border flex items-center justify-between ${
                item.ok
                  ? 'bg-emerald-500/5 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-500/5 border-rose-500/20 text-rose-700 dark:text-rose-400'
              }`}
            >
              <span className="font-bold">{item.label}</span>
              {item.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            </div>
          ))}
        </div>
      </div>

      {/* 2. CONFIGURATION VERSIONING & ROLLBACK TIMELINE */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-blue-500" />
              कॉन्फ़िगरेशन वर्जनिंग व इंस्टेंट रोलबैक (Version History)
            </h4>
            <p className="text-xs text-slate-500">
              प्रत्येक बदलाव का सुरक्षित स्नैपशॉट और ऑडिट लॉग
            </p>
          </div>
          <button
            onClick={loadVersions}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="space-y-2.5">
          {versions.map((ver) => (
            <div
              key={ver.id}
              className={`p-3.5 rounded-[20px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                ver.isActive
                  ? 'bg-emerald-500/5 border-emerald-500/30'
                  : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded-md font-mono font-black bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA]">
                    v{ver.versionNumber}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {ver.changeSummary}
                  </span>
                  {ver.isActive && (
                    <span className="px-2 py-0.5 text-[9px] font-black rounded-full bg-emerald-600 text-white uppercase">
                      Active Live
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-500 font-medium">
                  Updated by <strong>{ver.changedBy}</strong> ({ver.adminRole}) •{' '}
                  {new Date(ver.createdAt).toLocaleString()}
                </div>
              </div>

              {!ver.isActive && perms.canRollbackConfig && (
                <button
                  onClick={() => handleRollback(ver)}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-blue-600 dark:text-blue-400 flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore v{ver.versionNumber}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
