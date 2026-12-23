import React, { useState, useEffect } from 'react';
import { Users } from 'lucide-react';
import { UserProfile } from '../../../types';
import { resolveCrmRole } from '../../../services/admin/studentCrmService';
import { StudentDirectoryTab } from './StudentDirectoryTab';
import { StudentProfile360View } from './StudentProfile360View';
import { useBackHandler } from '../../../hooks/useBackHandler';

interface Props {
  userProfile?: UserProfile | null;
  adminEmail?: string;
  initialStudentId?: string | null;
  onStudentCleared?: () => void;
}

export const StudentCrmHub: React.FC<Props> = ({
  userProfile,
  adminEmail = 'admin',
  initialStudentId = null,
  onStudentCleared,
}) => {
  const role = resolveCrmRole(userProfile);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(initialStudentId);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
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
                Student directory &amp; 360° profiles
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Body */}
      {selectedStudentId ? (
        <StudentProfile360View
          studentId={selectedStudentId}
          role={role}
          adminId={userProfile?.id || ''}
          adminEmail={adminEmail}
          onBack={handleCloseStudent}
        />
      ) : (
        <StudentDirectoryTab role={role} onSelectStudent={setSelectedStudentId} />
      )}
    </div>
  );
};
