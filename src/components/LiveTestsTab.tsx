import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { LiveTest, LiveTestSubmission, MCQSession, ActiveTab, UserProfile } from "../types";
import { ConfirmDialog } from "./admin/ConfirmDialog";
import {
  fetchLiveTests,
  fetchLiveTestSubmissions,
  subscribeToLiveTests,
  deleteLiveTest,
} from "../utils/liveTestStorage";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { navigateInApp } from "../utils/routeNavigation";
import { isNativePlatform } from "../utils/mobileAuthService";
import {
  Play,
  Clock,
  Award,
  CheckCircle2,
  ShieldCheck,
  Radio,
  Trophy,
  ArrowLeft,
  HelpCircle,
  RefreshCw,
  Layers,
  Calendar,
  AlertCircle,
  Check,
  Edit2,
  Trash2,
  Share2,
  Medal,
  Zap,
  Crown,
  Lock,
} from "lucide-react";
import ShareModal, { ShareData } from "./ShareModal";
import { buildLiveTestShareData } from "../utils/shareService";
import { CoachingHierarchySection } from "./CoachingHierarchySection";
import { isFeatureVipLocked, isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { canAccess, consumeFeatureQuota, applyTestHistoryRetentionFilter, isUserActivePremium } from "../services/payment/featureAccessService";
import { FeatureAccessDeniedCard } from "./payment/FeatureAccessDeniedCard";
import { showAppToast } from "../utils/adminToast";
import { useBackHandler } from "../hooks/useBackHandler";

interface LiveTestsTabProps {
  onStartSession: (session: MCQSession) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
  userProfile?: UserProfile | null;
}

export const LiveTestsTab: React.FC<LiveTestsTabProps> = ({
  onStartSession,
  onNavigateTab,
  onBack,
  isAdmin = false,
  onOpenAdminManage,
  userProfile,
}) => {
  const isVipUser = isUserActivePremium(userProfile);
  const mockTestsAccess = canAccess("mock_tests", userProfile);
  const [tests, setTests] = React.useState<LiveTest[]>([]);
  const [submissions, setSubmissions] = React.useState<LiveTestSubmission[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Subtabs & State
  const [activeSubTab, setActiveSubTab] = React.useState<"live" | "series" | "results" | "leaderboard">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("coaching") || params.get("coachingId") || params.get("subtab") === "series") {
        return "series";
      }
    }
    return "live";
  });
  const [fetchingTestId, setFetchingTestId] = React.useState<string | null>(null);
  const [leaderboardFilterTestId, setLeaderboardFilterTestId] = React.useState<string>("all");
  const [vipEnabled, setVipEnabled] = React.useState<boolean>(() => isVipProgramEnabled());
  const [pendingDeleteLiveTestId, setPendingDeleteLiveTestId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const sync = () => setVipEnabled(isVipProgramEnabled());
    window.addEventListener("disha_monetization_updated", sync);
    return () => window.removeEventListener("disha_monetization_updated", sync);
  }, []);

  // Sync subtab from URL on popstate
  React.useEffect(() => {
    const handleUrlSync = () => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("coaching") || params.get("coachingId") || params.get("subtab") === "series") {
          setActiveSubTab("series");
        }
      }
    };
    window.addEventListener("popstate", handleUrlSync);
    return () => window.removeEventListener("popstate", handleUrlSync);
  }, []);

  // Share Modal State
  const [shareModalConfig, setShareModalConfig] = React.useState<{ isOpen: boolean; data: ShareData }>({
    isOpen: false,
    data: { title: "", url: "" },
  });

  useBackHandler(activeSubTab !== "live", () => setActiveSubTab("live"));
  useBackHandler(Boolean(pendingDeleteLiveTestId), () => setPendingDeleteLiveTestId(null));
  useBackHandler(shareModalConfig.isOpen, () =>
    setShareModalConfig((prev) => ({ ...prev, isOpen: false }))
  );

  const handleShareLiveTest = (test: LiveTest) => {
    triggerHaptic("light");
    setShareModalConfig({
      isOpen: true,
      data: buildLiveTestShareData(test),
    });
  };

  React.useEffect(() => {
    setIsLoading(true);

    const unsubTests = subscribeToLiveTests((testsData) => {
      setTests(testsData.filter((t) => t.status !== "draft"));
      setIsLoading(false);
    });

    fetchLiveTestSubmissions().then((subsData) => {
      setSubmissions(subsData);
    });

    return () => {
      unsubTests();
    };
  }, []);

  // Audit P1-11: ticking clock so start/end windows are honoured in the UI
  // without waiting for a data refresh (previously the memo only re-ran when
  // `tests` changed, so expired tests stayed startable/listable forever and
  // upcoming tests could be started before their startTime).
  const [nowTick, setNowTick] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);

  const getLiveTestStartState = React.useCallback((t: LiveTest, nowMs: number): "upcoming" | "open" | "ended" => {
    if (t.endTime && new Date(t.endTime).getTime() <= nowMs) return "ended";
    if (t.startTime) {
      return new Date(t.startTime).getTime() > nowMs ? "upcoming" : "open";
    }
    return t.status === "live" ? "open" : "upcoming";
  }, []);

  const formatTestStartTime = (test: LiveTest): string => {
    if (!test.startTime) return "";
    const d = new Date(test.startTime);
    return Number.isNaN(d.getTime())
      ? test.startTime
      : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  // Live and Upcoming Tests — also exclude tests whose endTime has already passed (BUG-08)
  const liveAndUpcoming = React.useMemo(() => {
    return tests.filter((t) => {
      if (t.status !== "live" && t.status !== "upcoming") return false;
      if (getLiveTestStartState(t, nowTick) === "ended") return false;
      return true;
    });
  }, [tests, nowTick, getLiveTestStartState]);

  // Check if test was attempted
  const getTestSubmission = (testId: string) => {
    return submissions.find((s) => s.testId === testId);
  };

  // Derive Global Leaderboard Entries (Purely authentic submissions, zero mock benchmarks)
  const leaderboardEntries = React.useMemo(() => {
    const realEntries = submissions
      .filter((s) => leaderboardFilterTestId === "all" || s.testId === leaderboardFilterTestId)
      .map((s) => ({
        id: s.submissionId,
        userName: s.userName || "Aspirant",
        testTitle: s.testTitle,
        score: s.score,
        totalMarks: s.totalMarks,
        accuracy: s.accuracy,
        timeSpentSeconds: s.timeSpentSeconds,
        isCurrentUser: userProfile?.id ? s.userId === userProfile.id : false,
      }));

    realEntries.sort((a, b) => b.score - a.score || a.timeSpentSeconds - b.timeSpentSeconds);

    return realEntries.map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
  }, [submissions, leaderboardFilterTestId, userProfile?.id]);

  // Premium summary strip (real counts only, derived from the same window logic)
  const openTestCount = React.useMemo(
    () => liveAndUpcoming.filter((t) => getLiveTestStartState(t, nowTick) === "open").length,
    [liveAndUpcoming, nowTick, getLiveTestStartState]
  );
  const upcomingTestCount = Math.max(0, liveAndUpcoming.length - openTestCount);

  // Start Exam Session with question resolution
  const handleStartLiveTest = async (test: LiveTest) => {
    if (fetchingTestId) return;

    // Audit P1-11: never start before startTime (or while status is still
    // upcoming), and never start after endTime — regardless of UI state.
    const startState = getLiveTestStartState(test, Date.now());
    if (startState === "upcoming") {
      const when = formatTestStartTime(test);
      showAppToast(when ? `This test starts at ${when}. Please come back then.` : "This test is not live yet. Please come back later.", "error");
      return;
    }
    if (startState === "ended") {
      showAppToast("This test has already ended.", "error");
      return;
    }

    // Check if mock test is VIP locked via central featureAccessService
    const access = canAccess("mock_tests", userProfile);
    if (!access.allowed) {
      triggerHaptic("warning");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("disha_open_premium_modal", {
            detail: {
              trigger: "mock_tests",
              title: "VIP Mock Test Locked",
              message: access.message || "This live mock test is reserved for VIP Pass members.",
            },
          })
        );
      }
      return;
    }

    triggerHaptic("light");
    playClickSound();

    setFetchingTestId(test.id);

    try {
      const isCompleteQ = (q: any) =>
        Boolean(q && (q.text || q.question) && Array.isArray(q.options) && q.options.length >= 2);

      let rawQuestions: any[] = [];

      // 1. Direct questions on test object
      if (Array.isArray(test.questions) && test.questions.length > 0) {
        rawQuestions = test.questions.filter(isCompleteQ);
      }

      // 2. Fetch from DB if empty
      if (rawQuestions.length === 0) {
        const { fetchMCQsByLiveTest } = await import("../utils/liveTestStorage");
        const fetched = await fetchMCQsByLiveTest(test.id);
        if (fetched && fetched.length > 0) {
          rawQuestions = fetched.filter(isCompleteQ);
        }
      }

      // 3. Fallback to candidate IDs from user questions store
      if (rawQuestions.length === 0) {
        const candidateIds = [
          ...(Array.isArray(test.questions) ? test.questions.map((q: any) => (typeof q === "string" ? q : q?.id)) : []),
          ...(Array.isArray((test as any).questionIds) ? (test as any).questionIds : []),
        ].filter(Boolean);

        if (candidateIds.length > 0) {
          const { loadUserQuestionsStore } = await import("../utils/questionsStorage");
          const store = loadUserQuestionsStore();
          const allQs = [...(store.customQuestions || []), ...(store.cloudCacheQuestions || [])];
          const qMap = new Map(allQs.map((q) => [q.id, q]));
          const matched = candidateIds.map((id) => qMap.get(id)).filter(isCompleteQ);
          if (matched.length > 0) {
            rawQuestions = matched;
          }
        }
      }

      if (rawQuestions.length === 0) {
        showAppToast("Questions for this test are not available right now. Please try again later.", "error");
        return;
      }

      if (!isUserActivePremium(userProfile)) {
        const todayStamp = new Date().toISOString().slice(0, 10);
        await consumeFeatureQuota("mock_tests", 1, userProfile, `mock_${test.id}_${todayStamp}`);
      }

      const extraQs = rawQuestions.map((q, idx) => ({
        ...q,
        id: q.id || `live_${test.id}_q_${idx}`,
      }));
      const questionIds = extraQs.map((q) => q.id);

      onStartSession({
        title: test.title,
        subtitle: `${test.examCategory || "Practice"} • Live Mock Test`,
        questionIds: questionIds,
        source: "full-exam",
        testType: "live",
        isLiveTest: true,
        liveTestDetails: test,
        isTestMode: true,
        isExamSimulation: true,
        timeLimitMinutes: test.durationMinutes || 120,
        marksPerQuestion: test.marksPerQuestion || 2,
        negativeMarking: test.negativeMarking ?? 0.66,
        extraQuestions: extraQs,
        testId: test.id,
      });
    } catch (e) {
      console.error("Failed to start live test session:", e);
      showAppToast("Could not start this test right now. Please check your connection and try again.", "error");
    } finally {
      setFetchingTestId(null);
    }
  };

  return (
    <div
      className="flex flex-col w-full min-h-screen bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none antialiased pb-32"
      id="tests-hub-mobile-view"
    >
      <header className="sticky top-0 md:top-14 z-30 bg-white/95 dark:bg-ink-900/95 backdrop-blur-md border-b border-slate-200 dark:border-ink-600 shadow-card transition-colors pt-[env(safe-area-inset-top,0px)] md:pt-0">
        <div className="px-3.5 sm:px-4 lg:px-8 py-2.5 min-h-[60px] flex items-center justify-between gap-3 max-w-6xl mx-auto w-full">
          {/* Back & Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            {(onBack || onNavigateTab) && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  if (onBack) onBack();
                  else onNavigateTab?.("home");
                }}
                className="md:hidden w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200/80 dark:hover:bg-ink-700 flex items-center justify-center text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 shadow-xs active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Back to home"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-[17px] sm:text-xl font-extrabold text-slate-900 dark:text-slate-50 leading-tight truncate tracking-tight">
                  Live Tests &amp; Test Series
                </h1>
                {liveAndUpcoming.some((t) => getLiveTestStartState(t, nowTick) === "open") ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 dark:bg-red-500/15 border border-red-500/30 text-[11px] font-bold text-red-700 dark:text-red-400 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                    LIVE
                  </span>
                ) : liveAndUpcoming.length > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/30 text-[11px] font-bold text-disha-purple dark:text-disha-purple-light shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light" />
                    UPCOMING
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold leading-none mt-1 truncate ">
                Official RPSC &amp; RSMSSB Simulation · All-Rajasthan Merit
              </p>
            </div>
          </div>

          {/* Admin Create Action */}
          {isAdmin && onOpenAdminManage && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onOpenAdminManage();
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-xs shadow-sm active:scale-95 transition-ui cursor-pointer shrink-0 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <Zap size={14} className="fill-current" />
              <span>+ Create</span>
            </button>
          )}
        </div>
        <div aria-hidden="true" className="h-[3px] bg-gradient-to-r from-disha-purple via-disha-purple-light to-disha-gold" />
      </header>

      {/* ── MAIN CONTENT CONTAINER ────────────────────────────────────────── */}
      <main className="p-3.5 sm:p-4 lg:px-8 space-y-3.5 max-w-6xl mx-auto w-full">
        {/* ── 2. NAVIGATION TABS (PILL BAR) ─────────────────────────────────── */}
        <nav
          aria-label="Exam Portal Sections"
          role="tablist"
          className="p-1 bg-slate-100 dark:bg-ink-700 rounded-2xl flex items-center border border-slate-200 dark:border-ink-600 shadow-card"
        >
          {/* Tab 1: Live Tests */}
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "live"}
            onClick={() => {
              triggerHaptic("light");
              playClickSound();
              setActiveSubTab("live");
            }}
            className={`flex-1 py-2 sm:py-2.5 rounded-xl text-[12px] font-bold transition-ui flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 activeSubTab === "live"
 ? "bg-disha-purple text-white shadow-sm border border-disha-purple-light/40"
 : "text-slate-500 dark:text-slate-400 hover:text-disha-purple dark:hover:text-disha-purple-light"
 }`}
          >
            <Radio size={15} className={activeSubTab === "live" ? "text-amber-300" : "text-slate-400 dark:text-slate-500"} />
            <span>Live Tests</span>
            {liveAndUpcoming.length > 0 && (
              <span
                className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[11px] font-extrabold tabular-nums ${
 activeSubTab === "live"
 ? "bg-white/20 text-white"
 : "bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light"
 }`}
              >
                {liveAndUpcoming.length}
              </span>
            )}
          </button>

          {/* Tab 2: Test Series */}
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "series"}
            onClick={() => {
              triggerHaptic("light");
              playClickSound();
              if (onNavigateTab) {
                onNavigateTab("test_series");
              } else {
                setActiveSubTab("series");
              }
            }}
            className={`flex-1 py-2 sm:py-2.5 rounded-xl text-[12px] font-bold transition-ui flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 activeSubTab === "series"
 ? "bg-disha-purple text-white shadow-sm border border-disha-purple-light/40"
 : "text-slate-500 dark:text-slate-400 hover:text-disha-purple dark:hover:text-disha-purple-light"
 }`}
          >
            <Layers size={15} className={activeSubTab === "series" ? "text-amber-300" : "text-slate-400 dark:text-slate-500"} />
            <span>Test Series</span>
          </button>

          {/* Tab 3: Scores */}
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "results"}
            onClick={() => {
              triggerHaptic("light");
              playClickSound();
              setActiveSubTab("results");
            }}
            className={`flex-1 py-2 sm:py-2.5 rounded-xl text-[12px] font-bold transition-ui flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 activeSubTab === "results"
 ? "bg-disha-purple text-white shadow-sm border border-disha-purple-light/40"
 : "text-slate-500 dark:text-slate-400 hover:text-disha-purple dark:hover:text-disha-purple-light"
 }`}
          >
            <Award size={15} className={activeSubTab === "results" ? "text-amber-300" : "text-slate-400 dark:text-slate-500"} />
            <span>Scores</span>
            {submissions.length > 0 && (
              <span
                className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[11px] font-extrabold tabular-nums ${
 activeSubTab === "results"
 ? "bg-white/20 text-white"
 : "bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light"
 }`}
              >
                {submissions.length}
              </span>
            )}
          </button>

          {/* Tab 4: Ranks */}
          <button
            type="button"
            role="tab"
            aria-selected={activeSubTab === "leaderboard"}
            onClick={() => {
              triggerHaptic("light");
              playClickSound();
              setActiveSubTab("leaderboard");
            }}
            className={`flex-1 py-2 sm:py-2.5 rounded-xl text-[12px] font-bold transition-ui flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 activeSubTab === "leaderboard"
 ? "bg-disha-purple text-white shadow-sm border border-disha-purple-light/40"
 : "text-slate-500 dark:text-slate-400 hover:text-disha-purple dark:hover:text-disha-purple-light"
 }`}
          >
            <Trophy size={15} className={activeSubTab === "leaderboard" ? "text-amber-300" : "text-slate-400 dark:text-slate-500"} />
            <span>Ranks</span>
          </button>
        </nav>

        {/* ── 3. LIVE TESTS TAB CONTENT ───────────────────────────────────── */}
        {activeSubTab === "live" && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {isLoading ? (
              <div className="md:col-span-2 xl:col-span-3 p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-card">
                <RefreshCw size={24} className="text-disha-purple animate-spin mb-2.5" />
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">
                  Syncing Live Tests...
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Fetching official examination schedules
                </p>
                <div aria-hidden="true" className="mt-4 flex w-full max-w-xs flex-col gap-2">
                  <div className="disha-shimmer h-3 rounded-full bg-slate-100 dark:bg-ink-700" />
                  <div className="disha-shimmer h-3 w-2/3 rounded-full bg-slate-100 dark:bg-ink-700 mx-auto" />
                </div>
              </div>
            ) : liveAndUpcoming.length === 0 ? (
              <div className="md:col-span-2 xl:col-span-3 relative overflow-hidden px-5 py-8 sm:p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-card">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-disha-purple via-disha-purple-light to-disha-gold" />
                <div className="w-14 h-14 rounded-[18px] bg-disha-purple/10 dark:bg-disha-purple/15 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-3 border border-disha-purple/20 dark:border-disha-purple-light/30">
                  <Radio size={24} />
                </div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-50 mb-1">
                  No Active Live Tests Scheduled
                </h3>
                <p className="text-slate-500 dark:text-slate-400 text-[13px] mb-3.5 max-w-sm leading-relaxed">
                  No live test is currently scheduled. Prepare with comprehensive Test Series or check back shortly for upcoming official sessions.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5 mb-4">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <Clock size={12} className="text-disha-purple dark:text-disha-purple-light" /> Timed Sessions
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <AlertCircle size={12} className="text-red-600 dark:text-red-400" /> 1/3 Negative Marking
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <ShieldCheck size={12} className="text-emerald-600 dark:text-emerald-400" /> 5th Option (E)
                  </span>
                </div>
                <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setActiveSubTab("series");
                    }}
                    className="disha-btn-primary flex-1 justify-center cursor-pointer"
                  >
                    <Layers size={15} className="text-amber-300" />
                    <span>Explore Test Series</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab?.("pyq_vault");
                    }}
                    className="disha-btn-secondary flex-1 justify-center cursor-pointer"
                  >
                    PYQ Vault Practice
                  </button>
                </div>
                {isAdmin && (
                  <p className="mt-3.5 text-[11px] font-medium text-disha-gold-deep dark:text-disha-gold bg-disha-gold/10 dark:bg-disha-gold/10 border border-disha-gold/30 rounded-xl px-3 py-2 max-w-xs leading-relaxed">
                    Admin: कोई Live Test scheduled नहीं है। ऊपर Manage बटन से नया test बनाकर Live स्थिति में publish करें — cloud save सफल होने पर ही students को दिखेगा।
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="md:col-span-2 xl:col-span-3 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 px-3.5 py-2.5 shadow-card">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {openTestCount} Open Now
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-disha-purple/10 border border-disha-purple/25 dark:border-disha-purple-light/30 px-2.5 py-1 text-[11px] font-bold text-disha-purple dark:text-disha-purple-light">
                    <Calendar size={12} />
                    {upcomingTestCount} Upcoming
                  </span>
                  <span className="ml-auto text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                    {liveAndUpcoming.length} Live Tests
                  </span>
                </div>
              {liveAndUpcoming.map((test, index) => {
                const existingSub = getTestSubmission(test.id);
                const questionCount = test.questionCount || (test.questions ? test.questions.length : 0);
                const durationMinutes = test.durationMinutes || 120;
                const totalMarks = test.totalMarks || 200;
                const negMark = test.negativeMarking ? `-${test.negativeMarking}` : "-0.33";
                const isTestLocked = !mockTestsAccess.allowed;
                const isUpcomingTest = getLiveTestStartState(test, nowTick) === "upcoming";

                return (
                  <article
                    key={test.id}
                    className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 shadow-card hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-ui flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2.5">
                      {/* Top Badges Row */}
                      <div className="flex items-start justify-between gap-2">
                        <span className="bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/15 dark:text-disha-purple-light text-[11px] font-bold px-2.5 py-1 rounded-lg border border-disha-purple/25 dark:border-disha-purple-light/35 truncate max-w-[55%]">
                          {test.examCategory || "General Exam"}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div
                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${
                              isUpcomingTest
                                ? "bg-disha-purple/10 dark:bg-disha-purple/15 border-disha-purple/30 dark:border-disha-purple-light/35 text-disha-purple dark:text-disha-purple-light"
                                : "bg-red-500/10 dark:bg-red-500/15 border-red-500/30 text-red-700 dark:text-red-400"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${isUpcomingTest ? "bg-disha-purple dark:bg-disha-purple-light" : "bg-red-500"}`} />
                            {isUpcomingTest ? "UPCOMING" : "LIVE"}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleShareLiveTest(test)}
                            className="w-10 h-10 -my-1 rounded-xl bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple hover:text-white transition-ui cursor-pointer border border-slate-200 dark:border-ink-600 active:scale-95 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                            title="Share Test"
                            aria-label="Share test"
                          >
                            <Share2 size={16} />
                          </button>
                        </div>
                      </div>

                      {/* Access + Option E Meta Row */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 bg-disha-purple/[0.07] dark:bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold px-2 py-0.5 rounded-md border border-disha-purple/20 dark:border-disha-purple-light/25">
                          <ShieldCheck size={12} className="text-disha-gold-deep dark:text-disha-gold" />
                          Option E
                        </span>
                        {isTestLocked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-disha-gold/15 dark:bg-disha-gold/15 border border-disha-gold/40 text-disha-gold-deep dark:text-disha-gold text-[11px] font-extrabold">
                            <Lock size={11} />
                            VIP PASS
                          </span>
                        ) : isVipUser ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-disha-gold/15 dark:bg-disha-gold/15 border border-disha-gold/40 text-disha-gold-deep dark:text-disha-gold text-[11px] font-extrabold">
                            VIP UNLOCKED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 dark:bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-extrabold">
                            FREE DEMO
                          </span>
                        )}
                      </div>

                      {/* Title & Instructions */}
                      <div>
                        <h3 className="text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-slate-50 leading-snug font-hindi">
                          {test.title}
                        </h3>
                        {test.hindiTitle && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-hindi mt-0.5 line-clamp-1">
                            {test.hindiTitle}
                          </p>
                        )}
                        {test.instructions && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 line-clamp-2 leading-relaxed">
                            {test.instructions}
                          </p>
                        )}

                        {/* RPSC 5th Option Rule Notice */}
                        <div className="mt-2 p-2.5 rounded-xl bg-disha-purple/[0.06] dark:bg-disha-purple/10 border border-disha-purple/15 dark:border-disha-purple-light/20 text-[11px] leading-relaxed text-slate-700 dark:text-slate-200 flex items-start gap-1.5">
                          <AlertCircle size={14} className="shrink-0 text-disha-purple dark:text-disha-purple-light mt-0.5" />
                          <div>
                            <strong className="text-disha-purple dark:text-disha-purple-light">RPSC Option E Rule:</strong> If you do not wish to attempt a question, select Option E ('Unattempted'). Leaving it blank deducts {negMark} marks, and leaving &gt;10% blank results in disqualification.
                          </div>
                        </div>
                      </div>

                      {/* Stats Micro-Cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 text-center pt-1">
                        <div className="bg-slate-100/60 dark:bg-ink-900 p-2 rounded-xl border border-slate-200 dark:border-ink-600 flex flex-col items-center justify-center">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 ">
                            Questions
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
                            {questionCount}
                          </span>
                        </div>

                        <div className="bg-slate-100/60 dark:bg-ink-900 p-2 rounded-xl border border-slate-200 dark:border-ink-600 flex flex-col items-center justify-center">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 ">
                            Duration
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
                            {durationMinutes}m
                          </span>
                        </div>

                        <div className="bg-slate-100/60 dark:bg-ink-900 p-2 rounded-xl border border-slate-200 dark:border-ink-600 flex flex-col items-center justify-center">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 ">
                            Marks
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums mt-0.5">
                            {totalMarks}
                          </span>
                        </div>

                        <div className="bg-slate-100/60 dark:bg-ink-900 p-2 rounded-xl border border-slate-200 dark:border-ink-600 flex flex-col items-center justify-center">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 ">
                            Negative
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-red-700 dark:text-red-400 tabular-nums mt-0.5">
                            {negMark}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Area */}
                    <div className="space-y-2 pt-1 border-t border-slate-200/70 dark:border-ink-600/70">
                      {isUpcomingTest ? (
                        <button
                          type="button"
                          disabled
                          className="w-full bg-slate-200 dark:bg-slate-700/60 text-slate-500 dark:text-slate-300 py-2.5 px-4 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 border border-slate-300/60 dark:border-slate-600/40 cursor-not-allowed min-h-[44px]"
                        >
                          <span>{formatTestStartTime(test) ? `Starts ${formatTestStartTime(test)}` : "Not Started Yet"}</span>
                        </button>
                      ) : existingSub ? (
                        <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50 rounded-xl flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 block">
                              ALREADY ATTEMPTED
                            </span>
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-50 mt-0.5 tabular-nums">
                              Score: {existingSub.score}/{existingSub.totalMarks} ({existingSub.accuracy.toFixed(0)}%)
                            </p>
                          </div>
                          <button
                            onClick={() => handleStartLiveTest(test)}
                            className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg shadow-xs active:scale-95 transition-ui cursor-pointer shrink-0"
                          >
                            Re-attempt
                          </button>
                        </div>
                      ) : isTestLocked && vipEnabled ? (
                        <button
                          onClick={() => {
                            triggerHaptic("medium");
                            if (typeof window !== "undefined") {
                              window.dispatchEvent(
                                new CustomEvent("disha_open_premium_modal", {
                                  detail: {
                                    trigger: "mock_tests",
                                    title: "VIP Mock Test Locked",
                                    message: "This test is reserved for VIP Pass members. Upgrade now to unlock all full-length tests!",
                                  },
                                })
                              );
                            }
                          }}
                          className="w-full bg-disha-gold hover:bg-disha-gold-deep active:scale-[0.99] text-ink-900 py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 border border-disha-gold-deep/40 shadow-md shadow-disha-gold/25 transition-ui duration-150 cursor-pointer min-h-[48px]"
                        >
                          <Lock size={16} />
                          <span>Unlock with VIP Pass</span>
                          <Crown size={14} className="text-ink-900/70" />
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStartLiveTest(test)}
                          className="w-full bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] text-white py-2.5 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 border border-disha-purple-light/40 shadow-md shadow-disha-purple/25 transition-ui duration-150 cursor-pointer min-h-[48px] group"
                        >
                          {fetchingTestId === test.id ? (
                            <RefreshCw size={16} className="animate-spin text-amber-300" />
                          ) : (
                            <Play size={16} fill="currentColor" className="text-amber-300 group-hover:scale-110 transition-transform" />
                          )}
                          <span>{fetchingTestId === test.id ? "Preparing Exam Simulation..." : "Start Live Test"}</span>
                        </button>
                      )}

                      {/* Admin Tools */}
                      {isAdmin && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenAdminManage?.();
                            }}
                            className="flex-1 py-1.5 bg-slate-100 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light font-semibold rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-slate-200 dark:border-ink-600"
                          >
                            <Edit2 size={12} />
                            <span>Manage Test</span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDeleteLiveTestId(test.id);
                            }}
                            className="px-2.5 py-1.5 bg-red-500/10 dark:bg-red-500/15 hover:bg-red-500/20 text-red-700 dark:text-red-400 font-bold rounded-lg text-xs flex items-center justify-center gap-1 cursor-pointer border border-red-500/30"
                            title="Delete Live Test"
                          >
                            <Trash2 size={12} />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              </>
            )}

            {/* Official RPSC / RSSB Marking & 5th Option (E) Rules Table (webapp only) */}
            {!isNativePlatform() && (
            <section
              aria-label="Live Test Marking & 5th Option Rules"
              className="md:col-span-2 xl:col-span-3 relative overflow-hidden bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 pt-5 shadow-card space-y-3 select-text"
            >
              <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-disha-purple via-disha-purple-light to-disha-gold" />
              <div className="space-y-1.5">
                <h2 className="text-[15px] font-extrabold text-slate-900 dark:text-slate-50">
                  Live Mock Test &amp; RPSC 5th Option (E) Rules — Quick Guide
                </h2>
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  DishaPYQ Live Mock Tests follow official RPSC &amp; RSSB OMR/CBT exam guidelines with timed sessions, 1/3rd negative marking, All-Rajasthan merit ranking, and the mandatory 5th Option (E) rule for skipped questions so students build real exam accuracy before test day.
                </p>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-ink-600">
                <table className="w-full text-left border-collapse text-xs">
                  <caption className="sr-only">RPSC 5th Option E and Negative Marking Rules</caption>
                  <thead>
                    <tr className="bg-disha-purple/[0.07] dark:bg-disha-purple/15 border-b border-disha-purple/20 dark:border-disha-purple-light/25 text-disha-purple-deep dark:text-disha-purple-light">
                      <th scope="col" className="py-2 px-3 font-semibold">Response Type</th>
                      <th scope="col" className="py-2 px-3 font-semibold">Marks Impact</th>
                      <th scope="col" className="py-2 px-3 font-semibold">Exam Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-ink-600 text-slate-700 dark:text-slate-200">
                    <tr>
                      <th scope="row" className="py-2 px-3 font-medium text-slate-900 dark:text-white">Correct Answer</th>
                      <td className="py-2 px-3"><span className="inline-flex rounded-md bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400 font-bold">+Full Marks</span></td>
                      <td className="py-2 px-3">Verified against official board key</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-2 px-3 font-medium text-slate-900 dark:text-white">Wrong / Blank Answer</th>
                      <td className="py-2 px-3"><span className="inline-flex rounded-md bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 text-red-700 dark:text-red-400 font-bold">-1/3rd Deduction</span></td>
                      <td className="py-2 px-3">Applied when option is wrong or left empty</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-2 px-3 font-medium text-slate-900 dark:text-white">5th Option (E)</th>
                      <td className="py-2 px-3"><span className="inline-flex rounded-md bg-slate-100 dark:bg-ink-700 border border-slate-200 dark:border-ink-600 px-1.5 py-0.5 font-bold text-slate-700 dark:text-slate-200">0 Marks</span></td>
                      <td className="py-2 px-3">Required to safely skip a question</td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-2 px-3 font-medium text-slate-900 dark:text-white">&gt;10% Unmarked</th>
                      <td className="py-2 px-3"><span className="inline-flex rounded-md bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 text-red-700 dark:text-red-400 font-bold">Disqualified</span></td>
                      <td className="py-2 px-3">Strict RPSC OMR compliance check</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="pt-1 flex flex-wrap gap-2 text-xs font-medium">
                {[
                  { href: "/pyq-vault", label: "Official PYQ Papers" },
                  { href: "/test-series", label: "Coaching Test Series" },
                  { href: "/topics", label: "Subject-Wise Practice" },
                  { href: "/news", label: "Exam Notifications" },
                ].map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(e) => navigateInApp(item.href, e)}
                    className="inline-flex min-h-[36px] items-center px-3 py-1.5 rounded-full bg-disha-purple/[0.07] dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/25 text-disha-purple dark:text-disha-purple-light font-bold hover:bg-disha-purple hover:text-white transition-ui"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </section>
            )}
          </div>
        )}

        {/* ── 4. TEST SERIES TAB CONTENT ──────────────────────────────────── */}
        {activeSubTab === "series" && (
          <CoachingHierarchySection
            liveTests={tests}
            submissions={submissions}
            onStartLiveTest={handleStartLiveTest}
            onStartSession={onStartSession}
            isAdmin={isAdmin}
            onOpenAdminManage={onOpenAdminManage}
          />
        )}

        {/* ── 5. SCORES TAB CONTENT ───────────────────────────────────────── */}
        {activeSubTab === "results" && (
          <div className="space-y-3">
            {submissions.length === 0 ? (
              <div className="relative overflow-hidden px-5 py-8 sm:p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-card">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-disha-purple via-disha-purple-light to-disha-gold" />
                <div className="w-14 h-14 rounded-[18px] bg-disha-purple/10 dark:bg-disha-purple/15 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-3 border border-disha-purple/20 dark:border-disha-purple-light/30">
                  <Trophy size={24} />
                </div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-50 mb-1">
                  No Exam Records Found
                </h3>
                <p className="text-slate-500 dark:text-slate-400 text-[13px] mb-4 max-w-sm leading-relaxed">
                  Your detailed scorecards, RPSC accuracy analysis, and percentiles will appear here as soon as you submit a test.
                </p>
                <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setActiveSubTab("live");
                    }}
                    className="disha-btn-primary flex-1 justify-center cursor-pointer"
                  >
                    <Play size={15} fill="currentColor" className="text-amber-300" />
                    <span>Attempt a Live Test Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setActiveSubTab("leaderboard");
                    }}
                    className="disha-btn-secondary flex-1 justify-center cursor-pointer"
                  >
                    View Merit Ranks
                  </button>
                </div>
              </div>
            ) : (() => {
              const historyGate = applyTestHistoryRetentionFilter(submissions, userProfile);
              if (!historyGate.allowed) {
                return (
                  <FeatureAccessDeniedCard
                    title="Test History Locked on Free Plan"
                    access={historyGate.access}
                    featureKey="test_history"
                  />
                );
              }
              return (
                <>
                  <div className="grid grid-cols-3 gap-2 rounded-[20px] border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800 p-3 shadow-card text-center">
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Attempts</p>
                      <p className="mt-0.5 text-base font-extrabold tabular-nums text-slate-900 dark:text-slate-50">{historyGate.items.length}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Best Accuracy</p>
                      <p className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {historyGate.items.length > 0 ? `${Math.max(...historyGate.items.map((s) => s.accuracy)).toFixed(0)}%` : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Avg Accuracy</p>
                      <p className="mt-0.5 text-base font-extrabold tabular-nums text-disha-purple dark:text-disha-purple-light">
                        {historyGate.items.length > 0 ? `${(historyGate.items.reduce((sum, s) => sum + s.accuracy, 0) / historyGate.items.length).toFixed(0)}%` : "—"}
                      </p>
                    </div>
                  </div>
                  {historyGate.hiddenCount > 0 && (
                    <div className="p-3 rounded-xl bg-disha-gold/10 border border-disha-gold/30 text-xs text-disha-gold-deep dark:text-disha-gold font-bold">
                      Free Plan shows last {historyGate.retentionDays} days of history ({historyGate.hiddenCount} older records preserved safely — upgrade to VIP to view full lifetime history).
                    </div>
                  )}
                  {historyGate.items.map((sub) => (
                <article
                  key={sub.submissionId}
                  className="bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 p-4 shadow-card space-y-2.5"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Calendar size={12} />
                      {new Date(sub.submittedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                    <span className="bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold px-2 py-0.5 rounded-lg border border-emerald-200/50 dark:border-emerald-800/40 tabular-nums">
                      {sub.accuracy.toFixed(0)}% Accuracy
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                    {sub.testTitle}
                  </h3>

                  {sub.isRpscDisqualified && (
                    <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-[11px] font-bold flex items-center gap-1.5">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>RPSC Disqualified: More than 10% questions left blank</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 bg-[#F8FAFC] dark:bg-ink-900 p-2.5 rounded-xl border border-slate-200 dark:border-ink-600 text-center">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                        Score
                      </p>
                      <p className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums mt-0.5">
                        {sub.score}/{sub.totalMarks}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                        Correct / Wrong
                      </p>
                      <p className="text-xs font-semibold tabular-nums mt-0.5">
                        <span className="text-emerald-700 dark:text-emerald-400">{sub.correctCount}</span>
                        <span className="text-slate-400 mx-0.5">/</span>
                        <span className="text-red-700 dark:text-red-400">{sub.wrongCount}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                        Option E
                      </p>
                      <p className="text-xs font-bold text-disha-gold-deep dark:text-disha-gold tabular-nums mt-0.5">
                        {sub.unattemptedECount ?? 0}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                        Time
                      </p>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-0.5">
                        {Math.floor(sub.timeSpentSeconds / 60)}m
                      </p>
                    </div>
                  </div>
                </article>
                  ))}
                </>
              );
            })()}
          </div>
        )}

        {/* ── 6. GLOBAL LEADERBOARD & RANKS ────────────────────────────────── */}
        {activeSubTab === "leaderboard" && (
          <div className="space-y-3.5">
            {/* Filter Selector Header */}
            <div className="bg-white dark:bg-ink-800 p-3 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-card flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy size={16} className="text-disha-gold-deep dark:text-disha-gold shrink-0" />
                <span className="text-sm font-extrabold text-slate-900 dark:text-slate-50 truncate">
                  State Merit Ranks
                </span>
              </div>
              <select
                value={leaderboardFilterTestId}
                onChange={(e) => setLeaderboardFilterTestId(e.target.value)}
                aria-label="Filter leaderboard by live test"
                className="min-h-[44px] bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-xs font-bold rounded-xl px-3 py-1.5 text-slate-900 dark:text-slate-50 focus:outline-none focus:ring-2 focus:ring-disha-purple max-w-[200px] truncate cursor-pointer"
              >
                <option value="all">All Live Tests (Cumulative)</option>
                {tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Empty State vs Standings */}
            {leaderboardEntries.length === 0 ? (
              <div className="relative overflow-hidden px-5 py-8 sm:p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-card">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-disha-purple via-disha-purple-light to-disha-gold" />
                <div className="w-14 h-14 rounded-[18px] bg-disha-purple/10 dark:bg-disha-purple/15 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-3 border border-disha-purple/20 dark:border-disha-purple-light/30">
                  <Trophy size={24} />
                </div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-slate-50 mb-1">
                  No Test Attempts Yet
                </h3>
                <p className="text-slate-500 dark:text-slate-400 text-[13px] mb-4 max-w-sm leading-relaxed">
                  Attempt a live test to establish your verified score and view official state-wide merit rankings.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveSubTab("live");
                  }}
                  className="disha-btn-primary w-full max-w-sm justify-center cursor-pointer sm:w-auto"
                >
                  <Play size={15} fill="currentColor" className="text-amber-300" />
                  <span>Attempt a Live Test</span>
                </button>
              </div>
            ) : (
              <>
                {/* Podium for Top 3 */}
                {leaderboardEntries.length >= 3 && (
                  <div className="bg-disha-purple/[0.07] dark:bg-disha-purple/15 p-4 rounded-[20px] border border-disha-purple/20 dark:border-disha-purple-light/30 shadow-card">
                    <div className="flex items-end justify-center gap-2 pt-2 pb-1">
                      {/* Rank 2 - Silver */}
                      <div className="flex-1 max-w-[95px] flex flex-col items-center">
                        <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700 border-2 border-slate-300 dark:border-slate-500 flex items-center justify-center font-semibold text-slate-700 dark:text-slate-200 text-xs shadow-md relative">
                          <Medal size={16} className="text-slate-500 absolute -top-2 -left-1" />
                          {leaderboardEntries[1].userName.charAt(0)}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-50 mt-1 truncate max-w-full text-center">
                          {leaderboardEntries[1].userName}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {leaderboardEntries[1].score} pts
                        </span>
                        <div className="w-full bg-slate-200 dark:bg-slate-700/80 rounded-t-xl h-11 mt-1.5 flex items-center justify-center font-semibold text-slate-700 dark:text-slate-200 text-xs tabular-nums">
                          #2
                        </div>
                      </div>

                      {/* Rank 1 - Gold (Elevated) */}
                      <div className="flex-1 max-w-[105px] flex flex-col items-center -mt-3">
                        <div className="w-12 h-12 rounded-full bg-disha-purple-light/25 border-2 border-disha-purple-light flex items-center justify-center font-semibold text-disha-purple dark:text-disha-purple-light text-sm shadow-lg relative">
                          <Trophy size={18} className="text-disha-gold-deep absolute -top-2.5 left-1/2 -translate-x-1/2" />
                          {leaderboardEntries[0].userName.charAt(0)}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-50 mt-1 truncate max-w-full text-center">
                          {leaderboardEntries[0].userName}
                        </span>
                        <span className="text-[11px] font-semibold text-disha-purple dark:text-disha-purple-light tabular-nums">
                          {leaderboardEntries[0].score} pts
                        </span>
                        <div className="w-full bg-disha-gold rounded-t-2xl h-16 mt-1.5 flex flex-col items-center justify-center font-extrabold text-ink-900 text-xs shadow-md tabular-nums">
                          <span>#1</span>
                          <span className="text-[11px] font-semibold ">Topper</span>
                        </div>
                      </div>

                      {/* Rank 3 - Bronze */}
                      <div className="flex-1 max-w-[95px] flex flex-col items-center">
                        <div className="w-10 h-10 rounded-full bg-amber-700/20 border-2 border-amber-600/60 flex items-center justify-center font-semibold text-amber-700 dark:text-amber-400 text-xs shadow-md relative">
                          <Award size={16} className="text-amber-700 absolute -top-2 -right-1" />
                          {leaderboardEntries[2].userName.charAt(0)}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-900 dark:text-slate-50 mt-1 truncate max-w-full text-center">
                          {leaderboardEntries[2].userName}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          {leaderboardEntries[2].score} pts
                        </span>
                        <div className="w-full bg-amber-700/20 dark:bg-amber-700/25 rounded-t-xl h-9 mt-1.5 flex items-center justify-center font-extrabold text-amber-800 dark:text-amber-300 text-xs tabular-nums">
                          #3
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Standings List */}
                <div className="space-y-1.5">
                  <h3 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1">
                    Full Merit Standings
                  </h3>

                  {!canAccess("state_merit_rank", userProfile).allowed ? (
                    <div className="p-4 sm:p-5 rounded-[20px] bg-amber-500/10 border border-amber-500/30 text-center space-y-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400 mx-auto flex items-center justify-center">
                        <Lock size={18} />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                          All-Rajasthan Realtime Merit Rank
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                          Your exact state-level rank and percentile among thousands of aspirants is available with VIP Pass.
                        </p>
                      </div>
                      {vipEnabled && (
                        <button
                          onClick={() => {
                            triggerHaptic("medium");
                            if (typeof window !== "undefined") {
                              window.dispatchEvent(
                                new CustomEvent("disha_open_premium_modal", {
                                  detail: {
                                    trigger: "state_merit_rank",
                                    title: "Unlock Rajasthan Merit Rank",
                                    message: "See your exact position, percentile and performance breakdown with Disha VIP Pass!",
                                  },
                                })
                              );
                            }
                          }}
                          className="px-5 py-2.5 min-h-[48px] rounded-xl bg-disha-gold hover:bg-disha-gold-deep text-ink-900 font-extrabold text-xs shadow-md shadow-disha-gold/25 active:scale-95 transition-ui inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Lock size={14} />
                          <span>Unlock Complete Merit Standings</span>
                          <Crown size={14} className="text-ink-900/70" />
                        </button>
                      )}
                    </div>
                  ) : (
                    leaderboardEntries.map((entry) => (
                      <article
                        key={entry.id}
                        className={`p-2.5 sm:p-3 rounded-[20px] border transition-[border-color,background-color,box-shadow] flex items-center justify-between gap-3 ${
 entry.isCurrentUser
 ? "bg-disha-purple/10 dark:bg-disha-purple/25 border-disha-purple/50 dark:border-disha-purple-light/50 shadow-card"
 : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600 shadow-card"
 }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-xl flex items-center justify-center font-semibold text-xs shrink-0 tabular-nums ${
 entry.rank === 1
 ? "bg-disha-gold text-ink-900"
 : entry.rank === 2
 ? "bg-disha-purple-light text-ink-900"
 : entry.rank === 3
 ? "bg-amber-700/25 text-amber-900 dark:text-amber-200"
 : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
 }`}
                          >
                            #{entry.rank}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-50 truncate">
                                {entry.userName}
                              </p>
                              {entry.isCurrentUser && (
                                <span className="text-[11px] font-semibold px-1.5 py-0.2 rounded bg-disha-purple text-white border border-disha-purple-light/30">
                                  YOU
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {entry.testTitle}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                            {entry.score} pts
                          </p>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                            {entry.accuracy}% Acc
                          </p>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* Share Modal Integration */}
      <ShareModal
        isOpen={shareModalConfig.isOpen}
        onClose={() => setShareModalConfig({ isOpen: false, data: { title: "", url: "" } })}
        data={shareModalConfig.data}
      />

      <ConfirmDialog
        isOpen={!!pendingDeleteLiveTestId}
        title="Delete Live Test"
        message="Are you sure you want to delete this live test?"
        onConfirm={async () => {
          if (!pendingDeleteLiveTestId) return;
          const updated = await deleteLiveTest(pendingDeleteLiveTestId);
          setTests(updated.filter((t) => t.status !== "draft"));
          setPendingDeleteLiveTestId(null);
        }}
        onClose={() => setPendingDeleteLiveTestId(null)}
      />
    </div>
  );
};

export default LiveTestsTab;
