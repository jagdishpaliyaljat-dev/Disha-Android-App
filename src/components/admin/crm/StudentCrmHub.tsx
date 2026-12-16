import React, { useState, useEffect } from 'react';
import { Users, LifeBuoy, Target, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../../../types';
import { resolveCrmRole } from '../../../services/admin/studentCrmService';
import { StudentDirectoryTab } from './StudentDirectoryTab';
import { StudentProfile360View } from './StudentProfile360View';
import { SupportDeskTab } from './SupportDeskTab';
import { SegmentsAutomationTab } from './SegmentsAutomationTab';
import { CrmGovernanceTab } from './CrmGovernanceTab';
import { useBackHandler } from '../../../hooks/useBackHandler';

interface Props {
  userProfile?: UserProfile | null;
  adminEmail?: string;
  initialStudentId?: string | null;
  onStudentCleared?: () => void;
}

type CrmTabId = 'directory' | 'support' | 'segments' | 'governance';

const CRM_TABS: Array<{ id: CrmTabId; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'directory', label: 'Directory', icon: Users },
  { id: 'support', label: 'Support', icon: LifeBuoy },
  { id: 'segments', label: 'Segments', icon: Target },
  { id: 'governance', label: 'Access', icon: ShieldCheck },
];

export const StudentCrmHub: React.FC<Props> = ({
  userProfile,
  adminEmail = 'admin',
  initialStudentId = null,
  onStudentCleared,
}) => {
  const role = resolveCrmRole(userProfile);
  const [activeTab, setActiveTab] = useState<CrmTabId>('directory');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(initialStudentId);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
      setActiveTab('directory');
    }
  }, [initialStudentId]);

  const handleCloseStudent = () => {
    setSelectedStudentId(null);
    onStudentCleared?.();
  };

  useBackHandler(Boolean(selectedStudentId), handleCloseStudent);

  return (
    <div className="space-y-3.5">
      {/* Minimalist Header */}
      {!selectedStudentId && (
        <>
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
                    Students
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black uppercase tracking-wider shrink-0">
                    {role.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Directory, support desk, segments aur access
                </p>
              </div>
            </div>
          </div>

          {/* Segmented 4-Tab Bar (fits mobile cleanly without horizontal scroll) */}
          <div className="grid grid-cols-4 gap-1 p-1 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
            {CRM_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-ui cursor-pointer ${
                    isActive
                      ? 'bg-disha-purple text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Body */}
      {selectedStudentId ? (
        <StudentProfile360View
          studentId={selectedStudentId}
          role={role}
          adminEmail={adminEmail}
          onBack={handleCloseStudent}
        />
      ) : (
        <>
          {activeTab === 'directory' && (
            <StudentDirectoryTab role={role} onSelectStudent={setSelectedStudentId} />
          )}
          {activeTab === 'support' && <SupportDeskTab role={role} />}
          {activeTab === 'segments' && (
            <SegmentsAutomationTab role={role} onSelectStudent={setSelectedStudentId} />
          )}
          {activeTab === 'governance' && <CrmGovernanceTab activeRole={role} />}
        </>
      )}
    </div>
  );
};
