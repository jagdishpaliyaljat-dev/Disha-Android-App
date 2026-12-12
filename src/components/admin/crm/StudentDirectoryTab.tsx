import React, { useState, useEffect } from 'react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Crown,
  ShieldAlert,
  Lock,
  ArrowUpDown,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CrmAdminRole,
  StudentDirectoryQuery,
  StudentDirectoryRow,
} from '../../../types/studentCrm';
import { searchStudentDirectory } from '../../../services/admin/studentCrmService';
import { subscribeToProfilesChanges } from '../../../utils/userManagementStorage';

interface Props {
  role: CrmAdminRole;
  onSelectStudent: (studentId: string) => void;
}

const QUICK_FILTERS: Array<{
  id: string;
  label: string;
  membership?: StudentDirectoryQuery['membership'];
  status?: StudentDirectoryQuery['status'];
}> = [
  { id: 'all', label: 'All', membership: 'all', status: 'all' },
  { id: 'vip', label: 'VIP', membership: 'premium', status: 'all' },
  { id: 'expiring', label: 'Expiring', membership: 'expiring_7d', status: 'all' },
  { id: 'free', label: 'Free', membership: 'free', status: 'all' },
  { id: 'blocked', label: 'Blocked', membership: 'all', status: 'blocked' },
];

