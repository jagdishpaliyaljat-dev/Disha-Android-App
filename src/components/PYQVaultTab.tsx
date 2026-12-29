import React from "react";
import { AppIcon } from "./ui/AppIcon";
import { Capacitor } from "@capacitor/core";
import { motion, AnimatePresence } from "motion/react";
import { staggerItemCapped } from "../utils/motionPresets";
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
  CheckCircle2,
  Clock,
  Award,
  BookOpen,
  Play,
  X,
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
import { sortPYQPapers, formatCleanPYQTitle } from "../utils/pyqSort";

interface PYQVaultTabProps {
  onStartSession: (session: MCQSession) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
  examSlug?: string | null;
  onExamPapersAvailabilityChange?: (hasMatchingPapers: boolean | undefined) => void;
}

const EXAM_SLUG_MATCHERS: Record<string, string[]> = {
  reet: ["reet"],
  "reet/level-1": ["reet level 1", "reet l1", "reet-level-1"],
  "reet/level-2": ["reet level 2", "reet l2", "reet-level-2"],
  ras: ["ras"],
  cet: ["cet"],
  "cet/graduate": ["cet graduate", "graduate level", "cet-graduate"],
  "cet/12th": ["cet 12", "12th level", "cet-12th"],
  patwar: ["patwar", "patwari"],
  vdo: ["vdo", "gram vikas"],
  "rajasthan-police": ["police", "constable", "si"],
  "1st-grade-teacher": ["1st grade", "school lecturer"],
  "2nd-grade-teacher": ["2nd grade", "senior teacher"],
  "high-court-ldc": ["ldc", "high court"],
  ssc: ["ssc"],
  upsc: ["upsc"],
};

function matchesExamSlug(text: string, examSlug: string): boolean {
  const norm = text.toLowerCase();
  const terms = EXAM_SLUG_MATCHERS[examSlug.toLowerCase()] || [
    examSlug.replace(/[-/]+/g, " ").toLowerCase(),
  ];
  return terms.some((t) => norm.includes(t));
}

