import * as React from "react";
import {
  Users,
  ChevronRight,
  ArrowUpRight,
  Timer,
  Database,
  AlertCircle,
} from "lucide-react";
import { UserProfile, UserQuestionsStore } from "../../types";
import {
  fetchRegisteredUsers,
  getLocalUsersDirectory,
  fetchRegisteredUserCounts,
  subscribeToProfilesChanges,
} from "../../utils/userManagementStorage";
import { supabase } from "../../lib/supabase";
import { motion } from "motion/react";
import { springs, motionGate } from "../../lib/motion-tokens";
import { AdminAnimatedNumber } from "./AdminAnimatedNumber";
import { ListRowSkeleton } from "./AdminSkeletonLoaders";
import { getTotalDisplayCount } from "../../utils/questionsStorage";
import { AdminLiveUserPulseStrip } from "./AdminLiveUserPulseStrip";

interface AdminDashboardSectionProps {
  onNavigateSection?: (
    section:
      | "dashboard"
      | "analytics"
      | "activity"
      | "curriculum"
      | "questions"
      | "users"
      | "banners"
      | "news"
      | "messages"
      | "tests"
      | "health"
      | "ai-api"
      | "battle"
      | "reports"
      | "doubts"
  ) => void;
  onSelectUser?: (user: UserProfile) => void;
  onOpenQARunner?: () => void;
  questionsStore?: UserQuestionsStore;
}

