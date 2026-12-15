import React, { useState, useEffect, useMemo } from "react";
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
  Layers,
  ChevronRight,
  Award,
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

  const rowClassName =
    "w-full min-h-[56px] px-3.5 py-3 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-left flex items-center gap-3 cursor-pointer active:scale-[0.99] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple";
  const iconClassName =
    "w-10 h-10 rounded-[10px] bg-disha-purple/10 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0";

  const renderHeader = (opts: {
    onBack: () => void;
    backLabel: string;
    eyebrow?: string | null;
    title: string;
    countLabel?: string | null;
  }) => (
    <header className="flex items-center gap-2.5 px-0.5 py-1">
      <button
        type="button"
        onClick={opts.onBack}
        aria-label={opts.backLabel}
        className="w-11 h-11 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
      >
        <ArrowLeft size={18} />
      </button>
      <div className="flex-1 min-w-0">
        {opts.eyebrow && (
          <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
            {opts.eyebrow}
          </span>
        )}
        <h1 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-tight truncate">
          {opts.title}
        </h1>
      </div>
      {opts.countLabel && (
        <span className="px-2.5 py-1 rounded-full bg-disha-purple/10 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold shrink-0">
          {opts.countLabel}
        </span>
      )}
    </header>
  );

  const renderEmpty = (title: string, children?: React.ReactNode) => (
    <div className="py-10 px-4 text-center">
      <p className="text-sm font-bold text-slate-900 dark:text-slate-50">{title}</p>
      {children}
    </div>
  );

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#F8FAFC] dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none"
      id="test-series-portal-view"
    >
      {/* ── LEVEL 4: TESTS VIEW ────────────────────────────────────────── */}
      {coachingId && examId && seriesId ? (
        <div className="w-full max-w-2xl mx-auto px-3.5 py-3 space-y-2.5">
          {renderHeader({
            onBack: handleGoPage3,
            backLabel: "Back to Test Series list",
            eyebrow: `${activeCoaching?.name || ""} • ${activeExam?.examName || ""}`,
            title: activeSeries?.seriesName || "Tests",
            countLabel: seriesTests.length > 0 ? `${seriesTests.length} Tests` : null,
          })}

          <section className="space-y-2.5">
            {seriesTests.length === 0 ? (
              renderEmpty("No tests in this series yet")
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
                    className="px-3.5 py-3 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                        <span className="text-slate-400 font-mono text-xs mr-1.5">{index + 1}.</span>
                        {test.title}
                      </h3>
                      <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 font-mono tabular-nums">
                        <span>
                          {qCount} Q • {duration} Mins • {marks} Marks • Neg {negMark}
                        </span>
                        {sub && (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                            {sub.score}/{sub.totalMarks} ({sub.accuracy.toFixed(0)}%)
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => handleStartLiveTest(test)}
                      className="h-11 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      {fetchingTestId === test.id ? (
                        <RefreshCw size={14} className="animate-spin" />
                      ) : (
                        <Play size={14} fill="currentColor" />
                      )}
                      <span>{sub ? "Re-attempt" : "Start Test"}</span>
                    </button>
                  </div>
                );
              })
            )}
          </section>
        </div>
      ) : coachingId && examId ? (
        /* ── LEVEL 3: TEST SERIES PACKAGES ─────────────────────────────── */
        <div className="w-full max-w-2xl mx-auto px-3.5 py-3 space-y-2.5">
          {renderHeader({
            onBack: handleGoPage2,
            backLabel: "Back to Exam list",
            eyebrow: activeCoaching?.name || null,
            title: activeExam?.examName || "Test Series",
            countLabel: orderedSeriesList.length > 0 ? `${orderedSeriesList.length} Series` : null,
          })}

          <section className="space-y-2.5">
            {orderedSeriesList.length === 0 ? (
              renderEmpty(
                "No test series for this exam yet",
                onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab("pyq_vault");
                    }}
                    className="h-11 px-5 mt-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] text-white text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    Open PYQ Vault
                  </button>
                )
              )
            ) : (
              orderedSeriesList.map((series) => (
                <button
                  key={series.id}
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coachingId, examId, series.id);
                  }}
                  className={rowClassName}
                >
                  <div className={iconClassName}>
                    <Layers size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {series.seriesName}
                    </h3>
                    {series.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {series.description}
                      </p>
                    )}
                  </div>
                  <ChevronRight size={18} className="text-slate-300 dark:text-slate-500 shrink-0" />
                </button>
              ))
            )}
          </section>
        </div>
      ) : coachingId ? (
        /* ── LEVEL 2: EXAMS DIRECTORY ──────────────────────────────────── */
        <div className="w-full max-w-2xl mx-auto px-3.5 py-3 space-y-2.5">
          {renderHeader({
            onBack: handleGoPage1,
            backLabel: "Back to Coaching list",
            eyebrow: null,
            title: activeCoaching?.name || "Exams",
            countLabel: orderedExams.length > 0 ? `${orderedExams.length} Exams` : null,
          })}

          <section className="space-y-2.5">
            {orderedExams.length === 0 ? (
              renderEmpty("No exams for this institute yet")
            ) : (
              orderedExams.map((exam) => (
                <button
                  key={exam.id}
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coachingId, exam.id, null);
                  }}
                  className={rowClassName}
                >
                  <div className={iconClassName}>
                    <Award size={18} />
                  </div>
                  <h3 className="flex-1 min-w-0 text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {exam.examName}
                  </h3>
                  <ChevronRight size={18} className="text-slate-300 dark:text-slate-500 shrink-0" />
                </button>
              ))
            )}
          </section>
        </div>
      ) : (
        /* ── LEVEL 1: COACHING INSTITUTES DIRECTORY ────────────────────── */
        <div className="w-full max-w-2xl mx-auto px-3.5 py-3 space-y-2.5">
          {renderHeader({
            onBack: () => {
              triggerHaptic("light");
              if (onBack) onBack();
              else onNavigateTab?.("home");
            },
            backLabel: "Back to Home",
            eyebrow: null,
            title: "Premier Coaching Test Series",
            countLabel: orderedCoachings.length > 0 ? `${orderedCoachings.length} Institutes` : null,
          })}

          <section className="space-y-2.5">
            {orderedCoachings.length === 0 ? (
              renderEmpty(
                "No coaching institutes yet",
                onNavigateTab && (
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        onNavigateTab("topics");
                      }}
                      className="h-11 px-5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-[0.99] text-white text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      Subject Practice
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        onNavigateTab("pyq_vault");
                      }}
                      className="h-11 px-5 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      PYQ Vault
                    </button>
                  </div>
                )
              )
            ) : (
              orderedCoachings.map((coaching) => (
                <button
                  key={coaching.id}
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coaching.id, null, null);
                  }}
                  className={rowClassName}
                >
                  <div className={iconClassName}>
                    <span className="text-base font-bold text-disha-purple dark:text-disha-purple-light">
                      {coaching.name.charAt(0)}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                      {coaching.name}
                    </h3>
                    {coaching.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {coaching.description}
                      </p>
                    )}
                  </div>
                  <ChevronRight size={18} className="text-slate-300 dark:text-slate-500 shrink-0" />
                </button>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default TestSeriesPage;
