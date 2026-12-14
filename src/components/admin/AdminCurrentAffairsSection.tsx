import React, { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X, ChevronRight, BookOpen, FileText, AlertCircle } from "lucide-react";
import {
  CAChapter,
  CATopic,
  CASubTopic,
  CAMcq,
  fetchCAChapters,
  upsertCAChapter,
  deleteCAChapter,
  fetchCATopics,
  upsertCATopic,
  deleteCATopic,
  fetchCASubTopics,
  upsertCASubTopic,
  deleteCASubTopic,
  fetchCAMcqs,
  createCAMcq,
  deleteCAMcq,
} from "../../services/currentAffairsService";
import { showAppToast } from "../../utils/adminToast";
import { triggerHaptic } from "../../utils/audioFeedback";

/**
 * Admin → Editorial → Current Affairs.
 * Audit backlog item (2026-12-13): the student Current Affairs module had
 * full service CRUD but NO admin surface — content could only be managed
 * directly in the database. This section wires the existing
 * currentAffairsService (chapter → topic → subtopic → MCQ) into the admin
 * panel, gated by the same canViewContent permission as Articles.
 * Writes are protected server-side by the "Admins manage ca …" RLS policies.
 */

const inputCls =
  "w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-ink-600 bg-slate-50 dark:bg-ink-900 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400";
const labelCls = "block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1";
const cardCls = "bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 shadow-xs";

function PublishedBadge({ published }: { published: boolean }) {
  return published ? (
    <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wide shrink-0">
      Published
    </span>
  ) : (
    <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase tracking-wide shrink-0">
      Draft
    </span>
  );
}

interface RowProps {
  title: string;
  subtitle?: string;
  published?: boolean;
  selected?: boolean;
  confirmKey: string;
  confirmId: string | null;
  onSelect?: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAskDelete: (key: string) => void;
  onCancelDelete: () => void;
}

