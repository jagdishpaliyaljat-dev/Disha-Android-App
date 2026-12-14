import React, { useMemo, useState, useEffect } from "react";
import { motion } from "motion/react";
import { staggerContainer, staggerItem } from "../utils/motionPresets";
import {
  ProgressStore,
  AppSettings,
  Subject,
  Chapter,
  Question,
  DailyStudyHistory,
  ActiveTab,
  MCQSession,
  UserProfile,
} from "../types";
import {
  Target,
  TrendingUp,
  BookOpen,
  Flame,
  RotateCcw,
  ArrowLeft,
  Share2,
  AlertTriangle,
  Sparkles,
  Zap,
  Lock,
  CheckCircle2,
} from "lucide-react";
import { getLast7DaysStudyData, loadStudyHistoryFromStorage } from "../utils/storage";
import { isDueToday, getTodayDateString, addDaysToDate } from "../utils/revision";
import ShareModal, { ShareData } from "./ShareModal";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { loadUserProfile } from "../utils/userProfileStorage";
import { loadPerformanceStore } from "../utils/performanceStorage";
import {
  diagnoseStudentWeaknesses,
  createRemedialTestSession,
} from "../services/aiWeaknessPrescriptionService";
import { canAccess } from "../services/payment/featureAccessService";
import { isVipProgramEnabled } from "../services/payment/premiumConfigService";
import { useBackHandler } from "../hooks/useBackHandler";

