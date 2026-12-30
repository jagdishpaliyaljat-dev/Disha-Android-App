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
import {
  sortTestsBySeriesOrder,
  testBelongsDirectlyToExamSeries,
  testBelongsToSeries,
} from "./admin/tests/testManagementUtils";
import { canAccess, consumeFeatureQuota, isUserActivePremium } from "../services/payment/featureAccessService";
import { showAppToast } from "../utils/adminToast";
import {
  ArrowLeft,
  Play,
  RefreshCw,
  Layers,
  ChevronRight,
  Folder,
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
  isAdmin = false,
  userProfile,
}) => {
  // Data State
  const [coachings, setCoachings] = useState<Coaching[]>([]);
  const [exams, setExams] = useState<CoachingExam[]>([]);
  const [seriesList, setSeriesList] = useState<CoachingTestSeries[]>([]);
  const [liveTests, setLiveTests] = useState<LiveTest[]>([]);
  const [draftTests, setDraftTests] = useState<LiveTest[]>([]);
  const [submissions, setSubmissions] = useState<LiveTestSubmission[]>([]);
  const [fetchingTestId, setFetchingTestId] = useState<string | null>(null);
  const [coachingsLoaded, setCoachingsLoaded] = useState(false);
  const [examsLoaded, setExamsLoaded] = useState(false);
  const [seriesLoaded, setSeriesLoaded] = useState(false);
  const [testsLoaded, setTestsLoaded] = useState(false);

  // Subscriptions
  useEffect(() => {
    const unsubCoachings = subscribeToCoachings((data) => {
      const sorted = [...data]
        .filter((c) => c.isActive)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      setCoachings(sorted);
      setCoachingsLoaded(true);
    });

    const unsubLiveTests = subscribeToLiveTests((testsData) => {
      setLiveTests(testsData.filter((t) => t.status !== "draft"));
      setDraftTests(testsData.filter((t) => t.status === "draft"));
      setTestsLoaded(true);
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
      setExamsLoaded(false);
      const unsubExams = subscribeToCoachingExams(coachingId, (data) => {
        const sorted = [...data]
          .filter((e) => e.isActive)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        setExams(sorted);
        setExamsLoaded(true);
      });
      return () => unsubExams();
    } else {
      setExams([]);
      setExamsLoaded(false);
    }
  }, [coachingId]);

  useEffect(() => {
    if (coachingId && examId) {
      setSeriesLoaded(false);
      const unsubSeries = subscribeToCoachingTestSeries(coachingId, examId, (data) => {
        const sorted = [...data]
          .filter((s) => s.isActive)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        setSeriesList(sorted);
        setSeriesLoaded(true);
      });
      return () => unsubSeries();
    } else {
      setSeriesList([]);
      setSeriesLoaded(false);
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

  const directExamTests = useMemo(() => {
    if (!activeExam) return [];
    const childIds = new Set<string>();
    for (const s of orderedSeriesList) {
      for (const id of s.testIds || []) childIds.add(id);
    }
    const matched = liveTests.filter((t) =>
      testBelongsDirectlyToExamSeries(t, activeExam.id, activeExam.directTestIds || [], childIds)
    );
    return sortTestsBySeriesOrder(matched, activeExam.directTestIds || []);
  }, [liveTests, activeExam, orderedSeriesList]);

  // Tests matching active series (ordered by series.testIds when present)
  const seriesTests = useMemo(() => {
    if (!activeSeries) return [];
    const matched = liveTests.filter((t) => {
      if ((activeSeries.testIds && activeSeries.testIds.length > 0) || t.seriesId) {
        return testBelongsToSeries(t, activeSeries.id, activeSeries.testIds || []);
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
    return sortTestsBySeriesOrder(matched, activeSeries.testIds || []);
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
        const todayStamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
        const quotaRes = await consumeFeatureQuota("mock_tests", 1, userProfile, `mock_${test.id}_${todayStamp}`);
        if (!quotaRes.allowed) {
          showAppToast(
            quotaRes.message || "Aaj ki free mock test limit puri ho chuki hai. VIP Pass se unlimited tests lein.",
            "warning",
            "Limit Reached"
          );
          return;
        }
      }

      const extraQs = rawQuestions.map((q, idx) => ({
        ...q,
        id: q.id || `series_${test.id}_q_${idx}`,
      }));
      const questionIds = extraQs.map((q) => q.id);

      onStartSession({
        title: test.title,
        subtitle: `${activeCoaching?.name || "Premium Test Series"} • ${activeExam?.examName || "Test Series"}`,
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
    "group w-full min-h-[64px] px-4 py-3.5 rounded-2xl bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 text-left flex items-center gap-3.5 cursor-pointer active:scale-[0.99] transition-ui hover:border-disha-purple/50 hover:shadow-sm dark:hover:border-disha-purple-light/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple";
  const iconClassName =
    "w-11 h-11 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0 transition-ui group-hover:bg-disha-purple/15 dark:group-hover:bg-disha-purple/25";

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
        className="w-11 h-11 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple/50 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-ui cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
      >
        <ArrowLeft size={18} />
      </button>
      <div className="flex-1 min-w-0">
        {opts.eyebrow && (
          <span className="block truncate text-xs font-semibold uppercase tracking-wide text-[var(--disha-text-muted)] dark:text-slate-500">
            {opts.eyebrow}
          </span>
        )}
        <h1 className="truncate text-xl font-semibold leading-tight text-slate-900 dark:text-slate-50">
          {opts.title}
        </h1>
      </div>
      {opts.countLabel && (
        <span className="shrink-0 rounded-full bg-disha-purple/10 px-2.5 py-1 text-xs font-bold tabular-nums text-disha-purple dark:bg-disha-purple/15 dark:text-disha-purple-light">
          {opts.countLabel}
        </span>
      )}
    </header>
  );

  const renderSkeleton = () => (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-[64px] w-full rounded-2xl border border-[var(--disha-border-subtle)] bg-white px-4 py-3.5 flex items-center gap-3.5 animate-pulse dark:border-ink-600 dark:bg-ink-800/80"
        >
          <div className="w-11 h-11 rounded-xl bg-slate-200 dark:bg-ink-700 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-ink-700" />
            <div className="h-2.5 w-1/3 rounded bg-slate-100 dark:bg-ink-600" />
          </div>
        </div>
      ))}
    </div>
  );

  const renderEmpty = (opts: { icon: React.ElementType; title: string; desc?: string; children?: React.ReactNode }) => {
    const Icon = opts.icon;
    return (
      <div className="flex flex-col items-center px-4 py-10 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-disha-purple/10 text-disha-purple dark:bg-disha-purple/15 dark:text-disha-purple-light">
          <Icon size={22} />
        </div>
        <p className="text-sm font-bold text-slate-900 dark:text-slate-50">{opts.title}</p>
        {opts.desc && (
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">{opts.desc}</p>
        )}
        {opts.children && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{opts.children}</div>
        )}
      </div>
    );
  };

  const testMeta = (test: LiveTest) => {
    const qCount = test.questionCount || (test.questions ? test.questions.length : 25);
    const duration = test.durationMinutes || 120;
    const marks = test.totalMarks || 200;
    const negValue = test.negativeMarking ?? 0.66;
    const negLabel = negValue === 0 ? "0" : `-${negValue}`;
    return `${qCount} Q · ${duration} min · ${marks} marks · ${negLabel}`;
  };

  return (
    <div
      className="flex flex-col w-full min-h-full bg-slate-50 dark:bg-ink-900 text-slate-900 dark:text-slate-50 select-none"
      id="test-series-portal-view"
    >
      {/* ── LEVEL 4: TESTS INSIDE OPTIONAL TEST NAME SERIES ────────────── */}
      {coachingId && examId && seriesId ? (
        <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-4 space-y-3">
          {renderHeader({
            onBack: handleGoPage3,
            backLabel: "Back to Test Series",
            eyebrow: `${activeCoaching?.name || ""} · ${activeExam?.examName || ""}`,
            title: activeSeries?.seriesName || "Tests",
            countLabel: seriesTests.length > 0 ? `${seriesTests.length} Tests` : null,
          })}

          <section className="space-y-2.5">
            {!testsLoaded ? (
              renderSkeleton()
            ) : seriesTests.length === 0 ? (
              renderEmpty({
                icon: FileText,
                title: "No tests in this series yet",
                desc: "Tests will appear here once they are added to this series.",
              })
            ) : (
              seriesTests.map((test, index) => {
                const sub = getTestSubmission(test.id);
                return (
                  <div
                    key={test.id}
                    className="cv-auto flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 dark:border-ink-600 dark:bg-ink-800"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-50">
                        <span className="mr-1.5  text-xs tabular-nums text-[var(--disha-text-muted)] dark:text-slate-500">{index + 1}.</span>
                        {test.title}
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        <span>{testMeta(test)}</span>
                        {sub && (
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                            {sub.score}/{sub.totalMarks} · {sub.accuracy.toFixed(0)}%
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartLiveTest(test)}
                      className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-disha-purple px-4 text-xs font-bold text-white transition-ui hover:bg-disha-purple-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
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
        /* ── LEVEL 3: TEST SERIES CONTENT (OPTIONAL SUB-SERIES + DIRECT TESTS) */
        <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-4 space-y-3">
          {renderHeader({
            onBack: handleGoPage2,
            backLabel: "Back to Test Series list",
            eyebrow: activeCoaching?.name || null,
            title: activeExam?.examName || "Test Series",
            countLabel:
              orderedSeriesList.length > 0 && directExamTests.length === 0
                ? `${orderedSeriesList.length} Groups`
                : directExamTests.length > 0 && orderedSeriesList.length === 0
                  ? `${directExamTests.length} Tests`
                  : orderedSeriesList.length > 0 || directExamTests.length > 0
                    ? `${orderedSeriesList.length} Groups · ${directExamTests.length} Tests`
                    : null,
          })}

          <section className="space-y-3">
            {!seriesLoaded || !testsLoaded ? (
              renderSkeleton()
            ) : orderedSeriesList.length === 0 && directExamTests.length === 0 ? (
              renderEmpty({
                icon: Layers,
                title: "No tests in this test series yet",
                desc:
                  isAdmin &&
                  draftTests.some((t) =>
                    testBelongsDirectlyToExamSeries(t, activeExam?.id || "", activeExam?.directTestIds || [])
                  )
                    ? "Draft test found here, but hidden from students. Open Admin → Tests → Premium Test Series and tap Publish."
                    : "Tests for this series will appear here once published.",
                children: onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onNavigateTab("pyq_vault");
                    }}
                    className="flex h-11 cursor-pointer items-center rounded-xl bg-disha-purple px-5 text-xs font-bold text-white transition-ui hover:bg-disha-purple-deep active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    Open PYQ Vault
                  </button>
                ),
              })
            ) : (
              <>
                {orderedSeriesList.length > 0 && (
                  <div className="space-y-2.5">
                    {orderedSeriesList.map((series) => {
                      const testCount = liveTests.filter((t) =>
                        testBelongsToSeries(t, series.id, series.testIds || [])
                      ).length;
                      return (
                        <button
                          key={series.id}
                          type="button"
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
                            <div className="flex items-center gap-2">
                              <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-50">
                                {series.seriesName}
                              </h3>
                              {series.badge && (
                                <span className="shrink-0 rounded-full bg-disha-purple/10 px-2 py-0.5 text-xs font-semibold text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light">
                                  {series.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {series.description
                                ? `${series.description}${testCount > 0 ? ` · ${testCount} Tests` : ""}`
                                : testCount > 0
                                  ? `${testCount} ${testCount === 1 ? "Test" : "Tests"} available`
                                  : "Open test name series"}
                            </p>
                          </div>
                          <ChevronRight size={18} className="shrink-0 text-slate-300 dark:text-slate-500 group-hover:text-disha-purple transition-ui" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {directExamTests.length > 0 && (
                  <div className="space-y-2.5">
                    {orderedSeriesList.length > 0 && (
                      <h3 className="px-0.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Direct Tests
                      </h3>
                    )}
                    {directExamTests.map((test, index) => {
                      const sub = getTestSubmission(test.id);
                      return (
                        <div
                          key={test.id}
                          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 dark:border-ink-600 dark:bg-ink-800"
                        >
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-50">
                              <span className="mr-1.5 text-xs tabular-nums text-[var(--disha-text-muted)] dark:text-slate-500">{index + 1}.</span>
                              {test.title}
                            </h3>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              <span>{testMeta(test)}</span>
                              {sub && (
                                <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                  {sub.score}/{sub.totalMarks} · {sub.accuracy.toFixed(0)}%
                                </span>
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleStartLiveTest(test)}
                            className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-disha-purple px-4 text-xs font-bold text-white transition-ui hover:bg-disha-purple-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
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
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : coachingId ? (
        /* ── LEVEL 2: TEST SERIES NAMES FOR EXAM ───────────────────────── */
        <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-4 space-y-3">
          {renderHeader({
            onBack: handleGoPage1,
            backLabel: "Back to Exams",
            eyebrow: "Premium Test Series",
            title: activeCoaching?.name || "Test Series",
            countLabel: orderedExams.length > 0 ? `${orderedExams.length} Series` : null,
          })}

          <section className="space-y-2.5">
            {!examsLoaded ? (
              renderSkeleton()
            ) : orderedExams.length === 0 ? (
              renderEmpty({
                icon: Layers,
                title: "No test series for this exam yet",
                desc: "Test series will appear here once they are added.",
              })
            ) : (
              orderedExams.map((exam) => (
                <button
                  key={exam.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coachingId, exam.id, null);
                  }}
                  className={rowClassName}
                >
                  <div className={iconClassName}>
                    <Layers size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-50">
                        {exam.examName}
                      </h3>
                      {exam.badge && (
                        <span className="shrink-0 rounded-full bg-disha-purple/10 px-2 py-0.5 text-xs font-semibold text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light">
                          {exam.badge}
                        </span>
                      )}
                    </div>
                    {exam.description && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                        {exam.description}
                      </p>
                    )}
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-slate-300 dark:text-slate-500 group-hover:text-disha-purple transition-ui" />
                </button>
              ))
            )}
          </section>
        </div>
      ) : (
        /* ── LEVEL 1: EXAM NAMES DIRECTORY ─────────────────────────────── */
        <div className="w-full max-w-5xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-4 space-y-3">
          {renderHeader({
            onBack: () => {
              triggerHaptic("light");
              if (onBack) onBack();
              else onNavigateTab?.("home");
            },
            backLabel: "Back to Home",
            eyebrow: null,
            title: "Premium Test Series",
            countLabel: orderedCoachings.length > 0 ? `${orderedCoachings.length} Exams` : null,
          })}
          <p className="-mt-1.5 px-0.5 text-xs text-slate-500 dark:text-slate-400">
            Exam-wise curated mock test series
          </p>

          <section className="space-y-2.5">
            {!coachingsLoaded ? (
              renderSkeleton()
            ) : orderedCoachings.length === 0 ? (
              renderEmpty({
                icon: Folder,
                title: "No exam folders yet",
                desc: "Premium test series folders will appear here once added. You can practice subject-wise or with official PYQ papers meanwhile.",
                children: onNavigateTab && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        onNavigateTab("topics");
                      }}
                      className="flex h-11 cursor-pointer items-center rounded-xl bg-disha-purple px-5 text-xs font-bold text-white transition-ui hover:bg-disha-purple-deep active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      Subject Practice
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        onNavigateTab("pyq_vault");
                      }}
                      className="flex h-11 cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-5 text-xs font-bold text-slate-700 transition-ui hover:border-disha-purple/50 hover:text-disha-purple active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple dark:border-ink-600 dark:bg-ink-800 dark:text-slate-200 dark:hover:text-disha-purple-light"
                    >
                      PYQ Vault
                    </button>
                  </>
                ),
              })
            ) : (
              orderedCoachings.map((coaching) => (
                <button
                  key={coaching.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    playClickSound();
                    onNavigate(coaching.id, null, null);
                  }}
                  className={rowClassName}
                >
                  <div className={iconClassName}>
                    <Folder size={19} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-50">
                      {coaching.name}
                    </h3>
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                      {coaching.description || "Open exam test series"}
                    </p>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-slate-300 dark:text-slate-500 group-hover:text-disha-purple transition-ui" />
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
