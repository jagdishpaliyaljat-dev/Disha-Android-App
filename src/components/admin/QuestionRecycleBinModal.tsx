import * as React from "react";
import { motion } from "motion/react";
import {
  RotateCcw,
  Trash2,
  X,
  AlertTriangle,
  Search,
  CheckSquare,
  Square,
  Filter,
  Layers,
  ChevronDown,
  BookOpen,
  ArrowRight,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  RefreshCw,
  ArchiveRestore,
  Calendar,
  Sparkles,
  Cloud,
} from "lucide-react";
import { Chapter, Question, Subject, UserQuestionsStore } from "../../types";
import { getChapterDisplayName, getTopicDisplayName } from "../../utils/curriculumUtils";
import { triggerAdminToast } from "../../utils/adminToast";
import {
  restoreQuestionsFromRecycleBin,
  permanentDeleteQuestionsFromRecycleBin,
  emptyRecycleBin,
  saveUserQuestionsStore,
  loadUserQuestionsStore,
  getRecycleBinQuestions,
  dispatchStoreUpdated,
} from "../../utils/questionsStorage";
import { isSupabaseConfigured } from "../../lib/supabase";
import { InlineSpinner } from "../ui/LoadingScreen";

interface QuestionRecycleBinModalProps {
  isOpen: boolean;
  onClose: () => void;
  subjects?: Subject[];
  chapters?: Chapter[];
  questionsStore: UserQuestionsStore;
  onStoreUpdated?: (updatedStore: UserQuestionsStore) => void;
}

