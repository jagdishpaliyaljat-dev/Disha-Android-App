import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw, History } from 'lucide-react';
import { CrmAdminRole, CrmPermission, StudentAuditEntry } from '../../../types/studentCrm';
import {
  CRM_ROLE_PERMISSIONS,
  hasCrmPermission,
  fetchUnifiedAdminAuditLogs,
} from '../../../services/admin/studentCrmService';

const DISPLAY_ROLES: Array<{ id: CrmAdminRole; label: string }> = [
  { id: 'super_admin', label: 'Super Admin' },
  { id: 'admin', label: 'Admin' },
  { id: 'student_support', label: 'Student Support' },
  { id: 'finance_manager', label: 'Finance Manager' },
  { id: 'content_manager', label: 'Content Manager' },
  { id: 'readonly_analyst', label: 'Read-only Analyst' },
];

const DISPLAY_PERMISSIONS: Array<{ key: CrmPermission; label: string }> = [
  { key: 'view_student_data', label: 'View Student Directory & Telemetry' },
  { key: 'view_pii', label: 'Unmasked PII (Email / Phone)' },
  { key: 'edit_student_info', label: 'Edit Student Notes / Info' },
  { key: 'manage_memberships', label: 'Grant / Extend / Revoke Membership' },
  { key: 'view_payment_details', label: 'View Verified Cashfree Orders' },
  { key: 'manage_configurations', label: 'Manage Draft App Configurations' },
  { key: 'publish_global_changes', label: 'Publish / Rollback Global Config' },
  { key: 'restrict_accounts', label: 'Restrict / Suspend / Force Logout' },
  { key: 'export_sensitive_data', label: 'Export Sensitive Student Data' },
  { key: 'manage_support_tickets', label: 'Manage Support Tickets' },
  { key: 'emergency_kill_switch', label: 'Emergency Kill Switches' },
];

export const CrmGovernanceTab: React.FC<{ activeRole: CrmAdminRole }> = ({ activeRole }) => {
  const [logs, setLogs] = useState<StudentAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const list = await fetchUnifiedAdminAuditLogs(50);
      setLogs(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="space-y-6">
      {/* Granular RBAC Matrix */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-4 overflow-x-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#7045D8]" /> Granular RBAC Matrix (Active Role: {activeRole})
          </h3>
        </div>
        <table className="w-full text-left border-collapse text-[11px]">
          <thead>
            <tr className="border-b border-slate-100 dark:border-[#31275E] text-slate-500">
              <th className="py-2 pr-4 font-black">Capability</th>
              {DISPLAY_ROLES.map((r) => (
                <th key={r.id} className="py-2 px-2 text-center font-black whitespace-nowrap">
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#31275E]">
            {DISPLAY_PERMISSIONS.map((perm) => (
              <tr key={perm.key}>
                <td className="py-2 pr-4 font-bold text-slate-700 dark:text-slate-200">{perm.label}</td>
                {DISPLAY_ROLES.map((r) => {
                  const ok = hasCrmPermission(r.id, perm.key);
                  return (
                    <td key={r.id} className="py-2 px-2 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black ${
                          ok ? 'bg-emerald-500/15 text-emerald-600' : 'bg-slate-100 dark:bg-[#130E26] text-slate-400'
                        }`}
                      >
                        {ok ? 'ALLOW' : 'DENY'}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Unified Immutable Audit Log */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black uppercase text-slate-500 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#7045D8]" /> Recent Unified Admin Audit Trail
          </h4>
          <button
            type="button"
            onClick={loadLogs}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#31275E] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No CRM or App Configuration audit entries recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {logs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-slate-50 dark:bg-[#130E26] border border-slate-200 dark:border-[#31275E] text-xs">
                <div className="flex justify-between font-bold">
                  <span>[{l.module}] {l.action}</span>
                  <span className="text-[10px] text-slate-400">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
                {l.reason && <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{l.reason}</p>}
                <p className="text-[10px] text-slate-400 mt-0.5">Actor: {l.actorEmail} ({l.actorRole})</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