interface AnalyticsTabProps {
  progressStore: ProgressStore;
  settings: AppSettings;
  subjects: Subject[];
  chapters: Chapter[];
  questions: Question[];
  studyHistory?: DailyStudyHistory;
  userProfile?: UserProfile | null;
  onStartSession?: (session: MCQSession) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onBack?: () => void;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  progressStore,
  settings,
  subjects,
  chapters,
  questions,
  studyHistory,
  userProfile,
  onStartSession,
  onNavigateTab,
  onBack,
}) => {
  const todayStr = settings.todayDate || getTodayDateString();
  const [activeTab, setActiveTab] = useState<"overview" | "weakness" | "subjects">("overview");
  const [subjectFilter, setSubjectFilter] = useState<"all" | "weak" | "strong">("all");
  const [shareData, setShareData] = useState<ShareData | null>(null);
  useBackHandler(Boolean(shareData), () => setShareData(null));
  const [vipEnabled, setVipEnabled] = useState<boolean>(() => isVipProgramEnabled());

  useEffect(() => {
    const sync = () => setVipEnabled(isVipProgramEnabled());
    window.addEventListener("disha_monetization_updated", sync);
    return () => window.removeEventListener("disha_monetization_updated", sync);
  }, []);

  const currentUserProfile = userProfile || loadUserProfile();
  const studentName = currentUserProfile?.full_name || currentUserProfile?.name || "Aspirant";
  const targetExam = settings.selectedExam || "Rajasthan Exam Prep";

  // 1. Core Stats
  const stats = useMemo(() => {
    let totalPracticed = 0;
    let totalCorrectCount = 0;
    let totalWrongCount = 0;
    const stageCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
    const dueQuestions: Question[] = [];
    const wrongQuestions: Question[] = [];

    questions.forEach((q) => {
      const p = progressStore[q.id];
      if (p && p.status !== "unattempted") {
        totalPracticed++;
        if (p.status === "correct") totalCorrectCount++;
        else if (p.status === "wrong") {
          totalWrongCount++;
          wrongQuestions.push(q);
        }
        const stage = Math.min(Math.max(p.stage || 0, 0), 4);
        stageCounts[stage] = (stageCounts[stage] || 0) + 1;
        if (isDueToday(p, todayStr)) dueQuestions.push(q);
      }
    });

    const totalAnswerAttempts = totalCorrectCount + totalWrongCount;
    const overallAccuracy =
      totalAnswerAttempts > 0 ? Math.round((totalCorrectCount / totalAnswerAttempts) * 100) : 0;
    const negativeMarksLost = Number((totalWrongCount * 0.33).toFixed(2));
    const masteredCount = (stageCounts[3] || 0) + (stageCounts[4] || 0);
    const totalAvailableQuestions = questions.length;
    const syllabusCoverage =
      totalAvailableQuestions > 0 ? Math.round((totalPracticed / totalAvailableQuestions) * 100) : 0;

    return {
      totalPracticed,
      totalCorrectCount,
      totalWrongCount,
      totalAnswerAttempts,
      overallAccuracy,
      negativeMarksLost,
      stageCounts,
      dueQuestions,
      wrongQuestions,
      masteredCount,
      syllabusCoverage,
      totalAvailableQuestions,
    };
  }, [questions, progressStore, todayStr]);

  // 2. Streak (local todayStr-aligned, 0 when no activity)
  const streakDays = useMemo(() => {
    const history = studyHistory || loadStudyHistoryFromStorage();
    if (!history) return stats.totalPracticed > 0 ? 1 : 0;
    let streak = 0;
    const todayHasActivity = (history[todayStr]?.correct || 0) + (history[todayStr]?.wrong || 0) > 0;
    const startOffset = todayHasActivity ? 0 : 1;
    for (let i = startOffset; i < 30 + startOffset; i++) {
      const dStr = addDaysToDate(todayStr, -i);
      const entry = history[dStr];
      if (entry && entry.correct + entry.wrong > 0) {
        streak++;
      } else break;
    }
    return streak;
  }, [studyHistory, todayStr, stats.totalPracticed]);

  // 3. 7-Day Consistency
  const last7DaysData = useMemo(() => {
    const history = studyHistory || loadStudyHistoryFromStorage();
    return getLast7DaysStudyData(history, progressStore, todayStr);
  }, [studyHistory, progressStore, todayStr]);

  const maxDailyCount = useMemo(() => {
    return Math.max(1, ...last7DaysData.map((d) => d.total || 0));
  }, [last7DaysData]);

  // 4. Readiness Score
  const readiness = useMemo(() => {
    const accWeight = stats.overallAccuracy * 0.55;
    const covWeight = Math.min(stats.syllabusCoverage, 100) * 0.35;
    const streakBonus = Math.min(streakDays, 7) * 1.5;
    const score = Math.min(100, Math.max(0, Math.round(accWeight + covWeight + streakBonus)));

    if (score >= 80) {
      return {
        score,
        tier: "Ranker's Track",
        grade: "A+",
        color: "text-emerald-700 dark:text-emerald-400",
        ringColor: "#10B981",
        note: "Strong precision & retention aligned with top cutoff ranks.",
      };
    }
    if (score >= 65) {
      return {
        score,
        tier: "Competitive",
        grade: "A",
        color: "text-disha-purple dark:text-disha-purple-light",
        ringColor: "#7045D8",
        note: "Solid accuracy. Cut negative marks in weak topics to push higher.",
      };
    }
    if (score >= 45) {
      return {
        score,
        tier: "Steady Progress",
        grade: "B",
        color: "text-amber-700 dark:text-amber-400",
        ringColor: "#F59E0B",
        note: "Review mistakes daily and revise due PYQs to boost retention.",
      };
    }
    return {
      score,
      tier: "Foundation",
      grade: "C",
      color: "text-rose-600 dark:text-rose-400",
      ringColor: "#F43F5E",
      note: "Avoid guessing. Focus on high-frequency previous year questions.",
    };
  }, [stats, streakDays]);

  // 5. Single-Pass Subject Mastery (O(Q + S))
  const subjectMetrics = useMemo(() => {
    const bySubKey = new Map<string, { total: number; attempted: number; correct: number; wrong: number }>();

    questions.forEach((q) => {
      const qSub = (q.subjectId || "").toLowerCase();
      if (!qSub) return;
      let bucket = bySubKey.get(qSub);
      if (!bucket) {
        bucket = { total: 0, attempted: 0, correct: 0, wrong: 0 };
        bySubKey.set(qSub, bucket);
      }
      bucket.total++;
      const p = progressStore[q.id];
      if (p && p.status !== "unattempted") {
        bucket.attempted++;
        if (p.status === "correct") bucket.correct++;
        else if (p.status === "wrong") bucket.wrong++;
      }
    });

    return subjects.map((subj) => {
      const sId = (subj.id || "").toLowerCase();
      const sSlug = (subj.slug || "").toLowerCase();
      const b1 = bySubKey.get(sId);
      const b2 = sSlug && sSlug !== sId ? bySubKey.get(sSlug) : undefined;
      const totalQuestions = (b1?.total || 0) + (b2?.total || 0);
      const attempted = (b1?.attempted || 0) + (b2?.attempted || 0);
      const correct = (b1?.correct || 0) + (b2?.correct || 0);
      const wrong = (b1?.wrong || 0) + (b2?.wrong || 0);
      const totalAttempts = correct + wrong;
      const accuracy = totalAttempts > 0 ? Math.round((correct / totalAttempts) * 100) : 0;
      const coverage = totalQuestions > 0 ? Math.round((attempted / totalQuestions) * 100) : 0;

      return {
        subject: subj,
        totalQuestions,
        attempted,
        correct,
        wrong,
        accuracy,
        coverage,
        isWeak: attempted > 0 && accuracy < 60,
        isStrong: attempted >= 5 && accuracy >= 75,
      };
    });
  }, [subjects, questions, progressStore]);

  const filteredSubjects = useMemo(() => {
    if (subjectFilter === "weak") {
      return subjectMetrics.filter((s) => s.isWeak || (s.attempted > 0 && s.accuracy < 65));
    }
    if (subjectFilter === "strong") {
      return subjectMetrics.filter((s) => s.isStrong);
    }
    return subjectMetrics;
  }, [subjectMetrics, subjectFilter]);

  // 6. Weak Topics
  const weakTopics = useMemo(() => {
    const chapterMap = new Map<string, Chapter>(chapters.map((c) => [c.id, c]));
    const subjectMap = new Map<string, Subject>(subjects.map((s) => [s.id, s]));

    const topicStats = new Map<
      string,
      {
        id: string;
        name: string;
        chapterName: string;
        subjectName: string;
        attempted: number;
        correct: number;
        wrong: number;
        questions: Question[];
      }
    >();

    questions.forEach((q) => {
      const p = progressStore[q.id];
      if (!p || p.status === "unattempted") return;

      const ch = q.chapterId ? chapterMap.get(q.chapterId) : undefined;
      const sub = q.subjectId ? subjectMap.get(q.subjectId) : undefined;
      const key = q.topicId || q.chapterId || "general";
      const name = q.topic || ch?.title || "General Section";

      if (!topicStats.has(key)) {
        topicStats.set(key, {
          id: key,
          name,
          chapterName: ch?.title || "Chapter",
          subjectName: sub?.name || "Subject",
          attempted: 0,
          correct: 0,
          wrong: 0,
          questions: [],
        });
      }

      const item = topicStats.get(key)!;
      item.attempted++;
      item.questions.push(q);
      if (p.status === "correct") item.correct++;
      if (p.status === "wrong") item.wrong++;
    });

    const list: Array<{
      id: string;
      name: string;
      chapterName: string;
      subjectName: string;
      attempted: number;
      correct: number;
      wrong: number;
      accuracy: number;
      questions: Question[];
    }> = [];

    topicStats.forEach((t) => {
      const total = t.correct + t.wrong;
      if (total >= 2) {
        const accuracy = Math.round((t.correct / total) * 100);
        if (accuracy < 65 || t.wrong >= 2) list.push({ ...t, accuracy });
      }
    });

    return list.sort((a, b) => a.accuracy - b.accuracy || b.wrong - a.wrong).slice(0, 8);
  }, [questions, progressStore, chapters, subjects]);

  const handleStartRemedialPractice = () => {
    if (!onStartSession) return;
    triggerHaptic("success");
    playClickSound();
    const perfStore = loadPerformanceStore();
    const diagnosis = diagnoseStudentWeaknesses(questions, chapters, subjects, progressStore, perfStore);
    const session = createRemedialTestSession(diagnosis, 15);
    if (session.questionIds.length > 0) {
      onStartSession(session);
    } else if (stats.wrongQuestions.length > 0) {
      onStartSession({
        title: "Disha Smart Remedial Drill",
        source: "topic",
        questionIds: stats.wrongQuestions.slice(0, 15).map((q) => q.id),
      });
    }
  };

  const handlePracticeWeakTopic = (topicItem: (typeof weakTopics)[0]) => {
    if (!onStartSession) return;
    triggerHaptic("medium");
    playClickSound();
    const prioritized = [...topicItem.questions].sort((a, b) => {
      const sa = progressStore[a.id]?.status === "wrong" ? 0 : 1;
      const sb = progressStore[b.id]?.status === "wrong" ? 0 : 1;
      return sa - sb;
    });
    onStartSession({
      title: `${topicItem.name} • Remedial Session`,
      source: "topic",
      topicId: topicItem.id,
      questionIds: prioritized.slice(0, 15).map((q) => q.id),
    });
  };

  const handleShareReport = () => {
    triggerHaptic("light");
    setShareData({
      title: `Disha PYQ Analysis Report: ${readiness.grade} (${readiness.score}%)`,
      text: ` Exam Readiness: ${readiness.score}% (${readiness.tier})\n Streak: ${streakDays} Days\n Accuracy: ${stats.overallAccuracy}% (${stats.totalPracticed} Qs)\nPractice PYQs on Disha PYQ!`,
      url: window.location.origin,
    });
  };

  const circleRadius = 42;
  const circumference = 2 * Math.PI * circleRadius;
  const strokeDashoffset = circumference - (readiness.score / 100) * circumference;
  const analyticsAccess = canAccess("performance_analytics", userProfile);

  return (
    <div className="min-h-full bg-[#F8FAFC] dark:bg-ink-900 pb-28">
      {/* VIP Gate Banner (only if VIP program is ON and user lacks access) */}
      {vipEnabled && !analyticsAccess.allowed && (
        <div className="max-w-6xl mx-auto px-4 lg:px-8 pt-3">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <p className="text-xs font-bold truncate">
                {analyticsAccess.message || "Full Performance Analytics is included in VIP Pass."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                window.dispatchEvent(
                  new CustomEvent("open_premium_modal", { detail: { trigger: "performance_analytics" } })
                );
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shrink-0 cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              Unlock
            </button>
          </div>
        </div>
      )}

      {/* Minimalist Sticky Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-slate-200/80 dark:border-ink-600">
        <div className="max-w-6xl mx-auto px-4 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                if (onBack) onBack();
                else onNavigateTab("home");
              }}
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                Analysis Report
              </h1>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {studentName} • {targetExam}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleShareReport}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
        </div>

        {/* 3-Column Segmented Nav */}
        <div className="max-w-6xl mx-auto px-4 lg:px-8 pb-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-ink-800 rounded-xl">
            {[
              { id: "overview" as const, label: "Summary" },
              {
                id: "weakness" as const,
                label: weakTopics.length > 0 ? `Weak (${weakTopics.length})` : "Weak Areas",
              },
              { id: "subjects" as const, label: "Subjects" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setActiveTab(tab.id);
                }}
                className={`min-h-[44px] py-2 px-2 rounded-lg text-xs font-bold transition-ui cursor-pointer truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 activeTab === tab.id
 ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-card"
 : "text-slate-500 dark:text-slate-400"
 }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 lg:px-8 pt-4 space-y-4">
        {/* TAB 1: PERFORMANCE SUMMARY */}
        {activeTab === "overview" && (
          <>
            {/* Readiness Hero Card */}
            <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                  <svg className="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r={circleRadius}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-100 dark:text-ink-700"
                      strokeWidth="8"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={circleRadius}
                      fill="none"
                      stroke={readiness.ringColor}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {readiness.score}%
                    </span>
                    <span className={`text-[11px] font-bold ${readiness.color}`}>
                      Grade {readiness.grade}
                    </span>
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400">
                      Exam Readiness
                    </span>
                    <span className={`text-[11px] font-bold ${readiness.color}`}>
                      • {readiness.tier}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {readiness.note}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (stats.wrongQuestions.length > 0 && onStartSession) {
                    handleStartRemedialPractice();
                  } else {
                    onNavigateTab("topics");
                  }
                }}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-disha-purple hover:bg-[#5E35C5] text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {stats.wrongQuestions.length > 0 ? "Practice Weak Qs" : "Start Practice"}
                </span>
              </button>
            </section>

            {/* 4-Card KPI Grid */}
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold ">Practiced</span>
                  <BookOpen className="w-3.5 h-3.5 text-disha-purple" />
                </div>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {stats.totalPracticed}
                </p>
                <p className="text-[11px] text-slate-500">{stats.syllabusCoverage}% of bank</p>
              </div>

              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold ">Accuracy</span>
                  <Target className="w-3.5 h-3.5 text-emerald-700" />
                </div>
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {stats.overallAccuracy}%
                </p>
                <p className="text-[11px] text-slate-500">
                  {stats.totalCorrectCount} right • {stats.totalWrongCount} wrong
                </p>
              </div>

              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold ">Negative Loss</span>
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                </div>
                <p className="text-lg font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  -{stats.negativeMarksLost}
                </p>
                <p className="text-[11px] text-slate-500">@ 0.33 per wrong</p>
              </div>

              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5">
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span className="text-[11px] font-bold ">Streak</span>
                  <Flame className="w-3.5 h-3.5 text-amber-700" />
                </div>
                <p className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {streakDays}d
                </p>
                <p className="text-[11px] text-slate-500">{stats.masteredCount} mastered</p>
              </div>
            </section>

            {/* 7-Day Activity & Quick Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-disha-purple" /> Last 7 Days Activity
                  </h2>
                  <span className="text-[11px] font-bold text-slate-400">Questions / day</span>
                </div>
                <div className="grid grid-cols-7 gap-1 sm:gap-2 items-end h-28 pt-2">
                  {last7DaysData.map((day, idx) => {
                    const heightPct = day.total > 0 ? Math.max(14, Math.round((day.total / maxDailyCount) * 100)) : 6;
                    return (
                      <div key={day.date} className="min-w-0 flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {day.total > 0 ? day.total : ""}
                        </span>
                        <div className="w-full max-w-[28px] bg-slate-100 dark:bg-ink-900 rounded-lg h-16 flex items-end overflow-hidden">
                          <motion.div
                            initial={{ scaleY: 0 }}
                            animate={{ scaleY: heightPct / 100 }}
                            transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                            className={`w-full h-full origin-bottom rounded-lg ${
 day.total > 0 ? "bg-disha-purple" : "bg-slate-200 dark:bg-ink-700"
 }`}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-400 max-w-full truncate text-center">{day.dayLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 space-y-2.5">
                <h2 className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-amber-700" /> Quick Revision Actions
                </h2>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab("wrong")}
                    className="w-full min-h-[44px] p-3 rounded-xl bg-slate-50 dark:bg-ink-900 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-between text-left cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Wrong Question Bank
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {stats.wrongQuestions.length} incorrect questions to clear
                      </p>
                    </div>
                    <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">Review →</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab("topics")}
                    className="w-full min-h-[44px] p-3 rounded-xl bg-slate-50 dark:bg-ink-900 hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-between text-left cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Due for Revision Today
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {stats.dueQuestions.length} spaced-repetition questions due
                      </p>
                    </div>
                    <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light">Practice →</span>
                  </button>
                </div>
              </section>
            </div>
          </>
        )}

        {/* TAB 2: WEAK AREAS */}
        {activeTab === "weakness" && (
          <div className="space-y-3">
            <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-disha-purple" /> Smart Remedial Drill
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  15 targeted questions built from your weakest topics &amp; mistakes.
                </p>
              </div>
              <button
                type="button"
                disabled={stats.totalPracticed === 0}
                onClick={handleStartRemedialPractice}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-disha-purple hover:bg-[#5E35C5] disabled:opacity-40 text-white text-xs font-bold cursor-pointer shrink-0 transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Start 15-Q Drill
              </button>
            </div>

            {weakTopics.length === 0 ? (
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
                <p className="text-sm font-bold text-slate-900 dark:text-white">No Weak Topics Flagged</p>
                <p className="text-xs text-slate-500">
                  Practice more topic sets to unlock automated weak-spot diagnostics.
                </p>
              </div>
            ) : (
              <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                variants={staggerContainer}
                initial="hidden"
                animate="show"
              >
                {weakTopics.map((topic) => (
                  <motion.div
                    key={topic.id}
                    variants={staggerItem}
                    className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                          {topic.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 text-[11px] font-bold shrink-0">
                          {topic.accuracy}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {topic.subjectName} • {topic.chapterName}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-ink-600 text-[11px] font-bold">
                      <span className="text-slate-500">
                        {topic.correct}✓ / {topic.wrong}✗
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePracticeWeakTopic(topic)}
                        className="inline-flex items-center min-h-[44px] px-2 -my-2 text-disha-purple dark:text-disha-purple-light font-bold hover:underline cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-md"
                      >
                        Fix Topic →
                      </button>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </div>
        )}

        {/* TAB 3: SUBJECTS */}
        {activeTab === "subjects" && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-1.5 bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 p-1 rounded-xl">
              {[
                { id: "all" as const, label: `All (${subjectMetrics.length})` },
                { id: "weak" as const, label: "Needs Work" },
                { id: "strong" as const, label: "Strong" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSubjectFilter(f.id)}
                  className={`min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 subjectFilter === f.id
 ? "bg-disha-purple text-white"
 : "text-slate-600 dark:text-slate-300"
 }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredSubjects.length === 0 ? (
              <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-8 text-center text-xs text-slate-500">
                No subjects match this filter yet.
              </div>
            ) : (
              <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                variants={staggerContainer}
                initial="hidden"
                animate="show"
              >
                {filteredSubjects.map((sub) => (
                  <motion.div
                    key={sub.subject.id}
                    variants={staggerItem}
                    className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {sub.subject.name}
                      </h3>
                      <span className="text-xs font-bold text-disha-purple dark:text-disha-purple-light shrink-0 tabular-nums">
                        {sub.accuracy}%
                      </span>
                    </div>

                    <div className="w-full bg-slate-100 dark:bg-ink-900 h-2 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: Math.min(sub.accuracy, 100) / 100 }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        className="bg-disha-purple h-full w-full origin-left rounded-full"
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                      <span>
                        {sub.attempted}/{sub.totalQuestions} Qs • {sub.correct}✓ {sub.wrong}✗
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab("topics")}
                        className="inline-flex items-center min-h-[44px] px-2 -my-2 text-disha-purple dark:text-disha-purple-light font-bold hover:underline cursor-pointer transition-ui focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple rounded-md"
                      >
                        Practice →
                      </button>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </div>
        )}
      </main>

      {shareData && (
        <ShareModal
          isOpen={Boolean(shareData)}
          onClose={() => setShareData(null)}
          data={shareData}
        />
      )}
    </div>
  );
};