export const QuestionRecycleBinModal: React.FC<QuestionRecycleBinModalProps> = ({
  isOpen,
  onClose,
  subjects = [],
  chapters = [],
  questionsStore,
  onStoreUpdated,
}) => {
  // Local store state synced with prop
  const [store, setStore] = React.useState<UserQuestionsStore>(questionsStore || loadUserQuestionsStore());

  React.useEffect(() => {
    if (questionsStore) {
      setStore(questionsStore);
    }
  }, [questionsStore]);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = React.useState<string>("ALL");
  const [selectedChapterId, setSelectedChapterId] = React.useState<string>("ALL");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());

  // Confirm modals
  const [confirmAction, setConfirmAction] = React.useState<"restore" | "permanent_delete" | "empty_all" | null>(null);
  const [isProcessing, setIsProcessing] = React.useState<boolean>(false);
  const [isFetchingCloud, setIsFetchingCloud] = React.useState<boolean>(false);

  // Pagination
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const itemsPerPage = 15;

  const recycleBinQuestions = React.useMemo(() => {
    return getRecycleBinQuestions(store);
  }, [store]);

  // Fetch soft-deleted questions from Supabase
  const handleFetchCloudRecycleBin = async () => {
    if (!isSupabaseConfigured() || isFetchingCloud) return;
    setIsFetchingCloud(true);
    try {
      const { fetchRecycleBinQuestionsFromSupabase } = await import("../../utils/supabaseSyncService");
      const cloudDeleted = await fetchRecycleBinQuestionsFromSupabase();
      if (cloudDeleted.length > 0) {
        const currentIds = new Set((store.recycleBinQuestions || []).map((q) => q.id));
        const newItems = cloudDeleted.filter((q) => !currentIds.has(q.id));
        if (newItems.length > 0) {
          const nextStore: UserQuestionsStore = {
            ...store,
            recycleBinQuestions: [...(store.recycleBinQuestions || []), ...newItems],
            deletedQuestionIds: Array.from(new Set([...(store.deletedQuestionIds || []), ...newItems.map((q) => q.id)])),
          };
          saveUserQuestionsStore(nextStore);
          setStore(nextStore);
          dispatchStoreUpdated({ store: nextStore });
          if (onStoreUpdated) onStoreUpdated(nextStore);
          triggerAdminToast(
            "success",
            "Cloud Sync Complete",
            `${newItems.length} soft-deleted question(s) retrieved from Supabase!`
          );
        } else {
          triggerAdminToast("info", "Cloud Sync", "Recycle bin is already up to date with Supabase.");
        }
      } else {
        triggerAdminToast("info", "Cloud Sync", "No soft-deleted questions found in Supabase.");
      }
    } catch (err: any) {
      triggerAdminToast("error", "Sync Error", err?.message || "Failed to fetch cloud recycle bin");
    } finally {
      setIsFetchingCloud(false);
    }
  };

  // Filtered list
  const filteredQuestions = React.useMemo(() => {
    let result = recycleBinQuestions;

    if (searchQuery.trim()) {
      const qLower = searchQuery.toLowerCase().trim();
      result = result.filter(
        (q) =>
          (q.text && q.text.toLowerCase().includes(qLower)) ||
          (q.id && q.id.toLowerCase().includes(qLower)) ||
          (q.explanation && q.explanation.toLowerCase().includes(qLower)) ||
          (q.options && q.options.some((opt) => opt.toLowerCase().includes(qLower)))
      );
    }

    if (selectedSubjectId !== "ALL") {
      result = result.filter((q) => q.subjectId === selectedSubjectId);
    }

    if (selectedChapterId !== "ALL") {
      result = result.filter((q) => q.chapterId === selectedChapterId);
    }

    return result;
  }, [recycleBinQuestions, searchQuery, selectedSubjectId, selectedChapterId]);

  const totalPages = Math.ceil(filteredQuestions.length / itemsPerPage) || 1;
  const paginatedQuestions = React.useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredQuestions.slice(start, start + itemsPerPage);
  }, [filteredQuestions, currentPage]);

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const toggleSelectAllPage = () => {
    const allPageSelected = paginatedQuestions.every((q) => selectedIds.has(q.id));
    const next = new Set(selectedIds);
    if (allPageSelected) {
      paginatedQuestions.forEach((q) => next.delete(q.id));
    } else {
      paginatedQuestions.forEach((q) => next.add(q.id));
    }
    setSelectedIds(next);
  };

  const handleRestoreSelected = async () => {
    if (selectedIds.size === 0) return;
    setIsProcessing(true);
    try {
      const idsArray = Array.from(selectedIds);
      const { nextStore, restoredQuestions } = restoreQuestionsFromRecycleBin(store, idsArray);
      saveUserQuestionsStore(nextStore);
      setStore(nextStore);
      dispatchStoreUpdated({ store: nextStore });
      if (onStoreUpdated) onStoreUpdated(nextStore);

      // Cloud restore sync
      if (isSupabaseConfigured()) {
        try {
          const { restoreQuestionsBulkFromSupabase } = await import("../../utils/supabaseSyncService");
          await restoreQuestionsBulkFromSupabase(idsArray);
        } catch (cloudErr) {
          console.warn("[RecycleBin] Cloud restore sync note:", cloudErr);
        }
      }

      triggerAdminToast(
        "success",
        "प्रश्न रीस्टोर किए गए",
        `सफलतापूर्वक ${restoredQuestions.length} प्रश्न रीस्टोर कर दिए गए!`
      );
      setSelectedIds(new Set());
      setConfirmAction(null);
    } catch (err: any) {
      triggerAdminToast("error", "रीस्टोर त्रुटि", `रीस्टोर करने में त्रुटि: ${err?.message || "अज्ञात"}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePermanentDeleteSelected = async () => {
    if (selectedIds.size === 0) return;
    setIsProcessing(true);
    try {
      const idsArray = Array.from(selectedIds);
      const nextStore = permanentDeleteQuestionsFromRecycleBin(store, idsArray);
      saveUserQuestionsStore(nextStore);
      setStore(nextStore);
      dispatchStoreUpdated({ store: nextStore });
      if (onStoreUpdated) onStoreUpdated(nextStore);

      // Cloud permanent delete sync
      if (isSupabaseConfigured()) {
        try {
          const { permanentDeleteQuestionsBulkFromSupabase } = await import("../../utils/supabaseSyncService");
          await permanentDeleteQuestionsBulkFromSupabase(idsArray);
        } catch (cloudErr) {
          console.warn("[RecycleBin] Cloud permanent delete note:", cloudErr);
        }
      }

      triggerAdminToast(
        "delete",
        "प्रश्न स्थायी रूप से हटाए गए",
        `सफलतापूर्वक ${idsArray.length} प्रश्न हमेशा के लिए हटा दिए गए।`
      );
      setSelectedIds(new Set());
      setConfirmAction(null);
    } catch (err: any) {
      triggerAdminToast("error", "डिलीट त्रुटि", `डिलीट करने में त्रुटि: ${err?.message || "अज्ञात"}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEmptyRecycleBin = async () => {
    setIsProcessing(true);
    try {
      const allIds = (store.recycleBinQuestions || []).map((q) => q.id);
      const nextStore = emptyRecycleBin(store);
      saveUserQuestionsStore(nextStore);
      setStore(nextStore);
      dispatchStoreUpdated({ store: nextStore });
      if (onStoreUpdated) onStoreUpdated(nextStore);

      // Cloud empty sync
      if (isSupabaseConfigured() && allIds.length > 0) {
        try {
          const { permanentDeleteQuestionsBulkFromSupabase } = await import("../../utils/supabaseSyncService");
          await permanentDeleteQuestionsBulkFromSupabase(allIds);
        } catch (cloudErr) {
          console.warn("[RecycleBin] Cloud empty bin note:", cloudErr);
        }
      }

      triggerAdminToast("info", "रीसायकल बिन खाली", "रीसायकल बिन पूर्ण रूप से खाली कर दिया गया।");
      setSelectedIds(new Set());
      setConfirmAction(null);
    } catch (err: any) {
      triggerAdminToast("error", "खाली करने में त्रुटि", `त्रुटि: ${err?.message || "अज्ञात"}`);
    } finally {
      setIsProcessing(false);
    }
  };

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
        <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-4 border-b-[0.75px] border-[#E8E5DF] bg-[#FAF9F7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-[#FBF2E1] border-[0.75px] border-[#E8D5B0] flex items-center justify-center text-[#9E6312] shrink-0">
              <ArchiveRestore className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="as-headline-sm text-[#111110] truncate">
                  Question Recycle Bin (क्वेश्चन रीसायकल बिन)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FBF2E1] text-[#9E6312] border-[0.75px] border-[#E8D5B0] tabular-nums shrink-0">
                  {recycleBinQuestions.length} हटाये गये प्रश्न
                </span>
              </div>
              <p className="as-body-sm text-[#7D7C76] truncate">
                गलती से हटाए गए प्रश्नों को एक-क्लिक में रीस्टोर करें या सुरक्षित रूप से हमेशा के लिए हटाएं।
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isSupabaseConfigured() && (
              <button
                onClick={handleFetchCloudRecycleBin}
                disabled={isFetchingCloud || isProcessing}
                className="px-3.5 py-2 bg-[#F1EFEA] hover:bg-[#E8E5DF] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] hover:text-[#111110] rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Fetch soft-deleted questions from Supabase"
              >
                <Cloud className="w-3.5 h-3.5 text-[#0E5A46]" />
                <span className="hidden sm:inline">Fetch Cloud</span>
                {isFetchingCloud && <Loader2 className="w-3 h-3 animate-spin text-[#0E5A46]" />}
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 rounded-full bg-[#F1EFEA] text-[#4A4A46] hover:text-[#111110] hover:bg-[#E8E5DF] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Action Controls & Filters */}
        <div className="p-4 bg-[#F1EFEA] border-b border-[#E8E5DF] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search */}
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#7D7C76]" />
              <input
                type="text"
                placeholder="प्रश्न, आईडी, विकल्प या व्याख्या खोजें..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 bg-[#F1EFEA]/80 border-[0.75px] border-[#E8E5DF] rounded-xl text-sm text-[#4A4A46] placeholder-[#AAA8A1] focus:outline-hidden focus:border-[#9E6312] transition-colors"
              />
            </div>

            {/* Subject Filter */}
            {subjects && subjects.length > 0 && (
              <select
                value={selectedSubjectId}
                onChange={(e) => {
                  setSelectedSubjectId(e.target.value);
                  setSelectedChapterId("ALL");
                  setCurrentPage(1);
                }}
                className="px-3 py-2 bg-[#F1EFEA]/80 border-[0.75px] border-[#E8E5DF] rounded-xl text-xs text-[#4A4A46] focus:outline-hidden focus:border-[#9E6312]"
              >
                <option value="ALL">सभी विषय (All Subjects)</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name || s.hindiName}
                  </option>
                ))}
              </select>
            )}

            {/* Quick Actions for Selected */}
            <div className="flex items-center gap-2">
              <button
                disabled={selectedIds.size === 0 || isProcessing}
                onClick={() => setConfirmAction("restore")}
                className="px-3.5 py-2 bg-[#0E5A46] hover:bg-[#1F8A68] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-ui flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>चयनित रीस्टोर करें ({selectedIds.size})</span>
              </button>

              <button
                disabled={selectedIds.size === 0 || isProcessing}
                onClick={() => setConfirmAction("permanent_delete")}
                className="px-3.5 py-2 bg-[#B8422B] hover:bg-[#993420] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl transition-ui flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>स्थायी हटाएं ({selectedIds.size})</span>
              </button>

              {recycleBinQuestions.length > 0 && (
                <button
                  disabled={isProcessing}
                  onClick={() => setConfirmAction("empty_all")}
                  className="px-3 py-2 bg-[#F1EFEA] hover:bg-[#FCEEEB] hover:text-[#B8422B] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] text-xs font-semibold rounded-xl transition-ui flex items-center gap-1.5 cursor-pointer"
                  title="रीसायकल बिन खाली करें"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#B8422B]" />
                  <span>बिन खाली करें</span>
                </button>
              )}
            </div>
          </div>

          {/* Select all & Stats Bar */}
          <div className="flex items-center justify-between text-xs text-[#7D7C76] pt-1">
            <button
              onClick={toggleSelectAllPage}
              className="flex items-center gap-2 hover:text-[#E8E5DF] cursor-pointer font-medium"
            >
              {paginatedQuestions.length > 0 &&
              paginatedQuestions.every((q) => selectedIds.has(q.id)) ? (
                <CheckSquare className="w-4 h-4 text-[#9E6312]" />
              ) : (
                <Square className="w-4 h-4 text-[#4A4A46]" />
              )}
              <span>इस पेज के सभी चुनें ({paginatedQuestions.length})</span>
            </button>
            <span>
              कुल परिणाम: {filteredQuestions.length} प्रश्न | चयनित: {selectedIds.size}
            </span>
          </div>
        </div>

        {/* Question List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filteredQuestions.length === 0 ? (
            <div className="py-16 text-center text-[#7D7C76] flex flex-col items-center justify-center">
              <ArchiveRestore className="w-12 h-12 text-[#4A4A46] mb-3" />
              <p className="text-base font-semibold text-[#7D7C76]">
                रीसायकल बिन में कोई प्रश्न नहीं है!
              </p>
              <p className="text-xs text-[#7D7C76] max-w-md mt-1">
                जब भी कोई प्रश्न हटाया जाता है, वह यहाँ सुरक्षित संग्रहीत होता है ताकि आवश्यकता पड़ने पर उसे तुरंत वापस लाया जा सके।
              </p>
            </div>
          ) : (
            paginatedQuestions.map((q) => {
              const isSelected = selectedIds.has(q.id);
              const deletedDate = q.deletedAt || q.deleted_at;

              return (
                <div
                  key={q.id}
                  onClick={() => toggleSelect(q.id)}
                  className={`p-3.5 rounded-xl border transition-ui cursor-pointer ${
 isSelected
 ? "bg-[#FBF2E1] border-[#E8D5B0]"
 : "bg-[#F1EFEA]/40 border-[#E8E5DF] hover:border-[#4A4A46]"
 }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1">
                      <div className="pt-0.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => toggleSelect(q.id)}
                          className="text-[#7D7C76] hover:text-[#9E6312] cursor-pointer"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#9E6312]" />
                          ) : (
                            <Square className="w-4 h-4 text-[#4A4A46]" />
                          )}
                        </button>
                      </div>
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-mono px-2 py-0.5 bg-white rounded border-[0.75px] border-[#E8E5DF] text-[#E8D5B0]">
                            #{q.id}
                          </span>
                          {deletedDate && (
                            <span className="text-[11px] text-[#7D7C76] flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              हटाया गया: {new Date(deletedDate).toLocaleString("hi-IN")}
                            </span>
                          )}
                          {q.chapterTitle && (
                            <span className="text-[11px] text-[#7D7C76] bg-[#F1EFEA]/80 px-2 py-0.5 rounded">
                              {q.chapterTitle}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-[#4A4A46] line-clamp-2">
                          {q.text}
                        </p>

                        {/* Options preview */}
                        {q.options && q.options.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs">
                            {q.options.map((opt, idx) => (
                              <div
                                key={idx}
                                className={`px-2 py-1 rounded text-[#7D7C76] ${
 idx === (q.correctIndex ?? (q as any).correct_answer)
 ? "bg-[#093E30]/40 border border-[#C9DDD5] text-[#C9DDD5] font-semibold"
 : "bg-[#F1EFEA]"
 }`}
                              >
                                <span className="font-mono mr-1.5 text-[#7D7C76]">
                                  {String.fromCharCode(65 + idx)}.
                                </span>
                                {opt}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Single-click restore action */}
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        title="तुरंत रीस्टोर करें"
                        onClick={async () => {
                          const { nextStore, restoredQuestions } = restoreQuestionsFromRecycleBin(store, [q.id]);
                          saveUserQuestionsStore(nextStore);
                          setStore(nextStore);
                          dispatchStoreUpdated({ store: nextStore });
                          if (onStoreUpdated) onStoreUpdated(nextStore);
                          if (isSupabaseConfigured()) {
                            import("../../utils/supabaseSyncService").then(({ restoreQuestionFromSupabase }) => {
                              restoreQuestionFromSupabase(q.id).catch(() => {});
                            });
                          }
                          triggerAdminToast(
                            "success",
                            "प्रश्न रीस्टोर किया गया",
                            `प्रश्न #${q.id} सफलतापूर्वक रीस्टोर कर दिया गया।`
                          );
                        }}
                        className="p-1.5 bg-[#093E30]/60 hover:bg-[#093E30] border border-[#C9DDD5] text-[#0E5A46] rounded-lg transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>

                      <button
                        title="हमेशा के लिए हटाएं"
                        onClick={() => {
                          setSelectedIds(new Set([q.id]));
                          setConfirmAction("permanent_delete");
                        }}
                        className="p-1.5 bg-[#FCEEEB] hover:bg-[#B8422B] border border-[#EBC8C0] text-[#B8422B] rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer with pagination */}
        <div className="px-5 py-3 border-t border-[#E8E5DF] bg-[#FAF9F7] flex items-center justify-between">
          <div className="text-xs text-[#7D7C76]">
            पेज {currentPage} का {totalPages}
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 bg-[#F1EFEA] hover:bg-[#E8E5DF] disabled:opacity-40 text-xs text-[#4A4A46] rounded-lg cursor-pointer"
            >
              पिछला
            </button>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 bg-[#F1EFEA] hover:bg-[#E8E5DF] disabled:opacity-40 text-xs text-[#4A4A46] rounded-lg cursor-pointer"
            >
              अगला
            </button>
          </div>
        </div>
      </motion.div>

      {/* Confirmation Dialog Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-[#111110]/30 backdrop-blur-[2px] animate-in fade-in">
          <div className="admin-elevated rounded-[20px] max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-3 rounded-xl ${
 confirmAction === "restore"
 ? "bg-[#EAF2EF] text-[#0E5A46] border border-[#C9DDD5]"
 : "bg-[#FCEEEB] text-[#B8422B] border border-[#EBC8C0]"
 }`}
              >
                {confirmAction === "restore" ? (
                  <RotateCcw className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#111110]">
                  {confirmAction === "restore"
                    ? "प्रश्नों को रीस्टोर करें?"
                    : confirmAction === "empty_all"
                    ? "पूरा रीसायकल बिन खाली करें?"
                    : "हमेशा के लिए हटाएं?"}
                </h3>
                <p className="text-xs text-[#7D7C76]">
                  {confirmAction === "restore"
                    ? `क्या आप चयनित ${selectedIds.size} प्रश्नों को वापस लाइव प्रश्न बैंक में रीस्टोर करना चाहते हैं?`
                    : confirmAction === "empty_all"
                    ? `सावधानी: यह रीसायकल बिन के सभी ${recycleBinQuestions.length} प्रश्नों को हमेशा के लिए नष्ट कर देगा। यह क्रिया वापस नहीं ली जा सकेगी।`
                    : `सावधानी: चयनित ${selectedIds.size} प्रश्न डेटाबेस से स्थायी रूप से डिलीट हो जाएंगे।`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                disabled={isProcessing}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 bg-[#F1EFEA] hover:bg-[#E8E5DF] text-[#4A4A46] text-xs font-semibold rounded-xl cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                disabled={isProcessing}
                onClick={() => {
                  if (confirmAction === "restore") handleRestoreSelected();
                  else if (confirmAction === "empty_all") handleEmptyRecycleBin();
                  else handlePermanentDeleteSelected();
                }}
                className={`px-4 py-2 text-white text-xs font-bold rounded-xl transition-ui flex items-center gap-2 cursor-pointer ${
 confirmAction === "restore"
 ? "bg-[#0E5A46] hover:bg-[#1F8A68]"
 : "bg-[#B8422B] hover:bg-[#B8422B]"
 }`}
              >
                {isProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {confirmAction === "restore" ? "पुष्टि करें व रीस्टोर करें" : "पुष्टि करें व हटाएं"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionRecycleBinModal;