const EntityRow: React.FC<RowProps> = ({ title, subtitle, published, selected, confirmKey, confirmId, onSelect, onEdit, onDelete, onAskDelete, onCancelDelete }) => (
  <div
    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border transition-colors ${
      selected
        ? "bg-disha-purple/10 dark:bg-disha-purple/20 border-disha-purple/50"
        : "bg-white dark:bg-ink-800 border-slate-200 dark:border-ink-600"
    }`}
  >
    <button type="button" onClick={onSelect} className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
      <span className="min-w-0">
        <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">{title}</span>
        {subtitle ? <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</span> : null}
      </span>
      {onSelect ? <ChevronRight size={14} className="shrink-0 text-slate-400" /> : null}
    </button>
    {published !== undefined ? <PublishedBadge published={published} /> : null}
    {confirmId === confirmKey ? (
      <span className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onDelete}
          className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-black cursor-pointer"
        >
          Confirm delete
        </button>
        <button
          type="button"
          onClick={onCancelDelete}
          className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          aria-label="Cancel delete"
        >
          <X size={14} />
        </button>
      </span>
    ) : (
      <span className="flex items-center gap-1 shrink-0">
        <button type="button" onClick={onEdit} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer" aria-label={`Edit ${title}`}>
          <Pencil size={14} />
        </button>
        <button type="button" onClick={() => onAskDelete(confirmKey)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer" aria-label={`Delete ${title}`}>
          <Trash2 size={14} />
        </button>
      </span>
    )}
  </div>
);

const chapterEmpty = { title: "", description: "", month_tag: "", display_order: 0, is_published: true };
const topicEmpty = { title: "", description: "", display_order: 0, is_published: true };
const subTopicEmpty = { title: "", summary: "", pdf_drive_url: "", pdf_title: "", display_order: 0, is_published: true };
const mcqEmpty = { question: "", option_a: "", option_b: "", option_c: "", option_d: "", correct_option: "A" as CAMcq["correct_option"], explanation: "", exam_tag: "Current Affairs", display_order: 0 };

export const AdminCurrentAffairsSection: React.FC = () => {
  const [chapters, setChapters] = useState<CAChapter[]>([]);
  const [topics, setTopics] = useState<CATopic[]>([]);
  const [subTopics, setSubTopics] = useState<CASubTopic[]>([]);
  const [mcqs, setMcqs] = useState<CAMcq[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<CAChapter | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<CATopic | null>(null);
  const [selectedSubTopic, setSelectedSubTopic] = useState<CASubTopic | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [chapterForm, setChapterForm] = useState(chapterEmpty);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [topicForm, setTopicForm] = useState(topicEmpty);
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [subTopicForm, setSubTopicForm] = useState(subTopicEmpty);
  const [editingSubTopicId, setEditingSubTopicId] = useState<string | null>(null);
  const [mcqForm, setMcqForm] = useState(mcqEmpty);

  const loadChapters = useCallback(async () => {
    try {
      const list = await fetchCAChapters(true);
      setChapters(list);
      setLoadError(null);
    } catch (err: any) {
      setLoadError(err?.message || "Could not load Current Affairs chapters.");
    }
  }, []);

  const loadTopics = useCallback(async (chapterId: string) => {
    try {
      setTopics(await fetchCATopics(chapterId, true));
    } catch (err: any) {
      showAppToast(err?.message || "Could not load topics.", "error");
    }
  }, []);

  const loadSubTopics = useCallback(async (topicId: string) => {
    try {
      setSubTopics(await fetchCASubTopics(topicId, true));
    } catch (err: any) {
      showAppToast(err?.message || "Could not load sub-topics.", "error");
    }
  }, []);

  const loadMcqs = useCallback(async (subTopicId: string) => {
    try {
      setMcqs(await fetchCAMcqs(subTopicId));
    } catch (err: any) {
      showAppToast(err?.message || "Could not load MCQs.", "error");
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadChapters();
      setLoading(false);
    })();
  }, [loadChapters]);

  const resetSelectionBelowChapter = () => {
    setSelectedTopic(null);
    setSelectedSubTopic(null);
    setTopics([]);
    setSubTopics([]);
    setMcqs([]);
    setEditingTopicId(null);
    setTopicForm(topicEmpty);
    setEditingSubTopicId(null);
    setSubTopicForm(subTopicEmpty);
    setMcqForm(mcqEmpty);
  };

  const handleSelectChapter = async (chapter: CAChapter) => {
    triggerHaptic("light");
    setSelectedChapter(chapter);
    resetSelectionBelowChapter();
    await loadTopics(chapter.id);
  };

  const handleSelectTopic = async (topic: CATopic) => {
    triggerHaptic("light");
    setSelectedTopic(topic);
    setSelectedSubTopic(null);
    setSubTopics([]);
    setMcqs([]);
    setEditingSubTopicId(null);
    setSubTopicForm(subTopicEmpty);
    setMcqForm(mcqEmpty);
    await loadSubTopics(topic.id);
  };

  const handleSelectSubTopic = async (sub: CASubTopic) => {
    triggerHaptic("light");
    setSelectedSubTopic(sub);
    setMcqs([]);
    setMcqForm(mcqEmpty);
    await loadMcqs(sub.id);
  };

  const saveChapter = async () => {
    if (!chapterForm.title.trim()) { showAppToast("Chapter title is required.", "error"); return; }
    setSaving(true);
    try {
      await upsertCAChapter({ ...(editingChapterId ? { id: editingChapterId } : {}), ...chapterForm });
      showAppToast(editingChapterId ? "Chapter updated." : "Chapter added.", "success");
      setChapterForm(chapterEmpty);
      setEditingChapterId(null);
      await loadChapters();
    } catch (err: any) {
      showAppToast(err?.message || "Could not save chapter.", "error");
    } finally { setSaving(false); }
  };

  const saveTopic = async () => {
    if (!selectedChapter) return;
    if (!topicForm.title.trim()) { showAppToast("Topic title is required.", "error"); return; }
    setSaving(true);
    try {
      await upsertCATopic({ ...(editingTopicId ? { id: editingTopicId } : {}), chapter_id: selectedChapter.id, ...topicForm });
      showAppToast(editingTopicId ? "Topic updated." : "Topic added.", "success");
      setTopicForm(topicEmpty);
      setEditingTopicId(null);
      await loadTopics(selectedChapter.id);
    } catch (err: any) {
      showAppToast(err?.message || "Could not save topic.", "error");
    } finally { setSaving(false); }
  };

  const saveSubTopic = async () => {
    if (!selectedTopic) return;
    if (!subTopicForm.title.trim()) { showAppToast("Sub-topic title is required.", "error"); return; }
    setSaving(true);
    try {
      await upsertCASubTopic({ ...(editingSubTopicId ? { id: editingSubTopicId } : {}), topic_id: selectedTopic.id, ...subTopicForm });
      showAppToast(editingSubTopicId ? "Sub-topic updated." : "Sub-topic added.", "success");
      setSubTopicForm(subTopicEmpty);
      setEditingSubTopicId(null);
      await loadSubTopics(selectedTopic.id);
    } catch (err: any) {
      showAppToast(err?.message || "Could not save sub-topic.", "error");
    } finally { setSaving(false); }
  };

  const saveMcq = async () => {
    if (!selectedSubTopic) return;
    if (!mcqForm.question.trim() || !mcqForm.option_a.trim() || !mcqForm.option_b.trim() || !mcqForm.option_c.trim() || !mcqForm.option_d.trim()) {
      showAppToast("Question and all four options are required.", "error");
      return;
    }
    setSaving(true);
    try {
      await createCAMcq({ subtopic_id: selectedSubTopic.id, ...mcqForm });
      showAppToast("MCQ added.", "success");
      setMcqForm(mcqEmpty);
      await loadMcqs(selectedSubTopic.id);
    } catch (err: any) {
      showAppToast(err?.message || "Could not add MCQ.", "error");
    } finally { setSaving(false); }
  };

  const doDelete = async (kind: "chapter" | "topic" | "subtopic" | "mcq", id: string) => {
    setSaving(true);
    try {
      if (kind === "chapter") {
        await deleteCAChapter(id);
        if (selectedChapter?.id === id) { setSelectedChapter(null); resetSelectionBelowChapter(); }
        await loadChapters();
      } else if (kind === "topic" && selectedChapter) {
        await deleteCATopic(id);
        if (selectedTopic?.id === id) { setSelectedTopic(null); setSelectedSubTopic(null); setSubTopics([]); setMcqs([]); }
        await loadTopics(selectedChapter.id);
      } else if (kind === "subtopic" && selectedTopic) {
        await deleteCASubTopic(id);
        if (selectedSubTopic?.id === id) { setSelectedSubTopic(null); setMcqs([]); }
        await loadSubTopics(selectedTopic.id);
      } else if (kind === "mcq" && selectedSubTopic) {
        await deleteCAMcq(id);
        await loadMcqs(selectedSubTopic.id);
      }
      showAppToast("Deleted.", "success");
    } catch (err: any) {
      showAppToast(err?.message || "Delete failed.", "error");
    } finally {
      setSaving(false);
      setConfirmDeleteId(null);
    }
  };

  if (loading) {
    return <div className={cardCls}><p className="text-xs font-bold text-slate-500 dark:text-slate-400">Loading Current Affairs content…</p></div>;
  }
  if (loadError) {
    return (
      <div className={`${cardCls} flex items-center gap-2 text-rose-600 dark:text-rose-400`}>
        <AlertCircle size={16} className="shrink-0" />
        <p className="text-xs font-bold">{loadError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <BookOpen size={16} className="text-disha-purple" /> Current Affairs Content
        </h3>
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {chapters.length} chapters · {selectedChapter ? `${topics.length} topics` : ""}
        </span>
      </div>

      {/* Chapters */}
      <div className={cardCls}>
        <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Chapters (months)</p>
        <div className="space-y-2 mb-3">
          {chapters.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No chapters yet. Add the first one below.</p>
          ) : chapters.map((ch) => (
            <EntityRow
              key={ch.id}
              title={ch.title}
              subtitle={[ch.month_tag, ch.description].filter(Boolean).join(" · ")}
              published={ch.is_published}
              selected={selectedChapter?.id === ch.id}
              confirmKey={`chapter:${ch.id}`}
              confirmId={confirmDeleteId}
              onSelect={() => handleSelectChapter(ch)}
              onEdit={() => { setEditingChapterId(ch.id); setChapterForm({ title: ch.title, description: ch.description || "", month_tag: ch.month_tag || "", display_order: ch.display_order ?? 0, is_published: ch.is_published }); }}
              onDelete={() => doDelete("chapter", ch.id)}
              onAskDelete={setConfirmDeleteId}
              onCancelDelete={() => setConfirmDeleteId(null)}
            />
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div><label className={labelCls}>Title *</label><input className={inputCls} value={chapterForm.title} onChange={(e) => setChapterForm({ ...chapterForm, title: e.target.value })} placeholder="e.g. December 2026" /></div>
          <div><label className={labelCls}>Month tag</label><input className={inputCls} value={chapterForm.month_tag} onChange={(e) => setChapterForm({ ...chapterForm, month_tag: e.target.value })} placeholder="2026-12" /></div>
          <div><label className={labelCls}>Description</label><input className={inputCls} value={chapterForm.description} onChange={(e) => setChapterForm({ ...chapterForm, description: e.target.value })} /></div>
          <div className="flex items-end gap-3 pb-1">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={chapterForm.is_published} onChange={(e) => setChapterForm({ ...chapterForm, is_published: e.target.checked })} /> Published
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              Order
              <input type="number" className="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-ink-600 bg-transparent" value={chapterForm.display_order} onChange={(e) => setChapterForm({ ...chapterForm, display_order: Number(e.target.value) || 0 })} />
            </label>
          </div>
        </div>
        <div className="flex gap-2 mt-3">
          <button type="button" disabled={saving} onClick={saveChapter} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-disha-purple text-white text-xs font-black disabled:opacity-50 cursor-pointer">
            <Plus size={14} /> {editingChapterId ? "Update chapter" : "Add chapter"}
          </button>
          {editingChapterId ? (
            <button type="button" onClick={() => { setEditingChapterId(null); setChapterForm(chapterEmpty); }} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold cursor-pointer">Cancel edit</button>
          ) : null}
        </div>
      </div>

      {/* Topics */}
      {selectedChapter ? (
        <div className={cardCls}>
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Topics in “{selectedChapter.title}”</p>
          <div className="space-y-2 mb-3">
            {topics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No topics yet.</p>
            ) : topics.map((t) => (
              <EntityRow
                key={t.id}
                title={t.title}
                subtitle={t.description || undefined}
                published={t.is_published}
                selected={selectedTopic?.id === t.id}
                confirmKey={`topic:${t.id}`}
                confirmId={confirmDeleteId}
                onSelect={() => handleSelectTopic(t)}
                onEdit={() => { setEditingTopicId(t.id); setTopicForm({ title: t.title, description: t.description || "", display_order: t.display_order ?? 0, is_published: t.is_published }); }}
                onDelete={() => doDelete("topic", t.id)}
                onAskDelete={setConfirmDeleteId}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div><label className={labelCls}>Topic title *</label><input className={inputCls} value={topicForm.title} onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })} /></div>
            <div><label className={labelCls}>Description</label><input className={inputCls} value={topicForm.description} onChange={(e) => setTopicForm({ ...topicForm, description: e.target.value })} /></div>
            <div className="flex items-end gap-3 pb-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={topicForm.is_published} onChange={(e) => setTopicForm({ ...topicForm, is_published: e.target.checked })} /> Published
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                Order
                <input type="number" className="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-ink-600 bg-transparent" value={topicForm.display_order} onChange={(e) => setTopicForm({ ...topicForm, display_order: Number(e.target.value) || 0 })} />
              </label>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button type="button" disabled={saving} onClick={saveTopic} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-disha-purple text-white text-xs font-black disabled:opacity-50 cursor-pointer">
              <Plus size={14} /> {editingTopicId ? "Update topic" : "Add topic"}
            </button>
            {editingTopicId ? (
              <button type="button" onClick={() => { setEditingTopicId(null); setTopicForm(topicEmpty); }} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold cursor-pointer">Cancel edit</button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Sub-topics */}
      {selectedTopic ? (
        <div className={cardCls}>
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Sub-topics in “{selectedTopic.title}”</p>
          <div className="space-y-2 mb-3">
            {subTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No sub-topics yet.</p>
            ) : subTopics.map((s) => (
              <EntityRow
                key={s.id}
                title={s.title}
                subtitle={[s.summary, s.pdf_drive_url ? "PDF attached" : ""].filter(Boolean).join(" · ") || undefined}
                published={s.is_published}
                selected={selectedSubTopic?.id === s.id}
                confirmKey={`subtopic:${s.id}`}
                confirmId={confirmDeleteId}
                onSelect={() => handleSelectSubTopic(s)}
                onEdit={() => { setEditingSubTopicId(s.id); setSubTopicForm({ title: s.title, summary: s.summary || "", pdf_drive_url: s.pdf_drive_url || "", pdf_title: s.pdf_title || "", display_order: s.display_order ?? 0, is_published: s.is_published }); }}
                onDelete={() => doDelete("subtopic", s.id)}
                onAskDelete={setConfirmDeleteId}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div><label className={labelCls}>Sub-topic title *</label><input className={inputCls} value={subTopicForm.title} onChange={(e) => setSubTopicForm({ ...subTopicForm, title: e.target.value })} /></div>
            <div><label className={labelCls}>Summary / intro line</label><input className={inputCls} value={subTopicForm.summary} onChange={(e) => setSubTopicForm({ ...subTopicForm, summary: e.target.value })} /></div>
            <div><label className={labelCls}>Drive PDF URL (optional)</label><input className={inputCls} value={subTopicForm.pdf_drive_url} onChange={(e) => setSubTopicForm({ ...subTopicForm, pdf_drive_url: e.target.value })} placeholder="https://drive.google.com/…" /></div>
            <div><label className={labelCls}>PDF title</label><input className={inputCls} value={subTopicForm.pdf_title} onChange={(e) => setSubTopicForm({ ...subTopicForm, pdf_title: e.target.value })} /></div>
            <div className="flex items-end gap-3 pb-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={subTopicForm.is_published} onChange={(e) => setSubTopicForm({ ...subTopicForm, is_published: e.target.checked })} /> Published
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                Order
                <input type="number" className="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-ink-600 bg-transparent" value={subTopicForm.display_order} onChange={(e) => setSubTopicForm({ ...subTopicForm, display_order: Number(e.target.value) || 0 })} />
              </label>
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button type="button" disabled={saving} onClick={saveSubTopic} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-disha-purple text-white text-xs font-black disabled:opacity-50 cursor-pointer">
              <Plus size={14} /> {editingSubTopicId ? "Update sub-topic" : "Add sub-topic"}
            </button>
            {editingSubTopicId ? (
              <button type="button" onClick={() => { setEditingSubTopicId(null); setSubTopicForm(subTopicEmpty); }} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold cursor-pointer">Cancel edit</button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* MCQs */}
      {selectedSubTopic ? (
        <div className={cardCls}>
          <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-1.5">
            <FileText size={14} /> MCQs in “{selectedSubTopic.title}”
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">MCQs can be added or deleted here. To fix an existing MCQ, delete it and add the corrected version.</p>
          <div className="space-y-2 mb-3">
            {mcqs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No MCQs yet.</p>
            ) : mcqs.map((m) => (
              <EntityRow
                key={m.id}
                title={m.question}
                subtitle={`Correct: ${m.correct_option}`}
                confirmKey={`mcq:${m.id}`}
                confirmId={confirmDeleteId}
                onEdit={() => showAppToast("To edit an MCQ, delete it and add the corrected version.", "info")}
                onDelete={() => doDelete("mcq", m.id)}
                onAskDelete={setConfirmDeleteId}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            ))}
          </div>
          <div className="space-y-2">
            <div><label className={labelCls}>Question *</label><textarea className={inputCls} rows={2} value={mcqForm.question} onChange={(e) => setMcqForm({ ...mcqForm, question: e.target.value })} /></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div><label className={labelCls}>Option A *</label><input className={inputCls} value={mcqForm.option_a} onChange={(e) => setMcqForm({ ...mcqForm, option_a: e.target.value })} /></div>
              <div><label className={labelCls}>Option B *</label><input className={inputCls} value={mcqForm.option_b} onChange={(e) => setMcqForm({ ...mcqForm, option_b: e.target.value })} /></div>
              <div><label className={labelCls}>Option C *</label><input className={inputCls} value={mcqForm.option_c} onChange={(e) => setMcqForm({ ...mcqForm, option_c: e.target.value })} /></div>
              <div><label className={labelCls}>Option D *</label><input className={inputCls} value={mcqForm.option_d} onChange={(e) => setMcqForm({ ...mcqForm, option_d: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className={labelCls}>Correct option</label>
                <select className={inputCls} value={mcqForm.correct_option} onChange={(e) => setMcqForm({ ...mcqForm, correct_option: e.target.value as CAMcq["correct_option"] })}>
                  <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option>
                </select>
              </div>
              <div><label className={labelCls}>Explanation</label><input className={inputCls} value={mcqForm.explanation} onChange={(e) => setMcqForm({ ...mcqForm, explanation: e.target.value })} /></div>
              <div><label className={labelCls}>Exam tag</label><input className={inputCls} value={mcqForm.exam_tag} onChange={(e) => setMcqForm({ ...mcqForm, exam_tag: e.target.value })} /></div>
            </div>
          </div>
          <button type="button" disabled={saving} onClick={saveMcq} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-disha-purple text-white text-xs font-black disabled:opacity-50 cursor-pointer mt-3">
            <Plus size={14} /> Add MCQ
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default AdminCurrentAffairsSection;
