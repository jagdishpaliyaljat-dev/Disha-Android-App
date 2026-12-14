import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import { staggerContainer, staggerItem, staggerItemCapped, pressSpring } from "../utils/motionPresets";
import {
  Coaching,
  CoachingExam,
  CoachingTestSeries,
  LiveTest,
  LiveTestSubmission,
  MCQSession,
  ActiveTab,
  UserProfile,
} from "../types";
import {
  subscribeToCoachings,
  subscribeToCoachingExams,
  subscribeToCoachingTestSeries,
} from "../utils/coachingHierarchyStorage";
import {
  subscribeToLiveTests,
  fetchLiveTestSubmissions,
} from "../utils/liveTestStorage";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { canAccess, consumeFeatureQuota, isUserActivePremium } from "../services/payment/featureAccessService";
import { showAppToast } from "../utils/adminToast";
import {
  ArrowLeft,
  Play,
  RefreshCw,
  Building2,
  Layers,
  ChevronRight,
  ShieldCheck,
  Award,
  BookOpen,
  FileText,
} from "lucide-react";

interface TestSeriesPageProps {
  coachingId: string | null;
  examId: string | null;
  seriesId: string | null;
  onNavigate: (coachingId?: string | null, examId?: string | null, seriesId?: string | null) => void;
  onStartSession: (session: MCQSession) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
  userProfile?: UserProfile | null;
}

