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
  X,
} from 'lucide-react';
import {
  CrmAdminRole,
  StudentDirectoryQuery,
  StudentDirectoryRow,
} from '../../../types/studentCrm';
import {
  getCachedStudentDirectory,
  searchStudentDirectory,
} from '../../../services/admin/studentCrmService';
import { subscribeToProfilesChanges } from '../../../utils/userManagementStorage';
import { CardGridSkeleton } from '../AdminSkeletonLoaders';

interface Props {
  role: CrmAdminRole;
  onSelectStudent: (studentId: string) => void;
}

const DEFAULT_DIRECTORY_QUERY: StudentDirectoryQuery = {
  search: '',
  status: 'all',
  membership: 'all',
  exam: 'all',
  platform: 'all',
  sortBy: 'created_at',
  sortDir: 'desc',
  page: 1,
  pageSize: 50,
};

const QUICK_FILTERS: Array<{
  id: string;
  label: string;
  membership?: StudentDirectoryQuery['membership'];
  status?: StudentDirectoryQuery['status'];
  todayOnly?: boolean;
}> = [
  { id: 'all', label: 'All', membership: 'all', status: 'all' },
  { id: 'today', label: 'Today', membership: 'all', status: 'all', todayOnly: true },
  { id: 'vip', label: 'VIP', membership: 'premium', status: 'all' },
  { id: 'free', label: 'Free', membership: 'free', status: 'all' },
  { id: 'blocked', label: 'Blocked', membership: 'all', status: 'blocked' },
];

