import React, { useMemo } from "react";
import {
  Coaching,
  CoachingExam,
  CoachingTestSeries,
  LiveTest,
  LiveTestSubmission,
  MCQSession,
} from "../types";
import {
  subscribeToCoachings,
  subscribeToCoachingExams,
  subscribeToCoachingTestSeries,
} from "../utils/coachingHierarchyStorage";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import {
  sortTestsBySeriesOrder,
  testBelongsDirectlyToExamSeries,
  testBelongsToSeries,
} from "./admin/tests/testManagementUtils";
import { ArrowLeft, Play, Layers, ChevronRight, Folder, FileText } from "lucide-react";

interface CoachingHierarchySectionProps {
  liveTests: LiveTest[];
  submissions: LiveTestSubmission[];
  onStartLiveTest: (test: LiveTest) => void;
  onStartSession: (session: MCQSession) => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
}

export const CoachingHierarchySection: React.FC<CoachingHierarchySectionProps> = ({
  liveTests,
  submissions,
  onStartLiveTest,
}) => {
  // Navigation State
  const [selectedCoaching, setSelectedCoaching] = React.useState<Coaching | null>(null);
  const [selectedExam, setSelectedExam] = React.useState<CoachingExam | null>(null);
  const [selectedSeries, setSelectedSeries] = React.useState<CoachingTestSeries | null>(null);

  // Data Collections
  const [coachings, setCoachings] = React.useState<Coaching[]>([]);
  const [exams, setExams] = React.useState<CoachingExam[]>([]);
  const [seriesList, setSeriesList] = React.useState<CoachingTestSeries[]>([]);

  // Subscriptions
  React.useEffect(() => {
    const unsubCoachings = subscribeToCoachings((data) => {
      const sorted = [...data]
        .filter((c) => c.isActive)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
      setCoachings(sorted);
    });
    return () => unsubCoachings();
  }, []);

  React.useEffect(() => {
    if (selectedCoaching) {
      const unsubExams = subscribeToCoachingExams(selectedCoaching.id, (data) => {
        const sorted = [...data]
          .filter((e) => e.isActive)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        setExams(sorted);
      });
      return () => unsubExams();
    } else {
      setExams([]);
    }
  }, [selectedCoaching]);

  React.useEffect(() => {
    if (selectedCoaching && selectedExam) {
      const unsubSeries = subscribeToCoachingTestSeries(selectedCoaching.id, selectedExam.id, (data) => {
        const sorted = [...data]
          .filter((s) => s.isActive)
          .sort((a, b) => (a.order || 0) - (b.order || 0));
        setSeriesList(sorted);
      });
      return () => unsubSeries();
    } else {
      setSeriesList([]);
    }
  }, [selectedCoaching, selectedExam]);

  // Ordered lists
  const orderedCoachings = useMemo(() => {
    return [...coachings].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [coachings]);

  const orderedExams = useMemo(() => {
    return exams
      .filter((e) => e.coachingId === selectedCoaching?.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [exams, selectedCoaching]);

  const orderedSeriesList = useMemo(() => {
    return seriesList
      .filter((s) => s.coachingId === selectedCoaching?.id && s.examId === selectedExam?.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [seriesList, selectedCoaching, selectedExam]);

  // Navigation handlers
  const handleBackToCoachings = () => {
    triggerHaptic("light");
    playClickSound();
    setSelectedCoaching(null);
    setSelectedExam(null);
    setSelectedSeries(null);
  };

  const handleBackToExams = () => {
    triggerHaptic("light");
    playClickSound();
    setSelectedExam(null);
    setSelectedSeries(null);
  };

  const handleBackToSeries = () => {
    triggerHaptic("light");
    playClickSound();
    setSelectedSeries(null);
  };

  // Helper for test submission
  const getTestSubmission = (testId: string) => {
    return submissions.find((s) => s.testId === testId);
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
          <span className="block truncate text-[12px] font-semibold uppercase tracking-wide text-[var(--disha-text-muted)] dark:text-slate-500">
            {opts.eyebrow}
          </span>
        )}
        <h2 className="truncate text-[17px] font-semibold leading-tight text-slate-900 dark:text-slate-50">
          {opts.title}
        </h2>
      </div>
      {opts.countLabel && (
        <span className="shrink-0 rounded-full bg-disha-purple/10 px-2.5 py-1 text-[12px] font-bold tabular-nums text-disha-purple dark:bg-disha-purple/15 dark:text-disha-purple-light">
          {opts.countLabel}
        </span>
      )}
    </header>
  );

  const renderEmpty = (opts: { icon: React.ElementType; title: string; desc?: string }) => {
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

  // ──────────────────────────────────────────
  // LEVEL 4: TESTS INSIDE OPTIONAL TEST NAME SERIES
  // ──────────────────────────────────────────
  if (selectedCoaching && selectedExam && selectedSeries) {
    const matchedTests = liveTests.filter((t) => {
      if ((selectedSeries.testIds && selectedSeries.testIds.length > 0) || t.seriesId) {
        return testBelongsToSeries(t, selectedSeries.id, selectedSeries.testIds || []);
      }
      const examName = selectedExam.examName?.trim().toLowerCase();
      if (!examName) return false;
      return (
        t.examCategory?.toLowerCase() === examName ||
        t.title?.toLowerCase().includes(examName)
      );
    });
    const seriesTests = sortTestsBySeriesOrder(matchedTests, selectedSeries.testIds || []);

    return (
      <div className="mx-auto w-full max-w-3xl space-y-3">
        {renderHeader({
          onBack: handleBackToSeries,
          backLabel: "Back to Test Series",
          eyebrow: `${selectedCoaching.name} · ${selectedExam.examName}`,
          title: selectedSeries.seriesName,
          countLabel: seriesTests.length > 0 ? `${seriesTests.length} Tests` : null,
        })}

        <div className="space-y-2.5">
          {seriesTests.length === 0 ? (
            renderEmpty({ icon: FileText, title: "No tests in this series yet", desc: "Tests will appear here once they are added to this series." })
          ) : (
            seriesTests.map((test, index) => {
              const sub = getTestSubmission(test.id);
              return (
                <div
                  key={test.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 dark:border-ink-600 dark:bg-ink-800"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-50">
                      <span className="mr-1.5  text-xs tabular-nums text-[var(--disha-text-muted)] dark:text-slate-500">{index + 1}.</span>
                      {test.title}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      <span>{testMeta(test)}</span>
                      {sub && (
                        <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[12px] font-bold text-emerald-700 dark:text-emerald-400">
                          {sub.score}/{sub.totalMarks} · {sub.accuracy.toFixed(0)}%
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartLiveTest(test)}
                    className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-disha-purple px-4 text-xs font-bold text-white transition-ui hover:bg-disha-purple-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <Play size={13} fill="currentColor" />
                    <span>{sub ? "Re-attempt" : "Start Test"}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────
  // LEVEL 3: OPTIONAL TEST NAME SERIES + DIRECT TESTS
  // ──────────────────────────────────────────
  if (selectedCoaching && selectedExam) {
    const childIds = new Set<string>();
    for (const s of orderedSeriesList) {
      for (const id of s.testIds || []) childIds.add(id);
    }
    const directTests = sortTestsBySeriesOrder(
      liveTests.filter((t) =>
        testBelongsDirectlyToExamSeries(t, selectedExam.id, selectedExam.directTestIds || [], childIds)
      ),
      selectedExam.directTestIds || []
    );

    return (
      <div className="mx-auto w-full max-w-3xl space-y-3">
        {renderHeader({
          onBack: handleBackToExams,
          backLabel: "Back to Test Series list",
          eyebrow: selectedCoaching.name,
          title: selectedExam.examName,
          countLabel:
            orderedSeriesList.length > 0 && directTests.length === 0
              ? `${orderedSeriesList.length} Groups`
              : directTests.length > 0 && orderedSeriesList.length === 0
                ? `${directTests.length} Tests`
                : orderedSeriesList.length > 0 || directTests.length > 0
                  ? `${orderedSeriesList.length} Groups · ${directTests.length} Tests`
                  : null,
        })}

        <div className="space-y-3">
          {orderedSeriesList.length === 0 && directTests.length === 0 ? (
            renderEmpty({ icon: Layers, title: "No tests in this test series yet", desc: "Tests for this series will appear here once published." })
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
                          setSelectedSeries(series);
                        }}
                        className={rowClassName}
                      >
                        <div className={iconClassName}>
                          <Layers size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-50">
                              {series.seriesName}
                            </h3>
                            {series.badge && (
                              <span className="shrink-0 rounded-full bg-disha-purple/10 px-2 py-0.5 text-[12px] font-semibold text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light">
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

              {directTests.length > 0 && (
                <div className="space-y-2.5">
                  {orderedSeriesList.length > 0 && (
                    <h3 className="px-0.5 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Direct Tests
                    </h3>
                  )}
                  {directTests.map((test, index) => {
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
                              <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[12px] font-bold text-emerald-700 dark:text-emerald-400">
                                {sub.score}/{sub.totalMarks} · {sub.accuracy.toFixed(0)}%
                              </span>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartLiveTest(test)}
                          className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-disha-purple px-4 text-xs font-bold text-white transition-ui hover:bg-disha-purple-deep active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                        >
                          <Play size={13} fill="currentColor" />
                          <span>{sub ? "Re-attempt" : "Start Test"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────
  // LEVEL 2: TEST SERIES NAMES FOR EXAM
  // ──────────────────────────────────────────
  if (selectedCoaching) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-3">
        {renderHeader({
          onBack: handleBackToCoachings,
          backLabel: "Back to Exams",
          eyebrow: "Premium Test Series",
          title: selectedCoaching.name,
          countLabel: orderedExams.length > 0 ? `${orderedExams.length} Series` : null,
        })}

        <div className="space-y-2.5">
          {orderedExams.length === 0 ? (
            renderEmpty({ icon: Layers, title: "No test series for this exam yet", desc: "Test series will appear here once they are added." })
          ) : (
            orderedExams.map((exam) => (
              <button
                key={exam.id}
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  playClickSound();
                  setSelectedExam(exam);
                }}
                className={rowClassName}
              >
                <div className={iconClassName}>
                  <Layers size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-50">
                      {exam.examName}
                    </h3>
                    {exam.badge && (
                      <span className="shrink-0 rounded-full bg-disha-purple/10 px-2 py-0.5 text-[12px] font-semibold text-disha-purple dark:bg-disha-purple/20 dark:text-disha-purple-light">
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
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────
  // LEVEL 1: EXAM NAMES DIRECTORY
  // ──────────────────────────────────────────
  return (
    <div className="mx-auto w-full max-w-3xl space-y-3">
      <div className="flex items-center gap-2.5 px-0.5 py-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold leading-tight text-slate-900 dark:text-slate-50">
            Premium Test Series
          </h2>
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            Exam-wise curated mock test series
          </p>
        </div>
        {orderedCoachings.length > 0 && (
          <span className="shrink-0 rounded-full bg-disha-purple/10 px-2.5 py-1 text-[12px] font-bold tabular-nums text-disha-purple dark:bg-disha-purple/15 dark:text-disha-purple-light">
            {orderedCoachings.length} Exams
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        {orderedCoachings.length === 0 ? (
          renderEmpty({
            icon: Folder,
            title: "No exam folders yet",
            desc: "Premium test series folders will appear here once added. You can practice subject-wise or with official PYQ papers meanwhile.",
          })
        ) : (
          orderedCoachings.map((coaching) => (
            <button
              key={coaching.id}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                playClickSound();
                setSelectedCoaching(coaching);
              }}
              className={rowClassName}
            >
              <div className={iconClassName}>
                <Folder size={19} />
              </div>
              <div className="min-w-0 flex-1">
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
      </div>
    </div>
  );
};
export default CoachingHierarchySection;
