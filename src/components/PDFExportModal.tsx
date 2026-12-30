import React, { useState, useMemo, useEffect, useRef } from "react";
import { Chapter, ProgressStore, Subject, PYQPaper, LiveTest } from "../types";
import {
  X,
  Eye,
  Layers,
  Sliders,
  FileText,
  FileCheck,
  FileCode,
  FileQuestion,
  Download,
  Loader2,
  AlertTriangle,
  BookOpen,
  Bookmark,
  XCircle,
  CheckCircle2,
  Printer,
} from "lucide-react";
import {
  PDFFormatCard,
  ContentSourceType,
  PDFExportOptions,
  PDFGenerationProgress,
  filterQuestionsForExport,
  chunkQuestionsIntoPages,
  generateDisha2020PDFHTML,
  generateAndDownloadPDF,
  printHTMLViaNativeOrBrowser,
} from "../utils/pdfGenerator";
import { loadLocalPYQPapers, fetchPYQPapers, INITIAL_PYQ_PAPERS } from "../utils/pyqStorage";
import { loadLocalLiveTests, fetchLiveTests, INITIAL_LIVE_TESTS } from "../utils/liveTestStorage";
import {
  getSubjectDisplayName,
  getChapterDisplayName,
  getTopicDisplayName,
} from "../utils/curriculumUtils";
import {
  usePdfConfig,
  getTodayPDFDownloadCount,
  incrementTodayPDFDownloadCount,
} from "../utils/pdfConfigService";
import { canAccess, isUserActivePremium, trackFeatureUsage } from "../services/payment/featureAccessService";
import { loadUserProfile, isUserAdmin } from "../utils/userProfileStorage";

interface PDFExportModalProps {
  subjects: Subject[];
  chapters: Chapter[];
  progressStore: ProgressStore;
  initialSubjectId?: string | null;
  initialChapterId?: string | null;
  initialTopicId?: string | null;
  initialFilterType?: "all" | "wrong" | "bookmarked";
  onClose: () => void;
}

