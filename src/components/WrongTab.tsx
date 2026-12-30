import React, { useState, useMemo, useEffect } from "react";
import { AppIcon } from "./ui/AppIcon";
import { motion, AnimatePresence } from "motion/react";
import { ProgressStore, MCQSession, Chapter, Question, BookmarkReasonTag } from "../types";
import { CHAPTERS_DATA, ALL_QUESTIONS } from "../data/questions";
import { getTodayDateString, sortQuestionsForRevision } from "../utils/revision";
import { getAllCachedBundles } from "../utils/indexedDbCache";
import { getAllCachedQuestions } from "../utils/questionBankCache";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { useProgress } from "../context/ProgressContext";
import {
  BOOKMARK_REASON_TAGS,
  BookmarkTagFilter,
  buildBookmarkTagSession,
  computeBookmarkTagCounts,
  filterBookmarkedQuestionsByTag,
  getBookmarkTagMeta,
} from "../utils/bookmarkTags";
import { SmartBookmarkButton } from "./SmartBookmarkButton";
import {
  Clock,
  Play,
  Bookmark,
  Calendar,
  X,
  XCircle,
  Eye,
  EyeOff,
  CheckCircle2,
  BookOpen,
  Flag,
  Lock,
  Crown,
  ArrowLeft,
} from "lucide-react";
import { QuestionReportModal } from "./QuestionReportModal";
import { isFeatureVipLocked } from "../services/payment/premiumConfigService";
import { canAccess, isUserActivePremium, trackFeatureUsage } from "../services/payment/featureAccessService";
import { FeatureAccessDeniedCard } from "./payment/FeatureAccessDeniedCard";
import { loadUserProfile } from "../utils/userProfileStorage";
import { useBackHandler } from "../hooks/useBackHandler";

interface WrongTabProps {
  progressStore: ProgressStore;
  chapters?: Chapter[];
  questions?: Question[];
  onSelectWrongChapter: (chapterId: string) => void;
  onStartSession: (session: MCQSession) => void;
  onBack?: () => void;
  onToggleBookmark?: (questionId: string, tag?: BookmarkReasonTag | null) => void;
  onOpenPDFExport?: (config?: {
    chapterId?: string | null;
    filterType?: "all" | "wrong" | "bookmarked";
  }) => void;
}

