import React, { useEffect, useRef, useState } from "react";
import { AppIcon } from "../ui/AppIcon";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  FileText,
  FolderOpen,
  Newspaper,
  Play,
  ShieldCheck,
} from "lucide-react";
import { ActiveTab, MCQSession } from "../../types";
import {
  CAChapter,
  CAMcq,
  CASubTopic,
  CATopic,
  fetchCAChapters,
  fetchCAMcqs,
  fetchCASubTopics,
  fetchCATopics,
  mapCAMcqsToSessionQuestions,
  toGoogleDrivePreviewUrl,
} from "../../services/currentAffairsService";
import { DrivePdfViewerModal } from "./DrivePdfViewerModal";
import { useBackHandler } from "../../hooks/useBackHandler";
import { showAppToast } from "../../utils/adminToast";
import { triggerHaptic } from "../../utils/audioFeedback";

interface CurrentAffairsTabProps {
  onStartSession: (session: MCQSession) => void;
  onNavigateTab?: (tab: ActiveTab) => void;
  onBack?: () => void;
  isAdmin?: boolean;
  onOpenAdminManage?: () => void;
}

export const CurrentAffairsTab: React.FC<CurrentAffairsTabProps> = ({
  onStartSession,
  onNavigateTab,
  onBack,
  isAdmin = false,
  onOpenAdminManage,
}) => {
  const [chapters, setChapters] = useState<CAChapter[]>([]);
  const [topics, setTopics] = useState<CATopic[]>([]);
  const [subTopics, setSubTopics] = useState<CASubTopic[]>([]);
  const [mcqCounts, setMcqCounts] = useState<Record<string, number>>({});
  // Audit P2: per-subtopic count-fetch failures are tracked separately from
  // a genuine zero count, so a network error no longer disables Practice
  // with a misleading "No MCQs Yet".
  const [countErrors, setCountErrors] = useState<Record<string, boolean>>({});
  // Monotonic navigation sequence: rapid chapter/topic clicks must not let
  // a slower earlier fetch overwrite the newer selection (race guard).
  const navSeqRef = useRef(0);

  const [selectedChapter, setSelectedChapter] = useState<CAChapter | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<CATopic | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [startingSubId, setStartingSubId] = useState<string | null>(null);

  const [pdfModal, setPdfModal] = useState<{ open: boolean; url: string; title: string }>({
    open: false,
    url: "",
    title: "",
  });

  useEffect(() => {
    setIsLoading(true);
    fetchCAChapters(false)
      .then(setChapters)
      .catch(() => showAppToast("Could not load Current Affairs chapters.", "error"))
      .finally(() => setIsLoading(false));
  }, []);

  const handleSelectChapter = async (chapter: CAChapter) => {
    triggerHaptic("light");
    const seq = ++navSeqRef.current;
    setSelectedChapter(chapter);
    setSelectedTopic(null);
    setSubTopics([]);
    setCountErrors({});
    setIsLoading(true);
    try {
      const list = await fetchCATopics(chapter.id, false);
      if (navSeqRef.current !== seq) return; // superseded by a newer tap
      setTopics(list);
    } catch {
      if (navSeqRef.current === seq) showAppToast("Could not load topics.", "error");
    } finally {
      if (navSeqRef.current === seq) setIsLoading(false);
    }
  };

  const handleSelectTopic = async (topic: CATopic) => {
    triggerHaptic("light");
    const seq = ++navSeqRef.current;
    setSelectedTopic(topic);
    setCountErrors({});
    setIsLoading(true);
    try {
      const subs = await fetchCASubTopics(topic.id, false);
      if (navSeqRef.current !== seq) return;
      setSubTopics(subs);
      const counts: Record<string, number> = {};
      const errors: Record<string, boolean> = {};
      await Promise.all(
        subs.map(async (s) => {
          try {
            const m = await fetchCAMcqs(s.id);
            counts[s.id] = m.length;
          } catch {
            errors[s.id] = true; // unknown count — NOT a genuine zero
          }
        })
      );
      if (navSeqRef.current !== seq) return;
      setMcqCounts(counts);
      setCountErrors(errors);
    } catch {
      if (navSeqRef.current === seq) showAppToast("Could not load sub-topics.", "error");
    } finally {
      if (navSeqRef.current === seq) setIsLoading(false);
    }
  };

  const handleBack = () => {
    triggerHaptic("light");
    if (selectedTopic) {
      setSelectedTopic(null);
      setSubTopics([]);
    } else if (selectedChapter) {
      setSelectedChapter(null);
      setTopics([]);
    } else if (onBack) {
      onBack();
    } else {
      onNavigateTab?.("home");
    }
  };

  useBackHandler(Boolean(selectedChapter || selectedTopic), handleBack);
  useBackHandler(pdfModal.open, () => setPdfModal({ open: false, url: "", title: "" }));

  const handleStartSubTopicMCQs = async (sub: CASubTopic) => {
    triggerHaptic("medium");
    setStartingSubId(sub.id);
    try {
      const mcqs: CAMcq[] = await fetchCAMcqs(sub.id);
      if (mcqs.length === 0) {
        showAppToast("No MCQs added to this sub-topic yet.", "info");
        return;
      }
      const mapped = mapCAMcqsToSessionQuestions(mcqs, sub.title);
      onStartSession({
        title: sub.title,
        subtitle: selectedTopic?.title || selectedChapter?.title || "Current Affairs",
        questionIds: mapped.map((q) => q.id),
        extraQuestions: mapped,
        source: "topic",
        isExamSimulation: false,
      });
    } catch {
      showAppToast("Failed to load MCQs.", "error");
    } finally {
      setStartingSubId(null);
    }
  };

  const headerTitle = selectedTopic
    ? selectedTopic.title
    : selectedChapter
      ? selectedChapter.title
      : "Current Affairs";

  return (
    <div className="min-h-full bg-disha-bg-light dark:bg-ink-900 text-slate-900 dark:text-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-ink-900 border-b border-slate-200 dark:border-ink-600 pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBack}
              aria-label="Back"
              className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 flex items-center justify-center text-slate-800 dark:text-slate-100 cursor-pointer shrink-0 transition-ui"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold truncate">{headerTitle}</h1>
              {(selectedChapter || selectedTopic) && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {selectedTopic ? `${selectedChapter?.title} • Sub-Topics` : "Select Topic"}
                </p>
              )}
            </div>
          </div>

          {isAdmin && onOpenAdminManage && (
            <button
              type="button"
              onClick={onOpenAdminManage}
              className="min-h-[44px] px-3.5 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light text-xs font-bold hover:bg-disha-purple/20 cursor-pointer shrink-0 transition-ui"
            >
              Manage
            </button>
          )}
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 space-y-3">
        {isLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 animate-pulse"
              />
            ))}
          </div>
        ) : !selectedChapter ? (
          chapters.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2">
              <Newspaper className="w-10 h-10 text-disha-purple dark:text-disha-purple-light mx-auto opacity-80" />
              <h2 className="text-sm font-semibold">No Current Affairs Chapters Yet</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chapters, topics, MCQs and study PDFs added from Admin Panel will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {chapters.map((chap) => (
                <button
                  key={chap.id}
                  type="button"
                  onClick={() => handleSelectChapter(chap)}
                  className="w-full text-left p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light shadow-xs flex items-center justify-between gap-3 active:scale-[0.99] transition-ui cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-disha-purple/10 dark:bg-disha-purple/25 text-disha-purple dark:text-disha-purple-light flex items-center justify-center shrink-0">
                      <Newspaper size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold truncate">{chap.title}</h2>
                        {chap.month_tag && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold shrink-0">
                            {chap.month_tag}
                          </span>
                        )}
                      </div>
                      {chap.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {chap.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple shrink-0" />
                </button>
              ))}
            </div>
          )
        ) : !selectedTopic ? (
          topics.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2">
              <FolderOpen className="w-9 h-9 text-[var(--disha-text-muted)] mx-auto" />
              <p className="text-sm font-bold">No topics in this chapter yet.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {topics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleSelectTopic(topic)}
                  className="w-full text-left p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 hover:border-disha-purple dark:hover:border-disha-purple-light shadow-xs flex items-center justify-between gap-3 active:scale-[0.99] transition-ui cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <BookOpen size={18} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold truncate">{topic.title}</h2>
                      {topic.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {topic.description}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--disha-text-muted)] group-hover:text-disha-purple shrink-0" />
                </button>
              ))}
            </div>
          )
        ) : subTopics.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 space-y-2">
            <AppIcon name="current-affairs" size={36} className="mx-auto" />
            <p className="text-sm font-bold">No sub-topics in this topic yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {subTopics.map((sub) => {
              const hasPdf = Boolean(toGoogleDrivePreviewUrl(sub.pdf_drive_url));
              const count = mcqCounts[sub.id] ?? 0;
              const countFailed = Boolean(countErrors[sub.id]);
              return (
                <div
                  key={sub.id}
                  className="p-4 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 shadow-xs space-y-3"
                >
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                      {sub.title}
                    </h2>
                    {sub.summary && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        {sub.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={startingSubId === sub.id || (count === 0 && !countFailed)}
                      onClick={() => handleStartSubTopicMCQs(sub)}
                      className="flex-1 min-w-[140px] min-h-[44px] px-4 py-2 rounded-xl bg-disha-purple hover:bg-disha-purple-deep disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-ui active:scale-95"
                    >
                      <Play size={16} className="fill-current" />
                      <span>
                        {startingSubId === sub.id
                          ? "Loading..."
                          : count > 0
                            ? `Practice MCQs (${count})`
                            : countFailed
                              ? "Practice MCQs"
                              : "No MCQs Yet"}
                      </span>
                    </button>

                    {hasPdf && (
                      <button
                        type="button"
                        onClick={() =>
                          setPdfModal({
                            open: true,
                            url: sub.pdf_drive_url,
                            title: sub.pdf_title || sub.title,
                          })
                        }
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-ink-700 hover:bg-slate-200 dark:hover:bg-ink-600 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-ink-600 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-ui active:scale-95"
                      >
                        <FileText size={16} className="text-disha-purple dark:text-disha-purple-light" />
                        <span>View PDF</span>
                        <ShieldCheck size={14} className="text-emerald-700" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <DrivePdfViewerModal
        isOpen={pdfModal.open}
        onClose={() => setPdfModal({ open: false, url: "", title: "" })}
        driveUrl={pdfModal.url}
        title={pdfModal.title}
      />
    </div>
  );
};
