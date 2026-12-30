import React from "react";
import { motion } from "motion/react";
import { staggerItemCapped } from "../utils/motionPresets";
import { motionGate, motionTokens, pageTransition as pt } from "../lib/motion-tokens";
import { LiveTest, LiveTestSubmission, MCQSession, ActiveTab, UserProfile } from "../types";
import { ConfirmDialog } from "./admin/ConfirmDialog";
import {
  fetchLiveTestSubmissions,
  subscribeToLiveTests,
  deleteLiveTest,
} from "../utils/liveTestStorage";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import {
  Play,
  CheckCircle2,
  ShieldCheck,
  Radio,
  ArrowLeft,
  RefreshCw,
  Layers,
  Calendar,
  Edit2,
  Trash2,
  Share2,
  Crown,
  Lock,
  Plus,
} from "lucide-react";
import ShareModal, { ShareData } from "./ShareModal";
import { buildLiveTestShareData } from "../utils/shareService";
import { CoachingHierarchySection } from "./CoachingHierarchySection";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { canAccess, consumeFeatureQuota, isUserActivePremium } from "../services/payment/featureAccessService";
import { showAppToast } from "../utils/adminToast";
import { useBackHandler } from "../hooks/useBackHandler";
import { ScheduledBattleBanner } from "./battle/ScheduledBattleBanner";

interface LiveTestsTabProps {
  onStartSession: (session: MCQSession) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
  onOpenScheduledBattle?: (roomCode: string) => void;
  userProfile?: UserProfile | null;
}

const EmptyState: React.FC<{
  icon: React.ElementType;
  title: string;
  desc: string;
  children?: React.ReactNode;
}> = ({ icon: Icon, title, desc, children }) => (
  <div className="flex flex-col items-center px-4 py-10 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/15 dark:text-disha-purple-light">
      <Icon size={22} />
    </div>
    <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">{title}</h2>
    <p className="mt-1 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">{desc}</p>
    {children && (
      <div className="mt-4 flex w-full max-w-sm flex-col gap-2 sm:flex-row sm:justify-center">{children}</div>
    )}
  </div>
);