export const WrongTab: React.FC<WrongTabProps> = ({
  progressStore,
  chapters = CHAPTERS_DATA,
  questions = ALL_QUESTIONS,
  onStartSession,
  onBack,
  onToggleBookmark,
}) => {
  const { toggleBookmark: contextToggleBookmark } = useProgress();
  const [activeFilter, setActiveFilter] = useState<"bookmarked" | "mistakes" | "by-chapter">("bookmarked");
  const [bookmarkTagFilter, setBookmarkTagFilter] = useState<BookmarkTagFilter>("all");
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportingQuestion, setReportingQuestion] = useState<Question | null>(null);

  useBackHandler(showScheduleModal, () => setShowScheduleModal(false));
  useBackHandler(showReportModal, () => setShowReportModal(false));
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [hydratedQuestions, setHydratedQuestions] = useState<Question[]>([]);
  const todayStr = getTodayDateString();
  const [isMistakeLocked, setIsMistakeLocked] = useState(() => !canAccess("mistake_bank", loadUserProfile()).allowed);

  // Re-evaluate lock whenever admin updates feature rules or user unlocks premium
  useEffect(() => {
    const updateLock = () => {
      setIsMistakeLocked(!canAccess("mistake_bank", loadUserProfile()).allowed);
    };
    window.addEventListener("disha_features_updated", updateLock);
    window.addEventListener("disha_subscription_updated", updateLock);
    return () => {
      window.removeEventListener("disha_features_updated", updateLock);
      window.removeEventListener("disha_subscription_updated", updateLock);
    };
  }, []);

  const targetIdsKey = useMemo(
    () =>
      Object.entries(progressStore || {})
        .filter(([, p]) => p && (p.bookmarked || p.status === "wrong"))
        .map(([qId]) => qId)
        .sort()
        .join(","),
    [progressStore]
  );

  // Hydrate questions from IndexedDB bundles & questionBankCache, and fetch any still-missing bookmarked/wrong IDs from Supabase database
  useEffect(() => {
    let isMounted = true;

    async function hydrateMissingQuestions() {
      try {
        const [bundles, bankQs] = await Promise.all([
          getAllCachedBundles().catch(() => []),
          getAllCachedQuestions().catch(() => []),
        ]);

        const map = new Map<string, Question>();
        (questions || []).forEach((q) => {
          if (q && q.id) map.set(q.id, q);
        });
        (chapters || []).forEach((ch) => {
          (ch.topics || []).forEach((t) => {
            (t.questions || []).forEach((q) => {
              if (q && q.id) {
                map.set(q.id, {
                  ...q,
                  topicId: q.topicId || t.id,
                  chapterId: q.chapterId || ch.id,
                });
              }
            });
          });
        });
        (bankQs || []).forEach((q) => {
          if (q && q.id && !map.has(q.id)) map.set(q.id, q);
        });
        (bundles || []).forEach((b) => {
          const rawTopicId = String(
            b?.topicId?.startsWith("topic_") ? b.topicId.slice(6) : b?.topicId || ""
          ).trim();
          (b?.questions || []).forEach((q) => {
            if (q && q.id && !map.has(q.id)) {
              map.set(q.id, rawTopicId && !q.topicId ? { ...q, topicId: rawTopicId } : q);
            }
          });
        });

        // Check if any bookmarked or wrong question IDs in progressStore are still missing
        const targetIds = targetIdsKey ? targetIdsKey.split(",") : [];

        const missingIds = targetIds.filter((qId) => !map.has(qId));

        if (missingIds.length > 0) {
          const { getLocalMCQById } = await import("../utils/localDatabaseEngine");
          const localDocs = await Promise.all(
            missingIds.map(async (qId) => {
              try {
                return await getLocalMCQById(qId);
              } catch {
                return null;
              }
            })
          );
          localDocs.forEach((q) => {
            if (q && q.id) map.set(q.id, q);
          });

          // Fallback to Supabase for any remaining missing IDs
          const stillMissing = missingIds.filter((qId) => !map.has(qId));
          if (stillMissing.length > 0) {
            try {
              const { supabase, isSupabaseConfigured } = await import("../lib/supabase");
              if (isSupabaseConfigured()) {
                // Audit P2: chunk the IN list — one unbounded .in() with
                // thousands of ids blows past PostgREST URL-length limits
                // and the whole fallback silently returns nothing.
                const IN_CHUNK = 400;
                const data: any[] = [];
                const { CORE_QUESTION_SELECT, STRUCTURED_QUESTION_SELECT, isMissingColumnError, mapSupabaseQuestionRow } = await import("../utils/supabaseSyncService");
                let useCols = STRUCTURED_QUESTION_SELECT;
                for (let i = 0; i < stillMissing.length; i += IN_CHUNK) {
                  const chunk = stillMissing.slice(i, i + IN_CHUNK);
                  let { data: chunkData, error } = await supabase.from("questions").select(useCols).in("id", chunk);
                  if (error && useCols !== CORE_QUESTION_SELECT && isMissingColumnError(error)) {
                    useCols = CORE_QUESTION_SELECT;
                    const retry = await supabase.from("questions").select(useCols).in("id", chunk);
                    chunkData = retry.data;
                    error = retry.error;
                  }
                  if (error) break;
                  if (chunkData) data.push(...chunkData);
                }
                if (data.length > 0) {
                  data.forEach((q) => {
                    map.set(q.id, mapSupabaseQuestionRow(q));
                  });
                }
              }
            } catch {}
          }
        }

        if (isMounted) {
          setHydratedQuestions(Array.from(map.values()));
        }
      } catch {}
    }

    hydrateMissingQuestions();
    return () => {
      isMounted = false;
    };
  }, [questions, chapters, targetIdsKey]);

  // Unified map of all known questions
  const allQuestionsMap = useMemo(() => {
    const map = new Map<string, Question>();
    (questions || []).forEach((q) => {
      if (q && q.id) map.set(q.id, q);
    });
    (chapters || []).forEach((ch) => {
      (ch.topics || []).forEach((t) => {
        (t.questions || []).forEach((q) => {
          if (q && q.id) {
            map.set(q.id, {
              ...q,
              topicId: q.topicId || t.id,
              chapterId: q.chapterId || ch.id,
            });
          }
        });
      });
    });
    (hydratedQuestions || []).forEach((q) => {
      if (q && q.id && !map.has(q.id)) {
        map.set(q.id, q);
      }
    });
    return map;
  }, [questions, chapters, hydratedQuestions]);

  // TopicId -> Chapter lookup for displaying chapter titles on question cards
  const chapterLookup = useMemo(() => {
    const byChapterId = new Map<string, Chapter>();
    const byTopicId = new Map<string, Chapter>();
    (chapters || []).forEach((ch) => {
      byChapterId.set(ch.id, ch);
      (ch.topics || []).forEach((t) => {
        byTopicId.set(t.id, ch);
      });
    });
    return { byChapterId, byTopicId };
  }, [chapters]);

  const getQuestionChapter = (q: Question): Chapter | undefined => {
    if (q.chapterId && chapterLookup.byChapterId.has(q.chapterId)) {
      return chapterLookup.byChapterId.get(q.chapterId);
    }
    if (q.topicId && chapterLookup.byTopicId.has(q.topicId)) {
      return chapterLookup.byTopicId.get(q.topicId);
    }
    return undefined;
  };

  // All real wrong questions
  const wrongQuestions = useMemo(() => {
    const list: Question[] = [];
    allQuestionsMap.forEach((q) => {
      if (progressStore[q.id]?.status === "wrong") {
        list.push(q);
      }
    });
    return list;
  }, [allQuestionsMap, progressStore]);

  // All real bookmarked questions
  const bookmarkedQuestions = useMemo(() => {
    const list: Question[] = [];
    allQuestionsMap.forEach((q) => {
      if (progressStore[q.id]?.bookmarked) {
        list.push(q);
      }
    });
    return list;
  }, [allQuestionsMap, progressStore]);

  const totalWrongCount = wrongQuestions.length;
  const totalBookmarkedCount = bookmarkedQuestions.length;

  const bookmarkTagCounts = useMemo(
    () => computeBookmarkTagCounts(bookmarkedQuestions, progressStore),
    [bookmarkedQuestions, progressStore]
  );

  const filteredBookmarkedQuestions = useMemo(
    () => filterBookmarkedQuestionsByTag(bookmarkedQuestions, progressStore, bookmarkTagFilter),
    [bookmarkedQuestions, progressStore, bookmarkTagFilter]
  );

  // Chapter-wise breakdown (grouping both from ch.topics and from allQuestionsMap via chapterId/topicId)
  const chaptersBreakdown = useMemo(() => {
    return (chapters || [])
      .map((ch) => {
        const topicIds = new Set((ch.topics || []).map((t) => t.id));
        const chQsMap = new Map<string, Question>();

        (ch.topics || []).forEach((t) => {
          (t.questions || []).forEach((q) => {
            if (q && q.id) chQsMap.set(q.id, q);
          });
        });

        allQuestionsMap.forEach((q) => {
          if (q.chapterId === ch.id || (q.topicId && topicIds.has(q.topicId))) {
            chQsMap.set(q.id, q);
          }
        });

        const chQuestions = Array.from(chQsMap.values());
        const wrongQs = chQuestions.filter((q) => progressStore[q.id]?.status === "wrong");
        const bookmarkedQs = chQuestions.filter((q) => progressStore[q.id]?.bookmarked);

        return {
          chapter: ch,
          wrongQs,
          bookmarkedQs,
          wrongCount: wrongQs.length,
          bookmarkedCount: bookmarkedQs.length,
        };
      })
      .filter((item) => {
        if (activeFilter === "bookmarked") return item.bookmarkedCount > 0;
        if (activeFilter === "mistakes") return item.wrongCount > 0;
        return item.wrongCount > 0 || item.bookmarkedCount > 0;
      });
  }, [chapters, allQuestionsMap, activeFilter, progressStore]);

  const handleBookmarkClick = (questionId: string, tag?: BookmarkReasonTag | null) => {
    triggerHaptic("light");
    if (onToggleBookmark) {
      onToggleBookmark(questionId, tag);
    } else {
      contextToggleBookmark(questionId, tag);
    }
  };

  const toggleRevealAnswer = (questionId: string) => {
    triggerHaptic("light");
    setRevealedIds((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  // Start practice of all wrong questions
  const handleStartAllMistakesPractice = () => {
    if (wrongQuestions.length === 0) return;

    // Check VIP paywall for Mistake Bank via featureAccessService
    const profile = loadUserProfile();
    const access = canAccess("mistake_bank", profile);
    if (!access.allowed) {
      triggerHaptic("warning");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("disha_open_premium_modal", {
            detail: {
              trigger: "mistake_bank",
              title: "Mistake Bank Revision Locked",
              message: "Auto-spaced repetition mistake vault is a VIP Pass feature. Upgrade now to master every question you missed!",
            },
          })
        );
      }
      return;
    }

    if (!isUserActivePremium(profile)) {
      trackFeatureUsage("mistake_bank", profile?.id || (profile as any)?.uid);
    }

    triggerHaptic("light");
    playClickSound();

    const idsToPractice = wrongQuestions.map((q) => q.id);
    const sorted = sortQuestionsForRevision(idsToPractice, progressStore, todayStr);

    onStartSession({
      title: "Mistake Bank Revision",
      subtitle: `${sorted.length} Questions to Master`,
      questionIds: sorted,
      extraQuestions: wrongQuestions,
      source: "all-wrong",
    });
  };

  // Start practice of all bookmarked questions (filtered by active reason tag)
  const handleStartAllBookmarksPractice = (startFromQuestionId?: string) => {
    const profile = loadUserProfile();
    const access = canAccess("bookmarks", profile);
    if (!access.allowed) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: {
            trigger: "bookmarks",
            message: access.message || "बुकमार्क अभ्यास सीमा पूर्ण। असीमित बुकमार्क्स हेतु VIP पास प्राप्त करें।",
          },
        })
      );
      return;
    }
    trackFeatureUsage("bookmarks", profile?.id);

    const session = buildBookmarkTagSession(
      bookmarkedQuestions,
      progressStore,
      bookmarkTagFilter,
      startFromQuestionId
    );
    if (!session) return;
    triggerHaptic("light");
    playClickSound();
    onStartSession(session);
  };

  // Launch a quick 10-question practice session directly from empty states
  const handleStartQuickPractice = () => {
    const sourceQuestions = questions.length > 0 ? questions : hydratedQuestions;
    if (sourceQuestions.length === 0) return;
    const profile = loadUserProfile();
    const access = canAccess("mcq_practice", profile);
    if (!access.allowed) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: {
            trigger: "mcq_practice",
            message: access.message || "Daily practice limit reached. Upgrade to VIP Pass for unlimited practice.",
          },
        })
      );
      return;
    }
    const picked = sourceQuestions.slice(0, 10);
    triggerHaptic("light");
    playClickSound();
    onStartSession({
      title: "Quick Practice",
      subtitle: `${picked.length} Mixed Questions`,
      questionIds: picked.map((q) => q.id),
      extraQuestions: picked,
      source: "quick",
    });
  };

  // Start practice for a specific chapter
  const handleStartChapterRevision = (
    chapter: Chapter,
    wrongQs: Question[],
    bookmarkedQs: Question[],
    mode: "wrong" | "bookmarked"
  ) => {
    const profile = loadUserProfile();
    const fk = mode === "bookmarked" ? "bookmarks" : "mistake_bank";
    const access = canAccess(fk, profile);
    if (!access.allowed) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: { trigger: fk, message: access.message },
        })
      );
      return;
    }

    const revAccess = canAccess("revision_tracker", profile);
    if (!revAccess.allowed) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("disha_open_premium_modal", {
          detail: { trigger: "revision_tracker", message: revAccess.message },
        })
      );
      return;
    }

    const targetQs = mode === "bookmarked" ? bookmarkedQs : wrongQs;
    if (targetQs.length === 0) return;

    triggerHaptic("light");
    playClickSound();

    const sortedIds = sortQuestionsForRevision(
      targetQs.map((q) => q.id),
      progressStore,
      todayStr
    );

    onStartSession({
      title: `${chapter.title} • ${mode === "bookmarked" ? "Bookmarked" : "Mistakes"}`,
      subtitle: `${sortedIds.length} Questions`,
      questionIds: sortedIds,
      extraQuestions: targetQs,
      source: "wrong-chapter",
      chapterId: chapter.id,
    });
  };

  const renderQuestionCard = (q: Question, index: number, badgeType: "bookmarked" | "wrong") => {
    const prog = progressStore[q.id];
    const isBookmarked = Boolean(prog?.bookmarked);
    const bookmarkTagMeta = isBookmarked ? getBookmarkTagMeta(prog?.bookmarkTag) : null;
    const isWrong = prog?.status === "wrong";
    const isRevealed = Boolean(revealedIds[q.id]);
    const ch = getQuestionChapter(q);
    const qText = q.text || (q as any).question || "Question";
    const options: string[] = Array.isArray(q.options) ? q.options : [];
    const correctIndex = typeof q.correctIndex === "number" ? q.correctIndex : (typeof (q as any).correctOption === "number" ? (q as any).correctOption : 0);

    return (
      <div
        key={`${badgeType}_${q.id}`}
        className={`${index >= 6 ? "cv-auto " : ""}relative bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-[20px] p-4 shadow-none space-y-3`}
      >
        {isWrong && (
          <span aria-hidden="true" className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-rose-400 dark:bg-rose-500" />
        )}
        {/* Meta row: question number, chapter, reason tag + icon actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 pt-2.5">
            <span className="text-xs font-semibold tabular-nums text-[var(--disha-text-muted)] dark:text-slate-500 shrink-0">
              Q.{index + 1}
            </span>
            {ch && (
              <span className="truncate text-xs text-slate-500 dark:text-slate-400 font-hindi">
                {ch.title}
              </span>
            )}
            {bookmarkTagMeta && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 text-xs font-medium shrink-0">
                {bookmarkTagMeta.shortLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                playClickSound();
                setReportingQuestion(q);
                setShowReportModal(true);
              }}
              title="Report Question / Raise Objection"
              className="w-11 h-11 rounded-full flex items-center justify-center transition-ui cursor-pointer active:scale-90 text-[var(--disha-text-muted)] dark:text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-ink-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              aria-label="Report Question"
            >
              <Flag className="w-[18px] h-[18px]" />
            </button>

            <SmartBookmarkButton
              questionId={q.id}
              isBookmarked={isBookmarked}
              currentTag={prog?.bookmarkTag}
              onToggleBookmark={handleBookmarkClick}
              size="md"
            />
          </div>
        </div>

        {/* Question Text */}
        <p className="text-base font-medium text-slate-900 dark:text-slate-50 leading-relaxed font-hindi whitespace-pre-line">
          {qText}
        </p>

        {/* Options List — tap any option to reveal the answer */}
        {options.length > 0 && (
          <div className="space-y-2 pt-0.5">
            {options.map((opt: string, optIdx: number) => {
              const isCorrectOpt = optIdx === correctIndex;
              const userLastSelected = progressStore[q.id]?.lastSelectedOption === optIdx;
              const optionLetter = String.fromCharCode(65 + optIdx);
              const optState = !isRevealed
                ? "border-[var(--disha-border-subtle)] dark:border-ink-600/70 bg-transparent text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-ink-600 cursor-pointer"
                : isCorrectOpt
                ? "border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200"
                : userLastSelected
                ? "border-rose-300 dark:border-rose-800/70 bg-rose-50/60 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300"
                : "border-[var(--disha-border-subtle)] dark:border-ink-600/50 text-[var(--disha-text-muted)] dark:text-slate-500";

              return (
                <button
                  key={optIdx}
                  type="button"
                  tabIndex={isRevealed ? -1 : 0}
                  aria-disabled={isRevealed || undefined}
                  onClick={() => {
                    if (!isRevealed) toggleRevealAnswer(q.id);
                  }}
                  aria-label={`Option ${optionLetter}: ${opt}`}
                  className={`w-full text-left px-3 py-2.5 min-h-[44px] rounded-lg border flex items-start gap-2.5 transition-ui font-hindi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${optState}`}
                >
                  <span
                    className={`w-5 shrink-0 text-center text-xs font-semibold mt-0.5 ${
                      isRevealed && isCorrectOpt
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isRevealed && userLastSelected
                        ? "text-rose-500 dark:text-rose-400"
                        : "text-[var(--disha-text-muted)] dark:text-slate-500"
                    }`}
                  >
                    {optionLetter}
                  </span>
                  <span className="flex-1 leading-snug text-sm">{opt}</span>
                  {isRevealed && isCorrectOpt && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  {isRevealed && userLastSelected && !isCorrectOpt && (
                    <XCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Explanation when Revealed */}
        {isRevealed && q.explanation && (
          <div className="border-l-2 border-disha-purple/30 dark:border-disha-purple-light/30 pl-3 space-y-1 font-hindi">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Explanation
            </p>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">{q.explanation}</p>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-slate-100 dark:border-ink-600/60 pt-1">
          <button
            type="button"
            onClick={() => toggleRevealAnswer(q.id)}
            aria-pressed={isRevealed}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-1 -ml-1 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-disha-purple dark:hover:text-disha-purple-light transition-ui cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{isRevealed ? "Hide Answer" : "Show Answer"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (badgeType === "bookmarked") {
                handleStartAllBookmarksPractice(q.id);
              } else {
                onStartSession({
                  title: "Question Revision",
                  subtitle: ch?.title || "Mistake Bank",
                  questionIds: [q.id],
                  extraQuestions: [q],
                  source: "all-wrong",
                });
              }
            }}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg bg-disha-purple/10 dark:bg-disha-purple-light/10 text-disha-purple dark:text-disha-purple-light text-sm font-semibold hover:bg-disha-purple hover:text-white transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Practice</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div id="wrong-tab-view" className="flex flex-col h-full bg-disha-bg-light dark:bg-ink-900 overflow-y-auto select-none">
      {/* Header */}
      <header className="bg-white dark:bg-ink-900 border-b border-[var(--disha-border-subtle)] dark:border-ink-600 sticky top-0 z-30 select-none pt-[env(safe-area-inset-top,0px)]">
        <div className="px-4 lg:px-8 py-3 min-h-[60px] flex items-center justify-between gap-2.5 max-w-6xl mx-auto w-full">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  onBack();
                }}
                className="w-11 h-11 rounded-xl bg-white dark:bg-ink-800 hover:border-disha-purple/50 flex items-center justify-center text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-ink-600 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Back"
                title="Back"
              >
                <ArrowLeft className="w-4.5 h-4.5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50 truncate">Mistake Bank</h1>
              <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">
                Galtiyaan aur saved questions — yahan revise karo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const revAccess = canAccess("revision_tracker", loadUserProfile());
              if (!revAccess.allowed) {
                triggerHaptic("warning");
                window.dispatchEvent(
                  new CustomEvent("disha_open_premium_modal", {
                    detail: { trigger: "revision_tracker", message: revAccess.message },
                  })
                );
                return;
              }
              triggerHaptic("light");
              setShowScheduleModal(true);
            }}
            className="w-11 h-11 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-disha-purple dark:hover:text-disha-purple-light hover:bg-slate-100 dark:hover:bg-ink-700 active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            title="Revision schedule"
            aria-label="Revision schedule"
          >
            <Clock className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="p-4 lg:px-8 space-y-4 max-w-6xl mx-auto w-full">
        {/* Segmented Filter Tabs */}
        <div className="sticky top-16 md:top-[7.25rem] z-20 -mx-4 px-4 lg:-mx-8 lg:px-8 py-2 bg-disha-bg-light dark:bg-ink-900">
          <div role="tablist" aria-label="Mistake Bank views" className="grid grid-cols-3 gap-1 p-1 rounded-full bg-slate-200/60 dark:bg-ink-700 border border-[var(--disha-border-subtle)] dark:border-ink-600 max-w-xl">
          {[
            { id: "bookmarked", label: `Bookmarks (${totalBookmarkedCount})` },
            { id: "mistakes", label: `Mistakes (${totalWrongCount})` },
            { id: "by-chapter", label: "By Chapter" },
          ].map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  triggerHaptic("light");
                  setActiveFilter(tab.id as any);
                }}
                className={`min-h-[44px] rounded-full text-sm font-semibold transition-ui cursor-pointer tabular-nums flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                  isActive
                    ? "bg-white dark:bg-ink-600 text-slate-900 dark:text-slate-50 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 active:scale-[0.98]"
                }`}
              >
                <span>{tab.label}</span>
              </button>
            );
          })}
          </div>
        </div>

        {/* 1. BOOKMARKED QUESTIONS SECTION */}
        {activeFilter === "bookmarked" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="sr-only">
                Bookmarked Questions ({filteredBookmarkedQuestions.length})
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                {filteredBookmarkedQuestions.length} {filteredBookmarkedQuestions.length === 1 ? "question saved" : "questions saved"}
              </p>
              {filteredBookmarkedQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleStartAllBookmarksPractice()}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-disha-purple text-white text-sm font-semibold shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>
                    {bookmarkTagFilter === "all"
                      ? `Practice All (${filteredBookmarkedQuestions.length})`
                      : bookmarkTagFilter === "untagged"
                      ? `Practice Untagged (${filteredBookmarkedQuestions.length})`
                      : `Practice ${getBookmarkTagMeta(bookmarkTagFilter)?.labelHi || ""} (${filteredBookmarkedQuestions.length})`}
                  </span>
                </button>
              )}
            </div>

            {/* Reason-Based Smart Bookmark Tag Filter Bar */}
            {totalBookmarkedCount > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setBookmarkTagFilter("all");
                  }}
                  className={`px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold border whitespace-nowrap transition-ui cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    bookmarkTagFilter === "all"
                      ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                      : "bg-white dark:bg-ink-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-ink-600"
                  }`}
                >
                  All ({bookmarkTagCounts.all})
                </button>
                {BOOKMARK_REASON_TAGS.map((tag) => {
                  const count = bookmarkTagCounts[tag.id];
                  const isActive = bookmarkTagFilter === tag.id;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setBookmarkTagFilter(tag.id);
                      }}
                      className={`px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold border whitespace-nowrap transition-ui cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                        isActive
                          ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                          : "bg-white dark:bg-ink-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-ink-600"
                      }`}
                    >
                      {tag.shortLabel} ({count})
                    </button>
                  );
                })}
                {bookmarkTagCounts.untagged > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setBookmarkTagFilter("untagged");
                    }}
                    className={`px-3 min-h-[44px] inline-flex items-center rounded-full text-xs font-semibold border whitespace-nowrap transition-ui cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                      bookmarkTagFilter === "untagged"
                        ? "bg-disha-purple text-white border-disha-purple shadow-xs"
                        : "bg-white dark:bg-ink-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-ink-600"
                    }`}
                  >
                    Untagged ({bookmarkTagCounts.untagged})
                  </button>
                )}
              </div>
            )}

            {bookmarkedQuestions.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600 flex flex-col items-center">
                <div className="w-12 h-12 bg-slate-100 dark:bg-ink-700 rounded-full flex items-center justify-center mb-3 text-[var(--disha-text-muted)] dark:text-slate-500">
                  <Bookmark className="w-5 h-5" />
                </div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  No bookmarked questions yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[280px] mt-1 leading-relaxed">
                  Quiz me kisi question ko bookmark icon se save karo — reason tag ke saath revision yahan milegi.
                </p>
                {(questions.length > 0 || hydratedQuestions.length > 0) && (
                  <button
                    type="button"
                    onClick={handleStartQuickPractice}
                    className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Start 10-Q Practice</span>
                  </button>
                )}
              </div>
            ) : filteredBookmarkedQuestions.length === 0 ? (
              <div className="p-6 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600 flex flex-col items-center">
                <p className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Is tag me koi bookmark nahi hai
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Bookmark ko &quot;Memorize&quot;, &quot;Confusing Pair&quot;, &quot;Silly Mistake&quot; ya &quot;High-Yield PYQ&quot; tag do — woh yahan dikhega.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("light");
                    setBookmarkTagFilter("all");
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-ink-700 dark:hover:bg-ink-600 text-slate-800 dark:text-slate-100 text-sm font-semibold active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  Show All Bookmarks
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredBookmarkedQuestions.map((q, idx) => renderQuestionCard(q, idx, "bookmarked"))}
              </div>
            )}
          </section>
        )}

        {/* 2. WRONG QUESTIONS SECTION */}
        {activeFilter === "mistakes" && (
          <section className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="sr-only">
                Wrong Questions ({totalWrongCount})
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                {totalWrongCount} {totalWrongCount === 1 ? "mistake pending" : "mistakes pending"}
              </p>
              {totalWrongCount > 0 && (
                <button
                  type="button"
                  onClick={handleStartAllMistakesPractice}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-sm font-semibold shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
                    isMistakeLocked ? "bg-amber-500 text-white" : "bg-disha-purple text-white"
                  }`}
                >
                  {isMistakeLocked ? <Lock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                  <span>{isMistakeLocked ? "Unlock Mistake Bank" : `Practice Mistakes (${totalWrongCount})`}</span>
                </button>
              )}
            </div>

            {isMistakeLocked ? (
              <FeatureAccessDeniedCard
                title="Mistake Bank Revision Locked"
                access={canAccess("mistake_bank", loadUserProfile())}
                featureKey="mistake_bank"
              />
            ) : wrongQuestions.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600 flex flex-col items-center">
                <div className="w-12 h-12 bg-emerald-600/10 rounded-full flex items-center justify-center mb-3 text-emerald-700 dark:text-emerald-400">
                  <AppIcon name="mistake-bank" size={20} />
                </div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-50">
                  Zero pending mistakes
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[280px] mt-1 leading-relaxed">
                  Saare attempted questions clean hain — practice jaari rakho, mastery badhegi.
                </p>
                {(questions.length > 0 || hydratedQuestions.length > 0) && (
                  <button
                    type="button"
                    onClick={handleStartQuickPractice}
                    className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Start 10-Q Practice</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {wrongQuestions.map((q, idx) => renderQuestionCard(q, idx, "wrong"))}
              </div>
            )}
          </section>
        )}

        {/* 3. CHAPTER-WISE BREAKDOWN (Shown in "by-chapter" view) */}
        {activeFilter === "by-chapter" && (
          <section className="space-y-3">
            <h2 className="sr-only">
              Chapter-wise Mistakes &amp; Bookmarks
            </h2>

            {chaptersBreakdown.length === 0 ? (
              <div className="p-8 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600 flex flex-col items-center">
                <div className="w-12 h-12 bg-slate-100 dark:bg-ink-700 rounded-full flex items-center justify-center mb-3 text-[var(--disha-text-muted)] dark:text-slate-500">
                  <BookOpen className="w-5 h-5" />
                </div>
                <p className="text-base font-semibold text-slate-900 dark:text-slate-50">No chapters yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[280px] mt-1 leading-relaxed">
                  Kisi chapter me galti ya bookmark hoga to woh yahan chapter-wise dikhega.
                </p>
                {(questions.length > 0 || hydratedQuestions.length > 0) && (
                  <button
                    type="button"
                    onClick={handleStartQuickPractice}
                    className="mt-4 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-sm font-semibold shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Start 10-Q Practice</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-white dark:bg-ink-800 border border-[var(--disha-border-subtle)] dark:border-ink-600 rounded-[20px] overflow-hidden divide-y divide-slate-100 dark:divide-ink-600/60">
                {chaptersBreakdown.map(({ chapter, wrongQs, bookmarkedQs, wrongCount, bookmarkedCount }) => (
                  <div key={chapter.id} className="flex items-center gap-1 px-3 py-1.5">
                    <h4 className="flex-1 min-w-0 text-sm font-medium text-slate-800 dark:text-slate-100 truncate font-hindi">
                      {chapter.title}
                    </h4>
                    {bookmarkedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleStartChapterRevision(chapter, wrongQs, bookmarkedQs, "bookmarked")}
                        aria-label={`Practice ${bookmarkedCount} bookmarked questions from ${chapter.title}`}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-disha-purple dark:hover:text-disha-purple-light hover:bg-slate-50 dark:hover:bg-ink-700 transition-ui cursor-pointer tabular-nums shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <Bookmark className="w-4 h-4 fill-current" />
                        <span className="text-xs font-semibold">{bookmarkedCount}</span>
                      </button>
                    )}
                    {wrongCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleStartChapterRevision(chapter, wrongQs, bookmarkedQs, "wrong")}
                        aria-label={`Practice ${wrongCount} wrong questions from ${chapter.title}`}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-ui cursor-pointer tabular-nums shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <XCircle className="w-4 h-4 text-rose-500 dark:text-rose-400" />
                        <span className="text-xs font-semibold">{wrongCount}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Spaced Repetition Logic Modal */}
      <AnimatePresence>
        {showScheduleModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-sm bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--disha-border-subtle)] dark:border-ink-600">
                <div className="flex items-center gap-2.5 text-[var(--disha-text-muted)] dark:text-slate-500">
                  <Calendar className="w-[18px] h-[18px]" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">Spaced Repetition</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  aria-label="Close"
                  className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-ink-700 hover:text-slate-900 dark:hover:text-white active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every incorrect question is automatically logged and scheduled for review using an algorithmic spaced repetition schedule:
                </p>

                <div className="bg-slate-50 dark:bg-ink-900 px-3 py-2.5 rounded-xl border border-[var(--disha-border-subtle)] dark:border-ink-600 text-center">
                  <p className="text-disha-purple dark:text-disha-purple-light font-bold text-xs tabular-nums">
                    DAY 3 → 7 → 21 → 45 → 75
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                    Scientific Mastery Intervals
                  </p>
                </div>

                <div className="space-y-2">
                  {[
                    "Weak questions appear with top revision priority",
                    "Correct answers advance question to next interval",
                    "Mistakes reset the interval for complete mastery",
                  ].map((text, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-disha-purple dark:bg-disha-purple mt-1.5 shrink-0" />
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">{text}</p>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => {
                  triggerHaptic("light");
                  setShowScheduleModal(false);
                }}
                className="w-full min-h-[48px] bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-sm font-semibold active:scale-[0.99] transition-ui shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Got It
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <QuestionReportModal
        isOpen={showReportModal}
        onClose={() => {
          setShowReportModal(false);
          setReportingQuestion(null);
        }}
        question={reportingQuestion}
      />
    </div>
  );
};
