import * as React from "react";
import {
  Activity,
  ArrowDownRight,
  Award,
  ChevronRight,
  Clock,
  Globe,
  Loader2,
  Search,
  Smartphone,
  Target,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase";
import {
  AnalyticsCard,
  AnalyticsEmptyState,
  AnalyticsErrorBanner,
  AnalyticsProgressBar,
  formatCount,
} from "./analytics/AnalyticsUI";

interface UserFunnelData {
  period_days: number;
  registered: number;
  logged_in: number;
  login_pct: number;
  attempted_quiz: number;
  quiz_pct: number;
  returned: number;
  return_pct: number;
}

interface FeatureAdoptionRow {
  feature_name: string;
  feature_label: string;
  unique_users: number;
  adoption_pct: number;
}

interface TopActiveUserRow {
  user_id: string;
  user_email: string;
  user_name: string;
  district: string | null;
  platform: string;
  total_attempts: number;
  avg_score: number | null;
  last_active: string | null;
  total_sessions: number;
}

export interface AdminUserActivitySectionProps {
  /** Range in days, controlled by the parent Analytics range switch. */
  days: number;
  /** Increment to force a refetch from the parent Refresh button. */
  refreshToken?: number;
  /** Open the unified Student 360 profile view for the selected user. */
  onSelectUser?: (userId: string) => void;
}

const numberValue = (value: number | null | undefined): number => Number(value) || 0;

const formatLastActive = (iso: string | null): string => {
  if (!iso) return "Never";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "Never";
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const d = Math.floor(hrs / 24);
  return `${d}d ago`;
};

const initials = (name: string): string => {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const AdminUserActivitySection: React.FC<AdminUserActivitySectionProps> = ({
  days,
  refreshToken = 0,
  onSelectUser,
}) => {
  const [loading, setLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [showAllUsers, setShowAllUsers] = React.useState(false);

  const [funnel, setFunnel] = React.useState<UserFunnelData | null>(null);
  const [features, setFeatures] = React.useState<FeatureAdoptionRow[]>([]);
  const [topUsers, setTopUsers] = React.useState<TopActiveUserRow[]>([]);

  const requestKey = React.useRef("");

  const fetchActivityData = React.useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setError("Supabase is not configured. Growth analytics are unavailable.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [funnelRes, featureRes, usersRes] = await Promise.all([
        supabase.rpc("get_admin_user_funnel", { p_days: days }),
        supabase.rpc("get_feature_adoption", { p_days: days }),
        supabase.rpc("get_top_active_users", { p_limit: 50, p_days: days }),
      ]);

      if (funnelRes.error) throw funnelRes.error;
      setFunnel((funnelRes.data as UserFunnelData) || null);
      if (featureRes.error) {
        console.warn("[AdminUserActivitySection] get_feature_adoption error:", featureRes.error.message);
      }
      if (usersRes.error) {
        console.warn("[AdminUserActivitySection] get_top_active_users error:", usersRes.error.message);
      }
      const subErrors = [
        featureRes.error ? `Feature Adoption: ${featureRes.error.message}` : null,
        usersRes.error ? `Top Active Users: ${usersRes.error.message}` : null,
      ].filter(Boolean);
      if (subErrors.length > 0) {
        setError(subErrors.join(" | "));
      }
      setFeatures(featureRes.error ? [] : ((featureRes.data as FeatureAdoptionRow[]) || []));
      setTopUsers(usersRes.error ? [] : ((usersRes.data as TopActiveUserRow[]) || []));
    } catch (err: any) {
      setError(err?.message || "Could not load growth analytics. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  React.useEffect(() => {
    const key = `${days}:${refreshToken}`;
    if (requestKey.current === key) return;
    requestKey.current = key;
    void fetchActivityData();
  }, [days, refreshToken, fetchActivityData]);

  const filteredUsers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return topUsers;
    return topUsers.filter(
      (u) =>
        (u.user_name || "").toLowerCase().includes(q) ||
        (u.user_email || "").toLowerCase().includes(q) ||
        (u.district || "").toLowerCase().includes(q)
    );
  }, [topUsers, searchQuery]);

  const visibleUsers = React.useMemo(
    () => (showAllUsers || searchQuery ? filteredUsers : filteredUsers.slice(0, 10)),
    [filteredUsers, showAllUsers, searchQuery]
  );

  const funnelSteps = React.useMemo(() => {
    if (!funnel) return [];
    const registered = numberValue(funnel.registered);
    const loggedIn = numberValue(funnel.logged_in);
    const attempted = numberValue(funnel.attempted_quiz);
    const returned = numberValue(funnel.returned);

    return [
      {
        id: "registered",
        label: "Registered",
        value: registered,
        pct: 100,
        icon: UserPlus,
        hint: `New accounts in the last ${funnel.period_days} days`,
        drop: 0,
      },
      {
        id: "logged-in",
        label: "Logged in",
        value: loggedIn,
        pct: numberValue(funnel.login_pct),
        icon: UserCheck,
        hint: `${numberValue(funnel.login_pct)}% of registered students signed in`,
        drop: Math.max(0, registered - loggedIn),
      },
      {
        id: "attempted",
        label: "Attempted a quiz",
        value: attempted,
        pct: numberValue(funnel.quiz_pct),
        icon: Target,
        hint: `${numberValue(funnel.quiz_pct)}% of signed-in students practised`,
        drop: Math.max(0, loggedIn - attempted),
      },
      {
        id: "returned",
        label: "Returned (2+ sessions)",
        value: returned,
        pct: registered > 0 ? Math.min(100, Math.round((returned / registered) * 1000) / 10) : 0,
        icon: TrendingUp,
        hint: `${registered > 0 ? Math.min(100, Math.round((returned / registered) * 1000) / 10) : 0}% of registered students returned`,
        drop: Math.max(0, registered - returned),
      },
    ];
  }, [funnel]);

  const safeRetentionPct = React.useMemo(() => {
    if (!funnel) return 0;
    const reg = numberValue(funnel.registered);
    const ret = numberValue(funnel.returned);
    if (reg > 0) return Math.min(100, Math.round((ret / reg) * 1000) / 10);
    return Math.min(100, numberValue(funnel.return_pct));
  }, [funnel]);

  const topFeature = React.useMemo(
    () => features.reduce<FeatureAdoptionRow | null>(
      (best, row) => (!best || numberValue(row.adoption_pct) > numberValue(best.adoption_pct) ? row : best),
      null
    ),
    [features]
  );

  const maxFeaturePct = React.useMemo(
    () => Math.max(1, ...features.map((row) => numberValue(row.adoption_pct))),
    [features]
  );

  return (
    <div className="space-y-4">
      {error && <AnalyticsErrorBanner message={error} onRetry={() => void fetchActivityData()} />}

      {loading && !funnel ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[20px] border-[0.75px] border-[#E8E5DF] bg-white py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#0E5A46]" />
          <span className="text-xs font-semibold text-[#7D7C76]">Loading growth analytics…</span>
        </div>
      ) : (
        <>
          {/* Registration funnel */}
          <AnalyticsCard
            icon={TrendingUp}
            title="Registration funnel"
            subtitle={`Registered → logged in → practised → returned · last ${days} days`}
            action={
              funnel ? (
                <span className="rounded-full bg-[#EAF2EF] px-2 py-0.5 text-[10px] font-black text-[#0E5A46]">
                  {safeRetentionPct}% retained
                </span>
              ) : null
            }
          >
            {!funnel || funnelSteps.length === 0 ? (
              <AnalyticsEmptyState
                icon={TrendingUp}
                title="No funnel data yet"
                hint="Registration and activity steps will appear here as students use the app."
              />
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {funnelSteps.map((step, index) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.id}
                      className="rounded-xl border-[0.75px] border-[#E8E5DF] bg-[#FAF9F7]/60 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#EAF2EF] text-[#0E5A46]">
                            <Icon className="h-3 w-3" />
                          </span>
                          <p className="text-[10px] font-black uppercase tracking-wide text-[#7D7C76]">
                            {step.label}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-[#AAA8A1]">
                          {index + 1}/4
                        </span>
                      </div>
                      <p className="mt-2 text-2xl font-black tabular-nums text-[#111110]">
                        {formatCount(step.value)}
                      </p>
                      <AnalyticsProgressBar
                        value={step.pct}
                        tone={index === 3 ? "emerald" : "purple"}
                        className="mt-1.5"
                      />
                      <p className="mt-1.5 text-[10px] font-semibold text-[#7D7C76]">
                        {step.hint}
                      </p>
                      {step.drop > 0 && (
                        <p className="mt-1 flex items-center gap-1 text-[10px] font-bold text-[#B8422B]">
                          <ArrowDownRight className="h-3 w-3" />
                          {formatCount(step.drop)} dropped off
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </AnalyticsCard>

          {/* Feature adoption */}
          <AnalyticsCard
            icon={Activity}
            title="Feature adoption"
            subtitle={`Unique students using each feature · last ${days} days`}
            action={
              topFeature ? (
                <span className="rounded-full bg-[#EAF2EF] px-2 py-0.5 text-[10px] font-black text-[#0E5A46]">
                  Top: {topFeature.feature_label}
                </span>
              ) : null
            }
          >
            {features.length === 0 ? (
              <AnalyticsEmptyState
                icon={Activity}
                title="No feature events recorded yet"
                hint="Adoption will appear once students start using tests, PYQ, bookmarks and other features."
              />
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
                {features.map((feature) => {
                  const pct = numberValue(feature.adoption_pct);
                  const width = Math.max(2, Math.round((pct / maxFeaturePct) * 100));
                  return (
                    <div key={feature.feature_name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="truncate text-[#4A4A46]">
                          {feature.feature_label}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-[#7D7C76]">
                          {formatCount(feature.unique_users)} users · {pct}%
                        </span>
                      </div>
                      <AnalyticsProgressBar value={width} />
                    </div>
                  );
                })}
              </div>
            )}
          </AnalyticsCard>

          {/* Top active students */}
          <AnalyticsCard
            icon={Award}
            title="Top active students"
            subtitle="Tap a student to open their full profile and activity drawer"
            action={
              topUsers.length > 0 ? (
                <span className="rounded-full bg-[#F1EFEA] px-2 py-0.5 text-[10px] font-black text-[#7D7C76]">
                  {formatCount(topUsers.length)} students
                </span>
              ) : null
            }
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#AAA8A1]" />
                <input
                  id="admin-growth-student-search"
                  name="adminGrowthStudentSearch"
                  type="text"
                  aria-label="Search students by name, email or district"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search by name, email or district…"
                  className="w-full rounded-xl border-[0.75px] border-[#E8E5DF] bg-white py-2 pl-9 pr-3 text-xs text-[#111110] outline-none transition-colors placeholder:text-[#AAA8A1] focus:border-[#0E5A46]"
                />
              </label>
              {!searchQuery && filteredUsers.length > 10 ? (
                <button
                  type="button"
                  onClick={() => setShowAllUsers((value) => !value)}
                  className="self-start rounded-lg bg-[#F1EFEA] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wide text-[#4A4A46] transition-colors hover:bg-[#E8E5DF] sm:self-auto"
                >
                  {showAllUsers ? "Show top 10" : `Show all ${filteredUsers.length}`}
                </button>
              ) : null}
            </div>

            {visibleUsers.length === 0 ? (
              <AnalyticsEmptyState
                icon={Users}
                title={searchQuery ? `No students match "${searchQuery}"` : "No student activity yet"}
                hint={
                  searchQuery
                    ? "Try a different name, email or district."
                    : "Students will appear here once they start practising."
                }
              />
            ) : (
              <div className="mt-3 divide-y divide-[#F1EFEA]">
                {visibleUsers.map((user, index) => (
                  <button
                    key={user.user_id}
                    type="button"
                    onClick={() => onSelectUser?.(user.user_id)}
                    className="group flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-[#FAF9F7]/70 cursor-pointer"
                  >
                    <span className="w-6 shrink-0 text-center text-[10px] font-mono font-bold text-[#AAA8A1]">
                      #{index + 1}
                    </span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF2EF] text-[10px] font-black text-[#0E5A46]">
                      {initials(user.user_name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-[#111110]">
                          {user.user_name || "Student"}
                        </p>
                        <span className="hidden shrink-0 items-center gap-0.5 rounded-full bg-[#F1EFEA] px-1.5 py-0.5 text-[9px] font-bold text-[#7D7C76] sm:inline-flex">
                          {user.platform === "android" ? (
                            <Smartphone className="h-2.5 w-2.5" />
                          ) : (
                            <Globe className="h-2.5 w-2.5" />
                          )}
                          {user.platform === "android" ? "Android" : "Web"}
                        </span>
                      </div>
                      <p className="truncate text-[10px] font-medium text-[#AAA8A1]">
                        {user.district || "District not set"} ·{" "}
                        <Clock className="mb-0.5 inline h-2.5 w-2.5" />{" "}
                        {formatLastActive(user.last_active)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-black tabular-nums text-[#111110]">
                        {formatCount(user.total_attempts)}
                      </p>
                      <p className="text-[9px] font-bold uppercase tracking-wide text-[#AAA8A1]">
                        attempts
                      </p>
                    </div>
                    <div className="hidden w-14 shrink-0 text-right sm:block">
                      <p className="text-xs font-black tabular-nums text-[#0E5A46]">
                        {user.avg_score !== null ? `${Number(user.avg_score).toFixed(1)}%` : "—"}
                      </p>
                      <p className="text-[9px] font-bold uppercase tracking-wide text-[#AAA8A1]">
                        avg score
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#E6E3DC] transition-colors group-hover:text-[#0E5A46]" />
                  </button>
                ))}
              </div>
            )}
          </AnalyticsCard>
        </>
      )}
    </div>
  );
};

export default AdminUserActivitySection;