export const LiveTestsTab: React.FC<LiveTestsTabProps> = ({
  onStartSession,
  onNavigateTab,
  onBack,
  isAdmin = false,
  onOpenAdminManage,
  onOpenScheduledBattle,
  userProfile,
}) => {
  const isVipUser = isUserActivePremium(userProfile);
  const mockTestsAccess = canAccess("mock_tests", userProfile);
  const [tests, setTests] = React.useState<LiveTest[]>([]);
  const [submissions, setSubmissions] = React.useState<LiveTestSubmission[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Subtabs & State
  const [activeSubTab, setActiveSubTab] = React.useState<"live" | "series">(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("coaching") || params.get("coachingId") || params.get("subtab") === "series") {
        return "series";
      }
    }
    return "live";
  });
  const [fetchingTestId, setFetchingTestId] = React.useState<string | null>(null);
  const [vipEnabled, setVipEnabled] = React.useState<boolean>(() => isVipProgramEnabled());
  const [pendingDeleteLiveTestId, setPendingDeleteLiveTestId] = React.useState<string | null>(null);
  const [examFilter, setExamFilter] = React.useState<string>("all");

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

  // Exam filter chips + open-first ordering (UI only; start logic unchanged)
  const examCategories = React.useMemo(() => {
    const cats = new Set<string>();
    liveAndUpcoming.forEach((t) => {
      const c = t.examCategory?.trim();
      if (c) cats.add(c);
    });
    return Array.from(cats);
  }, [liveAndUpcoming]);

  const visibleTests = React.useMemo(() => {
    const filtered =
      examFilter === "all"
        ? [...liveAndUpcoming]
        : liveAndUpcoming.filter((t) => (t.examCategory || "") === examFilter);
    const rank = (t: LiveTest) => (getLiveTestStartState(t, nowTick) === "open" ? 0 : 1);
    return filtered.sort((a, b) => {
      const byState = rank(a) - rank(b);
      if (byState !== 0) return byState;
      const at = a.startTime ? new Date(a.startTime).getTime() : 0;
      const bt = b.startTime ? new Date(b.startTime).getTime() : 0;
      return at - bt;
    });
  }, [liveAndUpcoming, examFilter, nowTick, getLiveTestStartState]);

  // Check if test was attempted
  const getTestSubmission = (testId: string) => {
    return submissions.find((s) => s.testId === testId);
  };


  // Summary line (real counts only, derived from the same window logic)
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
        const quotaRes = await consumeFeatureQuota("mock_tests", 1, userProfile, `mock_${test.id}_${todayStamp}`);
        if (quotaRes && quotaRes.allowed === false) {
          showAppToast(
            quotaRes.message || "Daily free mock test limit reached. Upgrade to VIP for unlimited tests.",
            "error"
          );
          return;
        }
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

  const goToSeries = () => {
    triggerHaptic("light");
    playClickSound();
    if (onNavigateTab) {
      onNavigateTab("test_series");
    } else {
      setActiveSubTab("series");
    }
  };

  const subTabs = [
    { id: "live" as const, label: "Live Tests", icon: Radio, count: liveAndUpcoming.length },
    { id: "series" as const, label: "Test Series", icon: Layers, count: 0 },
  ];

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none antialiased pb-2"
      id="tests-hub-mobile-view"
    >
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-700/80 transition-ui pt-[env(safe-area-inset-top,0px)]">
        <div className="px-2 sm:px-4 lg:px-8 py-1.5 min-h-14 flex items-center gap-1.5 sm:gap-2.5 max-w-6xl mx-auto w-full">
          {(onBack || onNavigateTab) && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                if (onBack) onBack();
                else onNavigateTab?.("home");
              }}
              className="m3-press md:hidden w-12 h-12 rounded-full flex items-center justify-center text-slate-800 dark:text-slate-100 active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Back to home"
            >
              <ArrowLeft size={22} strokeWidth={1.9} />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-question sm:text-xl font-bold tracking-tight leading-tight truncate">
              Live Tests &amp; Test Series
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
              Timed mock tests · Exam-pattern practice
            </p>
          </div>
          {isAdmin && onOpenAdminManage && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onOpenAdminManage();
              }}
              className="m3-press min-h-[44px] px-3.5 py-2 rounded-full bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-xs active:scale-95 transition-ui cursor-pointer shrink-0 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <Plus size={15} />
              <span>Create</span>
            </button>
          )}
        </div>
      </header>

      <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-4 lg:px-8 py-3 space-y-3">
        {/* ── SECTION TABS ───────────────────────────────────────────────── */}
        <nav
          aria-label="Exam Portal Sections"
          role="tablist"
          className="relative p-1 bg-[var(--disha-bg-subtle)]/90 dark:bg-ink-800 rounded-full flex items-center"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 flex items-center"
          >
            <span
              data-testid="live-tests-sliding-pill"
              className="h-full rounded-full disha-btn-gradient transition-transform duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform motion-reduce:transition-none"
              style={{
                width: `${100 / Math.max(1, subTabs.length)}%`,
                transform: `translate3d(${Math.max(0, subTabs.findIndex((t) => t.id === activeSubTab)) * 100}%, 0, 0)`,
              }}
            />
          </div>
          {subTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  triggerHaptic("light");
                  playClickSound();
                  if (tab.id === "series") {
                    goToSeries();
                  } else {
                    setActiveSubTab(tab.id);
                  }
                }}
                className={`m3-press relative flex-1 min-w-0 py-2 px-1 rounded-full text-xs font-bold transition-colors duration-200 flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  isActive
                    ? "text-white"
                    : "text-slate-600 dark:text-slate-300 hover:text-disha-purple dark:hover:text-disha-purple-light"
                }`}
              >
                <Icon size={15} className="relative z-10 shrink-0" />
                <span className="relative z-10 truncate">{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`relative z-10 px-1.5 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0 ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* ── SUB-TAB PANEL (direction-aware content-only slide) ────────────── */}
        <motion.div
          key={activeSubTab}
          initial={
            motionGate.prefersReduced()
              ? { opacity: 0 }
              : { opacity: 0, x: activeSubTab === "series" ? pt.subTabSlidePx : -pt.subTabSlidePx }
          }
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: motionGate.prefersReduced() ? pt.reducedFadeDuration : pt.subTabDuration,
            ease: motionTokens.easing.expoOut,
          }}
        >
        {/* ── LIVE TESTS ─────────────────────────────────────────────────── */}
        {activeSubTab === "live" && (
          <div className="space-y-3">
            {onOpenScheduledBattle && (
              <ScheduledBattleBanner onJoinBattle={onOpenScheduledBattle} />
            )}
            {isLoading ? (
              <div className="space-y-3" aria-busy="true">
                <div className="flex items-center gap-2 px-1 py-1 text-sm text-slate-500 dark:text-slate-400">
                  <RefreshCw size={16} className="text-disha-purple dark:text-disha-purple-light animate-spin" />
                  <span>Loading live tests…</span>
                </div>
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    aria-hidden="true"
                    className="disha-shimmer h-[96px] rounded-2xl border border-slate-200 dark:border-ink-600 bg-white dark:bg-ink-800"
                  />
                ))}
              </div>
            ) : liveAndUpcoming.length === 0 ? (
              <div>
                <EmptyState
                  icon={Radio}
                  title="No live tests right now"
                  desc="Timed mock tests will appear here before your exam. Meanwhile, try a premium test series or official PYQ papers."
                >
                  <button type="button" onClick={goToSeries} className="disha-btn-primary flex-1 justify-center cursor-pointer">
                    <Layers size={15} />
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
                </EmptyState>
                {isAdmin && (
                  <p className="mx-auto max-w-sm rounded-xl bg-disha-gold/10 px-3 py-2 text-center text-xs font-medium leading-relaxed text-disha-gold-deep dark:text-disha-gold">
                    Admin: no live test is scheduled. Use Create above to publish one when ready.
                  </p>
                )}
              </div>
            ) : (
              <>
                {/* Summary line */}
                <div className="flex items-center gap-3 px-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    <span className="tabular-nums">{openTestCount}</span> open now
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-disha-purple dark:bg-disha-purple-light" />
                    <span className="tabular-nums">{upcomingTestCount}</span> upcoming
                  </span>
                  <span className="ml-auto tabular-nums">{liveAndUpcoming.length} tests</span>
                </div>

                {/* Exam filter chips */}
                {examCategories.length > 1 && (
                  <div className="scroll-snap-row -mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-0.5 sm:-mx-4 sm:px-4" aria-label="Filter by exam">
                    {["all", ...examCategories].map((cat) => {
                      const isActive = examFilter === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => {
                            triggerHaptic("light");
                            setExamFilter(cat);
                          }}
                          className={`scroll-snap-item min-h-[44px] shrink-0 px-4 rounded-full border text-xs font-bold transition-ui cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                            isActive
                              ? "border-transparent disha-btn-gradient text-white shadow-xs"
                              : "border-[var(--disha-border-subtle)] bg-white text-slate-700 hover:border-disha-purple/60 hover:text-disha-purple dark:border-ink-600 dark:bg-ink-800 dark:text-slate-200 dark:hover:text-disha-purple-light"
                          }`}
                        >
                          {cat === "all" ? "All exams" : cat}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mx-auto w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
                  {visibleTests.map((test, index) => {
                    const existingSub = getTestSubmission(test.id);
                    const questionCount = test.questionCount || (test.questions ? test.questions.length : 0);
                    const durationMinutes = test.durationMinutes || 120;
                    const totalMarks = test.totalMarks || 200;
                    const negValue = test.negativeMarking ?? 0.66;
                    const negLabel = negValue === 0 ? "0" : `-${negValue}`;
                    const isTestLocked = !mockTestsAccess.allowed;
                    const isUpcomingTest = getLiveTestStartState(test, nowTick) === "upcoming";
                    const startsLabel = formatTestStartTime(test);
                    const startsShort =
                      test.startTime && !Number.isNaN(new Date(test.startTime).getTime())
                        ? new Date(test.startTime).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })
                        : "";

                    return (
                      <motion.article
                        key={test.id}
                        variants={staggerItemCapped}
                        initial="hidden"
                        animate="show"
                        custom={index}
                        className={`${index >= 6 ? "cv-auto " : ""}rounded-2xl border border-[var(--disha-border-subtle)]/70 bg-white px-3.5 py-3 transition-ui hover:border-disha-purple/50 dark:border-ink-700 dark:bg-ink-800 dark:hover:border-disha-purple-light/50 flex flex-col justify-between`}
                      >
                        {/* Top strip: status · exam · access · share */}
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${
                              isUpcomingTest
                                ? "bg-indigo-500/14 border-indigo-500/25 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                                : "bg-rose-500/14 border-rose-500/25 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isUpcomingTest ? "bg-indigo-600 dark:bg-indigo-400" : "bg-rose-600 dark:bg-rose-400 animate-pulse"}`} />
                            {isUpcomingTest ? "UPCOMING" : "LIVE"}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-bold text-disha-purple dark:text-disha-purple-light">
                            {test.examCategory || "General Exam"}
                          </span>
                          {isTestLocked ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-disha-gold/15 px-2 py-0.5 text-xs font-semibold text-disha-gold-deep dark:text-disha-gold">
                              <Lock size={10} />
                              VIP
                            </span>
                          ) : isVipUser ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-disha-gold/15 px-2 py-0.5 text-xs font-semibold text-disha-gold-deep dark:text-disha-gold">
                              <Crown size={10} />
                              VIP
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              FREE
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleShareLiveTest(test)}
                            className="flex h-11 w-11 -my-2 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--disha-text-muted)] transition-ui hover:bg-disha-purple/10 hover:text-disha-purple active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:text-slate-400 dark:hover:text-disha-purple-light"
                            title="Share Test"
                            aria-label="Share test"
                          >
                            <Share2 size={15} />
                          </button>
                        </div>

                        {/* Title + meta, CTA wraps full-width on mobile */}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2.5">
                          <div className="min-w-0 flex-1 basis-52">
                            <h3 className="font-hindi line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-slate-50">
                              {test.title}
                            </h3>
                            {test.hindiTitle && (
                              <p className="font-hindi mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                                {test.hindiTitle}
                              </p>
                            )}
                            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-700 dark:text-slate-200">{questionCount} Q</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span>{durationMinutes} min</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span>{totalMarks} marks</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span>{negLabel}</span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="inline-flex items-center gap-1">
                                <ShieldCheck size={12} className="text-disha-purple dark:text-disha-purple-light" />
                                Option E
                              </span>
                              {existingSub && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 size={11} className="shrink-0" />
                                  {existingSub.score}/{existingSub.totalMarks} · {existingSub.accuracy.toFixed(0)}%
                                </span>
                              )}
                            </p>
                            {test.instructions && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-[var(--disha-text-muted)] dark:text-slate-500">
                                {test.instructions}
                              </p>
                            )}
                          </div>

                          <div className="basis-full shrink-0 sm:basis-auto">
                            {isUpcomingTest ? (
                              <button
                                type="button"
                                disabled
                                title={startsLabel || undefined}
                                className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-100 px-3.5 text-xs font-bold text-slate-500 sm:w-auto dark:border-ink-600 dark:bg-ink-900 dark:text-slate-400"
                              >
                                <Calendar size={14} className="shrink-0" />
                                <span>{startsShort ? `Starts ${startsShort}` : "Not started yet"}</span>
                              </button>
                            ) : existingSub ? (
                              <button
                                type="button"
                                onClick={() => handleStartLiveTest(test)}
                                className="flex h-11 w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-disha-purple px-4 text-sm font-semibold text-disha-purple transition-ui hover:bg-disha-purple hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple sm:w-auto dark:border-disha-purple-light dark:text-disha-purple-light dark:hover:bg-disha-purple dark:hover:text-white"
                              >
                                Re-attempt
                              </button>
                            ) : isTestLocked && vipEnabled ? (
                              <button
                                type="button"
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
                                className="flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-disha-gold px-4 text-sm font-semibold text-ink-900 transition-ui hover:bg-disha-gold-deep active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple sm:w-auto"
                              >
                                <Lock size={14} />
                                <span>Unlock VIP</span>
                                <Crown size={12} className="opacity-70" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartLiveTest(test)}
                                className="group flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl disha-btn-gradient px-4 text-sm font-semibold text-white shadow-card transition-ui active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple sm:w-auto"
                              >
                                {fetchingTestId === test.id ? (
                                  <RefreshCw size={14} className="animate-spin" />
                                ) : (
                                  <Play size={14} fill="currentColor" className="transition-transform group-hover:scale-110" />
                                )}
                                <span>{fetchingTestId === test.id ? "Preparing…" : "Start Live Test"}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Admin tools */}
                        {isAdmin && (
                          <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-ink-600/60">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenAdminManage?.();
                              }}
                              className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-disha-purple transition-ui hover:border-disha-purple/50 active:scale-[0.99] dark:border-ink-600 dark:text-disha-purple-light"
                            >
                              <Edit2 size={12} />
                              <span>Manage Test</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDeleteLiveTestId(test.id);
                              }}
                              className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-700 transition-ui hover:bg-red-500/20 active:scale-[0.99] dark:text-red-400"
                              title="Delete Live Test"
                            >
                              <Trash2 size={12} />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </motion.article>
                    );
                  })}
                </div>
                {visibleTests.length === 0 && (
                  <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">No tests in this exam yet.</p>
                )}
              </>
            )}
          </div>
        )}

        {/* ── TEST SERIES ────────────────────────────────────────────────── */}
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
        </motion.div>

      </div>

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
