import React, { useState, useCallback } from "react";
import { Search, CheckCircle, AlertCircle, TrendingUp, User } from "lucide-react";
import { UserProfile } from "../../../types";

interface Student {
  id: string;
  displayName: string;
  email?: string;
  phone?: string;
  targetExam?: string;
  isPremium: boolean;
  lastActiveAt?: Date;
  accountStatus: "active" | "blocked" | "suspended";
}

interface StudentsMinimalProps {
  students?: Student[];
  onSelectStudent?: (studentId: string) => void;
  role?: "admin" | "content_manager" | "finance_manager";
  userProfile?: UserProfile;
  adminEmail?: string;
  initialStudentId?: string;
  onStudentCleared: () => void;
}

export const StudentsMinimal: React.FC<StudentsMinimalProps> = ({
  students,
  onSelectStudent,
  role,
  userProfile,
  adminEmail,
  initialStudentId,
  onStudentCleared,
}) => {
  const [query, setQuery] = useState("");
  const [vipFilter, setVipFilter] = useState<'all' | 'vip' | 'free' | 'blocked'>("all");

  const filtered = students?.filter((s) => {
    const matchesSearch =
      (s?.displayName && s?.displayName.toLowerCase().includes(query.toLowerCase())) ||
      (s?.email && s?.email.toLowerCase().includes(query.toLowerCase())) ||
      (s?.phone && s?.phone.toLowerCase().includes(query.toLowerCase()));
    const matchesVip =
      vipFilter === "all" ||
      (vipFilter === "vip" && s?.isPremium) ||
      (vipFilter === "free" && !s?.isPremium) ||
      (vipFilter === "blocked" && s?.accountStatus !== "active");

    return matchesSearch && matchesVip;
  });

  const handleSearch = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setQuery(e.target.value),
    []
  );

  const handleVipFilter = useCallback(
    (filter: 'all' | 'vip' | 'free' | 'blocked') => setVipFilter(filter),
    []
  );

  const renderVipBadge = (isPremium: boolean, accountStatus: string) => {
    if (isPremium) {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-black">
          <CheckCircle className="w-2.5 h-2.5" /> VIP
        </span>
      );
    }
    if (accountStatus !== "active") {
      return (
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-[10px] font-black">
          {accountStatus}
        </span>
      );
    }
    return null;
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-ink-900 p-4 sm:p-6">
      {/* Header */}
      <div className="max-w-6xl mx-auto mb-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-2">
          Students
        </h1>
        <p className="text-slate-500 dark:text-slate-400">
          {students?.length ?? 0} learners
        </p>
      </div>

      {/* Search + VIP Filter */}
      <div className="max-w-2xl mx-auto mb-4 rounded-xl border border-slate-200 dark:border-ink-600 p-3">
        <div className="flex items-center gap-2">
          <Search className="w-5 h-5 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search name, email, phone..."
            value={query}
            onChange={handleSearch}
            className="flex-1 bg-transparent outline-none placeholder-slate-400 dark:placeholder-slate-500 text-slate-900 dark:text-white text-sm"
            readOnly
          />
          {/* VIP filter pills */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => handleVipFilter("all")}
              className={`px-3 py-1 rounded-full text-[10px] font-bold transition-ui cursor-pointer ${
                vipFilter === "all"
                  ? "bg-disha-purple text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
              }`}
              aria-label="Show all students"
            >
              All
            </button>
            <button
              onClick={() => handleVipFilter("vip")}
              className={`px-3 py-1 rounded-full text-[10px] font-bold transition-ui cursor-pointer ${
                vipFilter === "vip"
                  ? "bg-amber-500 text-white dark:bg-amber-900/30"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
              }`}
              aria-label="Show VIP students only"
            >
              <CheckCircle className="w-3 h-3" /> VIP
            </button>
            <button
              onClick={() => handleVipFilter("blocked")}
              className={`px-3 py-1 rounded-full text-[10px] font-bold transition-ui cursor-pointer ${
                vipFilter === "blocked"
                  ? "bg-rose-500 text-white dark:bg-rose-900/30"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-ink-700"
              }`}
              aria-label="Show blocked students only"
            >
              <AlertCircle className="w-3 h-3" /> Blocked
            </button>
          </div>
        </div>
      </div>

      {/* Student list */}
      {filtered?.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-ink-600 text-sm text-slate-600 dark:text-slate-300">
                <th className="p-3 text-left">Student</th>
                <th className="p-3 text-left">Exam</th>
                <th className="p-3 text-left">VIP</th>
                <th className="p-3 text-left">Last Active</th>
                <th className="p-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered?.map((student) => {
                const initial =
                  (student?.displayName || "S").trim().charAt(0).toUpperCase();
                const lastActive =
                  student?.lastActiveAt &&
                  Number.isFinite(student?.lastActiveAt.getTime())
                    ? new Date(student?.lastActiveAt).toLocaleString(undefined, {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "—";

                return (
                  <tr
                    key={student?.id}
                    className="border-b border-slate-100 dark:border-ink-700 hover:bg-slate-50 dark:hover:bg-ink-700"
                  >
                    <td className="p-3 font-medium text-slate-900 dark:text-white">
                      {student?.displayName}
                    </td>
                    <td className="p-3 text-slate-600 dark:text-slate-300 truncate">
                      {student?.targetExam || "—"}
                    </td>
                    <td className="p-3">
                      {renderVipBadge(student?.isPremium, student?.accountStatus)}
                    </td>
                    <td className="p-3 text-slate-500 dark:text-slate-400 text-xs">
                      {lastActive}
                    </td>
                    <td className="p-3">
                      {onSelectStudent ? (
                        <button
                          onClick={() => onSelectStudent(student?.id)}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-bold transition-ui cursor-pointer bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/20 hover:bg-disha-purple/15 dark:hover:text-disha-purple hover:text-disha-purple-dark`}
                          aria-label={`View details for ${student?.displayName}`}
                        >
                          <User className="w-3.5 h-3.5 shrink-0" />
                          View
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] py-12 text-center text-xs text-slate-400 dark:text-slate-500">
          No students match your filters
        </div>
      )}
    </div>
  );
};

export default StudentsMinimal;
