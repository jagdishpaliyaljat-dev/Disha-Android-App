import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  X,
  Clock,
  Users,
  Swords,
  ShieldCheck,
  Coins,
  Pin,
  BookOpen,
  Calendar,
  Sparkles,
  Loader2,
  RefreshCw,
  Eye,
  AlertTriangle,
} from "lucide-react";
import {
  createScheduledBattle,
  updateScheduledBattle,
  REVEAL_WINDOW_SEC,
  type ScheduledBattle,
  type ScheduledBattleAccessMode,
} from "../../../utils/scheduledBattleService";
import {
  loadBattleCurriculumCatalog,
  countMatchingBattleQuestions,
  fetchBattleQuestionsAsync,
  type BattleCurriculumCatalog,
} from "../../../utils/battleQuestionLoader";
import { CustomQuestionPickerModal } from "../../battle/CustomQuestionPickerModal";
import type { BattleCategory, BattleQuestion, QuestionSourceType } from "../../battle/types";
import { triggerAdminToast } from "../../../utils/adminToast";

interface ScheduledBattleEditorModalProps {
  isOpen: boolean;
  initial?: ScheduledBattle | null;
  adminEmail?: string;
  onClose: () => void;
  onSaved: (battle?: ScheduledBattle) => void;
}

const CATEGORIES: { value: BattleCategory; label: string }[] = [
  { value: "all", label: "All Subjects (Mix)" },
  { value: "history", label: "History (इतिहास)" },
  { value: "geography", label: "Geography (भूगोल)" },
  { value: "culture", label: "Art & Culture (कला एवं संस्कृति)" },
  { value: "polity", label: "Polity (राजव्यवस्था)" },
  { value: "economy", label: "Economy (अर्थव्यवस्था)" },
];

const SOURCES: { value: QuestionSourceType; label: string }[] = [
  { value: "curated", label: "Curated GK Pool" },
  { value: "subject", label: "By Subject" },
  { value: "chapter", label: "By Chapter" },
  { value: "topic", label: "By Topic" },
  { value: "manual_pick", label: "Hand-Pick Questions" },
  { value: "custom_bank", label: "Custom Bank" },
];

const EXAM_TAGS = ["All Exams", "RAS", "CET", "REET", "Police", "Patwar", "LDC", "VDO", "BSTC"];

/**
 * Formats a Date into `YYYY-MM-DDTHH:mm` in Asia/Kolkata (IST, UTC+05:30)
 * so admins always schedule battles accurately in Indian Standard Time.
 */
function toIstInputValue(date: Date): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Converts an IST `YYYY-MM-DDTHH:mm` string to UTC ISO string. */
function istInputToIso(val: string): string | null {
  if (!val || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val)) return null;
  const isoWithOffset = `${val.slice(0, 16)}:00+05:30`;
  const ms = Date.parse(isoWithOffset);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

