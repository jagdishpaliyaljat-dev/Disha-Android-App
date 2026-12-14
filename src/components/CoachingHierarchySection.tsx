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
import { ArrowLeft, Play, Layers, ChevronRight, Award } from "lucide-react";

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
    "w-full min-h-[52px] px-3.5 py-3 rounded-2xl bg-[#F8FAFC] dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-left flex items-center gap-3 cursor-pointer active:scale-[0.99] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple";
  const iconClassName =
    "w-10 h-10 rounded-[10px] bg-disha-purple/10 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0";
  const shellClassName =
    "w-full bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600 overflow-hidden";
  const headerClassName =
    "px-4 py-3 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 sticky top-0 bg-white/95 dark:bg-ink-800/95 backdrop-blur-xs z-10";
  const backBtnClassName =
    "w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 border border-slate-200 dark:border-ink-600 transition-colors cursor-pointer shrink-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple";
  const countChipClassName =
    "px-2.5 py-1 rounded-full bg-disha-purple/10 dark:bg-ink-700 text-disha-purple dark:text-disha-purple-light text-[11px] font-bold shrink-0";

  const renderHeader = (opts: {
    onBack: () => void;
    backLabel: string;
    eyebrow?: string | null;
    title: string;
    countLabel?: string | null;
  }) => (
    <header className={headerClassName}>
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button type="button" onClick={opts.onBack} className={backBtnClassName} aria-label={opts.backLabel}>
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          {opts.eyebrow && (
            <span className="block text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
              {opts.eyebrow}
            </span>
          )}
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-50 truncate leading-tight">
            {opts.title}
          </h2>
        </div>
      </div>
      {opts.countLabel && <span className={countChipClassName}>{opts.countLabel}</span>}
    </header>
  );

  const renderEmpty = (title: string) => (
    <div className="py-10 px-4 text-center">
      <p className="text-sm font-bold text-slate-900 dark:text-slate-50">{title}</p>
    </div>
  );

  // ──────────────────────────────────────────
  // LEVEL 4: TESTS INSIDE SELECTED TEST SERIES
  // ──────────────────────────────────────────
  if (selectedCoaching && selectedExam && selectedSeries) {
    const seriesTests = liveTests.filter((t) => {
      if (selectedSeries.testIds && selectedSeries.testIds.length > 0) {
        return selectedSeries.testIds.includes(t.id);
      }
      const examName = selectedExam.examName?.trim().toLowerCase();
      if (!examName) return false;
      return (
        t.examCategory?.toLowerCase() === examName ||
        t.title?.toLowerCase().includes(examName)
      );
    });

    return (
      <div className={shellClassName}>
        {renderHeader({
          onBack: handleBackToSeries,
          backLabel: "Back to Test Series list",
          eyebrow: `${selectedCoaching.name} • ${selectedExam.examName}`,
          title: selectedSeries.seriesName,
          countLabel: seriesTests.length > 0 ? `${seriesTests.length} Tests` : null,
        })}

        <div className="p-3 space-y-2.5">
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
                  className="px-3.5 py-3 rounded-2xl bg-[#F8FAFC] dark:bg-ink-900 border border-slate-200 dark:border-ink-600 flex items-center gap-3"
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
                    onClick={() => onStartLiveTest(test)}
                    className="h-11 px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep active:scale-95 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <Play size={13} fill="currentColor" />
                    <span>{sub ? "Re-attempt Test" : "Start Test"}</span>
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
  // LEVEL 3: TEST SERIES LIST FOR EXAM
  // ──────────────────────────────────────────
  if (selectedCoaching && selectedExam) {
    return (
      <div className={shellClassName}>
        {renderHeader({
          onBack: handleBackToExams,
          backLabel: "Back to Exam list",
          eyebrow: selectedCoaching.name,
          title: selectedExam.examName,
          countLabel: orderedSeriesList.length > 0 ? `${orderedSeriesList.length} Series` : null,
        })}

        <div className="p-3 space-y-2.5">
          {orderedSeriesList.length === 0 ? (
            renderEmpty("No test series for this exam yet")
          ) : (
            orderedSeriesList.map((series) => (
              <button
                key={series.id}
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
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                    {series.seriesName}
                  </h3>
                  {series.description && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 line-clamp-1">
                      {series.description}
                    </p>
                  )}
                </div>
                <ChevronRight size={18} className="text-slate-300 dark:text-slate-500 shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────
  // LEVEL 2: EXAMS LIST FOR COACHING
  // ──────────────────────────────────────────
  if (selectedCoaching) {
    return (
      <div className={shellClassName}>
        {renderHeader({
          onBack: handleBackToCoachings,
          backLabel: "Back to Coaching list",
          eyebrow: null,
          title: selectedCoaching.name,
          countLabel: orderedExams.length > 0 ? `${orderedExams.length} Exams` : null,
        })}

        <div className="p-3 space-y-2.5">
          {orderedExams.length === 0 ? (
            renderEmpty("No exams for this institute yet")
          ) : (
            orderedExams.map((exam) => (
              <button
                key={exam.id}
                onClick={() => {
                  triggerHaptic("light");
                  playClickSound();
                  setSelectedExam(exam);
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
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────
  // LEVEL 1: COACHINGS DIRECTORY
  // ──────────────────────────────────────────
  return (
    <div className={shellClassName}>
      <header className="px-4 py-3 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-50 leading-tight truncate">
          Premier Coaching Test Series
        </h2>
        {orderedCoachings.length > 0 && (
          <span className={countChipClassName}>{orderedCoachings.length} Institutes</span>
        )}
      </header>

      <div className="p-3 space-y-2.5">
        {orderedCoachings.length === 0 ? (
          renderEmpty("No coaching institutes yet")
        ) : (
          orderedCoachings.map((coaching) => (
            <button
              key={coaching.id}
              onClick={() => {
                triggerHaptic("light");
                playClickSound();
                setSelectedCoaching(coaching);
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
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 line-clamp-1">
                    {coaching.description}
                  </p>
                )}
              </div>
              <ChevronRight size={18} className="text-slate-300 dark:text-slate-500 shrink-0" />
            </button>
          ))
        )}
      </div>
    </div>
  );
};
export default CoachingHierarchySection;