export const StudentDirectoryTab: React.FC<Props> = ({ role, onSelectStudent }) => {
  const [query, setQuery] = useState<StudentDirectoryQuery>(DEFAULT_DIRECTORY_QUERY);

  const initialCache = React.useMemo(
    () =>
      typeof getCachedStudentDirectory === 'function'
        ? getCachedStudentDirectory(DEFAULT_DIRECTORY_QUERY, role)
        : null,
    // Read once on mount for 0ms synchronous first paint
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [rows, setRows] = useState<StudentDirectoryRow[]>(initialCache?.result.students || []);
  const [total, setTotal] = useState(initialCache?.result.total || 0);
  const [piiMasked, setPiiMasked] = useState(initialCache?.result.piiMasked || false);
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const requestIdRef = React.useRef(0);
  const rowsCountRef = React.useRef(rows.length);
  rowsCountRef.current = rows.length;
  const prevSearchRef = React.useRef(query.search);
  const queryRef = React.useRef(query);
  queryRef.current = query;

  const loadDirectory = React.useCallback(
    async (q: StudentDirectoryQuery, options?: { background?: boolean }) => {
      const reqId = ++requestIdRef.current;
      const cached =
        typeof getCachedStudentDirectory === 'function'
          ? getCachedStudentDirectory(q, role)
          : null;

      if (cached && !options?.background) {
        setRows(cached.result.students);
        setTotal(cached.result.total);
        setPiiMasked(cached.result.piiMasked);
        setLoading(false);
        if (cached.isFresh) {
          setLoadError(null);
          return;
        }
      }

      const isSilent = Boolean(options?.background || cached || rowsCountRef.current > 0);
      if (isSilent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const res = await searchStudentDirectory(q, role);
        if (reqId !== requestIdRef.current) return;
        setRows(res.students);
        setTotal(res.total);
        setPiiMasked(res.piiMasked);
        if (res.error) setLoadError(res.error);
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [role]
  );

  // Fire immediately (0ms) on mount, filter, sort, and page changes; debounce ONLY search typing
  useEffect(() => {
    const searchChanged = prevSearchRef.current !== query.search;
    prevSearchRef.current = query.search;

    if (searchChanged && query.search.trim().length > 0) {
      const timer = setTimeout(() => {
        void loadDirectory(query);
      }, 180);
      return () => clearTimeout(timer);
    }

    void loadDirectory(query);
    return undefined;
  }, [query, role, loadDirectory]);

  // Live directory refresh when profiles change (background — never wipes visible rows to a spinner)
  useEffect(() => {
    return subscribeToProfilesChanges(() => {
      void loadDirectory(queryRef.current, { background: true });
    });
  }, [loadDirectory]);

  const todayStr = new Date().toDateString();
  const displayRows = React.useMemo(() => {
    if (!todayOnly) return rows;
    return rows.filter((r) => {
      if (!r.registrationDate) return false;
      const parsed = Date.parse(r.registrationDate);
      return Number.isFinite(parsed) && new Date(parsed).toDateString() === todayStr;
    });
  }, [rows, todayOnly, todayStr]);

  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const duplicateEmailCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    displayRows.forEach((r) => {
      const em = (r.email || '').trim().toLowerCase();
      if (em && em.includes('@')) {
        counts.set(em, (counts.get(em) || 0) + 1);
      }
    });
    return counts;
  }, [displayRows]);
  const duplicateEmailTotal = Array.from(duplicateEmailCounts.values()).filter((c) => c > 1).length;

  const activeQuickId = todayOnly
    ? 'today'
    : query.status === 'blocked' && query.membership === 'all'
      ? 'blocked'
      : query.status === 'all' && query.membership === 'premium'
        ? 'vip'
        : query.status === 'all' && query.membership === 'free'
          ? 'free'
          : query.status === 'all' && query.membership === 'all'
            ? 'all'
            : '';

  return (
    <div className="space-y-3">
      {/* Search + Quick Controls */}
      <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query.search}
              onChange={(e) => setQuery((p) => ({ ...p, search: e.target.value, page: 1 }))}
              placeholder="Search name, email, phone..."
              className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-disha-purple"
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
            onClick={() => loadDirectory(query, { background: rows.length > 0 })}
            disabled={loading || refreshing}
            aria-label="Refresh students"
            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer hover:bg-slate-50 dark:hover:bg-ink-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() =>
              setQuery((p) => ({
                ...p,
                sortBy: p.sortBy === 'created_at' ? 'last_active' : 'created_at',
                sortDir: 'desc',
                page: 1,
              }))
            }
            aria-label="Toggle sort order"
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-ink-600 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {query.sortBy === 'created_at' ? 'Newest' : 'Last Active'}
            </span>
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
                onClick={() => {
                  setTodayOnly(Boolean(f.todayOnly));
                  setQuery((p) => ({
                    ...p,
                    membership: f.membership ?? 'all',
                    status: f.status ?? 'all',
                    sortBy: f.todayOnly ? 'created_at' : p.sortBy,
                    sortDir: f.todayOnly ? 'desc' : p.sortDir,
                    page: 1,
                  }));
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition-ui ${
                  active
                    ? 'bg-disha-purple text-white'
                    : 'bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-700'
                }`}
              >
                {f.label}
              </button>
            );
          })}
          <span className="h-4 w-px bg-slate-200 dark:bg-ink-600 shrink-0 mx-0.5" aria-hidden="true" />
          {([
            { id: 'android', label: 'App' },
            { id: 'web', label: 'Web' },
          ] as const).map((pf) => {
            const active = query.platform === pf.id;
            return (
              <button
                key={pf.id}
                type="button"
                onClick={() =>
                  setQuery((p) => ({
                    ...p,
                    platform: p.platform === pf.id ? 'all' : pf.id,
                    page: 1,
                  }))
                }
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer transition-ui ${
                  active
                    ? pf.id === 'android'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-ink-700'
                }`}
              >
                {pf.label}
              </button>
            );
          })}
        </div>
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
          {todayOnly ? (
            <>
              <strong>{displayRows.length}</strong> registered today
            </>
          ) : total > rows.length && rows.length > 0 ? (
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
        <CardGridSkeleton count={6} cols={2} />
      ) : displayRows.length === 0 ? (
        <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] py-12 text-center text-xs text-slate-400">
          {todayOnly ? 'No students registered today yet.' : 'No students match your filters.'}
        </div>
      ) : (
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-2.5 transition-opacity ${refreshing ? 'opacity-80' : 'opacity-100'}`}>
          {displayRows.map((st) => {
            const initial = (st.displayName || 'S').trim().charAt(0).toUpperCase();
            const normalizedEmail = (st.email || '').trim().toLowerCase();
            const isDuplicateEmail = Boolean(normalizedEmail && (duplicateEmailCounts.get(normalizedEmail) || 0) > 1);
            const contactLine =
              st.email && st.phone
                ? `${st.email} • ${st.phone}`
                : st.email || st.phone || st.id.slice(0, 12);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStudent(st.id)}
                className="w-full text-left bg-white dark:bg-ink-800 hover:bg-slate-50 dark:hover:bg-ink-700/60 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5 flex items-center gap-3 transition-[border-color,background-color,box-shadow,transform] active:scale-[0.99] cursor-pointer group"
              >
                {/* Avatar */}
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                    st.isPremium
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30'
                      : 'bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light'
                  }`}
                >
                  {initial}
                </div>

                {/* Main Info */}
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {st.displayName}
                    </p>
                    <div className="flex items-center gap-1 shrink-0">
                      {(st.signupPlatform === 'android' || st.signupPlatform === 'web') && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                            st.signupPlatform === 'android'
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {st.signupPlatform === 'android' ? 'App' : 'Web'}
                        </span>
                      )}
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
                    {contactLine}
                  </p>
                </div>

                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-disha-purple shrink-0 transition-colors" />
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
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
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
            className="h-9 px-3.5 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            Next <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