export const StudentDirectoryTab: React.FC<Props> = ({ role, onSelectStudent }) => {
  const [query, setQuery] = useState<StudentDirectoryQuery>({
    search: '',
    status: 'all',
    membership: 'all',
    exam: 'all',
    sortBy: 'created_at',
    sortDir: 'desc',
    page: 1,
    pageSize: 100,
  });

  const [rows, setRows] = useState<StudentDirectoryRow[]>([]);
  const [total, setTotal] = useState(0);
  const [piiMasked, setPiiMasked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDirectory = async (q: StudentDirectoryQuery) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await searchStudentDirectory(q, role);
      setRows(res.students);
      setTotal(res.total);
      setPiiMasked(res.piiMasked);
      if (res.error) setLoadError(res.error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDirectory(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, role]);

  const queryRef = React.useRef(query);
  queryRef.current = query;

  // Live directory refresh when profiles change (throttled in the subscription helper)
  useEffect(() => {
    return subscribeToProfilesChanges(() => {
      loadDirectory(queryRef.current);
    });
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const duplicateEmailCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    rows.forEach((r) => {
      const em = (r.email || '').trim().toLowerCase();
      if (em && em.includes('@')) {
        counts.set(em, (counts.get(em) || 0) + 1);
      }
    });
    return counts;
  }, [rows]);
  const duplicateEmailTotal = Array.from(duplicateEmailCounts.values()).filter((c) => c > 1).length;
  const activeFilterCount =
    (query.status !== 'all' ? 1 : 0) +
    (query.membership !== 'all' ? 1 : 0) +
    (query.exam !== 'all' ? 1 : 0);

  const activeQuickId =
    query.status === 'blocked' && query.membership === 'all'
      ? 'blocked'
      : query.status === 'all' && query.membership === 'premium'
        ? 'vip'
        : query.status === 'all' && query.membership === 'expiring_7d'
          ? 'expiring'
          : query.status === 'all' && query.membership === 'free'
            ? 'free'
            : query.status === 'all' && query.membership === 'all'
              ? 'all'
              : '';

  return (
    <div className="space-y-3">
      {/* Search + Quick Controls */}
      <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query.search}
              onChange={(e) => setQuery((p) => ({ ...p, search: e.target.value, page: 1 }))}
              placeholder="Search name, email, phone..."
              className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#7045D8]"
            />
            {query.search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery((p) => ({ ...p, search: '', page: 1 }))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="Toggle filters"
            className={`relative h-10 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
              showFilters || activeFilterCount > 0
                ? 'bg-[#7045D8]/10 border-[#7045D8]/40 text-[#7045D8] dark:text-[#A78BFA]'
                : 'border-slate-200 dark:border-[#31275E] text-slate-600 dark:text-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-[#7045D8] text-white text-[10px] font-black flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setQuery((p) => ({ ...p, sortDir: p.sortDir === 'desc' ? 'asc' : 'desc', page: 1 }))
            }
            aria-label="Toggle sort order"
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#31275E] text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{query.sortDir === 'desc' ? 'Newest' : 'Oldest'}</span>
          </button>
        </div>

        {/* 1-Tap Quick Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {QUICK_FILTERS.map((f) => {
            const active = activeQuickId === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() =>
                  setQuery((p) => ({
                    ...p,
                    membership: f.membership ?? 'all',
                    status: f.status ?? 'all',
                    page: 1,
                  }))
                }
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition-all ${
                  active
                    ? 'bg-[#7045D8] text-white'
                    : 'bg-slate-100 dark:bg-[#130E26] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#241D48]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Expandable Detailed Filters */}
        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-[#31275E]">
            <select
              value={query.status}
              onChange={(e) => setQuery((p) => ({ ...p, status: e.target.value as any, page: 1 }))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="blocked">Blocked</option>
              <option value="restricted">Restricted</option>
              <option value="suspicious">Suspicious</option>
              <option value="deletion_requested">Deletion Requested</option>
            </select>

            <select
              value={query.membership}
              onChange={(e) => setQuery((p) => ({ ...p, membership: e.target.value as any, page: 1 }))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            >
              <option value="all">All Plans</option>
              <option value="premium">Active VIP</option>
              <option value="expiring_7d">Expiring in 7d</option>
              <option value="expired">Expired VIP</option>
              <option value="free">Free</option>
            </select>

            <select
              value={query.exam}
              onChange={(e) => setQuery((p) => ({ ...p, exam: e.target.value, page: 1 }))}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#31275E] bg-slate-50 dark:bg-[#130E26] text-xs font-bold"
            >
              <option value="all">All Exams</option>
              <option value="RPSC RAS">RPSC RAS</option>
              <option value="CET">CET</option>
              <option value="REET">REET</option>
              <option value="Patwar">Patwar</option>
              <option value="Police SI">Police SI</option>
              <option value="LDC">LDC</option>
              <option value="VDO">VDO</option>
              <option value="SSC">SSC</option>
              <option value="UPSC">UPSC</option>
            </select>
          </div>
        )}
      </div>

      {loadError && (
        <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>Error loading users: {loadError}</span>
          <button
            type="button"
            onClick={() => loadDirectory(query)}
            className="px-2 py-1 rounded-lg bg-rose-100 dark:bg-rose-900/50 font-bold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Minimalist Meta Strip */}
      <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
        <span>
          {total > rows.length && rows.length > 0 ? (
            <>
              Showing <strong>{(query.page - 1) * query.pageSize + 1}–{Math.min(total, (query.page - 1) * query.pageSize + rows.length)}</strong> of <strong>{total}</strong> students
            </>
          ) : (
            <>
              <strong>{total}</strong> students
            </>
          )}
          {duplicateEmailTotal > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 font-bold">
              ⚠️ {duplicateEmailTotal} duplicate email
            </span>
          )}
        </span>
        {piiMasked && (
          <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
            <Lock className="w-3 h-3" /> PII Masked
          </span>
        )}
      </div>

      {/* Mobile-First Student Card List */}
      {loading ? (
        <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] py-12 text-center text-xs text-slate-400">
          <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
          Loading students...
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] rounded-[20px] py-12 text-center text-xs text-slate-400">
          No students match your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {rows.map((st) => {
            const initial = (st.displayName || 'S').trim().charAt(0).toUpperCase();
            const normalizedEmail = (st.email || '').trim().toLowerCase();
            const isDuplicateEmail = Boolean(normalizedEmail && (duplicateEmailCounts.get(normalizedEmail) || 0) > 1);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStudent(st.id)}
                className="w-full text-left bg-white dark:bg-[#1B1536] hover:bg-slate-50 dark:hover:bg-[#241D48]/60 border border-slate-200 dark:border-[#31275E] rounded-[20px] p-3.5 flex items-center gap-3 transition-[border-color,background-color,box-shadow,transform] active:scale-[0.99] cursor-pointer group"
              >
                {/* Avatar */}
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                    st.isPremium
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30'
                      : 'bg-[#7045D8]/10 text-[#7045D8] dark:text-[#A78BFA]'
                  }`}
                >
                  {initial}
                </div>

                {/* Main Info */}
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {st.displayName}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      {st.isPremium && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-black">
                          <Crown className="w-2.5 h-2.5" /> VIP
                        </span>
                      )}
                      {isDuplicateEmail && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-[10px] font-black">
                          Duplicate
                        </span>
                      )}
                      {st.accountStatus !== 'active' && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            st.accountStatus === 'blocked'
                              ? 'bg-rose-500/15 text-rose-600'
                              : 'bg-amber-500/15 text-amber-600'
                          }`}
                        >
                          {st.accountStatus}
                        </span>
                      )}
                      {st.suspiciousFlag && (
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {st.email || st.phone || st.id.slice(0, 12)}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#130E26] text-[10px] font-bold text-slate-600 dark:text-slate-300 truncate max-w-[60%]">
                      {st.targetExam}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      Last Open:{' '}
                      {st.lastActiveAt && Number.isFinite(Date.parse(st.lastActiveAt))
                        ? new Date(st.lastActiveAt).toLocaleString(undefined, {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </span>
                  </div>
                </div>

                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#7045D8] shrink-0 transition-colors" />
              </button>
            );
          })}
        </div>
      )}

      {/* Minimalist Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={query.page <= 1}
            onClick={() => setQuery((p) => ({ ...p, page: Math.max(1, p.page - 1) }))}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Prev
          </button>
          <span className="text-xs font-bold text-slate-500">
            {query.page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={query.page >= totalPages}
            onClick={() => setQuery((p) => ({ ...p, page: Math.min(totalPages, p.page + 1) }))}
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-[#1B1536] border border-slate-200 dark:border-[#31275E] text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
