import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, Plus, Edit2, Trash2, Trophy, Copy, Clock, AlertTriangle,
  Radio, FileText, Building2, Download, X, ArrowLeft, ArrowUp, ArrowDown, ListOrdered,
  Folder, FolderPlus, Check,
} from "lucide-react";
import { Chapter, Coaching, CoachingExam, CoachingTestSeries, LiveTest, LiveTestSubmission, PYQFolder, PYQPaper, Subject, UserProfile } from "../../../types";
import {
  fetchLiveTests, saveLiveTest, deleteLiveTest, fetchLiveTestSubmissions, hydrateLiveTestForAdmin,
} from "../../../utils/liveTestStorage";
import { fetchPYQPapers, savePYQPaper, deletePYQPaper } from "../../../utils/pyqStorage";
import { fetchPYQFolders, savePYQFolder, deletePYQFolder, resolvePaperFolderKey } from "../../../utils/pyqFolderStorage";
import { fetchCoachings, fetchCoachingExams, fetchCoachingTestSeries } from "../../../utils/coachingHierarchyStorage";
import { triggerAdminToast } from "../../../utils/adminToast";
import { hasPermission } from "../../../utils/rbac";
import { AdminSegmentedControl } from "../AdminSegmentedControl";
import { ConfirmDialog } from "../ConfirmDialog";
import { TestEditorModal, TestEditorPreset } from "./TestEditorModal";
import { CoachingManagerPanel } from "./CoachingManagerPanel";
import { cloneLiveTest, clonePYQPaper, filterLiveTests } from "./testManagementUtils";
import { sortPYQPapers } from "../../../utils/pyqSort";

interface AdminTestManagementSectionProps {
  chapters?: Chapter[];
  subjects?: Subject[];
  userProfile?: UserProfile | null;
}

type HubTab = "live" | "pyq" | "coaching";
type StatusFilter = "all" | LiveTest["status"];

interface EditorState {
  kind: "live" | "pyq";
  initial: LiveTest | PYQPaper | null;
  presetTags?: TestEditorPreset;
}

interface PendingDelete {
  kind: "live" | "pyq";
  ids: string[];
}

const statusBadge = (st: LiveTest["status"]) => {
  switch (st) {
    case "live": return "bg-rose-500/15 text-rose-600 dark:text-rose-400";
    case "upcoming": return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
    case "ended": return "bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300";
    default: return "bg-slate-100 dark:bg-ink-900 text-slate-500 dark:text-slate-400";
  }
};

