import React, { useState, useEffect } from 'react';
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
      {/* Role indicator (header already shown in top bar) */}
      {!selectedStudentId && (
        <div className="flex items-center justify-end px-1">
          <span className="px-2.5 py-1 rounded-full bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-black uppercase tracking-wider">
            {role.replace('_', ' ')}
          </span>
        </div>
      )}

      {/* Keep directory mounted so returning from a 360 profile is 0ms instant */}
      <div className={selectedStudentId ? 'hidden' : 'block'}>
        <StudentDirectoryTab role={role} onSelectStudent={setSelectedStudentId} />
      </div>

      {selectedStudentId && (
        <StudentProfile360View
          studentId={selectedStudentId}
          role={role}
          adminId={userProfile?.id || ''}
          adminEmail={adminEmail}
          onBack={handleCloseStudent}
        />
      )}
    </div>
  );
};
