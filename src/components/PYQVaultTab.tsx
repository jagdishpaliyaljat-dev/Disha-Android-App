import React from "react";
import { Capacitor } from "@capacitor/core";
import { motion, AnimatePresence } from "motion/react";
import { staggerItemCapped, pressSpring } from "../utils/motionPresets";
import { PYQFolder, PYQPaper, PYQPaperAttempt, MCQSession, Question, ActiveTab } from "../types";
import {
  fetchPYQPapers,
  loadLocalPYQAttempts,
  recordPYQAttempt,
  savePYQPaper,
  subscribeToPublishedPYQPapers,
} from "../utils/pyqStorage";
import { subscribeToPYQFolders, resolvePaperFolderKey, sortPYQFolders } from "../utils/pyqFolderStorage";
import { triggerHaptic, playClickSound } from "../utils/audioFeedback";
import { navigateInApp } from "../utils/routeNavigation";
import { canAccess, trackFeatureUsage } from "../services/payment/featureAccessService";
import { loadUserProfile } from "../utils/userProfileStorage";
import { RichText } from "./RichText";
import { ParsedQuestion } from "./ParsedQuestion";
import {
  FileText,
  Filter,
  CheckCircle2,
  Clock,
  Award,
  BookOpen,
  Download,
  Play,
  Eye,
  X,
  Sparkles,
  Zap,
  Layers,
  HelpCircle,
  RefreshCw,
  ArrowLeft,
  Share2,
  Folder,
  ChevronRight,
} from "lucide-react";
import ShareModal, { ShareData } from "./ShareModal";
import { buildPYQShareData } from "../utils/shareService";
import { InlineSpinner } from "./ui/LoadingScreen";
import { showAppToast } from "../utils/adminToast";
import { useBackHandler } from "../hooks/useBackHandler";
import { SeoLandingStrip } from "./seo/SeoLandingStrip";
import { sortPYQPapers, formatCleanPYQTitle } from "../utils/pyqSort";

interface PYQVaultTabProps {
  onStartSession: (session: MCQSession) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
}