export const ScheduledBattleEditorModal: React.FC<ScheduledBattleEditorModalProps> = ({
  isOpen,
  initial = null,
  adminEmail,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(initial);
  const canEditQuestions = !isEdit || initial?.status === "scheduled";

  const [title, setTitle] = useState(initial?.title || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [examTag, setExamTag] = useState(initial?.examTag || "All Exams");
  const [category, setCategory] = useState<BattleCategory>(initial?.category || "all");
  const [questionSource, setQuestionSource] = useState<QuestionSourceType>(
    initial?.questionSource || "curated"
  );
  const [subjectId, setSubjectId] = useState(initial?.subjectId || "");
  const [chapterId, setChapterId] = useState(initial?.chapterId || "");
  const [topicId, setTopicId] = useState(initial?.topicId || "");
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>(() =>
    initial?.questionSource === "manual_pick" && Array.isArray(initial.questions)
      ? initial.questions.map((q) => q.id).filter(Boolean)
      : []
  );
  const [selectedQuestions, setSelectedQuestions] = useState<BattleQuestion[]>(() =>
    initial?.questionSource === "manual_pick" && Array.isArray(initial.questions)
      ? initial.questions
      : []
  );
  const [replaceQuestionsInEdit, setReplaceQuestionsInEdit] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const [catalog, setCatalog] = useState<BattleCurriculumCatalog | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [exactMatchCount, setExactMatchCount] = useState<number | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [countingMatch, setCountingMatch] = useState(false);
  const [previewQuestions, setPreviewQuestions] = useState<BattleQuestion[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const previewSeqRef = React.useRef(0);

  const [questionCount, setQuestionCount] = useState<number>(initial?.questionCount || 30);
  const [timePerQuestionSec, setTimePerQuestionSec] = useState<number>(
    initial?.timePerQuestionSec || 10
  );
  const [revealWindowSec, setRevealWindowSec] = useState<number>(
    initial?.revealWindowSec || REVEAL_WINDOW_SEC
  );
  const [scheduledIst, setScheduledIst] = useState<string>(() => {
    if (initial?.scheduledAt && !Number.isNaN(Date.parse(initial.scheduledAt))) {
      return toIstInputValue(new Date(initial.scheduledAt));
    }
    return toIstInputValue(new Date(Date.now() + 15 * 60 * 1000));
  });
  const [startImmediately, setStartImmediately] = useState(false);

  const [isUnlimited, setIsUnlimited] = useState(
    initial ? initial.maxParticipants === null || initial.maxParticipants === undefined : true
  );
  const [maxParticipantsInput, setMaxParticipantsInput] = useState(
    initial?.maxParticipants ? String(initial.maxParticipants) : "500"
  );

  const [allowLateJoin, setAllowLateJoin] = useState(initial ? initial.allowLateJoin : true);
  const [hasCutoff, setHasCutoff] = useState(Boolean(initial?.lateJoinCutoffSec));
  const [cutoffMinutes, setCutoffMinutes] = useState(
    initial?.lateJoinCutoffSec ? String(Math.max(1, Math.round(initial.lateJoinCutoffSec / 60))) : "5"
  );

  const [accessMode, setAccessMode] = useState<ScheduledBattleAccessMode>(
    initial?.accessMode || "all"
  );
  const [isPinned, setIsPinned] = useState(initial ? initial.isPinned !== false : true);

  const [rewardTop1, setRewardTop1] = useState(String(initial?.rewardCoinsTop1 ?? 0));
  const [rewardTop3, setRewardTop3] = useState(String(initial?.rewardCoinsTop3 ?? 0));
  const [rewardPart, setRewardPart] = useState(String(initial?.rewardCoinsParticipation ?? 0));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showQuestionControls = !isEdit || (canEditQuestions && replaceQuestionsInEdit);

  const loadCatalog = useCallback(async (forceRefresh = false) => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await loadBattleCurriculumCatalog({ preferDirectCloud: true, forceRefresh });
      setCatalog(data);
      if (data.subjects.length === 0) {
        setCatalogError("No subjects found in database.");
      }
    } catch (err: any) {
      setCatalogError(err?.message || "Failed to load subjects/chapters/topics.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadCatalog(false);
  }, [isOpen, loadCatalog]);

  const subjects = useMemo(() => catalog?.subjects || [], [catalog]);
  const chapters = useMemo(() => {
    const list = catalog?.chapters || [];
    return subjectId ? list.filter((c) => !c.subjectId || c.subjectId === subjectId) : list;
  }, [catalog, subjectId]);
  const topics = useMemo(() => {
    const list = catalog?.topics || [];
    if (chapterId) return list.filter((t) => t.chapterId === chapterId);
    if (subjectId) return list.filter((t) => t.subjectId === subjectId);
    return list;
  }, [catalog, subjectId, chapterId]);

  // Exact live Supabase count for selected Subject / Chapter / Topic
  useEffect(() => {
    if (!isOpen || !showQuestionControls) {
      setExactMatchCount(null);
      setCountError(null);
      return;
    }
    const targetFilter =
      questionSource === "topic" && topicId
        ? { topicId }
        : questionSource === "chapter" && chapterId
        ? { chapterId }
        : questionSource === "subject" && subjectId
        ? { subjectId }
        : null;

    if (!targetFilter) {
      setExactMatchCount(null);
      setCountError(null);
      return;
    }

    let active = true;
    setExactMatchCount(null);
    setCountError(null);
    setCountingMatch(true);
    countMatchingBattleQuestions(targetFilter)
      .then((res) => {
        if (!active) return;
        if (res.error) {
          setExactMatchCount(null);
          setCountError(res.error);
        } else {
          setExactMatchCount(res.count);
        }
      })
      .finally(() => {
        if (active) setCountingMatch(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, showQuestionControls, questionSource, subjectId, chapterId, topicId]);

  const handleLoadPreview = async () => {
    const seq = ++previewSeqRef.current;
    setError(null);
    setLoadingPreview(true);
    setShowPreview(true);
    try {
      const res = await fetchBattleQuestionsAsync({
        category,
        count: 5,
        questionSource,
        selectedSubjectId: subjectId || undefined,
        selectedChapterId: chapterId || undefined,
        selectedTopicId: topicId || undefined,
        selectedQuestionIds: questionSource === "manual_pick" ? selectedQuestionIds : undefined,
        preferDirectCloud: true,
        allowFallback: false,
      });
      if (seq !== previewSeqRef.current) return;
      if (res.error || res.questions.length === 0) {
        setPreviewQuestions([]);
        setError(res.error || "कोई matching published question नहीं मिला।");
        return;
      }
      setPreviewQuestions(res.questions);
    } finally {
      if (seq === previewSeqRef.current) {
        setLoadingPreview(false);
      }
    }
  };

  if (!isOpen) return null;

  const totalSec = Math.max(1, questionCount) * (Math.max(5, timePerQuestionSec) + Math.max(2, revealWindowSec));
  const durMins = Math.floor(totalSec / 60);
  const durRemSec = totalSec % 60;

  const applyPreset = (type: "5m" | "30m" | "today8pm" | "tomorrow9am") => {
    setStartImmediately(false);
    const now = new Date();
    if (type === "5m") {
      setScheduledIst(toIstInputValue(new Date(now.getTime() + 5 * 60 * 1000)));
    } else if (type === "30m") {
      setScheduledIst(toIstInputValue(new Date(now.getTime() + 30 * 60 * 1000)));
    } else if (type === "today8pm") {
      const istNow = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
      const y = istNow.getUTCFullYear();
      const m = String(istNow.getUTCMonth() + 1).padStart(2, "0");
      const d = String(istNow.getUTCDate()).padStart(2, "0");
      setScheduledIst(`${y}-${m}-${d}T20:00`);
    } else if (type === "tomorrow9am") {
      const istTmr = new Date(now.getTime() + (24 + 5.5) * 60 * 60 * 1000);
      const y = istTmr.getUTCFullYear();
      const m = String(istTmr.getUTCMonth() + 1).padStart(2, "0");
      const d = String(istTmr.getUTCDate()).padStart(2, "0");
      setScheduledIst(`${y}-${m}-${d}T09:00`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("कृपया battle का title लिखें।");
      return;
    }

    const scheduledIso = startImmediately ? new Date().toISOString() : istInputToIso(scheduledIst);
    if (!scheduledIso) {
      setError("कृपया सही तारीख़ और समय (IST) चुनें।");
      return;
    }

    if (!isEdit && !startImmediately && Date.parse(scheduledIso) < Date.now() - 60_000) {
      setError("Past समय पर schedule नहीं हो सकता। भविष्य का समय चुनें या 'Start Immediately' ON करें।");
      return;
    }

    if (showQuestionControls) {
      if (questionSource === "subject" && !subjectId) {
        setError("कृपया पहले एक Subject select करें।");
        return;
      }
      if (questionSource === "chapter" && !chapterId) {
        setError("कृपया पहले एक Chapter select करें।");
        return;
      }
      if (questionSource === "topic" && !topicId) {
        setError("कृपया पहले एक Topic select करें।");
        return;
      }
      if (questionSource === "manual_pick" && selectedQuestionIds.length === 0) {
        setError("कृपया कम से कम 1 question select करें।");
        return;
      }
      if (
        (questionSource === "subject" || questionSource === "chapter" || questionSource === "topic") &&
        exactMatchCount === 0
      ) {
        setError("चुने हुए Subject/Chapter/Topic में 0 published questions हैं। कृपया दूसरा option चुनें।");
        return;
      }
    }

    const maxCap = isUnlimited ? null : Math.max(2, Number(maxParticipantsInput) || 500);
    const cutoffSec = allowLateJoin && hasCutoff ? Math.max(1, Number(cutoffMinutes) || 5) * 60 : null;

    setSaving(true);
    try {
      if (isEdit && initial) {
        let replacementPatch: Partial<{
          category: BattleCategory;
          questionSource: QuestionSourceType;
          subjectId: string | null;
          chapterId: string | null;
          topicId: string | null;
          questions: BattleQuestion[];
        }> = {};

        if (canEditQuestions && replaceQuestionsInEdit) {
          let nextQuestions: BattleQuestion[] = [];
          const hasCompleteLocalSelection =
            questionSource === "manual_pick" &&
            selectedQuestionIds.length > 0 &&
            selectedQuestions.length === selectedQuestionIds.length;
          if (hasCompleteLocalSelection) {
            nextQuestions = selectedQuestions.slice(0, 200);
          } else {
            const fetchRes = await fetchBattleQuestionsAsync({
              category,
              count: Math.min(200, Math.max(1, questionCount)),
              questionSource,
              selectedSubjectId: subjectId || undefined,
              selectedChapterId: chapterId || undefined,
              selectedTopicId: topicId || undefined,
              selectedQuestionIds: questionSource === "manual_pick" ? selectedQuestionIds : undefined,
              preferDirectCloud: true,
              allowFallback: false,
            });
            if (fetchRes.error || fetchRes.questions.length === 0) {
              setError(fetchRes.error || "कोई valid question नहीं मिला।");
              return;
            }
            nextQuestions = fetchRes.questions;
            if (fetchRes.warning) {
              triggerAdminToast("warning", "Fewer questions available", fetchRes.warning);
            }
          }
          replacementPatch = {
            category,
            questionSource,
            subjectId: subjectId || null,
            chapterId: chapterId || null,
            topicId: topicId || null,
            questions: nextQuestions,
          };
        }

        const res = await updateScheduledBattle(initial.id, {
          title: title.trim(),
          description: description.trim(),
          examTag: examTag === "All Exams" ? "" : examTag,
          scheduledAt: scheduledIso,
          timePerQuestionSec: Math.min(120, Math.max(5, timePerQuestionSec)),
          revealWindowSec: Math.min(15, Math.max(2, revealWindowSec)),
          allowLateJoin,
          lateJoinCutoffSec: cutoffSec,
          maxParticipants: maxCap,
          accessMode,
          isPinned,
          rewardCoinsTop1: Number(rewardTop1) || 0,
          rewardCoinsTop3: Number(rewardTop3) || 0,
          rewardCoinsParticipation: Number(rewardPart) || 0,
          ...replacementPatch,
        });
        if (!res.success) {
          setError(res.error || "Failed to update battle.");
          return;
        }
        triggerAdminToast(
          "success",
          "Battle updated",
          replacementPatch.questions
            ? `"${title.trim()}" saved with ${replacementPatch.questions.length} fresh questions.`
            : `"${title.trim()}" saved successfully.`
        );
        onSaved();
      } else {
        const hasCompleteLocalSelection =
          questionSource === "manual_pick" &&
          selectedQuestionIds.length > 0 &&
          selectedQuestions.length === selectedQuestionIds.length;
        const res = await createScheduledBattle({
          title: title.trim(),
          description: description.trim() || undefined,
          examTag: examTag === "All Exams" ? undefined : examTag,
          category,
          questionSource,
          subjectId: subjectId || undefined,
          chapterId: chapterId || undefined,
          topicId: topicId || undefined,
          selectedQuestionIds: questionSource === "manual_pick" ? selectedQuestionIds : undefined,
          customQuestions: hasCompleteLocalSelection ? selectedQuestions : undefined,
          questionCount: Math.min(200, Math.max(1, questionCount)),
          timePerQuestionSec: Math.min(120, Math.max(5, timePerQuestionSec)),
          revealWindowSec: Math.min(15, Math.max(2, revealWindowSec)),
          scheduledAt: scheduledIso,
          allowLateJoin,
          lateJoinCutoffSec: cutoffSec,
          maxParticipants: maxCap,
          accessMode,
          isPinned,
          rewardCoinsTop1: Number(rewardTop1) || 0,
          rewardCoinsTop3: Number(rewardTop3) || 0,
          rewardCoinsParticipation: Number(rewardPart) || 0,
          createdByEmail: adminEmail,
        });
        if (!res.success) {
          setError(res.error || "Failed to schedule battle.");
          return;
        }
        if (res.warning) {
          triggerAdminToast("warning", "Battle created with fewer questions", res.warning);
        }
        const savedCount = res.battle?.questionCount ?? questionCount;
        triggerAdminToast(
          "success",
          startImmediately ? "Mega Battle is LIVE!" : "Battle Scheduled!",
          `Room #${res.battle?.roomCode || ""} • ${savedCount} Qs`
        );
        onSaved(res.battle);
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Scheduled Battle" : "Schedule Live Battle"}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] bg-[#FAF9F7] border border-[#E8E5DF] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#111110]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#E8E5DF] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#111110] text-white flex items-center justify-center shrink-0">
              <Swords className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold truncate">
                {isEdit ? "Edit Scheduled Battle" : "Schedule Mega Live Battle"}
              </h3>
              <p className="text-xs text-[#7D7C76]">
                Fixed IST time • Unlimited users • Mid-battle late join
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-xl hover:bg-[#F1EFEA] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4 text-[#4A4A46]" />
          </button>
        </div>

        {/* Form body */}
        <form id="scheduled-battle-form" onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-[#FCEEEB] border border-[#E8B8AF] text-[#B8422B] text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Basic Info */}
          <div className="bg-white border border-[#E8E5DF] rounded-2xl p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7D7C76]">
              1. Battle Details
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="जैसे: RAS Prelims Mega Battle #1"
                  maxLength={100}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm focus:outline-none focus:ring-2 focus:ring-[#111110]/20"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Exam Tag
                </label>
                <select
                  value={examTag}
                  onChange={(e) => setExamTag(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                >
                  {EXAM_TAGS.map((tag) => (
                    <option key={tag} value={tag}>{tag}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                Short Description (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="जैसे: राजस्थान इतिहास के 30 अति महत्वपूर्ण PYQs"
                maxLength={160}
                className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
              />
            </div>
          </div>

          {/* Schedule Time (IST) */}
          <div className="bg-white border border-[#E8E5DF] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7D7C76] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" /> 2. Fixed Time (IST)
              </p>
              {!isEdit && (
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={startImmediately}
                    onChange={(e) => setStartImmediately(e.target.checked)}
                    className="rounded border-[#E8E5DF]"
                  />
                  Start Immediately (Live Now)
                </label>
              )}
            </div>

            {!startImmediately && (
              <>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "5m", label: "+5 min" },
                    { id: "30m", label: "+30 min" },
                    { id: "today8pm", label: "Today 8:00 PM" },
                    { id: "tomorrow9am", label: "Tomorrow 9:00 AM" },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.id as any)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#F1EFEA] hover:bg-[#E8E5DF] text-xs font-semibold text-[#111110] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                    Date &amp; Time (Asia/Kolkata IST)
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledIst}
                    onChange={(e) => setScheduledIst(e.target.value)}
                    className="w-full sm:w-auto h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm font-mono"
                    required
                  />
                </div>
              </>
            )}
          </div>

          {/* Question Setup */}
          <div className="bg-white border border-[#E8E5DF] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7D7C76] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" /> 3. Questions &amp; Timing
              </p>
              {showQuestionControls && (
                <button
                  type="button"
                  onClick={() => void loadCatalog(true)}
                  disabled={loadingCatalog}
                  className="text-[11px] font-semibold text-[#4A4A46] hover:text-[#111110] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingCatalog ? "animate-spin" : ""}`} />
                  Refresh List
                </button>
              )}
            </div>

            {isEdit && initial && (
              <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E8E5DF] flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-[#4A4A46]">
                  Saved questions: <strong>{initial.questions?.length || initial.questionCount}</strong>
                  {!canEditQuestions ? " (locked after start)" : ""}
                </span>
                {canEditQuestions && (
                  <label className="flex items-center gap-2 text-xs font-bold text-[#111110] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceQuestionsInEdit}
                      onChange={(e) => {
                        setReplaceQuestionsInEdit(e.target.checked);
                        setPreviewQuestions([]);
                        setShowPreview(false);
                      }}
                      className="rounded border-[#E8E5DF]"
                    />
                    Replace questions
                  </label>
                )}
              </div>
            )}

            {showQuestionControls && catalogError && (
              <div className="p-2.5 rounded-xl bg-[#FCEEEB] border border-[#E8B8AF] text-[#B8422B] text-xs font-semibold flex items-center justify-between gap-2">
                <span>{catalogError}</span>
                <button
                  type="button"
                  onClick={() => void loadCatalog(true)}
                  className="underline font-bold cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {showQuestionControls && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                    Question Source
                  </label>
                  <select
                    value={questionSource}
                    onChange={(e) => {
                      const nextSource = e.target.value as QuestionSourceType;
                      setQuestionSource(nextSource);
                      setSubjectId("");
                      setChapterId("");
                      setTopicId("");
                      setSelectedQuestionIds([]);
                      setSelectedQuestions([]);
                      setPreviewQuestions([]);
                      setShowPreview(false);
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                  >
                    {SOURCES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
                {questionSource === "curated" && (
                  <div>
                    <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value as BattleCategory);
                        setPreviewQuestions([]);
                        setShowPreview(false);
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {showQuestionControls && loadingCatalog && (questionSource === "subject" || questionSource === "chapter" || questionSource === "topic") && (
              <p className="text-xs text-[#7D7C76] flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading Subjects, Chapters &amp; Topics...
              </p>
            )}

            {showQuestionControls && (questionSource === "subject" || questionSource === "chapter" || questionSource === "topic") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                    {questionSource === "subject" ? "Subject *" : "Subject (Filter)"}
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      setChapterId("");
                      setTopicId("");
                      setPreviewQuestions([]);
                      setShowPreview(false);
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                  >
                    <option value="">{questionSource === "subject" ? "Select Subject..." : "All Subjects"}</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.title} ({s.count} Qs)</option>
                    ))}
                  </select>
                </div>

                {(questionSource === "chapter" || questionSource === "topic") && (
                  <div>
                    <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                      {questionSource === "chapter" ? "Chapter *" : "Chapter (Filter)"}
                    </label>
                    <select
                      value={chapterId}
                      onChange={(e) => {
                        setChapterId(e.target.value);
                        setTopicId("");
                        setPreviewQuestions([]);
                        setShowPreview(false);
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                    >
                      <option value="">{questionSource === "chapter" ? "Select Chapter..." : "All Chapters"}</option>
                      {chapters.map((c) => (
                        <option key={c.id} value={c.id}>{c.title} ({c.count} Qs)</option>
                      ))}
                    </select>
                  </div>
                )}

                {questionSource === "topic" && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                      Topic *
                    </label>
                    <select
                      value={topicId}
                      onChange={(e) => {
                        setTopicId(e.target.value);
                        setPreviewQuestions([]);
                        setShowPreview(false);
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                    >
                      <option value="">Select Topic...</option>
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>{t.title} ({t.count} Qs)</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {showQuestionControls && (questionSource === "subject" || questionSource === "chapter" || questionSource === "topic") && (countingMatch || exactMatchCount !== null || countError) && (
              <div className={`p-2.5 rounded-xl border text-xs flex items-center justify-between flex-wrap gap-2 ${
                countError || exactMatchCount === 0
                  ? "bg-[#FCEEEB] border-[#E8B8AF] text-[#B8422B]"
                  : exactMatchCount !== null && questionCount > exactMatchCount
                  ? "bg-amber-50 border-amber-200 text-amber-900"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}>
                <span className="font-semibold flex items-center gap-1.5">
                  {countingMatch ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking exact live count...</>
                  ) : countError ? (
                    <><AlertTriangle className="w-3.5 h-3.5" /> Count check failed: {countError}</>
                  ) : exactMatchCount === 0 ? (
                    <><AlertTriangle className="w-3.5 h-3.5" /> 0 published questions available for this selection.</>
                  ) : exactMatchCount !== null && questionCount > exactMatchCount ? (
                    <><AlertTriangle className="w-3.5 h-3.5" /> Available: <strong>{exactMatchCount}</strong> Qs (battle will use all {exactMatchCount} real Qs, no fallback).</>
                  ) : (
                    <>Available in DB: <strong>{exactMatchCount}</strong> published questions</>
                  )}
                </span>
                {!countingMatch && !countError && exactMatchCount !== null && exactMatchCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleLoadPreview()}
                    disabled={loadingPreview}
                    className="px-2.5 py-1 rounded-lg bg-white border border-black/10 text-[#111110] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Eye className="w-3 h-3" /> Preview 5 Qs
                  </button>
                )}
              </div>
            )}

            {showQuestionControls && questionSource === "manual_pick" && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF9F7] border border-[#E8E5DF]">
                <span className="text-xs font-semibold text-[#4A4A46]">
                  Selected: <strong>{selectedQuestionIds.length}</strong> questions
                </span>
                <div className="flex items-center gap-2">
                  {selectedQuestionIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleLoadPreview()}
                      disabled={loadingPreview}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E8E5DF] bg-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" /> Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsPickerOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#111110] text-white text-xs font-bold cursor-pointer"
                  >
                    Pick Questions
                  </button>
                </div>
              </div>
            )}

            {showQuestionControls && showPreview && (
              <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E8E5DF] space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#7D7C76]">
                    Live DB Preview ({previewQuestions.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPreview(false)}
                    className="text-[11px] font-semibold text-[#7D7C76] hover:text-[#111110] cursor-pointer"
                  >
                    Hide
                  </button>
                </div>
                {loadingPreview ? (
                  <p className="text-xs text-[#7D7C76] flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Fetching sample questions...
                  </p>
                ) : previewQuestions.length === 0 ? (
                  <p className="text-xs text-[#B8422B]">No questions found.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {previewQuestions.map((q, idx) => (
                      <li key={q.id} className="p-2 rounded-lg bg-white border border-[#E8E5DF]">
                        <p className="font-semibold text-[#111110]">
                          {idx + 1}. {q.text}
                        </p>
                        <p className="text-[11px] text-[#7D7C76] mt-0.5 truncate">
                          ID: {q.id} • Ans: {q.options[q.correctIndex] || "-"}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Questions
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  disabled={!showQuestionControls}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Math.min(200, Math.max(1, Number(e.target.value) || 10)))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Sec / Q
                </label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={timePerQuestionSec}
                  onChange={(e) => setTimePerQuestionSec(Math.min(120, Math.max(5, Number(e.target.value) || 10)))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Reveal (s)
                </label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={revealWindowSec}
                  onChange={(e) => setRevealWindowSec(Math.min(15, Math.max(2, Number(e.target.value) || 4)))}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#7D7C76] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Total Battle Duration: <strong>{durMins}m {durRemSec}s</strong> ({questionCount} Qs × {timePerQuestionSec + revealWindowSec}s slot)
            </p>
          </div>

          {/* Unlimited Join, Late Join & Access Control */}
          <div className="bg-white border border-[#E8E5DF] rounded-2xl p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7D7C76] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> 4. Join Rules &amp; Access
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Access Mode
                </label>
                <select
                  value={accessMode}
                  onChange={(e) => setAccessMode(e.target.value as ScheduledBattleAccessMode)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                >
                  <option value="all">Free for All (Guests + Logged-in)</option>
                  <option value="logged_in">Logged-in Students Only</option>
                  <option value="vip">VIP Pass Only</option>
                </select>
              </div>
              <div className="flex flex-col justify-center gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isUnlimited}
                    onChange={(e) => setIsUnlimited(e.target.checked)}
                    className="rounded border-[#E8E5DF]"
                  />
                  Unlimited Users Can Join (∞)
                </label>
                {!isUnlimited && (
                  <input
                    type="number"
                    min={2}
                    max={100000}
                    value={maxParticipantsInput}
                    onChange={(e) => setMaxParticipantsInput(e.target.value)}
                    placeholder="Max users"
                    className="w-32 h-8 px-2.5 rounded-lg border border-[#E8E5DF] bg-[#FAF9F7] text-xs"
                  />
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-[#F1EFEA]">
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowLateJoin}
                  onChange={(e) => setAllowLateJoin(e.target.checked)}
                  className="rounded border-[#E8E5DF]"
                />
                Allow Mid-Battle Late Join (0 pts for missed Qs)
              </label>
              {allowLateJoin && (
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasCutoff}
                    onChange={(e) => setHasCutoff(e.target.checked)}
                    className="rounded border-[#E8E5DF]"
                  />
                  Cutoff after
                  {hasCutoff && (
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={cutoffMinutes}
                      onChange={(e) => setCutoffMinutes(e.target.value)}
                      className="w-14 h-7 px-2 rounded-lg border border-[#E8E5DF] bg-[#FAF9F7] text-xs"
                    />
                  )}
                  {hasCutoff && "min"}
                </label>
              )}
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="rounded border-[#E8E5DF]"
                />
                <Pin className="w-3.5 h-3.5 text-[#4A4A46]" /> Pin on Home Banner
              </label>
            </div>
          </div>

          {/* Optional Coin Rewards */}
          <div className="bg-white border border-[#E8E5DF] rounded-2xl p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#7D7C76] flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" /> 5. Coin Rewards (Optional — Logged-in Users)
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Rank #1 Coins
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={rewardTop1}
                  onChange={(e) => setRewardTop1(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Top 2–3 Coins
                </label>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={rewardTop3}
                  onChange={(e) => setRewardTop3(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A4A46] mb-1">
                  Participation
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={rewardPart}
                  onChange={(e) => setRewardPart(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E5DF] bg-[#FAF9F7] text-sm"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#7D7C76]">
              0 रखें तो कोई coin नहीं बंटेगा। Guest users को leaderboard पर rank मिलेगी और login prompt दिखेगा।
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-white border-t border-[#E8E5DF] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#E8E5DF] text-xs font-bold text-[#4A4A46] hover:bg-[#F1EFEA] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="scheduled-battle-form"
            disabled={saving}
            className="h-10 px-5 rounded-xl bg-[#111110] hover:bg-[#2A2A27] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {saving ? "Saving..." : isEdit ? "Save Changes" : startImmediately ? "Launch Live Now" : "Schedule Battle"}
          </button>
        </div>
      </div>

      {isPickerOpen && (
        <CustomQuestionPickerModal
          isOpen={isPickerOpen}
          selectedIds={selectedQuestionIds}
          initialSelectedQuestions={selectedQuestions}
          targetCount={questionCount}
          initialSubjectId={subjectId}
          initialChapterId={chapterId}
          initialTopicId={topicId}
          preferDirectCloud={true}
          onSaveQuestions={(ids, qs) => {
            setSelectedQuestionIds(ids);
            setSelectedQuestions(qs);
            if (ids.length > 0) setQuestionCount(ids.length);
            setPreviewQuestions([]);
            setShowPreview(false);
          }}
          onSave={(ids) => {
            setSelectedQuestionIds(ids);
            if (ids.length > 0) setQuestionCount(ids.length);
          }}
          onClose={() => setIsPickerOpen(false)}
        />
      )}
    </div>
  );
};