export const AdminTestManagementSection: React.FC<AdminTestManagementSectionProps> = ({
  chapters = [],
  subjects = [],
  userProfile = null,
}) => {
  const [tab, setTab] = useState<HubTab>("live");
  const [liveTests, setLiveTests] = useState<LiveTest[]>([]);
  const [pyqPapers, setPyqPapers] = useState<PYQPaper[]>([]);
  const [pyqFolders, setPyqFolders] = useState<PYQFolder[]>([]);
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>("all");
  const [showFolderManager, setShowFolderManager] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderBoard, setNewFolderBoard] = useState("RSMSSB");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState("");
  const [editingFolderBoard, setEditingFolderBoard] = useState("RSMSSB");
  const [coachings, setCoachings] = useState<Coaching[]>([]);
  const [exams, setExams] = useState<CoachingExam[]>([]);
  const [seriesList, setSeriesList] = useState<CoachingTestSeries[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [pyqFilter, setPyqFilter] = useState<"all" | "published" | "draft">("all");

  const [editor, setEditor] = useState<EditorState | null>(null);
  const [selectedLiveIds, setSelectedLiveIds] = useState<Set<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resultsTest, setResultsTest] = useState<LiveTest | null>(null);
  const [submissions, setSubmissions] = useState<LiveTestSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);

  const canCreate = hasPermission(userProfile, "tests", "create");
  const canEdit = hasPermission(userProfile, "tests", "edit");
  const canDelete = hasPermission(userProfile, "tests", "delete");

  const loadLive = useCallback(async () => {
    const data = await fetchLiveTests();
    setLiveTests(data);
    return data;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [live, pyq, c, e, s] = await Promise.all([
        fetchLiveTests(),
        fetchPYQPapers(),
        fetchCoachings(),
        fetchCoachingExams(),
        fetchCoachingTestSeries(),
      ]);
      setLiveTests(live);
      setPyqPapers(pyq);
      setCoachings(c);
      setExams(e);
      setSeriesList(s);
      fetchPYQFolders().then(setPyqFolders).catch(() => {});
    } catch (err: any) {
      setLoadError(err?.message || "Failed to load tests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredLive = useMemo(
    () => filterLiveTests(liveTests, { query: "", status: statusFilter }),
    [liveTests, statusFilter]
  );

  const filteredPyq = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = pyqPapers.filter((p) => {
      if (pyqFilter === "published" && p.isPublished === false) return false;
      if (pyqFilter === "draft" && p.isPublished !== false) return false;
      if (selectedFolderFilter === "unassigned") {
        if (p.folderId && pyqFolders.some((f) => f.id === p.folderId)) return false;
      } else if (selectedFolderFilter !== "all") {
        const resolved = resolvePaperFolderKey(p, pyqFolders);
        if (p.folderId !== selectedFolderFilter && resolved !== selectedFolderFilter) return false;
      }
      if (!q) return true;
      return (
        (p.title || "").toLowerCase().includes(q) ||
        (p.examBoard || "").toLowerCase().includes(q) ||
        (p.paperYear || "").toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q)
      );
    });
    return sortPYQPapers(list);
  }, [pyqPapers, pyqFolders, searchQuery, pyqFilter, selectedFolderFilter]);

  const liveCount = liveTests.filter((t) => t.status === "live").length;
  const totalAttempts = liveTests.reduce((acc, t) => acc + (t.participantCount || 0), 0);

  const openEditLive = async (test: LiveTest) => {
    const hydrated = await hydrateLiveTestForAdmin(test).catch(() => test);
    setEditor({ kind: "live", initial: hydrated || test });
  };

  const handleDuplicateLive = async (test: LiveTest) => {
    const hydrated = await hydrateLiveTestForAdmin(test).catch(() => test);
    const copy = cloneLiveTest(hydrated || test, `live-test-${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
    await saveLiveTest(copy);
    await loadLive();
    triggerAdminToast("add", "Test duplicated", copy.title);
  };

  const handleStatusChange = async (test: LiveTest, status: LiveTest["status"]) => {
    const hydrated = await hydrateLiveTestForAdmin(test).catch(() => test);
    await saveLiveTest({ ...(hydrated || test), status });
    await loadLive();
    triggerAdminToast("update", "Status updated", `"${test.title}" is now ${status}`);
  };

  const handleDuplicatePyq = async (paper: PYQPaper) => {
    const copy = clonePYQPaper(paper, `pyq-${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
    await savePYQPaper(copy);
    setPyqPapers(await fetchPYQPapers());
    triggerAdminToast("add", "PYQ duplicated", copy.title);
  };

  const handleTogglePyqPublished = async (paper: PYQPaper) => {
    await savePYQPaper({ ...paper, isPublished: paper.isPublished === false });
    setPyqPapers(await fetchPYQPapers());
    triggerAdminToast("update", "PYQ updated", paper.title);
  };

  const handleSetPyqSerial = async (paper: PYQPaper, rawValue: string) => {
    const parsed = parseInt(rawValue, 10);
    const nextOrder = Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
    if (nextOrder === paper.sortOrder) return;
    await savePYQPaper({ ...paper, sortOrder: nextOrder });
    setPyqPapers(await fetchPYQPapers());
    triggerAdminToast("update", "Serial updated", `#${nextOrder ?? "Auto"} · ${paper.title}`);
  };

  const handleMovePyq = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= filteredPyq.length) return;
    // Normalize current filtered list to 1..N first so swapping is always deterministic
    const reordered = [...filteredPyq];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    for (let i = 0; i < reordered.length; i++) {
      const desired = i + 1;
      if (reordered[i].sortOrder !== desired) {
        await savePYQPaper({ ...reordered[i], sortOrder: desired });
      }
    }
    setPyqPapers(await fetchPYQPapers());
    triggerAdminToast("update", "Serial order updated", moved.title);
  };

  const handleAutoNumberPyq = async () => {
    const sorted = sortPYQPapers(pyqPapers.map((p) => ({ ...p, sortOrder: undefined })));
    for (let i = 0; i < sorted.length; i++) {
      await savePYQPaper({ ...sorted[i], sortOrder: i + 1 });
    }
    setPyqPapers(await fetchPYQPapers());
    triggerAdminToast("update", "All PYQ serials fixed", `Numbered #1 to #${sorted.length} in chronological order`);
  };

  const handleAssignPaperFolder = async (paper: PYQPaper, folderId: string) => {
    const nextFolderId = folderId || undefined;
    if (paper.folderId === nextFolderId) return;
    try {
      const updated = await savePYQPaper({ ...paper, folderId: nextFolderId }, { strictCloud: true });
      setPyqPapers(updated);
      setPyqPapers(await fetchPYQPapers());
      const folderName = pyqFolders.find((f) => f.id === nextFolderId)?.name || "Auto (Category)";
      triggerAdminToast("update", "Folder updated", `${paper.title} → ${folderName}`);
    } catch (err: any) {
      triggerAdminToast("error", "Folder change failed", err?.message || "Could not update paper folder.");
      setPyqPapers(await fetchPYQPapers());
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;
    try {
      const id = `pyq-folder-${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const next = await savePYQFolder({
        id,
        name,
        examBoard: newFolderBoard,
        sortOrder: pyqFolders.length + 1,
      });
      setPyqFolders(next);
      setNewFolderName("");
      triggerAdminToast("add", "Folder created", name);
    } catch (err: any) {
      triggerAdminToast("error", "Create folder failed", err?.message || "Could not create folder.");
    }
  };

  const handleStartEditFolder = (folder: PYQFolder) => {
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
    setEditingFolderBoard(folder.examBoard || "RSMSSB");
  };

  const handleCancelEditFolder = () => {
    setEditingFolderId(null);
    setEditingFolderName("");
  };

  const handleSaveEditFolder = async (folder: PYQFolder) => {
    const trimmed = editingFolderName.trim();
    if (!trimmed) return;
    try {
      const next = await savePYQFolder({
        ...folder,
        name: trimmed,
        examBoard: editingFolderBoard,
      });
      setPyqFolders(next);
      setEditingFolderId(null);
      setEditingFolderName("");
      triggerAdminToast("update", "Folder renamed", trimmed);
    } catch (err: any) {
      triggerAdminToast("error", "Rename folder failed", err?.message || "Could not rename folder.");
    }
  };

  const handleMoveFolder = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pyqFolders.length) return;
    const reordered = [...pyqFolders];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    try {
      for (let i = 0; i < reordered.length; i++) {
        await savePYQFolder({ ...reordered[i], sortOrder: i + 1 });
      }
      setPyqFolders(await fetchPYQFolders());
    } catch (err: any) {
      triggerAdminToast("error", "Reorder failed", err?.message || "Could not reorder folders.");
    }
  };

  const handleDeleteFolder = async (folder: PYQFolder) => {
    try {
      // Unassign papers in this folder first so nothing is orphaned
      const affected = pyqPapers.filter((p) => p.folderId === folder.id);
      for (const p of affected) {
        await savePYQPaper({ ...p, folderId: undefined });
      }
      const next = await deletePYQFolder(folder.id);
      setPyqFolders(next);
      if (selectedFolderFilter === folder.id) setSelectedFolderFilter("all");
      if (affected.length > 0) setPyqPapers(await fetchPYQPapers());
      triggerAdminToast("delete", "Folder deleted", folder.name);
    } catch (err: any) {
      triggerAdminToast("error", "Delete folder failed", err?.message || "Could not delete folder.");
    }
  };

  const handleAutoCreateFoldersFromCategories = async () => {
    try {
      const existingByName = new Map(pyqFolders.map((f) => [f.name.trim().toLowerCase(), f]));
      let createdCount = 0;
      let currentFolders = [...pyqFolders];

      for (const p of pyqPapers) {
        const cat = (p.category || "").trim();
        if (!cat) continue;
        let folder = existingByName.get(cat.toLowerCase());
        if (!folder) {
          const id = `pyq-folder-${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          currentFolders = await savePYQFolder({
            id,
            name: cat,
            examBoard: p.examBoard || "RSMSSB",
            sortOrder: currentFolders.length + 1,
          });
          folder = currentFolders.find((f) => f.id === id);
          if (folder) existingByName.set(cat.toLowerCase(), folder);
          createdCount += 1;
        }
        if (folder && p.folderId !== folder.id) {
          await savePYQPaper({ ...p, folderId: folder.id });
        }
      }
      setPyqFolders(await fetchPYQFolders());
      setPyqPapers(await fetchPYQPapers());
      triggerAdminToast("add", "Folders synced", `${createdCount} new folder(s) created & papers assigned`);
    } catch (err: any) {
      triggerAdminToast("error", "Auto-create failed", err?.message || "Could not sync folders.");
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === "live") {
        for (const id of pendingDelete.ids) {
          await deleteLiveTest(id);
        }
        setLiveTests(await loadLive());
        setSelectedLiveIds(new Set());
      } else {
        for (const id of pendingDelete.ids) {
          await deletePYQPaper(id);
        }
        setPyqPapers(await fetchPYQPapers());
      }
      triggerAdminToast("delete", pendingDelete.kind === "live" ? "Live test deleted" : "PYQ paper deleted", `${pendingDelete.ids.length} item(s) removed`);
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const openResults = async (test: LiveTest) => {
    setResultsTest(test);
    setLoadingSubmissions(true);
    try {
      setSubmissions(await fetchLiveTestSubmissions(test.id));
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const exportResultsCsv = () => {
    if (!resultsTest || submissions.length === 0) return;
    const header = "Rank,Student,Score,Total,Accuracy,Correct,Wrong,Time (sec),Submitted\n";
    const rows = submissions
      .map((s) =>
        [
          s.rank ?? "",
          `"${(s.userName || "Student").replace(/"/g, '""')}"`,
          s.score,
          s.totalMarks,
          `${s.accuracy}%`,
          s.correctCount,
          s.wrongCount,
          s.timeSpentSeconds,
          s.submittedAt,
        ].join(",")
      )
      .join("\n");
    try {
      const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${resultsTest.title.replace(/[^a-z0-9]+/gi, "-")}-results.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Download API unavailable (e.g. SSR/tests) — results remain visible on screen.
    }
  };

  const seriesNameFor = (test: LiveTest) =>
    test.seriesId ? seriesList.find((s) => s.id === test.seriesId)?.seriesName : undefined;

  return (
    <div className="space-y-4">
      {/* Stats + tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <AdminSegmentedControl
          ariaLabel="Test management tabs"
          options={[
            { id: "live", label: "Live Tests", icon: Radio, badge: liveCount > 0 ? <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black">{liveCount} Live</span> : undefined },
            { id: "pyq", label: "PYQ Papers", icon: FileText },
            { id: "coaching", label: "Premium Test Series", icon: Building2 },
          ]}
          value={tab}
          onChange={(id) => setTab(id as HubTab)}
        />
        {tab !== "coaching" && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={loadAll} aria-label="Refresh tests" className="h-9 w-9 rounded-xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 flex items-center justify-center cursor-pointer">
              <RefreshCw className={`w-4 h-4 text-slate-600 dark:text-slate-300 ${loading ? "animate-spin" : ""}`} />
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={() => setEditor({ kind: tab === "live" ? "live" : "pyq", initial: null })}
                className="h-9 px-3.5 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New {tab === "live" ? "Test" : "PYQ Paper"}
              </button>
            )}
          </div>
        )}
      </div>

      {tab !== "coaching" && (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3 sm:p-3.5">
            <p className="text-[11px] font-bold text-slate-400 leading-tight">{tab === "live" ? "Live Tests" : "PYQ Papers"}</p>
            <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight mt-1 tabular-nums">{tab === "live" ? liveTests.length : pyqPapers.length}</p>
          </div>
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3 sm:p-3.5">
            <p className="text-[11px] font-bold text-slate-400 leading-tight">{tab === "live" ? "Currently Live" : "Published"}</p>
            <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight mt-1 tabular-nums">{tab === "live" ? liveCount : pyqPapers.filter((p) => p.isPublished !== false).length}</p>
          </div>
          <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3 sm:p-3.5">
            <p className="text-[11px] font-bold text-slate-400 leading-tight">Total Attempts</p>
            <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight mt-1 tabular-nums">{tab === "live" ? totalAttempts : pyqPapers.reduce((a, p) => a + (p.attemptStats?.totalAttempts || 0), 0)}</p>
          </div>
        </div>
      )}

      {loadError && (
        <div className="p-4 text-center bg-rose-50 dark:bg-rose-950/30 rounded-2xl border border-rose-200 dark:border-rose-800 space-y-2">
          <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto" />
          <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{loadError}</p>
          <button type="button" onClick={loadAll} className="px-3.5 py-1.5 bg-rose-600 text-white rounded-xl text-xs font-bold cursor-pointer">Retry</button>
        </div>
      )}

      {tab === "coaching" ? (
        <CoachingManagerPanel
          liveTests={liveTests}
          canManage={canCreate || canEdit}
          onTestsChanged={loadLive}
          onCreateTestInSeries={(target) => {
            setTab("live");
            setEditor({
              kind: "live",
              initial: null,
              presetTags: {
                coachingId: target.coachingId,
                examId: target.examId,
                seriesId: target.seriesId,
              },
            });
          }}
        />
      ) : (
        <>
          {tab === "live" ? (
            <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl p-1 grid grid-cols-5 gap-1">
              {([
                { id: "all", label: "All" },
                { id: "live", label: "Live" },
                { id: "upcoming", label: "Soon" },
                { id: "ended", label: "Ended" },
                { id: "draft", label: "Draft" },
              ] as const).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-bold cursor-pointer truncate ${statusFilter === st.id ? "bg-disha-purple text-white" : "text-slate-600 dark:text-slate-300"}`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_260px] gap-2.5 items-center">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search PYQ papers, board, year…"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-ink-900 rounded-xl">
                  {([
                    { id: "all", label: "All" },
                    { id: "published", label: "Published" },
                    { id: "draft", label: "Draft" },
                  ] as const).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPyqFilter(st.id)}
                      className={`py-1.5 px-1 rounded-lg text-[11px] font-bold cursor-pointer ${pyqFilter === st.id ? "bg-disha-purple text-white" : "text-slate-600 dark:text-slate-300"}`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {pyqFolders.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter("all")}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${selectedFolderFilter === "all" ? "bg-disha-purple text-white" : "bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300"}`}
                  >
                    All Folders
                  </button>
                  {pyqFolders.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedFolderFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer inline-flex items-center gap-1 ${selectedFolderFilter === f.id ? "bg-disha-purple text-white" : "bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300"}`}
                    >
                      <Folder className="w-3 h-3" /> {f.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter("unassigned")}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${selectedFolderFilter === "unassigned" ? "bg-disha-purple text-white" : "bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300"}`}
                  >
                    Unassigned
                  </button>
                </div>
              )}

              {canEdit && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-ink-700/70 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowFolderManager(true)}
                    className="h-8.5 px-3 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-disha-purple/50"
                  >
                    <Folder className="w-3.5 h-3.5 text-disha-purple dark:text-disha-purple-light" />
                    Manage Folders ({pyqFolders.length})
                  </button>
                  {pyqPapers.length > 1 && (
                    <button
                      type="button"
                      onClick={handleAutoNumberPyq}
                      className="h-8.5 px-3 rounded-xl bg-disha-purple/10 hover:bg-disha-purple/20 text-disha-purple dark:text-disha-purple-light text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <ListOrdered className="w-3.5 h-3.5" /> Auto-Serial (1–{pyqPapers.length})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "live" && selectedLiveIds.size > 0 && canDelete && (
            <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-disha-purple/10 border border-disha-purple/30">
              <span className="text-xs font-bold text-disha-purple">{selectedLiveIds.size} selected</span>
              <button
                type="button"
                onClick={() => setPendingDelete({ kind: "live", ids: Array.from(selectedLiveIds) })}
                className="h-7 px-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs font-semibold text-slate-400 flex flex-col items-center gap-2 bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">
              <RefreshCw className="w-5 h-5 text-disha-purple animate-spin" /> Loading tests…
            </div>
          ) : tab === "live" ? (
            filteredLive.length === 0 ? (
              <div className="py-12 px-4 text-center bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 rounded-2xl">
                <Radio className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {liveTests.length === 0 ? "No live tests created yet." : "No tests match your filter."}
                </p>
                {canCreate && (
                  <button type="button" onClick={() => setEditor({ kind: "live", initial: null })} className="mt-3 h-9 px-3.5 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer">
                    Create your first test
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredLive.map((test) => (
                  <div key={test.id} className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      {canDelete && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${test.title}`}
                          checked={selectedLiveIds.has(test.id)}
                          onChange={(e) =>
                            setSelectedLiveIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(test.id);
                              else next.delete(test.id);
                              return next;
                            })
                          }
                          className="mt-0.5 rounded accent-disha-purple shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase leading-none ${statusBadge(test.status)}`}>{test.status}</span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light">{test.examCategory}</span>
                          {seriesNameFor(test) && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">{seriesNameFor(test)}</span>
                          )}
                        </div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate leading-snug">{test.title}</h3>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-tight">
                          <span>{test.questionCount} Qs</span>
                          <span>{test.durationMinutes}m</span>
                          <span>{test.totalMarks} Marks</span>
                          <span>{test.participantCount || 0} Attempts</span>
                          {test.startTime && (
                            <span>{new Date(test.startTime).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-1 shrink-0">
                      <button type="button" onClick={() => openResults(test)} className="h-7 px-2 bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple hover:text-white rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1">
                        <Trophy className="w-3 h-3" /> Results
                      </button>
                      {canEdit && (
                        <>
                          <select
                            aria-label={`Change status of ${test.title}`}
                            value={test.status}
                            onChange={(e) => handleStatusChange(test, e.target.value as LiveTest["status"])}
                            className="h-7 px-1.5 rounded-lg bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <option value="live">Live</option>
                            <option value="upcoming">Upcoming</option>
                            <option value="ended">Ended</option>
                            <option value="draft">Draft</option>
                          </select>
                          <button type="button" aria-label={`Duplicate ${test.title}`} onClick={() => handleDuplicateLive(test)} className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple flex items-center justify-center cursor-pointer">
                            <Copy className="w-3 h-3" />
                          </button>
                          <button type="button" aria-label={`Edit ${test.title}`} onClick={() => openEditLive(test)} className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple flex items-center justify-center cursor-pointer">
                            <Edit2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                      {canDelete && (
                        <button type="button" aria-label={`Delete ${test.title}`} onClick={() => setPendingDelete({ kind: "live", ids: [test.id] })} className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : filteredPyq.length === 0 ? (
            <div className="py-12 px-4 text-center bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 rounded-2xl">
              <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {pyqPapers.length === 0 ? "No PYQ papers yet." : "No papers match your filter."}
              </p>
              {canCreate && (
                <button type="button" onClick={() => setEditor({ kind: "pyq", initial: null })} className="mt-3 h-9 px-3.5 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer">
                  Add your first PYQ paper
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPyq.map((paper, idx) => {
                const serialDisplay = paper.sortOrder && paper.sortOrder > 0 ? paper.sortOrder : idx + 1;
                return (
                <div key={paper.id} className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-disha-purple/15 text-disha-purple dark:text-disha-purple-light tabular-nums">
                        #{serialDisplay}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${paper.isPublished === false ? "bg-slate-100 dark:bg-ink-900 text-slate-500" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"}`}>
                        {paper.isPublished === false ? "Draft" : "Published"}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">{paper.examBoard} {paper.paperYear}</span>
                      {(() => {
                        const assigned = pyqFolders.find((f) => f.id === paper.folderId);
                        const label = assigned?.name || (paper.category ? `Auto: ${paper.category}` : "Unassigned");
                        return (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                            <Folder className="w-2.5 h-2.5" /> {label}
                          </span>
                        );
                      })()}
                    </div>
                    <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">{paper.title}</h3>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span>{paper.questionCount} Qs</span><span>·</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {paper.durationMinutes}m</span><span>·</span>
                      <span>{paper.totalMarks} Marks</span><span>·</span>
                      <span>{paper.attemptStats?.totalAttempts || 0} Attempts</span>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 dark:border-ink-700/70 flex flex-wrap items-center justify-between gap-2">
                    {canEdit ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label={`Assign folder for ${paper.title}`}
                          value={paper.folderId || ""}
                          onChange={(e) => handleAssignPaperFolder(paper, e.target.value)}
                          className="h-8 max-w-[160px] px-2.5 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <option value="">Auto (Category)</option>
                          {pyqFolders.map((f) => (
                            <option key={f.id} value={f.id}>{f.name}</option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl px-2 h-8">
                          <span className="text-[10px] font-bold text-slate-400">#</span>
                          <input
                            type="number"
                            min={1}
                            aria-label={`Serial number for ${paper.title}`}
                            defaultValue={paper.sortOrder && paper.sortOrder > 0 ? paper.sortOrder : idx + 1}
                            key={`${paper.id}-${paper.sortOrder ?? "auto"}-${idx}`}
                            onBlur={(e) => handleSetPyqSerial(paper, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.currentTarget.blur();
                              }
                            }}
                            className="w-10 bg-transparent text-[11px] font-bold text-slate-900 dark:text-white text-center focus:outline-none tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          aria-label={`Move ${paper.title} up`}
                          disabled={idx === 0}
                          onClick={() => handleMovePyq(idx, -1)}
                          className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${paper.title} down`}
                          disabled={idx === filteredPyq.length - 1}
                          onClick={() => handleMovePyq(idx, 1)}
                          className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : <span />}
                    <div className="flex items-center gap-1.5 ml-auto">
                      {canEdit && (
                        <>
                          <button type="button" onClick={() => handleTogglePyqPublished(paper)} className="h-8 px-3 bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-[11px] font-bold cursor-pointer">
                            {paper.isPublished === false ? "Publish" : "Unpublish"}
                          </button>
                          <button type="button" aria-label={`Duplicate ${paper.title}`} onClick={() => handleDuplicatePyq(paper)} className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 hover:text-disha-purple flex items-center justify-center cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                          <button type="button" aria-label={`Edit ${paper.title}`} onClick={() => setEditor({ kind: "pyq", initial: paper })} className="h-8 px-3 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light hover:bg-disha-purple hover:text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"><Edit2 className="w-3.5 h-3.5" /> Edit</button>
                        </>
                      )}
                      {canDelete && (
                        <button type="button" aria-label={`Delete ${paper.title}`} onClick={() => setPendingDelete({ kind: "pyq", ids: [paper.id] })} className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Manage Folders — Full-Screen Page */}
      {showFolderManager && canEdit && (
        <div className="fixed inset-0 z-[200] bg-[#F8FAFC] dark:bg-ink-900 flex flex-col w-full h-[100dvh] overflow-hidden">
          <div className="px-4 py-3.5 sm:px-6 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setShowFolderManager(false)}
                aria-label="Back to PYQ papers"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                  Exam-Wise PYQ Folders
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {pyqFolders.length} folder(s) · Organize papers &amp; display order
                </p>
              </div>
            </div>
            {pyqPapers.length > 0 && (
              <button
                type="button"
                onClick={handleAutoCreateFoldersFromCategories}
                className="h-9 px-3 rounded-xl bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 text-xs font-bold cursor-pointer shrink-0"
              >
                Auto-Create from Categories
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
            <div className="max-w-4xl mx-auto w-full space-y-4">
              <form
                onSubmit={handleCreateFolder}
                className="bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 rounded-2xl p-4 space-y-3"
              >
                <span className="text-xs font-black text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <FolderPlus className="w-4 h-4 text-disha-purple" /> Create New Folder
                </span>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name (e.g. CET 12th Level, RAS Pre)"
                    className="flex-1 px-3.5 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-disha-purple"
                  />
                  <select
                    value={newFolderBoard}
                    onChange={(e) => setNewFolderBoard(e.target.value)}
                    className="px-3 py-2.5 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <option value="RSMSSB">RSMSSB</option>
                    <option value="RPSC">RPSC</option>
                    <option value="UPSC">UPSC</option>
                    <option value="State Board">State Board</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!newFolderName.trim()}
                    className="h-10 px-4 bg-disha-purple hover:bg-disha-purple-deep text-white rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    + Add Folder
                  </button>
                </div>
              </form>

              {pyqFolders.length === 0 ? (
                <div className="py-12 text-center bg-white dark:bg-ink-800 border border-dashed border-slate-200 dark:border-ink-600 rounded-2xl text-xs font-semibold text-slate-400">
                  No folders yet. Create one above or auto-create from existing categories.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pyqFolders.map((f, fIdx) => {
                    const count = pyqPapers.filter((p) => p.folderId === f.id).length;
                    const isEditing = editingFolderId === f.id;
                    return (
                      <div key={f.id} className="bg-white dark:bg-ink-800 p-3.5 rounded-2xl border border-slate-200 dark:border-ink-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                        {isEditing ? (
                          <div className="flex flex-1 flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editingFolderName}
                              onChange={(e) => setEditingFolderName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void handleSaveEditFolder(f);
                                } else if (e.key === "Escape") {
                                  handleCancelEditFolder();
                                }
                              }}
                              aria-label={`Edit name for folder ${f.name}`}
                              autoFocus
                              className="flex-1 min-w-[160px] px-3 py-2 bg-slate-50 dark:bg-ink-900 border border-disha-purple rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                            />
                            <select
                              value={editingFolderBoard}
                              onChange={(e) => setEditingFolderBoard(e.target.value)}
                              aria-label={`Edit board for folder ${f.name}`}
                              className="px-2.5 py-2 bg-slate-50 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200"
                            >
                              <option value="RSMSSB">RSMSSB</option>
                              <option value="RPSC">RPSC</option>
                              <option value="UPSC">UPSC</option>
                              <option value="State Board">State Board</option>
                            </select>
                            <button
                              type="button"
                              disabled={!editingFolderName.trim()}
                              onClick={() => handleSaveEditFolder(f)}
                              aria-label={`Save folder ${f.name}`}
                              className="h-8 px-3 rounded-xl bg-disha-purple text-white font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEditFolder}
                              aria-label="Cancel folder rename"
                              className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-disha-purple/15 text-disha-purple tabular-nums">#{fIdx + 1}</span>
                              <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{f.name}</span>
                              {f.examBoard && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">{f.examBoard}</span>
                              )}
                              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">· {count} papers</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleStartEditFolder(f)}
                                aria-label={`Rename folder ${f.name}`}
                                title="Rename folder"
                                className="h-8 w-8 rounded-xl bg-disha-purple/10 text-disha-purple dark:text-disha-purple-light flex items-center justify-center cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={fIdx === 0}
                                onClick={() => handleMoveFolder(fIdx, -1)}
                                aria-label={`Move folder ${f.name} up`}
                                className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={fIdx === pyqFolders.length - 1}
                                onClick={() => handleMoveFolder(fIdx, 1)}
                                aria-label={`Move folder ${f.name} down`}
                                className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-ink-900 text-slate-600 dark:text-slate-300 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteFolder(f)}
                                aria-label={`Delete folder ${f.name}`}
                                className="h-8 w-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results — Full-Screen Page */}
      {resultsTest && (
        <div className="fixed inset-0 z-[200] bg-[#F8FAFC] dark:bg-ink-900 flex flex-col w-full h-[100dvh] overflow-hidden">
          <div className="px-4 py-3.5 sm:px-6 bg-white dark:bg-ink-800 border-b border-slate-200 dark:border-ink-600 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setResultsTest(null)}
                aria-label="Back to tests"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-ink-900 border border-slate-200 dark:border-ink-600 text-slate-600 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">Leaderboard &amp; Results</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{resultsTest.title}</p>
              </div>
            </div>
            <button type="button" onClick={exportResultsCsv} disabled={submissions.length === 0} className="h-9 px-3 bg-disha-purple text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0">
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
            <div className="max-w-4xl mx-auto w-full space-y-2.5">
              {loadingSubmissions ? (
                <div className="py-12 flex justify-center"><RefreshCw className="w-5 h-5 text-disha-purple animate-spin" /></div>
              ) : submissions.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-12 font-semibold bg-white dark:bg-ink-800 rounded-2xl border border-slate-200 dark:border-ink-600">No submissions yet for this test.</p>
              ) : (
                submissions.map((sub, idx) => (
                  <div key={sub.submissionId} className="p-3.5 rounded-2xl bg-white dark:bg-ink-800 border border-slate-200 dark:border-ink-600 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 text-center font-mono font-black text-disha-purple dark:text-disha-purple-light">#{idx + 1}</span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">{sub.userName || "Student"}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-black text-emerald-600 dark:text-emerald-400 block tabular-nums">{sub.score} / {sub.totalMarks}</span>
                      <span className="text-[10px] text-slate-400 tabular-nums">{sub.accuracy.toFixed(0)}% Acc</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {editor && (
        <TestEditorModal
          kind={editor.kind}
          initial={editor.initial}
          presetTags={editor.presetTags}
          chapters={chapters}
          subjects={subjects}
          coachings={coachings}
          exams={exams}
          seriesList={seriesList}
          onClose={() => setEditor(null)}
          onSaved={() => {
            if (editor.kind === "live") loadLive();
            else fetchPYQPapers().then(setPyqPapers);
            // Refresh hierarchy in case a test was linked directly or inside a sub-series.
            fetchCoachingExams().then(setExams);
            fetchCoachingTestSeries().then(setSeriesList);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title={pendingDelete && pendingDelete.ids.length > 1 ? "Delete Selected Tests" : "Delete Test"}
        message={
          pendingDelete && pendingDelete.ids.length > 1
            ? `Are you sure you want to delete ${pendingDelete.ids.length} tests? Students will no longer see them.`
            : "Are you sure you want to delete this test? Students will no longer see it."
        }
        isDeleting={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};