export const PYQVaultTab: React.FC<PYQVaultTabProps> = ({
  onStartSession,
  onNavigateTab,
  onBack,
  isAdmin = false,
  onOpenAdminManage,
}) => {
  const [papers, setPapers] = React.useState<PYQPaper[]>([]);
  const [folders, setFolders] = React.useState<PYQFolder[]>([]);
  const [selectedFolderKey, setSelectedFolderKey] = React.useState<string | null>(null);
  const [attempts, setAttempts] = React.useState<PYQPaperAttempt[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  // Filters - Exam Board & Year
  const [selectedExamBoard, setSelectedExamBoard] = React.useState<string>("all");
  const [selectedYear, setSelectedYear] = React.useState<string>("all");

  // Solution Viewer Modal
  const [viewingSolutionPaper, setViewingSolutionPaper] = React.useState<PYQPaper | null>(null);
  const [activeQuestionIndex, setActiveQuestionIndex] = React.useState(0);
  const [fetchingPaperId, setFetchingPaperId] = React.useState<string | null>(null);

  // Share Modal State
  const [shareModalConfig, setShareModalConfig] = React.useState<{ isOpen: boolean; data: ShareData }>({
    isOpen: false,
    data: { title: "", url: "" },
  });

  useBackHandler(Boolean(viewingSolutionPaper), () => setViewingSolutionPaper(null));
  useBackHandler(Boolean(selectedFolderKey && !viewingSolutionPaper && !shareModalConfig.isOpen), () =>
    setSelectedFolderKey(null)
  );
  useBackHandler(shareModalConfig.isOpen, () =>
    setShareModalConfig((prev) => ({ ...prev, isOpen: false }))
  );

  React.useEffect(() => {
    if (!viewingSolutionPaper) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewingSolutionPaper(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewingSolutionPaper]);

  const handleSharePYQ = (paper: PYQPaper) => {
    triggerHaptic("light");
    setShareModalConfig({
      isOpen: true,
      data: buildPYQShareData(paper),
    });
  };

  const [loadError, setLoadError] = React.useState(false);

  const handleRetryPapers = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const fresh = await fetchPYQPapers();
      const published = fresh.filter((p) => p.isPublished !== false);
      setPapers(published);
      if (published.length === 0) setLoadError(true);
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load Papers and Attempts with real-time onSnapshot sync
  React.useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    let callbackCount = 0;
    let settled = false;

    const unsubscribe = subscribeToPublishedPYQPapers((data) => {
      callbackCount += 1;
      const published = data.filter((p) => p.isPublished !== false);
      setPapers(published);
      // First callback is the local cache — keep the spinner up until the
      // cloud fetch settles (second callback) when there is nothing local,
      // instead of flashing a misleading "No Papers Found" empty state.
      if (callbackCount > 1 || published.length > 0) {
        settled = true;
        setIsLoading(false);
      }
    });

    const unsubscribeFolders = subscribeToPYQFolders(setFolders);

    const localAttempts = loadLocalPYQAttempts();
    setAttempts(localAttempts);

    // If the cloud fetch never settles (hung network), surface a retryable
    // error instead of spinning forever.
    const loadTimeout = setTimeout(() => {
      if (!settled) {
        setIsLoading(false);
        setLoadError(true);
      }
    }, 10000);

    return () => {
      clearTimeout(loadTimeout);
      unsubscribe();
      unsubscribeFolders();
    };
  }, []);

  // Year filter options
  const yearOptions = React.useMemo(() => {
    const set = new Set<string>();
    papers.forEach((p) => p.paperYear && set.add(p.paperYear));
    return ["all", ...Array.from(set)].sort((a, b) => b.localeCompare(a));
  }, [papers]);

  const examBoardOptions = React.useMemo(() => {
    const boards = Array.from(
      new Set(
        papers
          .map((p) => (p.examBoard || "").trim())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));
    return ["all", ...boards];
  }, [papers]);

  // Filtered Papers List (Filtered by Exam & Year, sorted by serial order)
  const filteredPapers = React.useMemo(() => {
    const filtered = papers.filter((paper) => {
      const matchExam =
        selectedExamBoard === "all" ||
        (paper.examBoard || "").trim().toLowerCase() === selectedExamBoard.toLowerCase();
      const matchYear = selectedYear === "all" || paper.paperYear === selectedYear;
      return matchExam && matchYear;
    });
    return sortPYQPapers(filtered);
  }, [papers, selectedExamBoard, selectedYear]);

  // Group papers into Exam-Wise Folders (explicit folders first, then category fallback)
  const folderBuckets = React.useMemo(() => {
    const sortedFolders = sortPYQFolders(folders);
    const map = new Map<string, { key: string; name: string; examBoard?: string; description?: string; papers: PYQPaper[] }>();

    for (const f of sortedFolders) {
      map.set(f.id, {
        key: f.id,
        name: f.name,
        examBoard: f.examBoard,
        description: f.description,
        papers: [],
      });
    }

    for (const paper of filteredPapers) {
      const key = resolvePaperFolderKey(paper, sortedFolders);
      let bucket = map.get(key);
      if (!bucket) {
        const label = key.startsWith("cat:")
          ? (paper.category || "Other Papers").trim()
          : "Other Papers";
        bucket = {
          key,
          name: label,
          examBoard: paper.examBoard,
          papers: [],
        };
        map.set(key, bucket);
      }
      bucket.papers.push(paper);
    }

    return Array.from(map.values()).filter((b) => b.papers.length > 0);
  }, [filteredPapers, folders]);

  const activeFolder = React.useMemo(
    () => (selectedFolderKey ? folderBuckets.find((b) => b.key === selectedFolderKey) || null : null),
    [selectedFolderKey, folderBuckets]
  );

  const visiblePapers = activeFolder ? activeFolder.papers : filteredPapers;

  // Get best attempt for paper
  const getPaperBestAttempt = (paperId: string) => {
    const paperAttempts = attempts.filter((a) => a.paperId === paperId);
    if (paperAttempts.length === 0) return null;
    return paperAttempts.reduce((best, curr) => (curr.score > best.score ? curr : best));
  };

  // Safe Title Normalization Helper (prevents "6", "R", "", null, undefined)
  const getSafePaperTitle = (paper: PYQPaper): string => {
    const t = paper.title || (paper as any).name || (paper as any).paperTitle;
    if (
      !t ||
      typeof t !== "string" ||
      t.trim().length <= 2 ||
      ["undefined", "null", "nan"].includes(t.trim().toLowerCase())
    ) {
      return `${paper.examBoard || "Official"} ${paper.paperYear || ""} Previous Year Question Paper`.trim();
    }
    return formatCleanPYQTitle(t);
  };

  // Handler to Start PYQ Paper in Practice or Full Exam Simulation Mode
  const handleStartPYQExam = async (paper: PYQPaper, mode: "exam" | "practice" = "exam") => {
    if (fetchingPaperId) return;

    // Feature Access Check for PYQ Practice
    const userProfile = loadUserProfile();
    const access = canAccess("pyq_practice", userProfile);
    if (!access.allowed && !isAdmin) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("open_premium_modal", {
          detail: {
            trigger: "pyq_practice",
            message: access.message || "Daily PYQ practice limit reached. Upgrade to VIP Pass for unlimited PYQs.",
          },
        })
      );
      return;
    }

    triggerHaptic("light");
    playClickSound();

    setFetchingPaperId(paper.id);

    try {
      const isCompleteQ = (q: any) =>
        Boolean(q && (q.text || q.question) && Array.isArray(q.options) && q.options.length >= 2);

      let rawQuestions: any[] = [];

      if (Array.isArray(paper.questions) && paper.questions.length > 0) {
        rawQuestions = paper.questions.filter(isCompleteQ);
      }

      if (rawQuestions.length === 0) {
        const { fetchMCQsByPYQPaper } = await import("../utils/pyqStorage");
        const fetched = await fetchMCQsByPYQPaper(paper.id);
        if (fetched && fetched.length > 0) {
          rawQuestions = fetched.filter(isCompleteQ);
        }
      }

      if (rawQuestions.length === 0) {
        const candidateIds = [
          ...(Array.isArray(paper.questions) ? paper.questions.map((q: any) => typeof q === "string" ? q : q?.id) : []),
          ...(Array.isArray((paper as any).questionIds) ? (paper as any).questionIds : [])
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
        showAppToast("Questions for this paper are not available right now. Please try again later.", "error");
        return;
      }

      if (!isAdmin) {
        trackFeatureUsage("pyq_practice", userProfile?.id).catch(() => {});
      }

      const extraQs = rawQuestions.map((q, idx) => ({
        ...q,
        id: q.id || `pyq_${paper.id}_q_${idx}`
      }));
      const questionIds = extraQs.map(q => q.id);

      onStartSession({
        title: getSafePaperTitle(paper),
        subtitle: `${paper.examBoard || "Official"} ${paper.paperYear || ""} • ${mode === "practice" ? "PYQ Practice" : "Official PYQ Exam"}`,
        questionIds: questionIds,
        source: mode === "practice" ? "topic" : "full-exam",
        testType: "pyq",
        isPYQ: true,
        pyqDetails: {
          ...paper,
          questions: extraQs,
          questionCount: extraQs.length,
        },
        isTestMode: mode === "exam",
        isExamSimulation: mode === "exam",
        timeLimitMinutes: mode === "exam" ? (paper.durationMinutes || 180) : undefined,
        marksPerQuestion: paper.marksPerQuestion || 1,
        negativeMarking: paper.negativeMarking ?? 0.33,
        extraQuestions: extraQs,
      });
    } catch (e) {
      console.error("Failed to start PYQ exam session:", e);
      showAppToast("Could not start this paper right now. Please check your connection and try again.", "error");
    } finally {
      setFetchingPaperId(null);
    }
  };

  // Handler to Export or View PDF
  const handleExportPDF = async (paper: PYQPaper) => {
    const userProfile = loadUserProfile();
    const pdfAccess = canAccess("pdf_export", userProfile);
    if (!pdfAccess.allowed && !isAdmin) {
      triggerHaptic("warning");
      window.dispatchEvent(
        new CustomEvent("open_premium_modal", {
          detail: {
            trigger: "pdf_export",
            message: pdfAccess.message || "PDF test paper download is available exclusively with VIP Pass.",
          },
        })
      );
      return;
    }
    triggerHaptic("light");
    playClickSound();

    if (paper.pdfUrl) {
      trackFeatureUsage("pdf_export", userProfile?.id).catch(() => {});
      window.open(paper.pdfUrl, "_blank", "noopener,noreferrer");
      return;
    }

    const rawList = Array.isArray(paper.questions) ? paper.questions : [];
    if (rawList.length === 0) {
      showAppToast("No questions available in this paper for PDF export.", "info", "PDF Export");
      return;
    }

    trackFeatureUsage("pdf_export", userProfile?.id).catch(() => {});

    const sanitized = rawList.map((q: any, idx: number) => ({
      ...q,
      id: q?.id || `pyq_${paper.id}_q_${idx + 1}`,
      text: q?.text || q?.question || `Question ${idx + 1}`,
      options: Array.isArray(q?.options) && q.options.length > 0
        ? q.options
        : ["(A) Option 1", "(B) Option 2", "(C) Option 3", "(D) Option 4"],
      correctIndex: typeof q?.correctIndex === "number" ? q.correctIndex : 0,
      explanation: q?.explanation || "",
    }));

    // Lazy-load jsPDF only when the user actually exports a PDF.
    const { exportQuestionsToPDF } = await import("../utils/pdfGenerator");
    exportQuestionsToPDF({
      title: getSafePaperTitle(paper),
      subtitle: `${paper.examBoard || "Official"} • Official Question Paper (${paper.paperYear || ""})`,
      questions: sanitized,
      includeExplanations: true,
      filterType: "all",
    });
  };

  return (
    <div
      className="flex flex-col w-full min-h-full bg-[#F8FAFC] dark:bg-ink-900 pb-2 text-slate-900 dark:text-slate-50"
      id="pyq-vault-view"
    >
      <header className="bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 select-none shadow-xs pt-[env(safe-area-inset-top,0px)] md:pt-0">
        <div className="px-3 sm:px-4 lg:px-8 py-2.5 sm:py-3 min-h-[56px] sm:min-h-[64px] flex items-center justify-between gap-2.5 sm:gap-3 max-w-6xl mx-auto w-full">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {(onBack || onNavigateTab) && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  if (onBack) onBack();
                  else onNavigateTab?.("home");
                }}
                className="md:hidden w-11 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200/80 dark:bg-ink-700 dark:hover:bg-ink-600 flex items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-ui cursor-pointer shrink-0 border border-slate-200 dark:border-ink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                aria-label="Back to home"
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 leading-tight truncate">
                PYQ (Exam Wise)
              </h1>
              <p className="text-disha-purple dark:text-disha-purple-light text-xs font-semibold leading-snug mt-0.5 truncate">
                Official Previous Year Papers (2013–2026)
              </p>
            </div>
          </div>

          {isAdmin && onOpenAdminManage && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onOpenAdminManage();
              }}
              className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white font-semibold text-xs sm:text-sm shadow-xs active:scale-95 transition-ui cursor-pointer shrink-0 flex items-center gap-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
            >
              <span>+ Upload PYQ</span>
            </button>
          )}
        </div>
      </header>

      {/* MAIN CONTENT CONTAINER (outer App.tsx owns the single <main> landmark) */}
      <div className="p-3 sm:p-5 lg:px-8 space-y-3 sm:space-y-4 max-w-6xl mx-auto w-full">
        {/* Exam landing intro for /exam/:slug (web only, null otherwise) */}
        <SeoLandingStrip />
        {/* COMPACT EXAM FILTER */}
        {examBoardOptions.length > 1 && (
        <section aria-label="Exam Filters" className="bg-white dark:bg-ink-800 px-3 py-2 rounded-[20px] border border-slate-200 dark:border-ink-600">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <BookOpen size={14} className="text-amber-700 dark:text-amber-400 shrink-0 mr-1" />
              {examBoardOptions.map((board) => {
                const isActive = selectedExamBoard === board;
                return (
                  <motion.button
                    key={board}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    transition={pressSpring}
                    onClick={() => {
                      triggerHaptic("light");
                      setSelectedExamBoard(board);
                      setSelectedFolderKey(null);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold transition-ui shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 isActive
 ? "bg-disha-purple text-white"
 : "bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
 }`}
                  >
                    {board === "all" ? "All Exams" : board}
                  </motion.button>
                );
              })}
            </div>
        </section>
        )}

        {/* 3. PREVIOUS YEAR PAPER CARDS LIST */}
        {isLoading ? (
          <div className="p-12 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-xs">
            <RefreshCw size={28} className="text-disha-purple dark:text-disha-purple-light animate-spin mb-3" />
            <h2 className="font-bold text-sm text-slate-900 dark:text-slate-50">
              Accessing PYQ Vault...
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Loading official question papers
            </p>
          </div>
        ) : filteredPapers.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-3">
              <FileText size={28} />
            </div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-slate-50 mb-1">
              No Papers Found for this Filter
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs mb-4 max-w-xs">
              {loadError && papers.length === 0
                ? "Papers couldn't be loaded right now (slow connection). Please try again."
                : <>No question papers available for &quot;{selectedExamBoard === "all" ? "All Exams" : selectedExamBoard}&quot;.</>}
            </p>
            {loadError && papers.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  void handleRetryPapers();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold active:scale-95 transition-ui shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Retry Loading Papers
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setSelectedExamBoard("all");
                  setSelectedYear("all");
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold active:scale-95 transition-ui shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Show All Exams
              </button>
            )}
          </div>
        ) : !activeFolder ? (
          <motion.div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3"
            initial="hidden"
            animate="show"
          >
            {folderBuckets.map((bucket, idx) => {
              const totalQs = bucket.papers.reduce(
                (acc, p) => acc + (p.questionCount || (p.questions ? p.questions.length : 0)),
                0
              );
              const years = Array.from(new Set(bucket.papers.map((p) => p.paperYear).filter(Boolean))).sort((a, b) =>
                b.localeCompare(a)
              );
              const yearLabel = years.length > 1 ? `${years[years.length - 1]}–${years[0]}` : years[0] || "";
              return (
                <motion.button
                  key={bucket.key}
                  type="button"
                  custom={idx}
                  variants={staggerItemCapped}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    triggerHaptic("light");
                    setSelectedFolderKey(bucket.key);
                  }}
                  className="text-left bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600/80 p-3.5 shadow-xs hover:border-disha-purple/50 transition-ui flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <Folder size={20} />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {bucket.examBoard && (
                          <span className="bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                            {bucket.examBoard}
                          </span>
                        )}
                        {yearLabel && (
                          <span className="bg-slate-100 dark:bg-ink-700 text-slate-600 dark:text-slate-300 text-[10px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums">
                            {yearLabel}
                          </span>
                        )}
                      </div>
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                        {bucket.name}
                      </h2>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {bucket.papers.length} {bucket.papers.length === 1 ? "Paper" : "Papers"} · {totalQs} Qs
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-slate-400 shrink-0" />
                </motion.button>
              );
            })}
          </motion.div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 bg-white dark:bg-ink-800 px-3 py-2 rounded-2xl border border-slate-200 dark:border-ink-600">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  setSelectedFolderKey(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-disha-purple dark:text-disha-purple-light hover:underline cursor-pointer shrink-0 py-1 px-1.5 rounded-lg"
              >
                <ArrowLeft size={15} />
                <span>All Folders</span>
              </button>
              <div className="flex items-center gap-1.5 min-w-0">
                <Folder size={14} className="text-disha-purple dark:text-disha-purple-light shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                  {activeFolder.name}
                </span>
                <span className="bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums shrink-0">
                  {visiblePapers.length}
                </span>
              </div>
            </div>
            <motion.div
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3"
              initial="hidden"
              animate="show"
            >
              {visiblePapers.map((paper, idx) => {
              const bestAttempt = getPaperBestAttempt(paper.id);
              const safeTitle = getSafePaperTitle(paper);
              const questionCount =
                paper.questionCount || (paper.questions ? paper.questions.length : 0);
              const durationMinutes = paper.durationMinutes || 180;
              const totalMarks = paper.totalMarks || (questionCount > 0 ? questionCount * 2 : 200);
              const serialNum = paper.sortOrder && paper.sortOrder > 0 ? paper.sortOrder : idx + 1;

              return (
                <motion.article
                  key={paper.id}
                  custom={idx}
                  variants={staggerItemCapped}
                  className="bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600/80 p-3 shadow-xs space-y-2 transition-ui hover:border-disha-purple/50"
                >
                  <div className="flex justify-between items-center gap-1.5">
                    <div className="flex items-center gap-1 min-w-0 flex-wrap">
                      <span className="bg-slate-100 dark:bg-ink-700/80 text-slate-600 dark:text-slate-300 text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums">
                        #{serialNum}
                      </span>
                      <span className="bg-disha-purple/10 dark:bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light text-[10px] font-bold px-1.5 py-0.5 rounded-md">
                        {paper.examBoard || "RPSC"}
                      </span>
                      <span className="bg-slate-100 dark:bg-ink-700 text-slate-700 dark:text-slate-300 text-[10px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums">
                        {paper.paperYear || "2023"}
                      </span>
                      {paper.category && paper.category.toLowerCase() !== "general studies" && (
                        <span className="bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-semibold px-1.5 py-0.5 rounded-md truncate max-w-[125px]">
                          {paper.category}
                        </span>
                      )}
                      {bestAttempt && (
                        <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums">
                          {bestAttempt.score}/{bestAttempt.totalMarks}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSharePYQ(paper)}
                      className="w-7 h-7 rounded-lg text-slate-400 dark:text-slate-400 hover:text-disha-purple hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      title="Share PYQ Paper"
                      aria-label="Share paper"
                    >
                      <Share2 size={15} />
                    </button>
                  </div>

                  <h2 className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-slate-50 leading-snug font-hindi line-clamp-2">
                    {safeTitle}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <HelpCircle size={12} className="text-disha-purple dark:text-disha-purple-light" />
                      {questionCount} Qs
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="text-emerald-700 dark:text-emerald-400" />
                      {durationMinutes}m
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Award size={12} className="text-amber-700 dark:text-amber-400" />
                      {totalMarks} Marks
                    </span>
                    {Number(paper.negativeMarking) > 0 && (
                      <>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-rose-600 dark:text-rose-400">-{paper.negativeMarking}</span>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      type="button"
                      disabled={Boolean(fetchingPaperId)}
                      onClick={() => handleStartPYQExam(paper, "practice")}
                      className="h-9 bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-60 text-white py-1.5 px-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <BookOpen size={13} />
                      <span>Practice</span>
                    </button>

                    <button
                      type="button"
                      id={`btn-start-pyq-${paper.id}`}
                      disabled={Boolean(fetchingPaperId)}
                      onClick={() => handleStartPYQExam(paper, "exam")}
                      className="h-9 bg-disha-purple hover:bg-disha-purple-deep active:scale-95 disabled:opacity-60 text-white py-1.5 px-2.5 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                    >
                      {fetchingPaperId === paper.id ? (
                         <InlineSpinner size="xs" />
                      ) : (
                         <Play size={13} fill="currentColor" />
                      )}
                      <span>{fetchingPaperId === paper.id ? "Loading..." : "Exam"}</span>
                    </button>
                  </div>
                </motion.article>
              );
            })}
            </motion.div>
          </div>
        )}
      </div>

      {/* Answer Key / Solution Viewer Modal */}
      <AnimatePresence>
        {viewingSolutionPaper && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-ink-900/70 flex items-end justify-center sm:items-center sm:p-5"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="pyq-solution-modal-title"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-[#F8FAFC] dark:bg-ink-900 w-full max-w-lg h-[90vh] sm:h-[80vh] sm:rounded-[20px] rounded-t-[20px] flex flex-col overflow-hidden border border-slate-200 dark:border-ink-600 shadow-pop"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between bg-white dark:bg-ink-800 shrink-0">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light">
                      {viewingSolutionPaper.examBoard} · {viewingSolutionPaper.paperYear}
                    </span>
                  </div>
                  <h2 id="pyq-solution-modal-title" className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate font-hindi">
                    {getSafePaperTitle(viewingSolutionPaper)}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close solution viewer"
                  onClick={() => {
                    triggerHaptic("light");
                    setViewingSolutionPaper(null);
                  }}
                  className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-50 flex items-center justify-center active:scale-95 transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Question Jump Bar */}
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-ink-600 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 bg-slate-100 dark:bg-ink-800">
                {viewingSolutionPaper.questions.map((q, idx) => (
                  <button
                    key={`${q.id || 'q'}-${idx}`}
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      setActiveQuestionIndex(idx);
                    }}
                    className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center font-semibold text-xs shrink-0 transition-ui cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple ${
 activeQuestionIndex === idx
 ? "bg-disha-purple text-white shadow-xs"
 : "bg-white dark:bg-ink-700 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300"
 }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {viewingSolutionPaper.questions[activeQuestionIndex] && (() => {
                  const q = viewingSolutionPaper.questions[activeQuestionIndex];
                  return (
                    <>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            Question {activeQuestionIndex + 1} of {viewingSolutionPaper.questions.length}
                          </span>
                          {q.conceptName && (
                            <span className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light">
                              {q.conceptName}
                            </span>
                          )}
                        </div>
                        <div className="p-4 bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600">
                          <ParsedQuestion text={q.text} fontSizeClass="text-sm sm:text-base" question={q} />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Options &amp; Answer Key
                        </p>
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctIndex;
                          const labels = ["A", "B", "C", "D"];
                          return (
                            <div
                              key={optIdx}
                              className={`p-3.5 rounded-[20px] border flex items-center justify-between transition-ui ${
 isCorrect
 ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700 shadow-xs"
 : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600"
 }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 pr-2 flex-1">
                                <span
                                  className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
 isCorrect
 ? "bg-emerald-700 text-white"
 : "bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-300"
 }`}
                                >
                                  {labels[optIdx]}
                                </span>
                                <div
                                  className={`text-xs sm:text-sm font-bold flex-1 min-w-0 break-words [overflow-wrap:anywhere] ${
 isCorrect
 ? "text-emerald-900 dark:text-emerald-300"
 : "text-slate-900 dark:text-slate-50"
 }`}
                                >
                                  <RichText text={opt} />
                                </div>
                              </div>
                              {isCorrect && <CheckCircle2 size={18} className="text-emerald-700 dark:text-emerald-400 shrink-0" />}
                            </div>
                          );
                        })}
                      </div>

                      {q.explanation && (
                        <div className="p-4 bg-slate-100/70 dark:bg-ink-800 rounded-[20px] border border-disha-purple-light/40 space-y-1.5">
                          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
                            <Sparkles size={16} />
                            <span className="text-xs font-bold">Solution Explanation</span>
                          </div>
                          <div className="text-xs sm:text-sm text-slate-900 dark:text-slate-200 leading-relaxed font-medium">
                            <RichText text={q.explanation} enablePronunciation={true} />
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-ink-600 flex items-center justify-between bg-white dark:bg-ink-800 shrink-0 gap-2">
                <button
                  type="button"
                  disabled={activeQuestionIndex === 0}
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveQuestionIndex((prev) => Math.max(0, prev - 1));
                  }}
                  className="flex-1 min-h-[44px] bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-200 py-2.5 rounded-xl font-semibold text-xs disabled:opacity-40 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewingSolutionPaper(null);
                    handleStartPYQExam(viewingSolutionPaper);
                  }}
                  className="flex-1 min-h-[44px] bg-disha-purple hover:bg-disha-purple-deep text-white py-2.5 rounded-xl font-semibold text-xs shadow-xs active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  Start Exam Mode
                </button>
                <button
                  type="button"
                  disabled={activeQuestionIndex === viewingSolutionPaper.questions.length - 1}
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveQuestionIndex((prev) => Math.min(viewingSolutionPaper.questions.length - 1, prev + 1));
                  }}
                  className="flex-1 min-h-[44px] bg-slate-100 dark:bg-ink-700 text-slate-900 dark:text-slate-200 py-2.5 rounded-xl font-semibold text-xs disabled:opacity-40 active:scale-95 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  Next
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Share Modal */}
      <ShareModal
        isOpen={shareModalConfig.isOpen}
        onClose={() => setShareModalConfig((prev) => ({ ...prev, isOpen: false }))}
        data={shareModalConfig.data}
      />
    </div>
  );
};