export const PYQVaultTab: React.FC<PYQVaultTabProps> = ({
  onStartSession,
  onNavigateTab,
  onBack,
  isAdmin = false,
  onOpenAdminManage,
  examSlug: examSlugProp,
  onExamPapersAvailabilityChange,
}) => {
  const [papers, setPapers] = React.useState<PYQPaper[]>([]);
  const [folders, setFolders] = React.useState<PYQFolder[]>([]);
  const [selectedFolderKey, setSelectedFolderKey] = React.useState<string | null>(null);
  const [attempts, setAttempts] = React.useState<PYQPaperAttempt[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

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

  // Sorted Papers List (sorted by serial order)
  const sortedPapers = React.useMemo(() => sortPYQPapers(papers), [papers]);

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

    for (const paper of sortedPapers) {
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
  }, [sortedPapers, folders]);

  const activeExamSlug = React.useMemo(() => {
    if (examSlugProp) return examSlugProp.trim().toLowerCase();
    if (typeof window === "undefined") return null;
    const m = window.location.pathname.replace(/\/+$/, "").match(/^\/exam\/(.+)$/i);
    return m ? decodeURIComponent(m[1]).trim().toLowerCase() : null;
  }, [examSlugProp]);

  const matchingExamBuckets = React.useMemo(() => {
    if (!activeExamSlug) return folderBuckets;
    return folderBuckets.filter((b) => {
      const folderText = `${b.name} ${b.examBoard || ""} ${b.description || ""}`;
      if (matchesExamSlug(folderText, activeExamSlug)) return true;
      return b.papers.some((p) =>
        matchesExamSlug(`${p.title || ""} ${p.category || ""} ${p.examBoard || ""}`, activeExamSlug)
      );
    });
  }, [folderBuckets, activeExamSlug]);

  const isEmptyExamHub = Boolean(
    activeExamSlug && !isLoading && matchingExamBuckets.length === 0
  );

  React.useEffect(() => {
    if (!onExamPapersAvailabilityChange) return;
    if (!activeExamSlug || isLoading) {
      onExamPapersAvailabilityChange(undefined);
      return;
    }
    onExamPapersAvailabilityChange(matchingExamBuckets.length > 0);
  }, [activeExamSlug, isLoading, matchingExamBuckets.length, onExamPapersAvailabilityChange]);

  const [showAllVaultFolders, setShowAllVaultFolders] = React.useState(false);

  const displayedBuckets = React.useMemo(() => {
    if (!activeExamSlug || showAllVaultFolders || matchingExamBuckets.length === 0) {
      return folderBuckets;
    }
    return matchingExamBuckets;
  }, [activeExamSlug, showAllVaultFolders, matchingExamBuckets, folderBuckets]);

  const activeFolder = React.useMemo(
    () => (selectedFolderKey ? folderBuckets.find((b) => b.key === selectedFolderKey) || null : null),
    [selectedFolderKey, folderBuckets]
  );

  const visiblePapers = activeFolder ? activeFolder.papers : sortedPapers;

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
      try {
        const parsedPdf = new URL(paper.pdfUrl, window.location.origin);
        if (parsedPdf.protocol !== "https:" && parsedPdf.protocol !== "http:") {
          showAppToast("Invalid PDF URL.", "error", "PDF Export");
          return;
        }
        trackFeatureUsage("pdf_export", userProfile?.id).catch(() => {});
        window.open(parsedPdf.href, "_blank", "noopener,noreferrer");
      } catch {
        showAppToast("Invalid PDF URL.", "error", "PDF Export");
      }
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
      className="flex flex-col w-full min-h-full bg-[var(--disha-bg-canvas)] dark:bg-ink-900 pb-2 text-slate-900 dark:text-slate-50 select-none antialiased"
      id="pyq-vault-view"
    >
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 transition-ui pt-[env(safe-area-inset-top,0px)]">
        <div className="px-3.5 sm:px-4 lg:px-8 py-2.5 min-h-[60px] flex items-center justify-between gap-2.5 sm:gap-3 max-w-6xl mx-auto w-full">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {(activeFolder || onBack || onNavigateTab) && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  if (activeFolder) {
                    setSelectedFolderKey(null);
                  } else if (onBack) {
                    onBack();
                  } else {
                    onNavigateTab?.("home");
                  }
                }}
                className={`${activeFolder ? "flex" : "flex md:hidden"} w-11 h-11 rounded-2xl bg-slate-100 hover:bg-slate-200/80 dark:bg-ink-700 dark:hover:bg-ink-600 items-center justify-center text-slate-900 dark:text-slate-50 active:scale-95 transition-ui cursor-pointer shrink-0 border border-slate-200 dark:border-ink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple`}
                aria-label={activeFolder ? "Back to all exam folders" : "Back to home"}
              >
                <ArrowLeft size={18} />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 leading-tight truncate">
                {activeFolder ? activeFolder.name : "PYQ (Exam Wise)"}
              </h1>
              <p className="text-slate-500 dark:text-slate-400 text-xs font-medium leading-snug mt-0.5 truncate tabular-nums">
                {activeFolder
                  ? `${activeFolder.examBoard ? `${activeFolder.examBoard} · ` : ""}${visiblePapers.length} ${visiblePapers.length === 1 ? "Official Paper" : "Official Papers"}`
                  : isLoading
                  ? "Official Previous Year Papers"
                  : `${folderBuckets.length} ${folderBuckets.length === 1 ? "Exam" : "Exams"} · ${sortedPapers.length} Official Papers`}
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
      <div className="p-3.5 sm:p-5 lg:px-8 space-y-3.5 sm:space-y-4 max-w-6xl mx-auto w-full">
        {isEmptyExamHub && (
          <div className="rounded-[20px] border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/25 px-4 py-3.5 space-y-2">
            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
              Official PYQ papers for this exam hub are currently being uploaded.
            </p>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Live right now: {sortedPapers.length} official papers available in the vault below, plus 16,004 bilingual topic-wise MCQs (100% Free, ₹0).
            </p>
            <div className="flex flex-wrap gap-3 text-xs font-bold">
              <a
                href="/topics"
                onClick={(e) => navigateInApp("/topics", e)}
                className="text-disha-purple dark:text-disha-purple-light underline"
              >
                Practice 16,004 Topic MCQs
              </a>
              <a
                href="/exam/cet/12th"
                onClick={(e) => navigateInApp("/exam/cet/12th", e)}
                className="text-disha-purple dark:text-disha-purple-light underline"
              >
                Open CET 12th Level PYQs
              </a>
            </div>
          </div>
        )}

        {activeExamSlug && !isLoading && matchingExamBuckets.length > 0 && matchingExamBuckets.length < folderBuckets.length && (
          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowAllVaultFolders((v) => !v)}
              className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light underline cursor-pointer"
            >
              {showAllVaultFolders ? "Show matching exam only" : `Show all ${folderBuckets.length} vault exams`}
            </button>
          </div>
        )}

        {/* 3. PREVIOUS YEAR PAPER CARDS LIST */}
        {isLoading ? (
          <div className="p-12 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-xs">
            <RefreshCw size={28} className="text-disha-purple dark:text-disha-purple-light animate-spin mb-3" />
            <h2 className="font-bold text-base text-slate-900 dark:text-slate-50">
              Accessing PYQ Vault...
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Loading official question papers
            </p>
          </div>
        ) : sortedPapers.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-ink-800 rounded-[20px] border border-slate-200 dark:border-ink-600 flex flex-col items-center shadow-xs">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-ink-700 flex items-center justify-center text-disha-purple dark:text-disha-purple-light mb-3">
              <FileText size={28} />
            </div>
            <h2 className="font-bold text-base text-slate-900 dark:text-slate-50 mb-1">
              No Papers Found
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs leading-relaxed mb-4 max-w-xs">
              {loadError && papers.length === 0
                ? "Papers couldn't be loaded right now (slow connection). Please try again."
                : "No question papers available right now."}
            </p>
            {loadError && papers.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("light");
                  void handleRetryPapers();
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-disha-purple hover:bg-disha-purple-deep text-white text-xs font-semibold active:scale-95 transition-ui shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
              >
                Retry Loading Papers
              </button>
            )}
          </div>
        ) : !activeFolder ? (
          <motion.div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
            initial="hidden"
            animate="show"
          >
            {displayedBuckets.map((bucket, idx) => {
              const totalQs = bucket.papers.reduce(
                (acc, p) => acc + (p.questionCount || (p.questions ? p.questions.length : 0)),
                0
              );
              const folderPalette = [
                "bg-disha-purple/14 dark:bg-disha-purple/30 text-disha-purple dark:text-disha-purple-light border border-disha-purple/25",
                "bg-indigo-500/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25",
                "bg-emerald-500/14 dark:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25",
                "bg-amber-500/16 dark:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30",
                "bg-sky-500/14 dark:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/25",
                "bg-rose-500/14 dark:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-500/25",
              ][idx % 6];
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
                  className="text-left bg-white dark:bg-ink-800 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600/90 p-4 shadow-card hover:border-disha-purple/70 dark:hover:border-disha-purple-light/70 transition-ui flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                >
                  <div className="space-y-2.5 w-full">
                    <div className="flex items-center gap-2">
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${folderPalette}`}>
                        <Folder size={20} />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-slate-900 dark:text-slate-50 leading-snug line-clamp-2">
                        {bucket.name}
                      </h2>
                      {bucket.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                          {bucket.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="w-full bg-[var(--disha-bg-subtle)] dark:bg-ink-900/75 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {bucket.papers.length} {bucket.papers.length === 1 ? "Paper" : "Papers"} · {totalQs} Qs
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-disha-purple dark:text-disha-purple-light shrink-0">
                      <span>Open</span>
                      <ChevronRight size={15} />
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </motion.div>
        ) : (
            <motion.div
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4"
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
                  className={`${idx >= 6 ? "cv-auto " : ""}bg-white dark:bg-ink-800 rounded-[20px] border border-[var(--disha-border-subtle)] dark:border-ink-600/90 p-4 shadow-card flex flex-col justify-between gap-3 transition-ui hover:border-disha-purple/70 dark:hover:border-disha-purple-light/70`}
                >
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap pt-1">
                        <span className="bg-[var(--disha-bg-subtle)] dark:bg-ink-700 text-slate-800 dark:text-slate-100 text-xs font-bold px-2 py-0.5 rounded-lg tabular-nums">
                          #{serialNum}
                        </span>
                        <span className="bg-disha-purple/14 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light border border-disha-purple/20 text-xs font-semibold px-2 py-0.5 rounded-lg">
                          {paper.examBoard || "RPSC"} · {paper.paperYear || "2023"}
                        </span>
                        {bestAttempt && (
                          <span className="bg-emerald-500/14 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25 text-xs font-semibold px-2 py-0.5 rounded-lg tabular-nums">
                            Best: {bestAttempt.score}/{bestAttempt.totalMarks}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSharePYQ(paper)}
                        className="w-11 h-11 -mr-1.5 -mt-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-disha-purple hover:bg-slate-100 dark:hover:bg-ink-700 flex items-center justify-center transition-ui cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                        title="Share PYQ Paper"
                        aria-label="Share paper"
                      >
                        <Share2 size={16} />
                      </button>
                    </div>

                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-snug line-clamp-2">
                      {safeTitle}
                    </h2>
                  </div>

                  <div className="space-y-3">
                    <div className="bg-[var(--disha-bg-subtle)] dark:bg-ink-900/75 rounded-xl px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <HelpCircle size={13} className="text-disha-purple dark:text-disha-purple-light shrink-0" />
                        {questionCount} Qs
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                        {durationMinutes} min
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Award size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
                        {totalMarks} Marks
                      </span>
                      {Number(paper.negativeMarking) > 0 && (
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                          -{paper.negativeMarking} Neg
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(fetchingPaperId)}
                        onClick={() => handleStartPYQExam(paper, "practice")}
                        className="min-h-[44px] bg-indigo-500/10 hover:bg-indigo-500/16 dark:bg-indigo-500/20 dark:hover:bg-indigo-500/30 border border-indigo-500/25 active:scale-95 disabled:opacity-60 text-indigo-800 dark:text-indigo-200 py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        <BookOpen size={14} />
                        <span>Practice</span>
                      </button>

                      <button
                        type="button"
                        id={`btn-start-pyq-${paper.id}`}
                        disabled={Boolean(fetchingPaperId)}
                        onClick={() => handleStartPYQExam(paper, "exam")}
                        className="min-h-[44px] disha-btn-gradient active:scale-95 disabled:opacity-60 text-white py-2 px-3 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 shadow-card transition-ui cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-disha-purple"
                      >
                        {fetchingPaperId === paper.id ? (
                           <InlineSpinner size="xs" />
                        ) : (
                           <Play size={14} fill="currentColor" />
                        )}
                        <span>{fetchingPaperId === paper.id ? "Loading..." : "Exam"}</span>
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </motion.div>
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
              className="bg-disha-bg-light dark:bg-ink-900 w-full max-w-lg h-[90dvh] sm:h-[80dvh] sm:rounded-[20px] rounded-t-[20px] flex flex-col overflow-hidden border border-slate-200 dark:border-ink-600 shadow-pop"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between bg-white dark:bg-ink-800 shrink-0">
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-disha-purple dark:text-disha-purple-light">
                      {viewingSolutionPaper.examBoard} · {viewingSolutionPaper.paperYear}
                    </span>
                  </div>
                  <h2 id="pyq-solution-modal-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 truncate">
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
                          <ParsedQuestion text={q.text} fontSizeClass="text-base sm:text-lg leading-relaxed font-semibold" question={q} />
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
                        <div className="p-4 bg-slate-100/80 dark:bg-ink-800 rounded-xl space-y-1.5">
                          <div className="flex items-center gap-2 text-disha-purple dark:text-disha-purple-light">
                            <AppIcon name="pyq-vault" size={16} />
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