export const TestSeriesPage: React.FC<TestSeriesPageProps> = ({
  coachingId,
  examId,
  seriesId,
  onNavigate,
  onStartSession,
  onNavigateTab,
  onBack,
  userProfile,
}) => {
  // Data State
  const [coachings, setCoachings] = useState<Coaching[]>([]);
  const [exams, setExams] = useState<CoachingExam[]>([]);
  const [seriesList, setSeriesList] = useState<CoachingTestSeries[]>([]);
  const [liveTests, setLiveTests] = useState<LiveTest[]>([]);
  const [submissions, setSubmissions] = useState<LiveTestSubmission[]>([]);
  const [fetchingTestId, setFetchingTestId] = useState<string | null>(null);

  // Subscriptions
  useEffect(() => {
    const unsubCoachings = subscribeToCoachings((data) => {
      const sorted = [...data]
        .filter((c) => c.isActive)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      setCoachings(sorted);
    });

    const unsubLiveTests = subscribeToLiveTests((testsData) => {
      setLiveTests(testsData.filter((t) => t.status !== "draft"));
    });

    fetchLiveTestSubmissions().then((subs) => {
      setSubmissions(subs);
    });

    return () => {
      unsubCoachings();
      unsubLiveTests();
    };
  }, []);

  useEffect(() => {
    if (coachingId) {
      const unsubExams = subscribeToCoachingExams(coachingId, (data) => {
        const sorted = [...data]
          .filter((e) => e.isActive)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        setExams(sorted);
      });
      return () => unsubExams();
    } else {
      setExams([]);
    }
  }, [coachingId]);

  useEffect(() => {
    if (coachingId && examId) {
      const unsubSeries = subscribeToCoachingTestSeries(coachingId, examId, (data) => {
        const sorted = [...data]
          .filter((s) => s.isActive)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        setSeriesList(sorted);
      });
      return () => unsubSeries();
    } else {
      setSeriesList([]);
    }
  }, [coachingId, examId]);

  // Selected Entities
  const activeCoaching = useMemo(() => {
    return coachings.find((c) => c.id === coachingId) || null;
  }, [coachings, coachingId]);

  const activeExam = useMemo(() => {
    return exams.find((e) => e.id === examId) || null;
  }, [exams, examId]);

  const activeSeries = useMemo(() => {
    return seriesList.find((s) => s.id === seriesId) || null;
  }, [seriesList, seriesId]);

  // Filtered lists in strict display order
  const orderedCoachings = useMemo(() => {
    return [...coachings].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [coachings]);

  const orderedExams = useMemo(() => {
    return exams
      .filter((e) => e.coachingId === coachingId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [exams, coachingId]);

  const orderedSeriesList = useMemo(() => {
    return seriesList
      .filter((s) => s.coachingId === coachingId && s.examId === examId)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [seriesList, coachingId, examId]);

  // Tests matching active series
  const seriesTests = useMemo(() => {
    if (!activeSeries) return [];
    return liveTests.filter((t) => {
      if (activeSeries.testIds && activeSeries.testIds.length > 0) {
        return activeSeries.testIds.includes(t.id);
      }
      // Audit P0-1: this previously ended with `|| true`, so EVERY live test
      // appeared in EVERY series. Match only on exam category / title, and
      // match nothing when there is no active exam to match against
      // (String.includes("") is always true — guard against it).
      const examName = activeExam?.examName?.trim().toLowerCase();
      if (!examName) return false;
      return (
        t.examCategory?.toLowerCase() === examName ||
        t.title?.toLowerCase().includes(examName)
      );
    });
  }, [liveTests, activeSeries, activeExam]);

  // Start Live Test session
  const handleStartLiveTest = async (test: LiveTest) => {
    if (fetchingTestId) return;

    // Same VIP gate as LiveTestsTab (audit P0-1: series tests previously
    // skipped the mock_tests access check entirely).
    const access = canAccess("mock_tests", userProfile);
    if (!access.allowed) {
      triggerHaptic("warning");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("disha_open_premium_modal", {
            detail: {
              trigger: "mock_tests",
              title: "VIP Mock Test Locked",
              message: access.message || "This mock test is reserved for VIP Pass members.",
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

      if (Array.isArray(test.questions) && test.questions.length > 0) {
        rawQuestions = test.questions.filter(isCompleteQ);
      }

      if (rawQuestions.length === 0) {
        const { fetchMCQsByLiveTest } = await import("../utils/liveTestStorage");
        const fetched = await fetchMCQsByLiveTest(test.id);
        if (fetched && fetched.length > 0) {
          rawQuestions = fetched.filter(isCompleteQ);
        }
      }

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

      // Audit P0-1: previously, when a test had no resolvable questions we
      // silently filled the session from the category pool / ALL local MCQs
      // and scored the student on questions that were never in this test.
      // Now an unresolvable test stops with a clear message instead.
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
        id: q.id || `series_${test.id}_q_${idx}`,
      }));
      const questionIds = extraQs.map((q) => q.id);

      onStartSession({
        title: test.title,
        subtitle: `${activeCoaching?.name || "Coaching"} • ${activeExam?.examName || "Test Series"}`,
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
      console.error("Failed to start test series session:", e);
      showAppToast("Could not start this test right now. Please check your connection and try again.", "error");
    } finally {
      setFetchingTestId(null);
    }
  };

  const getTestSubmission = (testId: string) => {
    return submissions.find((s) => s.testId === testId);
  };

  // Route Navigation Helpers
  const handleGoPage1 = () => {
    triggerHaptic("light");
    onNavigate(null, null, null);
  };

  const handleGoPage2 = () => {
    triggerHaptic("light");
    onNavigate(coachingId, null, null);
  };

  const handleGoPage3 = () => {
    triggerHaptic("light");
    onNavigate(coachingId, examId, null);
  };

  return (
    <div
      className="flex flex-col w-full min-h-screen bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none pb-28"
      id="test-series-portal-view"
    >
      {/* ── LEVEL 4: TESTS VIEW ────────────────────────────────────────── */}
      {coachingId && examId && seriesId ? (
        <div className="w-full max-w-6xl mx-auto p-3.5 sm:p-4 lg:px-8 space-y-4">
          <header className="px-4 py-3 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shadow-card">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={handleGoPage3}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-700 flex items-center justify-center text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 transition-ui cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Back to Test Series list"
              >
                <ArrowLeft size={16} />
              </button>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block truncate">
                  {activeCoaching?.name} • {activeExam?.examName}
                </span>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                  {activeSeries?.seriesName || "Tests"}
                </h1>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-[11px] font-semibold shrink-0 border border-disha-purple/20 dark:border-disha-purple-light/30">
              {seriesTests.length} Tests
            </span>
          </header>

          <motion.main className="space-y-3" initial="hidden" animate="show">
            {seriesTests.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-card flex flex-col items-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light">
                  <BookOpen size={22} />
                </div>
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">No tests are available in this test series yet.</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Please check back soon for upcoming mock tests.</p>
              </div>
            ) : (
              seriesTests.map((test, index) => {
                const sub = getTestSubmission(test.id);
                const qCount = test.questionCount || (test.questions ? test.questions.length : 25);
                const duration = test.durationMinutes || 120;
                const marks = test.totalMarks || 200;
                const negMark = test.negativeMarking ? `-${test.negativeMarking}` : "-0.33";

                return (
                  <div
                    key={test.id}
                    className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-ui flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-card"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-5 h-5 rounded-md bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light font-semibold text-xs flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-disha-purple-light/15 text-disha-purple dark:text-disha-purple-light text-[11px] font-semibold flex items-center gap-1 border border-disha-purple-light/30">
                          <ShieldCheck size={12} className="text-disha-gold-deep dark:text-disha-gold" />
                          Option E Rule
                        </span>
                        {sub && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold border border-emerald-300 dark:border-emerald-800">
                            Completed: {sub.score}/{sub.totalMarks} ({sub.accuracy.toFixed(0)}%)
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                        {test.title}
                      </h3>
                      <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        <span>{qCount} Questions</span>
                        <span>•</span>
                        <span>{duration} Mins</span>
                        <span>•</span>
                        <span>{marks} Marks</span>
                        <span>•</span>
                        <span className="text-red-700 dark:text-red-400">Neg: {negMark}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleStartLiveTest(test)}
                        className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white text-xs font-extrabold flex items-center justify-center gap-2 border border-disha-purple-light/40 shadow-md shadow-disha-purple/25 transition-ui cursor-pointer"
                      >
                        {fetchingTestId === test.id ? (
                          <RefreshCw size={14} className="animate-spin text-amber-300" />
                        ) : (
                          <Play size={14} fill="currentColor" className="text-amber-300" />
                        )}
                        <span>{sub ? "Re-attempt Test" : "Start Test"}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </motion.main>
        </div>
      ) : coachingId && examId ? (
        /* ── LEVEL 3: TEST SERIES PACKAGES ─────────────────────────────── */
        <div className="w-full max-w-6xl mx-auto p-3.5 sm:p-4 lg:px-8 space-y-4">
          <header className="px-4 py-3 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shadow-card">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={handleGoPage2}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-700 flex items-center justify-center text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 transition-ui cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Back to Exam list"
              >
                <ArrowLeft size={16} />
              </button>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block truncate">
                  {activeCoaching?.name}
                </span>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                  {activeExam?.examName || "Test Series"}
                </h1>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-[11px] font-semibold shrink-0 border border-disha-purple/20 dark:border-disha-purple-light/30">
              {orderedSeriesList.length} Series
            </span>
          </header>

          <main className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {orderedSeriesList.length === 0 ? (
              <div className="col-span-full p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-card flex flex-col items-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light">
                  <Layers size={22} />
                </div>
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">No test series is currently available for this exam.</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Abhi ke liye PYQ Vault practice se taiyari shuru karein.</p>
                {onNavigateTab && (
                  <button type="button" onClick={() => { triggerHaptic("light"); onNavigateTab("pyq_vault"); }} className="disha-btn-primary mt-4 cursor-pointer">
                    <FileText size={15} className="text-amber-300" />
                    <span>Open PYQ Vault</span>
                  </button>
                )}
              </div>
            ) : (
              orderedSeriesList.map((series, index) => (
                <button
                  key={series.id}
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coachingId, examId, series.id);
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-ui text-left flex items-center justify-between gap-3 cursor-pointer group shadow-card active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 border border-disha-purple/20 dark:border-disha-purple-light/30 group-hover:scale-105 transition-transform">
                      <Layers size={18} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 block">
                        Series Package #{index + 1}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                        {series.seriesName}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {series.description || "Comprehensive syllabus and topic-wise mock tests"}
                      </p>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:bg-disha-purple group-hover:text-white transition-ui shrink-0">
                    <ChevronRight size={16} />
                  </div>
                </button>
              ))
            )}
          </main>
        </div>
      ) : coachingId ? (
        /* ── LEVEL 2: EXAMS DIRECTORY ──────────────────────────────────── */
        <div className="w-full max-w-6xl mx-auto p-3.5 sm:p-4 lg:px-8 space-y-4">
          <header className="px-4 py-3 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shadow-card">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={handleGoPage1}
                className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-700 flex items-center justify-center text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 transition-ui cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Back to Coaching list"
              >
                <ArrowLeft size={16} />
              </button>
              <div className="min-w-0">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block truncate">
                  Coaching Institutes
                </span>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
                  {activeCoaching?.name || "Exams"}
                </h1>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-[11px] font-semibold shrink-0 border border-disha-purple/20 dark:border-disha-purple-light/30">
              {orderedExams.length} Exams
            </span>
          </header>

          <main className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {orderedExams.length === 0 ? (
              <div className="col-span-full p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-card flex flex-col items-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light">
                  <Award size={22} />
                </div>
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">No exams are currently available for this institute.</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">New exam series yahan jald aayengi.</p>
              </div>
            ) : (
              orderedExams.map((exam, index) => (
                <button
                  key={exam.id}
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coachingId, exam.id, null);
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-ui text-left flex items-center justify-between gap-3 cursor-pointer group shadow-card active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/15 text-disha-purple flex items-center justify-center shrink-0 border border-disha-purple/30 group-hover:scale-105 transition-transform">
                      <Award size={18} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 block">
                        Exam #{index + 1}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                        {exam.examName}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Official Exam Pattern
                      </p>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:bg-disha-purple group-hover:text-white transition-ui shrink-0">
                    <ChevronRight size={16} />
                  </div>
                </button>
              ))
            )}
          </main>
        </div>
      ) : (
        /* ── LEVEL 1: COACHING INSTITUTES DIRECTORY ────────────────────── */
        <div className="w-full max-w-6xl mx-auto p-3.5 sm:p-4 lg:px-8 space-y-4">
          <header className="px-4 py-3 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shadow-card">
            <div className="flex items-center gap-2.5 min-w-0">
              {(onBack || onNavigateTab) && (
                <button
                  onClick={() => {
                    triggerHaptic("light");
                    if (onBack) onBack();
                    else onNavigateTab?.("home");
                  }}
                  className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-700 flex items-center justify-center text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 transition-ui cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  aria-label="Back to Home"
                >
                  <ArrowLeft size={16} />
                </button>
              )}
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 leading-tight">
                  Premier Coaching Test Series
                </h1>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  Verified mock tests crafted by leading educational institutions
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-[11px] font-semibold shrink-0 border border-disha-purple/20 dark:border-disha-purple-light/30">
              {orderedCoachings.length} Institutes
            </span>
          </header>

          <main className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  playClickSound();
                  onNavigateTab("pyq_vault");
                }}
                className="sm:col-span-2 p-4 rounded-2xl bg-white dark:bg-ink-800 border border-disha-purple/35 dark:border-disha-purple-light/35 border-l-4 border-l-disha-purple hover:border-disha-purple dark:hover:border-disha-purple-light transition-ui text-left flex items-center justify-between gap-3 cursor-pointer group shadow-card active:scale-[0.99]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-disha-purple text-white flex items-center justify-center shrink-0 shadow-card group-hover:scale-105 transition-transform">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold text-disha-gold-deep dark:text-disha-gold block">
                      Official PYQ Subject
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                      PYQ (Exam Wise)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                      Complete Previous Year Exam Papers • Practice &amp; Timed Exam Mode
                    </p>
                  </div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-disha-purple/10 dark:bg-ink-700 flex items-center justify-center text-disha-purple dark:text-disha-purple-light group-hover:bg-disha-purple group-hover:text-white transition-ui shrink-0">
                  <ChevronRight size={16} />
                </div>
              </button>
            )}
            {orderedCoachings.length === 0 ? (
              <div className="col-span-full p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 shadow-card flex flex-col items-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 dark:bg-disha-purple/15 border border-disha-purple/20 dark:border-disha-purple-light/30 text-disha-purple dark:text-disha-purple-light">
                  <Building2 size={22} />
                </div>
                <p className="font-bold text-sm text-slate-900 dark:text-slate-50">No coaching institutes available currently.</p>
                <p className="mt-1 text-xs leading-relaxed">Coaching test series yahan jald aayengi. Abhi ke liye subject-wise practice ya PYQ Vault se taiyari shuru karein.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => onNavigateTab?.("topics")} className="px-3.5 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-medium transition-ui cursor-pointer">Subject Practice</button>
                  <button type="button" onClick={() => onNavigateTab?.("pyq_vault")} className="px-3.5 py-2 rounded-xl bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-xs font-medium transition-ui cursor-pointer">PYQ Vault</button>
                </div>
              </div>
            ) : (
              orderedCoachings.map((coaching, index) => (
                <button
                  key={coaching.id}
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coaching.id, null, null);
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 dark:hover:border-disha-purple-light/50 transition-ui text-left flex items-center justify-between gap-3 cursor-pointer group shadow-card active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-disha-purple text-white flex items-center justify-center shrink-0 border border-disha-purple-light/40 shadow-card group-hover:scale-105 transition-transform">
                      <span className="text-base font-extrabold text-white">
                        {coaching.name.charAt(0)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-disha-gold-deep dark:text-disha-gold block">
                        Institute #{index + 1}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate group-hover:text-disha-purple dark:group-hover:text-disha-purple-light transition-colors">
                        {coaching.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {coaching.description || "Verified examination test series and mock papers"}
                      </p>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:bg-disha-purple group-hover:text-white transition-ui shrink-0">
                    <ChevronRight size={16} />
                  </div>
                </button>
              ))
            )}
          </main>
        </div>
      )}
    </div>
  );
};

export default TestSeriesPage;