export const AdminDashboardSection: React.FC<AdminDashboardSectionProps> = ({
  onNavigateSection,
  onSelectUser,
  questionsStore,
}) => {
  const [users, setUsers] = React.useState<UserProfile[]>([]);
  const [userTotalCount, setUserTotalCount] = React.useState<number>(0);
  const [platformCounts, setPlatformCounts] = React.useState<{
    android: number;
    web: number;
    unknown: number;
  } | null>(null);
  const [cloudQuestionsCount, setCloudQuestionsCount] = React.useState<number>(0);
  const [cloudSubjectsCount, setCloudSubjectsCount] = React.useState<number | null>(null);
  const [localSubjectCount, setLocalSubjectCount] = React.useState(0);
  const [localQuestionCount, setLocalQuestionCount] = React.useState(0);
  const [liveTestsCount, setLiveTestsCount] = React.useState(0);
  const [pyqPapersCount, setPyqPapersCount] = React.useState(0);
  const [pendingReportsCount, setPendingReportsCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [refreshTrigger, setRefreshTrigger] = React.useState(0);

  const [dashboardLoadWarning, setDashboardLoadWarning] = React.useState<string | null>(null);
  const [cloudQuestionsAvailable, setCloudQuestionsAvailable] = React.useState(false);

  // Live-refresh dashboard data when profiles change elsewhere (new signup, premium, role).
  // Throttled inside subscribeToProfilesChanges so last-active pings don't storm refetches.
  React.useEffect(() => {
    return subscribeToProfilesChanges(() => setRefreshTrigger((prev) => prev + 1));
  }, []);

  React.useEffect(() => {
    let mounted = true;
    const loadData = async () => {
      setLoading(true);
      try {
        const [usersRes, fetchedUserCounts, liveTestsRes, pyqRes, questionsRes, subjectsRes, reportsRes] =
          await Promise.allSettled([
            fetchRegisteredUsers(undefined, 120),
            fetchRegisteredUserCounts(),
            supabase.from("live_tests").select("id", { count: "exact", head: true }),
            supabase.from("pyq_papers").select("id", { count: "exact", head: true }),
            supabase.from("questions").select("id", { count: "exact", head: true }).is("deleted_at", null),
            supabase.from("subjects").select("id", { count: "exact", head: true }),
            supabase.from("question_reports").select("id", { count: "exact", head: true }).or("status.eq.pending,status.is.null"),
          ]);

        if (!mounted) return;

        const failedSections: string[] = [];

        if (usersRes.status === "fulfilled" && Array.isArray(usersRes.value?.users)) {
          setUsers(usersRes.value.users);
        } else {
          failedSections.push("recent students");
          setUsers((prev) => (prev.length > 0 ? prev : getLocalUsersDirectory()));
        }

        if (
          fetchedUserCounts.status === "fulfilled" &&
          typeof fetchedUserCounts.value?.totalRegistered === "number"
        ) {
          setUserTotalCount(fetchedUserCounts.value.totalRegistered);
          if (
            typeof fetchedUserCounts.value.androidRegistered === "number" &&
            typeof fetchedUserCounts.value.webRegistered === "number"
          ) {
            setPlatformCounts({
              android: fetchedUserCounts.value.androidRegistered,
              web: fetchedUserCounts.value.webRegistered,
              unknown: fetchedUserCounts.value.unknownRegistered || 0,
            });
          }
        } else {
          failedSections.push("student totals");
        }

        if (liveTestsRes.status === "fulfilled" && !liveTestsRes.value.error && typeof liveTestsRes.value.count === "number") {
          setLiveTestsCount(liveTestsRes.value.count);
        } else {
          failedSections.push("live tests");
        }

        if (pyqRes.status === "fulfilled" && !pyqRes.value.error && typeof pyqRes.value.count === "number") {
          setPyqPapersCount(pyqRes.value.count);
        } else {
          failedSections.push("PYQ papers");
        }

        if (questionsRes.status === "fulfilled" && !questionsRes.value.error && typeof questionsRes.value.count === "number") {
          setCloudQuestionsCount(questionsRes.value.count);
          setCloudQuestionsAvailable(true);
        } else {
          failedSections.push("questions");
        }

        if (subjectsRes.status === "fulfilled" && !subjectsRes.value.error && typeof subjectsRes.value.count === "number") {
          setCloudSubjectsCount(subjectsRes.value.count);
        } else {
          failedSections.push("subjects");
        }

        if (reportsRes.status === "fulfilled" && !reportsRes.value.error && typeof reportsRes.value.count === "number") {
          setPendingReportsCount(reportsRes.value.count);
        } else {
          failedSections.push("reports");
        }

        setDashboardLoadWarning(
          failedSections.length > 0
            ? `Some live counts could not refresh (${failedSections.join(", ")}); showing last known values.`
            : null
        );
      } catch (e) {
        console.error("Failed to load dashboard data", e);
        if (mounted) {
          setUsers((prev) => (prev.length > 0 ? prev : getLocalUsersDirectory()));
          setDashboardLoadWarning("Could not refresh live dashboard counts; showing last known values.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadData();
    return () => {
      mounted = false;
    };
  }, [refreshTrigger]);

  React.useEffect(() => {
    try {
      const store =
        questionsStore ??
        (() => {
          const raw = localStorage.getItem("economic_survey_user_questions_v2");
          return raw ? (JSON.parse(raw) as UserQuestionsStore) : undefined;
        })();
      if (!store) {
        setLocalSubjectCount(0);
        setLocalQuestionCount(0);
        return;
      }
      setLocalSubjectCount((store?.customSubjects || []).length);
      setLocalQuestionCount(getTotalDisplayCount(store));
    } catch {
      setLocalSubjectCount(0);
      setLocalQuestionCount(0);
    }
  }, [questionsStore, refreshTrigger]);

  const totalUsers = userTotalCount > 0 ? userTotalCount : users.length;
  const totalQuestionsDisplay = cloudQuestionsAvailable ? cloudQuestionsCount : localQuestionCount;
  const totalSubjectsDisplay = cloudSubjectsCount !== null ? cloudSubjectsCount : localSubjectCount;

  const recentUsers = React.useMemo(
    () =>
      [...users]
        .sort(
          (a, b) =>
            new Date(b.lastLoginAt || b.createdAt || 0).getTime() -
            new Date(a.lastLoginAt || a.createdAt || 0).getTime()
        )
        .slice(0, 5),
    [users]
  );

  const kpiCards = [
    {
      label: "Students",
      num: totalUsers,
      val: totalUsers.toLocaleString("en-IN"),
      icon: Users,
      tint: "text-[#111110]",
      bg: "bg-[#F1EFEA]",
      action: () => onNavigateSection?.("users"),
    },
    {
      label: "Questions",
      num: totalQuestionsDisplay,
      val: totalQuestionsDisplay.toLocaleString("en-IN"),
      icon: Database,
      tint: "text-[#0E5A46]",
      bg: "bg-[#EAF2EF]",
      action: () => onNavigateSection?.("curriculum"),
    },
    {
      label: "Tests & PYQ Papers",
      num: liveTestsCount + pyqPapersCount,
      val: (liveTestsCount + pyqPapersCount).toLocaleString("en-IN"),
      icon: Timer,
      tint: "text-[#0E5A46]",
      bg: "bg-[#EAF2EF]",
      action: () => onNavigateSection?.("tests"),
    },
    {
      label: "Pending Reports",
      num: pendingReportsCount,
      val: pendingReportsCount.toLocaleString("en-IN"),
      icon: AlertCircle,
      tint: pendingReportsCount > 0 ? "text-[#B8422B]" : "text-[#9E6312]",
      bg: pendingReportsCount > 0 ? "bg-[#FCEEEB]" : "bg-[#FBF2E1]",
      action: () => onNavigateSection?.("reports"),
    },
  ] as const;

  const quickLinks = [
    { label: "Syllabus", sec: "curriculum" as const },
    { label: "Students", sec: "users" as const },
    { label: "Tests", sec: "tests" as const },
    { label: "Doubts", sec: "reports" as const },
    { label: "Health", sec: "health" as const },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      <AdminLiveUserPulseStrip
        onNavigateSection={(section) => {
          if (section === "students" || section === "users" || section === "activity") {
            onNavigateSection?.("users");
            return;
          }
          if (section === "analytics") {
            onNavigateSection?.("analytics");
            return;
          }
          onNavigateSection?.("health");
        }}
      />

      {dashboardLoadWarning && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[18px] border-[0.75px] border-[#E8D5B0] bg-[#FBF2E1] px-4 py-2.5 text-xs font-medium text-[#9E6312]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
          <span>{dashboardLoadWarning}</span>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.button
              key={card.label}
              type="button"
              onClick={card.action}
              initial={motionGate.shouldAnimateRich() ? { opacity: 0, y: 12 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springs.gentle, delay: idx * 0.06 }}
              whileTap={{ scale: 0.985 }}
              className="group relative overflow-hidden text-left rounded-[22px] bg-[#FFFFFF] border-[0.75px] border-[#E8E5DF] p-[18px] sm:p-[22px] hover:border-[#D5D1C8] transition-[border-color,transform] duration-200 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className={`w-10 h-10 rounded-[14px] ${card.bg} ${card.tint} flex items-center justify-center shrink-0`}>
                  <Icon className="w-[18px] h-[18px]" strokeWidth={1.75} />
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#AAA8A1] group-hover:text-[#0E5A46] transition-colors" strokeWidth={1.75} />
              </div>
              <div className="mt-5">
                <p className="as-display-sm text-[#111110] tabular-nums">
                  <AdminAnimatedNumber value={card.num} />
                </p>
                <p className="mt-1.5 as-eyebrow text-[#7D7C76]">
                  {card.label}
                </p>
                {card.label === "Students" && platformCounts && (
                  <p className="mt-1.5 as-label-md text-[#7D7C76] tabular-nums">
                    {platformCounts.android.toLocaleString("en-IN")} App · {platformCounts.web.toLocaleString("en-IN")} Web
                  </p>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>

      {pendingReportsCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[22px] border-[0.75px] border-[#E8D5B0] bg-[#FBF2E1] p-4 sm:px-[22px]">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-[#9E6312] shrink-0 mt-0.5 sm:mt-0" strokeWidth={1.75} />
            <p className="as-body-sm font-medium text-[#9E6312]">
              <span className="tabular-nums font-semibold">{pendingReportsCount}</span> pending question report{pendingReportsCount > 1 ? "s" : ""} waiting for review.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection?.("reports")}
            className="h-9 px-4 rounded-full as-btn-primary as-label-md inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>Review Doubts</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {quickLinks.map((item) => (
          <button
            key={item.sec}
            type="button"
            onClick={() => onNavigateSection?.(item.sec)}
            className="min-h-[38px] px-3.5 rounded-full bg-[#FFFFFF] border-[0.75px] border-[#E8E5DF] hover:bg-[#F1EFEA] as-label-md text-[#4A4A46] hover:text-[#111110] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto hidden lg:inline as-label-md text-[#7D7C76] shrink-0 pl-2 tabular-nums">
          {totalSubjectsDisplay.toLocaleString("en-IN")} subjects
        </span>
      </div>

      <div className="bg-[#FFFFFF] rounded-[24px] border-[0.75px] border-[#E8E5DF] overflow-hidden">
            <div className="px-[22px] sm:px-6 py-4 border-b-[0.75px] border-[#F0EDE7] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="as-eyebrow text-[#7D7C76]">Directory</p>
                <h3 className="as-headline-sm text-[#111110] mt-0.5">Recent students</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection?.("users")}
                className="inline-flex items-center gap-1 min-h-[36px] px-3.5 rounded-full as-btn-secondary as-label-md cursor-pointer shrink-0"
              >
                View all
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="px-2 sm:px-3 py-2">
              {loading ? (
                <ListRowSkeleton count={5} />
              ) : recentUsers.length === 0 ? (
                <div className="py-12 text-center">
                  <div className="w-11 h-11 rounded-full bg-[#F1EFEA] text-[#7D7C76] flex items-center justify-center mx-auto">
                    <Users className="w-5 h-5" strokeWidth={1.6} />
                  </div>
                  <p className="mt-3 as-title-sm text-[#111110]">No students yet</p>
                  <p className="mt-1 as-body-sm text-[#7D7C76]">New registrations will appear here.</p>
                </div>
              ) : (
                <div className="divide-y-[0.75px] divide-[#F0EDE7]">
                  {recentUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => onSelectUser?.(user)}
                      className="w-full text-left flex items-center gap-3.5 px-3 py-3 rounded-[14px] hover:bg-[#FAF9F7] transition-colors cursor-pointer group"
                    >
                      <div className="w-10 h-10 rounded-full bg-[#F1EFEA] text-[#111110] flex items-center justify-center as-headline-sm text-sm shrink-0 uppercase">
                        {user.name?.slice(0, 1) || "S"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="as-title-md text-[#111110] truncate">
                          {user.name || "Unknown student"}
                        </p>
                        <p className="as-body-sm text-[#7D7C76] truncate">
                          {user.email || "No email"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(user.signupPlatform === "android" || user.signupPlatform === "web") && (
                          <span
                            className={`px-2 py-0.5 rounded-full as-eyebrow ${
 user.signupPlatform === "android"
 ? "bg-[#EAF2EF] text-[#093E30]"
 : "bg-[#F1EFEA] text-[#4A4A46]"
 }`}
                          >
                            {user.signupPlatform === "android" ? "App" : "Web"}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1.5 as-label-md px-2.5 py-0.5 rounded-full ${
 user.role === "admin"
 ? "bg-[#111110] text-[#FFFFFF]"
 : user.status === "blocked"
 ? "bg-[#FCEEEB] text-[#B8422B]"
 : "bg-[#EAF2EF] text-[#093E30]"
 }`}
                        >
                          {user.role !== "admin" && user.status !== "blocked" && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1F8A68]" aria-hidden="true" />
                          )}
                          {user.role === "admin" ? "Admin" : user.status === "blocked" ? "Blocked" : "Active"}
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#AAA8A1] group-hover:text-[#111110] transition-colors" strokeWidth={1.75} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
    </div>
  );
};

export default AdminDashboardSection;
