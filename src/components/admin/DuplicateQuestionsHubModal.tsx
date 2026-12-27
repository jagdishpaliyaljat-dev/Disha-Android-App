import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import {
  X,
  Search,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  RefreshCw,
  Sliders,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ShieldAlert,
  ArrowRight,
  Database,
  Filter,
  Layers,
  Sparkles,
  Info,
  Check,
} from "lucide-react";
import { Question, Chapter, UserQuestionsStore } from "../../types";
import {
  scanQuestionsForFuzzyDuplicatesAsync,
  DuplicateScanReport,
  FuzzyDuplicateGroup,
  calculateQuestionSimilarity,
} from "../../utils/questionSimilarity";
import { deleteQuestionFromSupabase, deleteQuestionsBulkFromSupabase } from "../../utils/supabaseSyncService";
import { loadUserQuestionsStore, getCombinedChapters, getCombinedQuestions, saveUserQuestionsStore } from "../../utils/questionsStorage";
import { triggerAdminToast } from "../../utils/adminToast";
import { ConfirmDialog } from "./ConfirmDialog";

interface DuplicateQuestionsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  chapters?: Chapter[];
  questionsStore?: UserQuestionsStore;
  onQuestionsUpdated?: () => void;
}

export const DuplicateQuestionsHubModal: React.FC<DuplicateQuestionsHubModalProps> = ({
  isOpen,
  onClose,
  chapters = [],
  questionsStore: propsStore,
  onQuestionsUpdated,
}) => {
  const [threshold, setThreshold] = useState<number>(0.90); // 90% default
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState("");
  const [scanPercent, setScanPercent] = useState(0);
  const [scanReport, setScanReport] = useState<DuplicateScanReport | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterBand, setFilterBand] = useState<"all" | "exact" | "95plus" | "90to95">("all");
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { type: "single"; groupId: string; questionId: string }
    | { type: "group"; group: FuzzyDuplicateGroup; dupCount: number }
    | { type: "bulk"; dupIds: string[] }
    | null
  >(null);

  // Load all current questions across syllabus and local storage
  const allCurrentQuestions = useMemo(() => {
    try {
      const store = propsStore || loadUserQuestionsStore();
      const currentChapters = chapters.length > 0 ? chapters : getCombinedChapters(store);
      return getCombinedQuestions(currentChapters, store);
    } catch {
      return [];
    }
  }, [chapters, propsStore, isOpen]);

  // Run the fuzzy duplicate scan asynchronously with micro-yielding
  const handleRunScan = async (selectedThreshold = threshold) => {
    setIsScanning(true);
    setScanProgress("Analyzing question bank...");
    setScanPercent(5);

    await new Promise((r) => setTimeout(r, 60));

    try {
      const report = await scanQuestionsForFuzzyDuplicatesAsync(
        allCurrentQuestions,
        selectedThreshold,
        (text, curr, total, pct) => {
          setScanProgress(`${text} (${curr}/${total})`);
          setScanPercent(pct);
        }
      );
      setScanReport(report);
      setScanPercent(100);
      if (report.duplicateGroupCount > 0) {
        setExpandedGroupId(report.groups[0].groupId);
      }
      triggerAdminToast(
        report.duplicateGroupCount > 0 ? "info" : "success",
        "Scan Completed",
        `Scanned ${report.totalScanned} questions: found ${report.duplicateGroupCount} duplicate groups (${report.totalDuplicateCopies} copies).`
      );
    } catch (err: any) {
      console.error("Scan error:", err);
      triggerAdminToast(
        "error",
        "Scan Failed",
        err?.message || "Error occurred during duplicate scan."
      );
    } finally {
      setIsScanning(false);
      setScanProgress("");
      setScanPercent(0);
    }
  };

  // Auto scan on initial open if not scanned yet
  useEffect(() => {
    if (isOpen && !scanReport && allCurrentQuestions.length > 0) {
      handleRunScan(threshold);
    }
  }, [isOpen, allCurrentQuestions.length]);

  // Delete a specific duplicate question (after ConfirmDialog)
  const executeDeleteDuplicate = async (groupId: string, questionId: string) => {
    setIsDeleting(questionId);
    try {
      // 1. Delete from Supabase & sync service
      await deleteQuestionFromSupabase(questionId);

      // 2. Remove locally from store
      const store = loadUserQuestionsStore();
      if (!store.deletedQuestionIds) store.deletedQuestionIds = [];
      if (!store.deletedQuestionIds.includes(questionId)) {
        store.deletedQuestionIds.push(questionId);
      }
      if (store.customQuestions) {
        store.customQuestions = store.customQuestions.filter((q) => q.id !== questionId);
      }
      saveUserQuestionsStore(store);

      // 3. Update local scan report state
      if (scanReport) {
        const updatedGroups = scanReport.groups
          .map((grp) => {
            if (grp.groupId === groupId) {
              const remainingDups = grp.duplicates.filter((d) => d.question.id !== questionId);
              return {
                ...grp,
                duplicates: remainingDups,
                count: remainingDups.length + 1,
              };
            }
            return grp;
          })
          .filter((grp) => grp.duplicates.length > 0);

        setScanReport({
          ...scanReport,
          groups: updatedGroups,
          duplicateGroupCount: updatedGroups.length,
          totalDuplicateCopies: Math.max(0, scanReport.totalDuplicateCopies - 1),
        });
      }

      triggerAdminToast(
        "delete",
        "Duplicate Removed",
        `Question (ID: ${questionId}) has been successfully deleted.`
      );

      if (onQuestionsUpdated) {
        onQuestionsUpdated();
      }
    } catch (err: any) {
      triggerAdminToast(
        "error",
        "Delete Failed",
        err?.message || "Error occurred while deleting question."
      );
    } finally {
      setIsDeleting(null);
    }
  };

  // 1-Click Group Clean: Keep canonical, delete all duplicates in that group (after ConfirmDialog)
  const executeCleanGroup = async (group: FuzzyDuplicateGroup) => {
    const dupIds = group.duplicates.map((d) => d.question.id).filter(Boolean);
    if (dupIds.length === 0) return;

    setIsDeleting(group.groupId);
    try {
      await deleteQuestionsBulkFromSupabase(dupIds);

      // Update store
      const store = loadUserQuestionsStore();
      if (!store.deletedQuestionIds) store.deletedQuestionIds = [];
      dupIds.forEach((id) => {
        if (!store.deletedQuestionIds.includes(id)) {
          store.deletedQuestionIds.push(id);
        }
      });
      if (store.customQuestions) {
        store.customQuestions = store.customQuestions.filter((q) => !dupIds.includes(q.id));
      }
      saveUserQuestionsStore(store);

      // Update scan report
      if (scanReport) {
        const updatedGroups = scanReport.groups.filter((g) => g.groupId !== group.groupId);
        setScanReport({
          ...scanReport,
          groups: updatedGroups,
          duplicateGroupCount: updatedGroups.length,
          totalDuplicateCopies: Math.max(0, scanReport.totalDuplicateCopies - dupIds.length),
        });
      }

      triggerAdminToast(
        "delete",
        "Group Cleaned",
        `Removed ${dupIds.length} duplicate copies. Master question preserved.`
      );

      if (onQuestionsUpdated) {
        onQuestionsUpdated();
      }
    } catch (err: any) {
      triggerAdminToast(
        "error",
        "Error",
        err?.message || "Error occurred while removing duplicate copies."
      );
    } finally {
      setIsDeleting(null);
    }
  };

  // Bulk Clean ALL Groups in the current report (after ConfirmDialog)
  const executeBulkPurgeAll = async (allDupIds: string[]) => {
    if (allDupIds.length === 0) return;
    setIsBulkDeleting(true);
    try {
      await deleteQuestionsBulkFromSupabase(allDupIds);

      const store = loadUserQuestionsStore();
      if (!store.deletedQuestionIds) store.deletedQuestionIds = [];
      allDupIds.forEach((id) => {
        if (!store.deletedQuestionIds.includes(id)) {
          store.deletedQuestionIds.push(id);
        }
      });
      if (store.customQuestions) {
        store.customQuestions = store.customQuestions.filter((q) => !allDupIds.includes(q.id));
      }
      saveUserQuestionsStore(store);

      setScanReport((prev) =>
        prev
          ? {
              ...prev,
              groups: [],
              duplicateGroupCount: 0,
              totalDuplicateCopies: 0,
            }
          : null
      );

      triggerAdminToast(
        "delete",
        "All Duplicates Cleared",
        `Successfully removed ${allDupIds.length} duplicate questions.`
      );

      if (onQuestionsUpdated) {
        onQuestionsUpdated();
      }
    } catch (err: any) {
      triggerAdminToast(
        "error",
        "Bulk Delete Failed",
        err?.message || "Error occurred during bulk deletion."
      );
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteDuplicate = (groupId: string, questionId: string) => {
    setPendingConfirm({ type: "single", groupId, questionId });
  };

  const handleCleanGroup = (group: FuzzyDuplicateGroup) => {
    const dupCount = group.duplicates.map((d) => d.question.id).filter(Boolean).length;
    if (dupCount === 0) return;
    setPendingConfirm({ type: "group", group, dupCount });
  };

  const handleBulkPurgeAll = () => {
    if (!scanReport || scanReport.groups.length === 0) return;
    const allDupIds: string[] = [];
    scanReport.groups.forEach((g) => {
      g.duplicates.forEach((d) => {
        if (d.question.id) allDupIds.push(d.question.id);
      });
    });
    if (allDupIds.length === 0) return;
    setPendingConfirm({ type: "bulk", dupIds: allDupIds });
  };

  const handleConfirmAction = async () => {
    if (!pendingConfirm) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    if (action.type === "single") {
      await executeDeleteDuplicate(action.groupId, action.questionId);
    } else if (action.type === "group") {
      await executeCleanGroup(action.group);
    } else {
      await executeBulkPurgeAll(action.dupIds);
    }
  };

  // Filter groups
  const filteredGroups = useMemo(() => {
    if (!scanReport) return [];
    let list = scanReport.groups;

    if (filterBand === "exact") {
      list = list.filter((g) => g.isExactGroup || g.highestSimilarity === 100);
    } else if (filterBand === "95plus") {
      list = list.filter((g) => g.highestSimilarity >= 95);
    } else if (filterBand === "90to95") {
      list = list.filter((g) => g.highestSimilarity >= 90 && g.highestSimilarity < 95);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (g) =>
          g.canonicalQuestion.text?.toLowerCase().includes(q) ||
          g.duplicates.some((d) => d.question.text?.toLowerCase().includes(q))
      );
    }

    return list;
  }, [scanReport, filterBand, searchQuery]);

  if (!isOpen) return null;

  return (
    <div className="admin-studio fixed inset-0 z-[180] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="w-full h-full bg-[#FAF9F7] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-3.5 border-b-[0.75px] border-[#E8E5DF] flex items-center justify-between gap-3 bg-[#FAF9F7] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-[#FBF2E1] text-[#9E6312] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="as-headline-sm text-[#111110] truncate">
                  Duplicate Questions Control Center
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FBF2E1] text-[#9E6312] as-eyebrow shrink-0">
                  &ge; {Math.round(threshold * 100)}% Similarity
                </span>
              </div>
              <p className="as-body-sm text-[#7D7C76] truncate">
                Detect, inspect, and remove repetitive &amp; 90%+ similar MCQs with 1-click database cleanup.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close"
            className="w-10 h-10 rounded-full bg-[#F1EFEA] flex items-center justify-center text-[#4A4A46] hover:text-[#111110] hover:bg-[#E8E5DF] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar & Controls */}
        <div className="p-3 sm:p-4 border-b border-[#E8E5DF] bg-white space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Threshold Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#4A4A46] flex items-center gap-1">
                <Sliders className="w-3.5 h-3.5" />
                Similarity Threshold:
              </span>
              <div className="flex items-center p-0.5 bg-[#F1EFEA] rounded-xl border-[0.75px] border-[#E8E5DF]">
                {[
                  { label: "90% (Standard)", value: 0.90 },
                  { label: "95% (Strict)", value: 0.95 },
                  { label: "100% (Exact)", value: 0.999 },
                ].map((th) => (
                  <button
                    key={th.value}
                    onClick={() => {
                      setThreshold(th.value);
                      handleRunScan(th.value);
                    }}
                    disabled={isScanning}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-ui cursor-pointer ${
 Math.abs(threshold - th.value) < 0.01
 ? "bg-[#9E6312] text-white font-black"
 : "text-[#4A4A46] hover:text-[#111110]"
 }`}
                  >
                    {th.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scan / Refresh & Bulk Actions */}
            <div className="flex items-center gap-2">
              {isScanning ? (
                <div className="flex items-center gap-2 px-3.5 py-1.5 bg-[#FBF2E1] border border-[#E8D5B0] text-[#9E6312] text-xs font-bold rounded-xl shadow-2xs animate-pulse">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#9E6312]" />
                  <span>Scanning {scanPercent > 0 ? `(${scanPercent}%)` : "..."}</span>
                </div>
              ) : (
                <button
                  onClick={() => handleRunScan(threshold)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#111110] hover:bg-[#242422] text-white text-xs font-semibold rounded-full transition-colors cursor-pointer active:scale-[0.98]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{scanReport ? "Rescan Duplicates" : "Start Scan"}</span>
                </button>
              )}

              {scanReport && scanReport.totalDuplicateCopies > 0 && (
                <button
                  onClick={handleBulkPurgeAll}
                  disabled={isBulkDeleting || isScanning}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#B8422B] hover:bg-[#B8422B] text-white text-xs font-black rounded-xl transition-ui cursor-pointer active:scale-95 disabled:opacity-50"
                  title="Remove all duplicate copies across all groups, retaining only the unique master question"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {isBulkDeleting
                      ? "Purging..."
                      : `Purge All ${scanReport.totalDuplicateCopies} Duplicates`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Band Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#AAA8A1]" />
              <input
                type="text"
                placeholder="Search in questions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8.5 pr-3 py-1.5 rounded-xl bg-[#F1EFEA] text-xs text-[#111110] border-[0.75px] border-[#E8E5DF] outline-none focus:ring-2 focus:ring-[#E8D5B0]"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <button
                onClick={() => setFilterBand("all")}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
 filterBand === "all"
 ? "bg-[#111110] text-white"
 : "text-[#7D7C76] hover:bg-[#F1EFEA]"
 }`}
              >
                All Groups ({scanReport?.duplicateGroupCount || 0})
              </button>
              <button
                onClick={() => setFilterBand("exact")}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
 filterBand === "exact"
 ? "bg-[#B8422B] text-white"
 : "text-[#7D7C76] hover:bg-[#F1EFEA]"
 }`}
              >
                100% Exact
              </button>
              <button
                onClick={() => setFilterBand("95plus")}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
 filterBand === "95plus"
 ? "bg-[#9E6312] text-white"
 : "text-[#7D7C76] hover:bg-[#F1EFEA]"
 }`}
              >
                95%+ Similar
              </button>
              <button
                onClick={() => setFilterBand("90to95")}
                className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
 filterBand === "90to95"
 ? "bg-[#111110] text-white"
 : "text-[#7D7C76] hover:bg-[#F1EFEA]"
 }`}
              >
                90-95% Similar
              </button>
            </div>
          </div>
        </div>

        {/* Body content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Progress Banner */}
          {isScanning && (
            <div className="p-4 rounded-[20px] bg-[#FBF2E1] border border-[#E8D5B0] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <RefreshCw className="w-4 h-4 text-[#9E6312] animate-spin shrink-0" />
                  <p className="text-xs font-black text-[#9E6312] truncate">
                    {scanProgress || "Analyzing question bank..."}
                  </p>
                </div>
                <span className="text-xs font-black text-[#9E6312] font-mono shrink-0 ml-2">
                  {scanPercent}%
                </span>
              </div>
              <div className="w-full bg-[#E8D5B0]/60 rounded-full h-2 overflow-hidden">
                <div
                  className="h-2 rounded-full transition-ui duration-200"
                  style={{ width: `${Math.max(5, scanPercent)}%` }}
                />
              </div>
              <p className="text-[11px] text-[#9E6312]/80 font-medium">
                Evaluating token similarity & option overlap to cluster duplicates above {Math.round(threshold * 100)}% threshold.
              </p>
            </div>
          )}

          {/* Stats Cards */}
          {scanReport && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-[20px] bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-center">
                <span className="text-[10px] font-black uppercase text-[#AAA8A1] block">Total Checked MCQs</span>
                <span className="text-xl sm:text-2xl font-black text-[#111110] font-mono">
                  {scanReport.totalScanned}
                </span>
              </div>
              <div className="p-3.5 rounded-[20px] bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] text-center">
                <span className="text-[10px] font-black uppercase text-[#AAA8A1] block">Unique Questions</span>
                <span className="text-xl sm:text-2xl font-black text-[#0E5A46] font-mono">
                  {scanReport.uniqueCount}
                </span>
              </div>
              <div className="p-3.5 rounded-[20px] bg-[#FBF2E1] border border-[#E8D5B0]/80 text-center">
                <span className="text-[10px] font-black uppercase text-[#9E6312] block">
                  Duplicate Groups (&ge;{Math.round(threshold * 100)}%)
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#9E6312] font-mono">
                  {scanReport.duplicateGroupCount}
                </span>
              </div>
              <div className="p-3.5 rounded-[20px] bg-[#FCEEEB] border border-[#EBC8C0]/80 text-center">
                <span className="text-[10px] font-black uppercase text-[#B8422B] block">
                  Excess Duplicate Copies
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#B8422B] font-mono">
                  {scanReport.totalDuplicateCopies}
                </span>
              </div>
            </div>
          )}

          {/* Duplicate Groups List */}
          {filteredGroups.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-[#4A4A46] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#9E6312]" />
                  <span>Identified Duplicate Groups ({filteredGroups.length})</span>
                </h4>
                <span className="text-[11px] text-[#AAA8A1]">
                  Master (Canonical) question on left, duplicates on right
                </span>
              </div>

              {filteredGroups.map((group) => {
                const isExpanded = expandedGroupId === group.groupId;
                return (
                  <div
                    key={group.groupId}
                    className="rounded-3xl border-[0.75px] border-[#E8E5DF] bg-white overflow-hidden"
                  >
                    {/* Group Header */}
                    <div
                      onClick={() => setExpandedGroupId(isExpanded ? null : group.groupId)}
                      className="p-4 flex items-center justify-between gap-3 bg-[#FAF9F7]/70 cursor-pointer hover:bg-[#F1EFEA]/70 transition-colors"
                    >
                      <div className="flex-1 min-w-0 flex items-center gap-2.5">
                        <span
                          className={`px-2.5 py-1 rounded-xl text-xs font-black shrink-0 ${
 group.highestSimilarity === 100
 ? "bg-[#FCEEEB] text-[#B8422B]"
 : group.highestSimilarity >= 95
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : "bg-[#EAF2EF] text-[#0E5A46]"
 }`}
                        >
                          {group.highestSimilarity === 100
                            ? "100% Exact Match"
                            : `${group.highestSimilarity}% Similarity`}
                        </span>

                        <p className="text-xs font-bold text-[#111110] truncate">
                          "{group.canonicalQuestion.text}"
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-bold text-[#7D7C76]">
                          {group.count} copies ({group.duplicates.length} duplicates)
                        </span>

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCleanGroup(group);
                          }}
                          disabled={isDeleting === group.groupId}
                          className="px-2.5 py-1 bg-[#FCEEEB] hover:bg-[#FCEEEB] text-[#B8422B] text-xs font-black rounded-lg border border-[#EBC8C0] flex items-center gap-1 cursor-pointer active:scale-95"
                          title="Keep master question, delete all other duplicate copies"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove Duplicates</span>
                        </button>

                        <div className="text-[#AAA8A1] p-1">
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </div>
                    </div>

                    {/* Group Details (Comparison) */}
                    {isExpanded && (
                      <div className="p-4 sm:p-5 border-t border-[#E8E5DF] space-y-4 bg-[#FAF9F7]/30">
                        {/* Comparison Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Master / Canonical Question Card */}
                          <div className="p-4 rounded-[20px] bg-[#EAF2EF]/30 border-2 border-[#C9DDD5] space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#EAF2EF] text-[#093E30] text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                                <Check className="w-3 h-3" />
                                Master Question (Canonical Copy)
                              </span>
                              <span className="text-[10px] font-mono text-[#AAA8A1]">
                                ID: {group.canonicalQuestion.id}
                              </span>
                            </div>

                            <p className="text-xs sm:text-sm font-bold text-[#111110] leading-relaxed">
                              {group.canonicalQuestion.text}
                            </p>

                            {/* Options */}
                            {group.canonicalQuestion.options && group.canonicalQuestion.options.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <span className="text-[10px] font-black uppercase text-[#AAA8A1] block">Options:</span>
                                <div className="grid grid-cols-1 gap-1">
                                  {group.canonicalQuestion.options.map((opt, oIdx) => (
                                    <div
                                      key={oIdx}
                                      className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-2 ${
 oIdx === group.canonicalQuestion.correctIndex
 ? "bg-[#EAF2EF]/80 text-[#093E30] font-bold border border-[#C9DDD5]"
 : "bg-white text-[#4A4A46] border-[0.75px] border-[#E8E5DF]"
 }`}
                                    >
                                      <span className="w-4 h-4 rounded-full bg-[#E8E5DF] text-[10px] flex items-center justify-center font-bold">
                                        {String.fromCharCode(65 + oIdx)}
                                      </span>
                                      <span>{opt}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {group.canonicalQuestion.explanation && (
                              <div className="p-2.5 rounded-xl bg-white text-[11px] text-[#4A4A46] border-[0.75px] border-[#E8E5DF]">
                                <strong className="font-bold text-[#111110] block">Explanation:</strong>
                                {group.canonicalQuestion.explanation}
                              </div>
                            )}
                          </div>

                          {/* Duplicates Column */}
                          <div className="space-y-3">
                            <span className="text-xs font-black text-[#B8422B] uppercase tracking-wider block">
                              Identified Duplicate Copies ({group.duplicates.length})
                            </span>

                            {group.duplicates.map((dup, dIdx) => (
                              <div
                                key={dup.question.id || dIdx}
                                className="p-4 rounded-[20px] bg-white border border-[#EBC8C0] space-y-3 relative"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
 dup.similarity.percentage === 100
 ? "bg-[#FCEEEB] text-[#B8422B]"
 : "bg-[#FBF2E1] text-[#9E6312]"
 }`}
                                    >
                                      {dup.similarity.percentage}% Similarity
                                    </span>
                                    <span className="text-[10px] text-[#AAA8A1] font-mono">
                                      ID: {dup.question.id}
                                    </span>
                                  </div>

                                  <button
                                    onClick={() => handleDeleteDuplicate(group.groupId, dup.question.id)}
                                    disabled={isDeleting === dup.question.id}
                                    className="px-2.5 py-1 bg-[#B8422B] hover:bg-[#B8422B] text-white text-[11px] font-black rounded-lg transition-ui flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-50"
                                    title="Delete this duplicate question permanently"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>
                                      {isDeleting === dup.question.id ? "Deleting..." : "Delete"}
                                    </span>
                                  </button>
                                </div>

                                <p className="text-xs sm:text-sm font-medium text-[#111110] leading-relaxed">
                                  {dup.question.text}
                                </p>

                                {/* Options */}
                                {dup.question.options && dup.question.options.length > 0 && (
                                  <div className="grid grid-cols-1 gap-1">
                                    {dup.question.options.map((opt, oIdx) => (
                                      <div
                                        key={oIdx}
                                        className={`px-2 py-0.5 rounded text-[11px] ${
 oIdx === dup.question.correctIndex
 ? "bg-[#EAF2EF] text-[#093E30] font-bold"
 : "text-[#4A4A46]"
 }`}
                                      >
                                        {String.fromCharCode(65 + oIdx)}. {opt}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <div className="text-[10px] text-[#AAA8A1] flex items-center gap-2 pt-1 border-t border-[#F1EFEA]">
                                  <span>Similarity Analysis: {dup.similarity.reason}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : scanReport && !isScanning ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-black text-[#111110]">
                Great! No Duplicate Questions Found
              </h4>
              <p className="text-xs text-[#7D7C76] max-w-md mx-auto">
                Under the selected threshold ({Math.round(threshold * 100)}% similarity), the question bank is completely clean and unique.
              </p>
            </div>
          ) : !isScanning && allCurrentQuestions.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#F1EFEA] text-[#AAA8A1] flex items-center justify-center mx-auto">
                <AlertTriangle className="w-7 h-7" />
              </div>
              <h4 className="text-sm font-black text-[#111110]">
                No Questions Found to Scan
              </h4>
              <p className="text-xs text-[#7D7C76] max-w-md mx-auto">
                The question bank does not have any active questions in memory. Ensure questions are loaded or synced.
              </p>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="p-4 border-t admin-border admin-subtle flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-[#7D7C76]">
            <Info className="w-4 h-4 text-[#9E6312]" />
            <span>
              Identify 90%+ similar questions immediately and clean up the database in 1 click.
            </span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 bg-[#111110] text-white text-xs font-bold rounded-xl hover:bg-[#111110] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </motion.div>

      <ConfirmDialog
        isOpen={Boolean(pendingConfirm)}
        title={
          pendingConfirm?.type === "bulk"
            ? "Remove All Duplicates"
            : pendingConfirm?.type === "group"
              ? "Clean Duplicate Group"
              : "Delete Duplicate Question"
        }
        message={
          pendingConfirm?.type === "bulk"
            ? `Are you sure you want to permanently remove all ${pendingConfirm.dupIds.length} duplicate copies from the entire question bank?\n\nOnly the canonical master question in each group will be kept and all other copies will be purged.`
            : pendingConfirm?.type === "group"
              ? `Are you sure you want to delete all ${pendingConfirm.dupCount} duplicate copies in this group and retain only the master question?`
              : "Are you sure you want to permanently delete this duplicate question?"
        }
        confirmText={pendingConfirm?.type === "bulk" ? "Purge All" : "Delete"}
        cancelText="Cancel"
        isDeleting={isBulkDeleting || Boolean(isDeleting)}
        onConfirm={handleConfirmAction}
        onClose={() => setPendingConfirm(null)}
      />
    </div>
  );
};