export const PDFExportModal: React.FC<PDFExportModalProps> = ({
  subjects,
  chapters,
  progressStore,
  initialSubjectId,
  initialChapterId,
  initialTopicId,
  initialFilterType = "all",
  onClose,
}) => {
  const { config: pdfConfig } = usePdfConfig();
  const userProfile = useMemo(() => loadUserProfile(), []);
  const isVipOrAdmin = Boolean(isUserActivePremium(userProfile) || isUserAdmin(userProfile));
  const isLoggedIn = Boolean(userProfile?.email);

  const [activeTab, setActiveTab] = useState<"config" | "preview">("config");
  const [pyqPapers, setPyqPapers] = useState<PYQPaper[]>(INITIAL_PYQ_PAPERS);
  const [liveTests, setLiveTests] = useState<LiveTest[]>(INITIAL_LIVE_TESTS);

  useEffect(() => {
    async function loadData() {
      try {
        const localPYQs = loadLocalPYQPapers();
        if (localPYQs?.length) setPyqPapers(localPYQs);
        const remotePYQs = await fetchPYQPapers();
        if (remotePYQs?.length) setPyqPapers(remotePYQs);

        const localLive = loadLocalLiveTests();
        if (localLive?.length) setLiveTests(localLive);
        const remoteLive = await fetchLiveTests();
        if (remoteLive?.length) setLiveTests(remoteLive);
      } catch {}
    }
    loadData();
  }, []);

  const initialSource: ContentSourceType =
    initialFilterType === "wrong"
      ? "wrong_review"
      : initialFilterType === "bookmarked"
      ? "bookmarked"
      : initialTopicId
      ? "topic"
      : initialChapterId
      ? "chapter"
      : "subject";

  const [contentType, setContentType] = useState<ContentSourceType>(initialSource);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | "all">(initialSubjectId || "all");
  const [selectedChapterId, setSelectedChapterId] = useState<string | "all">(initialChapterId || "all");
  const [selectedTopicId, setSelectedTopicId] = useState<string | "all">(initialTopicId || "all");
  const [selectedPYQId, setSelectedPYQId] = useState<string>(pyqPapers[0]?.id || "");
  const [selectedTestId, setSelectedTestId] = useState<string>(liveTests[0]?.id || "");

  useEffect(() => {
    setContentType(initialSource);
    setSelectedSubjectId(initialSubjectId || "all");
    setSelectedChapterId(initialChapterId || "all");
    setSelectedTopicId(initialTopicId || "all");
  }, [initialSource, initialSubjectId, initialChapterId, initialTopicId]);

  // Audit P1-14: papers/tests load asynchronously, but the selections above
  // initialise from the (empty) initial arrays — so PYQ/mock exports started
  // with an empty selection until the user manually re-picked. Keep the
  // selection synced: auto-select the first item when data arrives, and
  // fall back to the first item if the current selection no longer exists.
  useEffect(() => {
    if (pyqPapers.length === 0) return;
    if (!selectedPYQId || !pyqPapers.some((p) => p.id === selectedPYQId)) {
      setSelectedPYQId(pyqPapers[0].id);
    }
  }, [pyqPapers, selectedPYQId]);

  useEffect(() => {
    if (liveTests.length === 0) return;
    if (!selectedTestId || !liveTests.some((t) => t.id === selectedTestId)) {
      setSelectedTestId(liveTests[0].id);
    }
  }, [liveTests, selectedTestId]);

  useEffect(() => {
    if (contentType !== "mock_test" || !selectedTestId) return;
    const target = liveTests.find((t) => t.id === selectedTestId);
    if (!target || (Array.isArray(target.questions) && target.questions.length > 0)) return;
    let cancelled = false;
    import("../utils/liveTestStorage")
      .then(({ fetchMCQsByLiveTest }) => fetchMCQsByLiveTest(selectedTestId))
      .then((qs) => {
        if (cancelled || !Array.isArray(qs) || qs.length === 0) return;
        setLiveTests((prev) =>
          prev.map((t) => (t.id === selectedTestId ? { ...t, questions: qs, questionCount: qs.length } : t))
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [contentType, selectedTestId, liveTests]);

  const filterType: "all" | "wrong" | "bookmarked" =
    contentType === "wrong_practice" || contentType === "wrong_review"
      ? "wrong"
      : contentType === "bookmarked"
      ? "bookmarked"
      : "all";

  const [questionLimit, setQuestionLimit] = useState<number | "all">("all");
  const effectiveMaxQuestions =
    !isVipOrAdmin && pdfConfig.maxQuestionsFree > 0 ? pdfConfig.maxQuestionsFree : 0;

  const enabledFormats = useMemo(() => {
    const list: PDFFormatCard[] = [];
    if (pdfConfig.allowedFormats.question_paper) list.push("question_paper");
    if (pdfConfig.allowedFormats.question_paper_omr) list.push("question_paper_omr");
    if (pdfConfig.allowedFormats.answer_key) list.push("answer_key");
    if (pdfConfig.allowedFormats.detailed_solutions) list.push("detailed_solutions");
    return list.length > 0 ? list : (["question_paper"] as PDFFormatCard[]);
  }, [pdfConfig]);

  const [formatCard, setFormatCard] = useState<PDFFormatCard>(enabledFormats[0]);
  useEffect(() => {
    if (!enabledFormats.includes(formatCard)) setFormatCard(enabledFormats[0]);
  }, [enabledFormats, formatCard]);

  const [layout, setLayout] = useState<"single" | "compact">("compact");
  const [colorMode, setColorMode] = useState<"color" | "bw">(() => pdfConfig.defaultColorMode || "color");

  // Fit-to-screen preview scaling
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const [previewContainerWidth, setPreviewContainerWidth] = useState<number>(
    typeof window !== "undefined" ? Math.min(window.innerWidth, 768) : 360
  );
  const [previewDocHeight, setPreviewDocHeight] = useState<number>(1050);

  useEffect(() => {
    if (activeTab !== "preview") return;
    const el = previewContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setPreviewContainerWidth(el.clientWidth);
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [activeTab]);

  const fitScale = useMemo(() => {
    return Math.min(1, Math.max(0.32, (previewContainerWidth - 16) / 794));
  }, [previewContainerWidth]);

  const measureIframeHeight = () => {
    try {
      const doc = previewIframeRef.current?.contentDocument;
      if (doc?.documentElement) {
        const h = Math.max(
          doc.documentElement.scrollHeight,
          doc.body?.scrollHeight || 0,
          1000
        );
        setPreviewDocHeight(h + 24);
      }
    } catch {}
  };

  const handleIframeLoad = () => {
    measureIframeHeight();
    setTimeout(measureIframeHeight, 150);
  };

  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [isPreparingAd, setIsPreparingAd] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<PDFGenerationProgress | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [dailyDownloadsUsed, setDailyDownloadsUsed] = useState<number>(() => getTodayPDFDownloadCount());

  const availableChapters = useMemo(() => {
    if (selectedSubjectId === "all") return chapters;
    return chapters.filter((c) => c.subjectId === selectedSubjectId);
  }, [chapters, selectedSubjectId]);

  const availableTopics = useMemo(() => {
    if (selectedChapterId === "all") return [];
    const ch = chapters.find((c) => c.id === selectedChapterId);
    return ch ? ch.topics : [];
  }, [chapters, selectedChapterId]);

  const resolvedLimit = useMemo(() => {
    if (effectiveMaxQuestions <= 0) return questionLimit;
    if (questionLimit === "all") return effectiveMaxQuestions;
    return Math.min(questionLimit, effectiveMaxQuestions);
  }, [questionLimit, effectiveMaxQuestions]);

  const exportOptions: PDFExportOptions = useMemo(
    () => ({
      contentType,
      subjectId: selectedSubjectId,
      chapterId: selectedChapterId,
      topicId: selectedTopicId,
      pyqId: selectedPYQId,
      testId: selectedTestId,
      filterType,
      format: formatCard,
      layout,
      fontSize: "normal",
      colorMode,
      questionLimit: resolvedLimit,
      shuffle: false,
      includeCoverPage: false,
      showPageNumbers: true,
      showHeaderFooter: true,
      includeTestInstructions: true,
      includeSubjectTopicNames: true,
      includeBlankAnswerSheet: formatCard === "question_paper_omr",
      customTitle: pdfConfig.forceBranding && pdfConfig.brandTitle ? pdfConfig.brandTitle : undefined,
      instructionsText:
        pdfConfig.forceBranding && pdfConfig.watermarkText ? pdfConfig.watermarkText : undefined,
    }),
    [
      contentType,
      selectedSubjectId,
      selectedChapterId,
      selectedTopicId,
      selectedPYQId,
      selectedTestId,
      filterType,
      formatCard,
      layout,
      colorMode,
      resolvedLimit,
      pdfConfig,
    ]
  );

  const filteredResult = useMemo(() => {
    return filterQuestionsForExport(subjects, chapters, progressStore, exportOptions, pyqPapers, liveTests);
  }, [subjects, chapters, progressStore, exportOptions, pyqPapers, liveTests]);

  const generatedHTML = useMemo(() => {
    if (filteredResult.count === 0) return "";
    return generateDisha2020PDFHTML(filteredResult.questions, {
      subjectTitle: filteredResult.subjectTitle,
      chapterTitle: filteredResult.chapterTitle,
      topicTitle: filteredResult.topicTitle,
      testTitle: filteredResult.testTitle,
      examName: filteredResult.examName,
      examYear: filteredResult.examYear,
      filterType,
      format: formatCard,
      layout,
      fontSize: "normal",
      colorMode,
      includeCoverPage: false,
      showPageNumbers: true,
      showHeaderFooter: true,
      includeTestInstructions: true,
      includeSubjectTopicNames: true,
      includeBlankAnswerSheet: formatCard === "question_paper_omr",
      customTitle: pdfConfig.forceBranding && pdfConfig.brandTitle ? pdfConfig.brandTitle : undefined,
      maxMarks: filteredResult.maxMarks,
      durationMinutes: filteredResult.durationMinutes,
      instructionsText: filteredResult.instructionsText,
      progressStore,
    });
  }, [filteredResult, filterType, formatCard, layout, colorMode, progressStore, pdfConfig]);

  const estimatedPages = useMemo(() => {
    if (filteredResult.count === 0) return 0;
    if (formatCard === "answer_key") return Math.ceil(filteredResult.count / 100);
    const qBuckets = chunkQuestionsIntoPages(
      filteredResult.questions,
      formatCard === "detailed_solutions",
      layout === "compact",
      "normal"
    );
    return qBuckets.length + (formatCard === "question_paper_omr" ? 1 : 0);
  }, [filteredResult, formatCard, layout]);

  const accessBlockReason = useMemo(() => {
    const access = canAccess("pdf_export", userProfile);
    if (!access.allowed && !isUserAdmin(userProfile)) {
      return access.message || "PDF export requires VIP Pass.";
    }
    if (!pdfConfig.enabled) {
      return pdfConfig.disabledMessage || "PDF downloads are currently paused by Admin.";
    }
    if (pdfConfig.accessTier === "vip_only" && !isVipOrAdmin) {
      return "PDF downloads are enabled for Disha VIP members only.";
    }
    if (pdfConfig.accessTier === "login_required" && !isLoggedIn && !isVipOrAdmin) {
      return "Please sign in to download PDFs.";
    }
    if (!isVipOrAdmin && pdfConfig.dailyQuotaFree > 0 && dailyDownloadsUsed >= pdfConfig.dailyQuotaFree) {
      return `Daily free limit reached (${dailyDownloadsUsed}/${pdfConfig.dailyQuotaFree}).`;
    }
    return null;
  }, [pdfConfig, userProfile, isVipOrAdmin, isLoggedIn, dailyDownloadsUsed]);

  const getExportFilename = () => {
    const cleanTitle = (filteredResult.testTitle || filteredResult.subjectTitle || "Disha_PYQ")
      .replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 80) || "Disha_PYQ";
    return `Disha_PYQ_${cleanTitle}_${formatCard}.pdf`;
  };

  const checkLiveExportAccess = (): { allowed: boolean; reason?: string; openPaywall: boolean } => {
    const latestProfile = loadUserProfile() || userProfile;
    const latestIsAdmin = isUserAdmin(latestProfile);
    const latestIsVipOrAdmin = Boolean(isUserActivePremium(latestProfile) || latestIsAdmin);
    const latestLoggedIn = Boolean(latestProfile?.email);

    const accessCheck = canAccess("pdf_export", latestProfile);
    if (!accessCheck.allowed && !latestIsAdmin) {
      return {
        allowed: false,
        reason: accessCheck.message || "PDF export requires VIP Pass.",
        openPaywall: accessCheck.reason !== "disabled",
      };
    }
    if (!pdfConfig.enabled && !latestIsAdmin) {
      return {
        allowed: false,
        reason: pdfConfig.disabledMessage || "PDF downloads are currently paused by Admin.",
        openPaywall: false,
      };
    }
    if (pdfConfig.accessTier === "vip_only" && !latestIsVipOrAdmin) {
      return {
        allowed: false,
        reason: "PDF downloads are enabled for Disha VIP members only.",
        openPaywall: true,
      };
    }
    if (pdfConfig.accessTier === "login_required" && !latestLoggedIn && !latestIsVipOrAdmin) {
      return {
        allowed: false,
        reason: "Please sign in to download PDFs.",
        openPaywall: false,
      };
    }
    if (!latestIsVipOrAdmin && pdfConfig.dailyQuotaFree > 0 && dailyDownloadsUsed >= pdfConfig.dailyQuotaFree) {
      return {
        allowed: false,
        reason: `Daily free limit reached (${dailyDownloadsUsed}/${pdfConfig.dailyQuotaFree}).`,
        openPaywall: true,
      };
    }
    return { allowed: true, openPaywall: false };
  };

  const handlePrintFallback = async () => {
    const gate = checkLiveExportAccess();
    if (!gate.allowed) {
      setToastMessage({ text: gate.reason || "PDF print is unavailable.", type: "error" });
      if (gate.openPaywall) {
        window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "pdf_export", message: gate.reason } }));
      }
      return;
    }
    if (!generatedHTML || isGeneratingPDF || isPreparingAd) return;
    try {
      const jobName = getExportFilename().replace(/\.pdf$/i, "");
      await printHTMLViaNativeOrBrowser(generatedHTML, jobName);
      setToastMessage({ text: "Print dialog opened — choose 'Save as PDF'.", type: "success" });
      setTimeout(() => setToastMessage(null), 5000);
    } catch {
      setToastMessage({ text: "Could not open print dialog. Please try Download PDF.", type: "error" });
    }
  };

  const handleExport = async () => {
    const gate = checkLiveExportAccess();
    if (!gate.allowed) {
      setToastMessage({ text: gate.reason || "PDF export is unavailable.", type: "error" });
      if (gate.openPaywall) {
        window.dispatchEvent(new CustomEvent("disha_open_premium_modal", { detail: { trigger: "pdf_export", message: gate.reason } }));
      }
      return;
    }

    if (!generatedHTML || isGeneratingPDF || isPreparingAd) return;
    const latestProfile = loadUserProfile() || userProfile;
    const latestIsVipOrAdmin = Boolean(isUserActivePremium(latestProfile) || isUserAdmin(latestProfile));
    if (!latestIsVipOrAdmin) {
      trackFeatureUsage("pdf_export", latestProfile?.id || (latestProfile as any)?.uid);
    }

    const startGeneration = async () => {
      setIsPreparingAd(false);
      setIsGeneratingPDF(true);
      setToastMessage(null);
      const filename = getExportFilename();
      let finalProgressMessage = "";

      try {
        const success = await generateAndDownloadPDF(generatedHTML, filename, (p) => {
          finalProgressMessage = p.message;
          setPdfProgress(p);
        });
        if (success) {
          setDailyDownloadsUsed(incrementTodayPDFDownloadCount());
          setToastMessage({
            text: finalProgressMessage || `${filename} downloaded!`,
            type: "success",
          });
          setTimeout(() => setToastMessage(null), 5000);
        } else {
          setToastMessage({
            text: finalProgressMessage || "Could not save PDF. Try 'Print / Save PDF'.",
            type: "error",
          });
        }
      } catch {
        setToastMessage({ text: "PDF export failed. Try 'Print / Save PDF'.", type: "error" });
      } finally {
        setIsGeneratingPDF(false);
        setPdfProgress(null);
      }
    };

    if (latestIsVipOrAdmin) {
      await startGeneration();
      return;
    }

    setIsPreparingAd(true);
    try {
      const { triggerPdfDownloadRewardedAd } = await import("../utils/admobService");
      let triggered = false;
      const adStarted = await triggerPdfDownloadRewardedAd(() => {
        if (triggered) return;
        triggered = true;
        startGeneration();
      }, latestIsVipOrAdmin);
      if (!adStarted) {
        console.warn("[PDFExport] Rewarded ad unavailable; proceeding with PDF download fallback.");
        await startGeneration();
      } else {
        // Release the button guard after a short delay if the user closes the ad without earning reward.
        setTimeout(() => setIsPreparingAd(false), 1500);
      }
    } catch (err) {
      console.warn("[PDFExport] Rewarded ad error; proceeding with PDF download fallback:", err);
      await startGeneration();
    }
  };

  const sourceCards = [
    { id: "subject", label: "Syllabus", icon: BookOpen },
    { id: "pyq", label: "PYQ", icon: FileText },
    { id: "mock_test", label: "Mock Test", icon: Layers },
    { id: "wrong_review", label: "Mistakes", icon: XCircle },
    { id: "bookmarked", label: "Saved", icon: Bookmark },
  ];

  const formatCards = [
    { id: "question_paper" as PDFFormatCard, title: "Question Paper", desc: "Clean practice sheet", icon: FileQuestion },
    { id: "question_paper_omr" as PDFFormatCard, title: "Paper + OMR", desc: "With 5-option OMR", icon: FileCode },
    { id: "answer_key" as PDFFormatCard, title: "Answer Key", desc: "Compact answer grid", icon: FileCheck },
    { id: "detailed_solutions" as PDFFormatCard, title: "With Solutions", desc: "Answers & explanations", icon: FileText },
  ].filter((f) => enabledFormats.includes(f.id));

  return (
    <div className="fixed inset-0 z-[100] w-full h-full bg-disha-bg-light dark:bg-ink-900 flex flex-col overflow-hidden">
      {/* Full-Width Sticky Header (Mobile-First Clean Arrangement) */}
      <header className="bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 px-4 pt-[calc(12px+env(safe-area-inset-top,0px))] pb-3 shrink-0">
        <div className="max-w-3xl mx-auto w-full space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight whitespace-nowrap truncate">
                Download PDF
              </h2>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                {filteredResult.count} Questions • ~{estimatedPages} {estimatedPages === 1 ? "Page" : "Pages"}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:grid grid-cols-2 bg-slate-100 dark:bg-ink-900 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab("config")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === "config"
                      ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" /> Setup
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("preview")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === "preview"
                      ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs"
                      : "text-slate-500"
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close PDF Export"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Segmented Switcher (Prevents Title Cramping) */}
          <div className="grid sm:hidden grid-cols-2 bg-slate-100 dark:bg-ink-900 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("config")}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === "config"
                  ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs"
                  : "text-slate-500"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" /> Setup
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === "preview"
                  ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs"
                  : "text-slate-500"
              }`}
            >
              <Eye className="w-3.5 h-3.5" /> Preview
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto w-full p-4 space-y-4">
          {activeTab === "config" ? (
            <>
              {/* 1. Source Picker */}
              <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--disha-text-muted)]">
                  1. Content Source
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {sourceCards.map((sc) => {
                    const Icon = sc.icon;
                    const active = contentType === sc.id;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setContentType(sc.id as ContentSourceType)}
                        className={`py-2 px-1 rounded-xl text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? "bg-disha-purple text-white"
                            : "bg-slate-50 dark:bg-ink-900 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="truncate w-full text-center">{sc.label}</span>
                      </button>
                    );
                  })}
                </div>

                {(contentType === "subject" || contentType === "chapter" || contentType === "topic") && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={selectedSubjectId}
                      onChange={(e) => {
                        setSelectedSubjectId(e.target.value);
                        setSelectedChapterId("all");
                        setSelectedTopicId("all");
                        setContentType(e.target.value === "all" ? "subject" : "subject");
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
                    >
                      <option value="all">All Subjects</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {getSubjectDisplayName(s)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedChapterId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedChapterId(val);
                        setSelectedTopicId("all");
                        setContentType(val === "all" ? "subject" : "chapter");
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
                    >
                      <option value="all">All Chapters</option>
                      {availableChapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {getChapterDisplayName(c)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={selectedTopicId}
                      disabled={selectedChapterId === "all"}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedTopicId(val);
                        setContentType(val === "all" ? "chapter" : "topic");
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold disabled:opacity-40"
                    >
                      <option value="all">All Topics</option>
                      {availableTopics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {getTopicDisplayName(t)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {contentType === "pyq" && (
                  <select
                    value={selectedPYQId}
                    onChange={(e) => setSelectedPYQId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
                  >
                    {pyqPapers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.paperYear})
                      </option>
                    ))}
                  </select>
                )}

                {contentType === "mock_test" && (
                  <select
                    value={selectedTestId}
                    onChange={(e) => setSelectedTestId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold"
                  >
                    {liveTests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                )}
              </section>

              {/* 2. Format */}
              <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--disha-text-muted)]">
                  2. PDF Format
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {formatCards.map((fc) => {
                    const Icon = fc.icon;
                    const active = formatCard === fc.id;
                    return (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => setFormatCard(fc.id)}
                        className={`p-3 rounded-xl border text-left transition-ui cursor-pointer ${
                          active
                            ? "bg-disha-purple/10 border-disha-purple text-disha-purple dark:text-white"
                            : "bg-slate-50 dark:bg-ink-900 border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-xs">
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                          <span>{fc.title}</span>
                        </div>
                        <p className="text-xs opacity-75 mt-0.5">{fc.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. Simple Layout & Limit */}
              <section className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[var(--disha-text-muted)]">
                  3. Layout &amp; Limit
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-ink-900">
                    <span className="font-bold text-slate-500">Limit</span>
                    <select
                      value={String(questionLimit)}
                      onChange={(e) =>
                        setQuestionLimit(e.target.value === "all" ? "all" : Number(e.target.value))
                      }
                      className="bg-transparent font-semibold text-right focus:outline-none"
                    >
                      <option value="all">All</option>
                      <option value="25">25 Qs</option>
                      <option value="50">50 Qs</option>
                      <option value="100">100 Qs</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-50 dark:bg-ink-900">
                    {(["compact", "single"] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLayout(l)}
                        className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          layout === l ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs" : "text-slate-500"
                        }`}
                      >
                        {l === "compact" ? "2-Col Book" : "1-Col"}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-50 dark:bg-ink-900">
                    {(["color", "bw"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColorMode(c)}
                        className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          colorMode === c ? "bg-white dark:bg-ink-700 text-disha-purple dark:text-white shadow-xs" : "text-slate-500"
                        }`}
                      >
                        {c === "color" ? "Color" : "B&W Print"}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </>
          ) : (
            <div
              ref={previewContainerRef}
              className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-[20px] p-2 overflow-hidden min-h-[360px]"
            >
              {!generatedHTML ? (
                <div className="py-16 text-center text-xs text-[var(--disha-text-muted)]">
                  No questions match the selected filter.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>A4 Print Preview ({Math.round(fitScale * 100)}% fit)</span>
                    <span>~{estimatedPages} {estimatedPages === 1 ? "Page" : "Pages"}</span>
                  </div>
                  <div
                    className="rounded-xl border border-slate-200 dark:border-ink-600 bg-white shadow-xs"
                    style={{
                      width: `${Math.round(794 * fitScale)}px`,
                      height: `${Math.round(previewDocHeight * fitScale)}px`,
                      margin: "0 auto",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: "794px",
                        minWidth: "794px",
                        maxWidth: "none",
                        height: `${previewDocHeight}px`,
                        transform: `scale(${fitScale})`,
                        transformOrigin: "top left",
                      }}
                    >
                      <iframe
                        ref={previewIframeRef}
                        title="PDF Preview"
                        srcDoc={generatedHTML}
                        onLoad={handleIframeLoad}
                        scrolling="no"
                        style={{
                          width: "794px",
                          minWidth: "794px",
                          maxWidth: "none",
                          height: `${previewDocHeight}px`,
                          border: "none",
                          background: "#fff",
                          display: "block",
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Sticky Footer */}
      <footer className="bg-white dark:bg-ink-800 border-t border-slate-200 dark:border-ink-600 px-3.5 pt-3.5 pb-[calc(14px+env(safe-area-inset-bottom,0px))] shrink-0">
        <div className="max-w-3xl mx-auto w-full space-y-2">
          {toastMessage && (
            <div
              role="status"
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 ${
                toastMessage.type === "success"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
              }`}
            >
              {toastMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{toastMessage.text}</span>
            </div>
          )}

          {accessBlockReason && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{accessBlockReason}</span>
            </div>
          )}

          {filteredResult.count === 0 && !accessBlockReason && (
            <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-300 text-xs font-semibold">
              {chapters.length === 0
                ? "Questions are still loading. Please wait a moment and try again."
                : "No questions match this filter yet. Try another Subject/Chapter or Source."}
            </div>
          )}

          {estimatedPages > 50 && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Large PDF (~{estimatedPages} pages). Pick a Subject/Limit or use &ldquo;Print / Save PDF&rdquo; for faster vector export.
              </span>
            </div>
          )}

          {(isGeneratingPDF || isPreparingAd) && (
            <div className="space-y-1">
              <div className="flex justify-between gap-2 text-xs font-bold text-slate-500">
                <span className="truncate">
                  {pdfProgress?.message || (isPreparingAd ? "Preparing download..." : "Generating PDF...")}
                </span>
                {pdfProgress && <span className="shrink-0">{pdfProgress.percent}%</span>}
              </div>
              {pdfProgress && (
                <div className="w-full h-1.5 bg-slate-100 dark:bg-ink-900 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${pdfProgress.percent}%` }}
                    className="h-full bg-disha-purple transition-ui"
                  />
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            {pdfConfig.allowPrint !== false && (
              <button
                type="button"
                disabled={isGeneratingPDF || isPreparingAd || filteredResult.count === 0}
                onClick={handlePrintFallback}
                className="shrink-0 px-3.5 py-3 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 hover:bg-slate-100 dark:hover:bg-ink-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                title="Print or Save as Vector PDF"
              >
                <Printer className="w-4 h-4" />
                <span className="hidden xs:inline sm:inline">Print / Save PDF</span>
              </button>
            )}

            <button
              type="button"
              disabled={isGeneratingPDF || isPreparingAd || filteredResult.count === 0}
              onClick={handleExport}
              className="flex-1 py-3 rounded-xl bg-disha-purple hover:bg-[#5E35C5] disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {isGeneratingPDF || isPreparingAd ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isPreparingAd ? "Preparing..." : "Generating PDF..."}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download PDF ({filteredResult.count} Qs)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
