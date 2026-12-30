import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  RefreshCw,
  Clock,
  User,
  BookOpen,
  Edit3,
  Check,
  ChevronDown,
  Trash2,
  ExternalLink,
  MessageSquare,
  Plus,
  Minus,
  Save,
  Bell,
  History,
  ShieldCheck,
  HelpCircle,
  Sparkles,
  ArrowRight,
  Send,
  Loader2,
} from "lucide-react";
import { Question, Subject, Chapter, UserQuestionsStore } from "../../types";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  QuestionReport,
  ObjectionStatus,
  ObjectionAuditEntry,
  getStoredReports,
  fetchAllQuestionReports,
  subscribeToQuestionReports,
  saveStoredReports,
  updateReportStatus,
  deleteReport,
  fetchAuthoritativeQuestion,
  notifyStudentOnObjectionAction,
  ISSUE_TYPE_LABELS,
  STATUS_LABELS,
  REPORT_EVENT_NAME,
} from "../../utils/questionReportService";
import {
  editQuestionInStore,
  saveUserQuestionsStore,
  loadUserQuestionsStore,
  getCombinedQuestions,
} from "../../utils/questionsStorage";
import { triggerAdminToast, triggerDatabaseSavedToast } from "../../utils/adminToast";
import { loadUserProfile } from "../../utils/userProfileStorage";
import { ParsedQuestion } from "../ParsedQuestion";
import { QuestionTable } from "../QuestionTable";
import {
  isTableSameAsMatchTable,
  isTruncatedMatchQuestion,
  resolveMatchTable,
  ResolvedMatchTable,
} from "../../utils/tableUtils";

export type { QuestionReport };

interface QuestionReportDeskProps {
  questions?: Question[];
  subjects?: Subject[];
  chapters?: Chapter[];
  questionsStore?: UserQuestionsStore;
  onUpdateQuestion?: (updatedQuestion: Question) => void;
  onStoreUpdated?: (updatedStore: UserQuestionsStore) => void;
}

export const QuestionReportDesk: React.FC<QuestionReportDeskProps> = ({
  questions = [],
  subjects = [],
  chapters = [],
  questionsStore,
  onUpdateQuestion,
  onStoreUpdated,
}) => {
  const [reports, setReports] = React.useState<QuestionReport[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [filterStatus, setFilterStatus] = React.useState<"all" | ObjectionStatus>("all");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [filterIssueType, setFilterIssueType] = React.useState<string>("all");

  // Full Question Editor Modal State
  const [editingReport, setEditingReport] = React.useState<QuestionReport | null>(null);
  const [isLoadingQuestion, setIsLoadingQuestion] = React.useState(false);

  // Editable question fields
  const [qText, setQText] = React.useState<string>("");
  const [qOptions, setQOptions] = React.useState<string[]>(["", "", "", ""]);
  const [qCorrectIndex, setQCorrectIndex] = React.useState<number>(0);
  const [qExplanation, setQExplanation] = React.useState<string>("");
  const [qImportantFacts, setQImportantFacts] = React.useState<string>("");
  const [qSubjectId, setQSubjectId] = React.useState<string>("");
  const [qChapterId, setQChapterId] = React.useState<string>("");
  const [qTopicId, setQTopicId] = React.useState<string>("");
  const [qDifficulty, setQDifficulty] = React.useState<"easy" | "medium" | "hard">("medium");
  const [qMatchTable, setQMatchTable] = React.useState<ResolvedMatchTable | null>(null);

  // Objection resolution state
  const [targetStatus, setTargetStatus] = React.useState<ObjectionStatus>("resolved");
  const [adminNotes, setAdminNotes] = React.useState<string>("");
  const [notifyStudent, setNotifyStudent] = React.useState<boolean>(true);
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [originalQuestion, setOriginalQuestion] = React.useState<Question | null>(null);

  // Reject / Dismiss note dialog state
  const [quickActionReport, setQuickActionReport] = React.useState<{
    report: QuestionReport;
    action: "under_review" | "rejected" | "dismissed";
  } | null>(null);
  const [quickActionNote, setQuickActionNote] = React.useState<string>("");
  const [quickActionNotifyStudent, setQuickActionNotifyStudent] = React.useState<boolean>(true);
  const [isQuickActionProcessing, setIsQuickActionProcessing] = React.useState<boolean>(false);
  const openEditorReqRef = React.useRef(0);

  // Load reports from Supabase Cloud with Realtime listener
  const fetchReports = async () => {
    setLoading(true);
    try {
      const loaded = await fetchAllQuestionReports();
      setReports(loaded);
    } catch (e) {
      console.warn("Using local report buffer", e);
      setReports(getStoredReports());
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchReports();
    const unsubscribe = subscribeToQuestionReports((freshReports) => {
      setReports(freshReports);
      setLoading(false);
    });

    const handleReportLiveEvent = () => {
      fetchReports();
    };

    window.addEventListener(REPORT_EVENT_NAME, handleReportLiveEvent);
    return () => {
      unsubscribe();
      window.removeEventListener(REPORT_EVENT_NAME, handleReportLiveEvent);
    };
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (quickActionReport) setQuickActionReport(null);
        else if (editingReport) {
          setEditingReport(null);
          setOriginalQuestion(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickActionReport, editingReport]);

  // Quick Status Transition (e.g. Mark Under Review, Reject, Dismiss)
  const handleExecuteQuickAction = async () => {
    if (!quickActionReport) return;
    const { report, action } = quickActionReport;
    setIsQuickActionProcessing(true);

    try {
      const adminEmail = loadUserProfile()?.email || "Admin";
      const ok = await updateReportStatus(report.id, action, quickActionNote.trim() || undefined, {
        actor: adminEmail,
        notifyStudent: quickActionNotifyStudent,
      });

      if (!ok) {
        triggerAdminToast("क्लाउड में स्थिति अपडेट असफल रही। कृपया पुनः प्रयास करें।", "error");
        return;
      }

      // Update in local state
      setReports((prev) =>
        prev.map((r) =>
          r.id === report.id
            ? {
                ...r,
                status: action,
                adminNotes: quickActionNote.trim() || r.adminNotes,
              }
            : r
        )
      );

      triggerAdminToast(
        action === "under_review"
          ? "आपत्ति की समीक्षा शुरू की गई (Under Review)"
          : action === "rejected"
          ? "आपत्ति अस्वीकार कर दी गई (Rejected)"
          : "आपत्ति खारिज कर दी गई (Dismissed)",
        "info"
      );

      setQuickActionReport(null);
      setQuickActionNote("");
      setQuickActionNotifyStudent(true);
    } catch (err: any) {
      triggerAdminToast(`कार्यवाही असफल: ${err?.message || "अज्ञात"}`, "error");
    } finally {
      setIsQuickActionProcessing(false);
    }
  };

  const [pendingDeleteReportId, setPendingDeleteReportId] = React.useState<string | null>(null);

  const handleDeleteReport = (reportId: string) => {
    setPendingDeleteReportId(reportId);
  };

  const confirmDeleteReport = async () => {
    if (!pendingDeleteReportId) return;
    try {
      const ok = await deleteReport(pendingDeleteReportId);
      if (!ok) {
        triggerAdminToast("आपत्ति रिकॉर्ड हटाने में त्रुटि (Cloud delete failed)।", "error");
        return;
      }
      setReports((prev) => prev.filter((r) => r.id !== pendingDeleteReportId));
      setPendingDeleteReportId(null);
      triggerAdminToast("आपत्ति रिकॉर्ड हटा दिया गया।", "info");
    } catch (err: any) {
      triggerAdminToast(`हटाने में त्रुटि: ${err?.message || "अज्ञात"}`, "error");
    }
  };

  // Open Full Question Editor with Real Question Data Binding
  const handleOpenEditor = async (report: QuestionReport) => {
    const reqId = ++openEditorReqRef.current;
    setEditingReport(report);
    setIsLoadingQuestion(true);
    setTargetStatus(report.status === "pending" || report.status === "under_review" ? "resolved" : report.status);
    setAdminNotes(report.adminNotes || "");
    setNotifyStudent(true);

    try {
      // 1. Fetch real authoritative question
      const targetQ = await fetchAuthoritativeQuestion(report.questionId, report, questions);
      if (reqId !== openEditorReqRef.current) return;

      setOriginalQuestion(targetQ);
      setQText(targetQ.text || report.questionText || "");
      const loadedOpts =
        Array.isArray(targetQ.options) && targetQ.options.length >= 2
          ? [...targetQ.options]
          : Array.isArray(report.optionsSnapshot) && report.optionsSnapshot.length >= 2
          ? [...report.optionsSnapshot]
          : ["विकल्प A", "विकल्प B", "विकल्प C", "विकल्प D"];

      setQOptions(loadedOpts);
      setQCorrectIndex(
        typeof targetQ.correctIndex === "number" && targetQ.correctIndex >= 0 && targetQ.correctIndex < loadedOpts.length
          ? targetQ.correctIndex
          : typeof report.correctIndexSnapshot === "number"
          ? report.correctIndexSnapshot
          : 0
      );
      setQExplanation(targetQ.explanation || report.explanationSnapshot || "");
      setQImportantFacts(targetQ.importantFact || (targetQ as any).importantFacts || report.importantFactSnapshot || "");
      setQSubjectId(targetQ.subjectId || report.subjectIdSnapshot || "");
      setQChapterId(targetQ.chapterId || report.chapterIdSnapshot || "");
      setQTopicId(targetQ.topicId || report.topicIdSnapshot || "");
      setQDifficulty(targetQ.difficulty || report.difficultySnapshot || "medium");
      setQMatchTable(
        resolveMatchTable(targetQ) ||
          (report.matchTableSnapshot ? resolveMatchTable({ matchTable: report.matchTableSnapshot }) : null)
      );
    } catch (err: any) {
      if (reqId !== openEditorReqRef.current) return;
      triggerAdminToast("प्रश्न लोड करने में त्रुटि", "error");
    } finally {
      if (reqId === openEditorReqRef.current) {
        setIsLoadingQuestion(false);
      }
    }
  };

  // Option operations
  const handleOptionChange = (index: number, val: string) => {
    setQOptions((prev) => {
      const next = [...prev];
      next[index] = val;
      return next;
    });
  };

  const handleAddOption = () => {
    if (qOptions.length >= 6) return;
    setQOptions((prev) => [...prev, `विकल्प ${String.fromCharCode(65 + prev.length)}`]);
  };

  const handleRemoveOption = (index: number) => {
    if (qOptions.length <= 2) return;
    const removingCorrect = index === qCorrectIndex;
    setQOptions((prev) => prev.filter((_, idx) => idx !== index));
    if (removingCorrect) {
      setQCorrectIndex(0);
      triggerAdminToast("सही उत्तर विकल्प हटाया गया — कृपया सही उत्तर पुनः चुनें।", "warning");
    } else if (qCorrectIndex > index) {
      setQCorrectIndex((prev) => prev - 1);
    }
  };

  // Save changes & synchronize with cloud + local store
  const handleSaveQuestionAndResolve = async () => {
    if (!editingReport) return;
    if (!qText.trim()) {
      triggerAdminToast("कृपया प्रश्न का विवरण दर्ज करें।", "error");
      return;
    }
    if (qOptions.some((opt) => !opt.trim())) {
      triggerAdminToast("कोई भी विकल्प खाली नहीं होना चाहिए।", "error");
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const adminEmail = loadUserProfile()?.email || "Super Admin";

      const cleanedMatch =
        qMatchTable && qMatchTable.rows.some((r) => r.left.trim() || r.right.trim())
          ? {
              leftTitle: qMatchTable.leftTitle.trim() || "सूची-I",
              rightTitle: qMatchTable.rightTitle.trim() || "सूची-II",
              rows: qMatchTable.rows
                .map((r) => ({ left: r.left.trim(), right: r.right.trim() }))
                .filter((r) => r.left || r.right),
            }
          : undefined;
      const existingTable = originalQuestion?.table || originalQuestion?.tableData;

      const updatedQuestion: Question = {
        ...(originalQuestion || { id: editingReport.questionId }),
        id: editingReport.questionId,
        text: qText.trim(),
        options: qOptions.map((o) => o.trim()),
        correctIndex: qCorrectIndex,
        explanation: qExplanation.trim(),
        importantFact: qImportantFacts.trim() || undefined,
        subjectId: qSubjectId || undefined,
        chapterId: qChapterId || "",
        topicId: qTopicId || "",
        difficulty: qDifficulty,
        matchTable: cleanedMatch,
        matchData: cleanedMatch
          ? { listI: cleanedMatch.rows.map((r) => r.left), listII: cleanedMatch.rows.map((r) => r.right) }
          : undefined,
        ...(existingTable ? { table: existingTable, tableData: existingTable } : {}),
        ...(cleanedMatch ? { questionType: originalQuestion?.questionType || "match_following" } : {}),
        updatedAt: nowIso,
      };

      // 1. Update in authoritative store
      const currentStore = questionsStore || loadUserQuestionsStore();
      const updatedStore = editQuestionInStore(currentStore, updatedQuestion);
      saveUserQuestionsStore(updatedStore);

      if (onStoreUpdated) {
        onStoreUpdated(updatedStore);
      }
      if (onUpdateQuestion) {
        onUpdateQuestion(updatedQuestion);
      }

      // 2. Update report status, audit entry, and notify student (single notification inside updateReportStatus)
      const ok = await updateReportStatus(editingReport.id, targetStatus, adminNotes.trim() || undefined, {
        actor: adminEmail,
        notifyStudent,
        updatedQuestion,
      });

      if (!ok) {
        triggerAdminToast("प्रश्न अपडेट हुआ, लेकिन आपत्ति स्थिति क्लाउड में सेव नहीं हो सकी।", "error");
        return;
      }

      // 3. Update local state
      setReports((prev) =>
        prev.map((r) =>
          r.id === editingReport.id
            ? {
                ...r,
                status: targetStatus,
                adminNotes: adminNotes.trim() || r.adminNotes,
                resolvedAt: targetStatus === "resolved" ? nowIso : r.resolvedAt,
              }
            : r
        )
      );

      triggerAdminToast("प्रश्न सफलतापूर्वक अपडेट व आपत्ति का समाधान हो गया!", "success");
      setEditingReport(null);
      setOriginalQuestion(null);
    } catch (err: any) {
      triggerAdminToast(`सुरक्षित करने में त्रुटि: ${err?.message || "अज्ञात"}`, "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered reports
  const filteredReports = React.useMemo(() => {
    return reports.filter((r) => {
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      if (filterIssueType !== "all" && r.issueType !== filterIssueType) return false;
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase().trim();
        return (
          (r.questionText && r.questionText.toLowerCase().includes(term)) ||
          (r.studentComment && r.studentComment.toLowerCase().includes(term)) ||
          (r.studentName && r.studentName.toLowerCase().includes(term)) ||
          (r.questionId && r.questionId.toLowerCase().includes(term))
        );
      }
      return true;
    });
  }, [reports, filterStatus, filterIssueType, searchTerm]);

  const pendingCount = reports.filter((r) => r.status === "pending").length;
  const underReviewCount = reports.filter((r) => r.status === "under_review").length;
  const resolvedCount = reports.filter((r) => r.status === "resolved").length;

  return (
    <div className="space-y-4">
      {/* Minimalist Header */}
      <div className="bg-white border-[0.75px] border-[#E8E5DF] rounded-[20px] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EAF2EF] text-[#0E5A46] flex items-center justify-center shrink-0">
            <HelpCircle className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-black text-[#111110] tracking-tight truncate">
                Doubt Desk
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FBF2E1] text-[#9E6312] shrink-0">
                {pendingCount} Pending
              </span>
              {underReviewCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#EAF2EF] text-[#0E5A46] shrink-0">
                  {underReviewCount} Review
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#7D7C76] truncate">
              Student question reports, review aur fixes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchReports}
          aria-label="Refresh reports"
          className="h-9 px-3 rounded-xl text-xs font-bold bg-[#F1EFEA] border-[0.75px] border-[#E8E5DF] text-[#4A4A46] hover:border-[#0E5A46] flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#0E5A46]" : ""}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Arranged Filter & Search Toolbar */}
      <div className="bg-white p-3 rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#AAA8A1] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="admin-question-reports-search"
              name="admin-question-reports-search"
              type="text"
              aria-label="Search question reports by text, ID, or student"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search question, ID, student..."
              className="w-full pl-9 pr-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-none focus:ring-2 focus:ring-[#0E5A46]"
            />
          </div>

          <select
            value={filterIssueType}
            onChange={(e) => setFilterIssueType(e.target.value)}
            aria-label="Filter by issue type"
            className="px-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-bold text-[#4A4A46] focus:outline-none cursor-pointer"
          >
            <option value="all">All Issues</option>
            {Object.entries(ISSUE_TYPE_LABELS).map(([key, val]) => (
              <option key={key} value={key}>
                {val.en}
              </option>
            ))}
          </select>
        </div>

        {/* 6-Column Segmented Status Filter */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-[#F1EFEA] rounded-xl">
          {(
            [
              { id: "all", label: "All" },
              { id: "pending", label: "Pending" },
              { id: "under_review", label: "Review" },
              { id: "resolved", label: "Solved" },
              { id: "rejected", label: "Rejected" },
              { id: "dismissed", label: "Dismissed" },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setFilterStatus(st.id)}
              className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-ui cursor-pointer truncate ${
 filterStatus === st.id
 ? "bg-[#111110] text-white"
 : "text-[#4A4A46] hover:text-[#111110]"
 }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Reports List */}
      {filteredReports.length === 0 ? (
        <div className="bg-white rounded-[20px] border-[0.75px] border-[#E8E5DF] p-10 text-center text-[#AAA8A1]">
          <CheckCircle2 className="w-10 h-10 mx-auto text-[#0E5A46] mb-2 opacity-70" />
          <h4 className="text-sm font-bold text-[#4A4A46]">
            No objections found
          </h4>
          <p className="text-xs text-[#AAA8A1] mt-1">
            {filterStatus === "pending"
              ? "All pending student objections have been resolved."
              : "No records match your current filter."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReports.map((report) => {
            const isPending = report.status === "pending";
            const isUnderReview = report.status === "under_review";
            const isResolved = report.status === "resolved";
            const isRejected = report.status === "rejected";

            return (
              <div
                key={report.id}
                className={`bg-white rounded-[20px] border p-4 transition-[border-color,background-color,box-shadow,transform] space-y-3 ${
 isPending
 ? "border-[#E8D5B0]"
 : "border-[#E8E5DF]"
 }`}
              >
                {/* Card Top Meta */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#F1EFEA]">
                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#F1EFEA] text-[#4A4A46]">
                      #{report.questionId.slice(0, 8)}
                    </span>

                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#EAF2EF] text-[#0E5A46]">
                      {ISSUE_TYPE_LABELS[report.issueType]?.en || report.issueType.replace("_", " ")}
                    </span>

                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
 isPending
 ? "bg-[#FBF2E1] text-[#9E6312]"
 : isUnderReview
 ? "bg-[#EAF2EF] text-[#0E5A46]"
 : isResolved
 ? "bg-[#EAF2EF] text-[#0E5A46]"
 : "bg-[#FCEEEB] text-[#B8422B]"
 }`}
                    >
                      {isPending
                        ? "Pending"
                        : isUnderReview
                        ? "Review"
                        : isResolved
                        ? "Solved"
                        : "Rejected"}
                    </span>
                  </div>

                  <span className="text-[10px] text-[#AAA8A1] flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(report.reportedAt).toLocaleDateString("en-IN")}
                  </span>
                </div>

                {/* Question Preview */}
                <p className="text-xs font-bold text-[#111110] line-clamp-2">
                  {report.questionText}
                </p>

                {/* Student Comment */}
                <div className="bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]/70 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#4A4A46] truncate">
                      {report.studentName || "Student"}
                    </span>
                    {report.subjectName && (
                      <span className="text-[10px] text-[#AAA8A1] truncate">
                        {report.subjectName}
                      </span>
                    )}
                  </div>
                  <p className="text-[#4A4A46]">
                    "{report.studentComment}"
                  </p>
                  {report.adminNotes && (
                    <p className="pt-1.5 border-t border-[#E8E5DF]/70 text-[11px] text-[#0E5A46] font-semibold">
                      Note: {report.adminNotes}
                    </p>
                  )}
                </div>

                {/* Card Footer Actions */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleOpenEditor(report)}
                    className="h-8 px-3 bg-[#111110] hover:bg-[#111110] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-ui cursor-pointer active:scale-95"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit &amp; Fix</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {isPending && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuickActionReport({
                            report,
                            action: "under_review",
                          })
                        }
                        className="h-8 px-2.5 bg-[#EAF2EF] text-[#0E5A46] rounded-xl text-[11px] font-bold cursor-pointer"
                      >
                        Review
                      </button>
                    )}

                    {!isResolved && !isRejected && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuickActionReport({
                            report,
                            action: "rejected",
                          })
                        }
                        aria-label="Reject objection"
                        title="Reject"
                        className="h-8 w-8 flex items-center justify-center text-[#AAA8A1] hover:text-[#B8422B] rounded-xl hover:bg-[#FCEEEB] transition-colors cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteReport(report.id)}
                      aria-label="Delete objection"
                      title="Delete"
                      className="h-8 w-8 flex items-center justify-center text-[#AAA8A1] hover:text-[#B8422B] rounded-xl hover:bg-[#FCEEEB] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Question Editor Page */}
      {editingReport && (
        <div className="admin-studio fixed inset-0 z-[180] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-hidden">
          <div className="bg-[#FAF9F7] w-full h-full flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-[22px] sm:px-6 lg:px-8 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] pb-4 border-b-[0.75px] border-[#E8E5DF] flex items-center justify-between gap-3 bg-[#FAF9F7] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[14px] bg-[#FBF2E1] text-[#9E6312] flex items-center justify-center shrink-0">
                  <Edit3 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="as-headline-sm text-[#111110] flex items-center gap-2 flex-wrap">
                    <span className="truncate">Full Question Editor &amp; Objection Resolution</span>
                    <span className="tabular-nums text-xs px-2.5 py-0.5 rounded-full bg-[#FBF2E1] text-[#9E6312] border-[0.75px] border-[#E8D5B0] shrink-0">
                      #{editingReport.questionId}
                    </span>
                  </h3>
                  <p className="as-body-sm text-[#7D7C76] truncate">
                    प्रश्न विवरण, सभी विकल्प, सही उत्तर, व्याख्या और महत्वपूर्ण तथ्य संशोधित करें।
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setEditingReport(null);
                  setOriginalQuestion(null);
                }}
                className="p-2 text-[#AAA8A1] hover:text-[#4A4A46] rounded-lg cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Form */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {isLoadingQuestion ? (
                <div className="py-16 text-center text-[#AAA8A1] flex flex-col items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin text-[#9E6312] mb-2" />
                  <p className="text-xs font-bold">
                    डेटाबेस और प्रश्न बैंक से मूल प्रश्न लोड हो रहा है...
                  </p>
                </div>
              ) : (
                <>
                  {/* Student reported issue box */}
                  <div className="bg-[#FBF2E1] border border-[#E8D5B0] rounded-[20px] p-4">
                    <div className="flex items-center justify-between text-xs font-bold text-[#9E6312] mb-1">
                      <span>छात्र की आपत्ति ({editingReport.studentName || "Student"}):</span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FBF2E1]">
                        {ISSUE_TYPE_LABELS[editingReport.issueType]?.hi}
                      </span>
                    </div>
                    <p className="text-xs text-[#9E6312] font-medium">
                      "{editingReport.studentComment}"
                    </p>
                  </div>

                  {/* Question Text */}
                  <div>
                    <label className="block text-xs font-bold text-[#4A4A46] mb-1.5">
                      प्रश्न विवरण (Question Text) *
                    </label>
                    <textarea
                      value={qText}
                      onChange={(e) => setQText(e.target.value)}
                      rows={6}
                      className="w-full min-h-[140px] resize-y p-3 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs sm:text-sm font-bold text-[#111110] leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-[#9E6312]"
                      placeholder="प्रश्न का पाठ दर्ज करें..."
                    />
                    {isTruncatedMatchQuestion({
                      ...(originalQuestion || {}),
                      text: qText,
                      matchTable: qMatchTable || undefined,
                      matchData: qMatchTable
                        ? {
                            listI: qMatchTable.rows.map((r) => r.left),
                            listII: qMatchTable.rows.map((r) => r.right),
                          }
                        : undefined,
                    }) && (
                      <div className="mt-2 p-2.5 rounded-xl bg-[#FCEEEB] border border-[#EBC8C0] text-[#B8422B] text-xs font-bold flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>सूची-I / सूची-II तालिका गायब या अधूरी है — कृपया नीचे Match Table Editor से सूची की पंक्तियाँ जोड़ें।</span>
                      </div>
                    )}

                    {/* Editable Match Table (सूची-I / सूची-II) */}
                    <div className="mt-3 p-3.5 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-[#4A4A46]">
                          Match Table (सूची-I / सूची-II)
                        </span>
                        {!qMatchTable ? (
                          <button
                            type="button"
                            onClick={() =>
                              setQMatchTable({
                                leftTitle: "सूची-I",
                                rightTitle: "सूची-II",
                                rows: [
                                  { left: "A. ", right: "i. " },
                                  { left: "B. ", right: "ii. " },
                                  { left: "C. ", right: "iii. " },
                                  { left: "D. ", right: "iv. " },
                                ],
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#EAF2EF] hover:bg-[#EAF2EF] text-[#0E5A46] text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>सूची-I / II तालिका जोड़ें</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setQMatchTable((prev) =>
                                  prev ? { ...prev, rows: [...prev.rows, { left: "", right: "" }] } : prev
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-[#EAF2EF] hover:bg-[#EAF2EF] text-[#0E5A46] text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              <span>पंक्ति जोड़ें</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setQMatchTable(null)}
                              className="px-2.5 py-1 rounded-lg bg-[#FCEEEB] hover:bg-[#FCEEEB] text-[#B8422B] text-xs font-bold cursor-pointer"
                            >
                              हटाएं
                            </button>
                          </div>
                        )}
                      </div>

                      {qMatchTable && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={qMatchTable.leftTitle}
                              onChange={(e) => setQMatchTable({ ...qMatchTable, leftTitle: e.target.value })}
                              placeholder="सूची-I"
                              className="px-2.5 py-1.5 rounded-lg bg-white border-[0.75px] border-[#E8E5DF] text-xs font-bold text-[#111110]"
                            />
                            <input
                              type="text"
                              value={qMatchTable.rightTitle}
                              onChange={(e) => setQMatchTable({ ...qMatchTable, rightTitle: e.target.value })}
                              placeholder="सूची-II"
                              className="px-2.5 py-1.5 rounded-lg bg-white border-[0.75px] border-[#E8E5DF] text-xs font-bold text-[#111110]"
                            />
                          </div>
                          {qMatchTable.rows.map((row, rIdx) => (
                            <div key={rIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={row.left}
                                onChange={(e) => {
                                  const next = [...qMatchTable.rows];
                                  next[rIdx] = { ...next[rIdx], left: e.target.value };
                                  setQMatchTable({ ...qMatchTable, rows: next });
                                }}
                                placeholder={`सूची-I पंक्ति ${rIdx + 1}`}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border-[0.75px] border-[#E8E5DF] text-xs text-[#111110]"
                              />
                              <input
                                type="text"
                                value={row.right}
                                onChange={(e) => {
                                  const next = [...qMatchTable.rows];
                                  next[rIdx] = { ...next[rIdx], right: e.target.value };
                                  setQMatchTable({ ...qMatchTable, rows: next });
                                }}
                                placeholder={`सूची-II पंक्ति ${rIdx + 1}`}
                                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border-[0.75px] border-[#E8E5DF] text-xs text-[#111110]"
                              />
                              {qMatchTable.rows.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setQMatchTable({
                                      ...qMatchTable,
                                      rows: qMatchTable.rows.filter((_, idx) => idx !== rIdx),
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-[#AAA8A1] hover:text-[#B8422B] cursor-pointer"
                                  title="पंक्ति हटाएं"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {(() => {
                      const rawTable = originalQuestion?.table || originalQuestion?.tableData;
                      const showTable = rawTable && !isTableSameAsMatchTable(rawTable, qMatchTable);
                      return showTable ? (
                        <div className="mt-2.5 p-3 rounded-xl bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF]">
                          <span className="text-[10px] font-bold uppercase text-[#7D7C76] block mb-1">
                            Attached Data Table
                          </span>
                          <QuestionTable table={rawTable} />
                        </div>
                      ) : null;
                    })()}

                    {/* Live Student View Preview */}
                    <div className="mt-3 p-3.5 rounded-xl bg-white border-[0.75px] border-[#E8E5DF]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#7D7C76] block mb-1.5">
                        छात्र पूर्वावलोकन (Live Student View)
                      </span>
                      <ParsedQuestion
                        text={qText}
                        question={{
                          ...(originalQuestion || {}),
                          text: qText,
                          options: qOptions,
                          correctIndex: qCorrectIndex,
                          matchTable: qMatchTable && qMatchTable.rows.length > 0 ? qMatchTable : undefined,
                          matchData:
                            qMatchTable && qMatchTable.rows.length > 0
                              ? {
                                  listI: qMatchTable.rows.map((r) => r.left),
                                  listII: qMatchTable.rows.map((r) => r.right),
                                }
                              : undefined,
                        }}
                        fontSizeClass="text-sm sm:text-base"
                      />
                    </div>
                  </div>

                  {/* Options Editor */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-[#4A4A46]">
                        विकल्प (Options) - सही उत्तर का चयन करें *
                      </label>
                      {qOptions.length < 6 && (
                        <button
                          type="button"
                          onClick={handleAddOption}
                          className="px-2.5 py-1 text-xs font-bold text-[#9E6312] hover:text-[#9E6312] flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>विकल्प जोड़ें</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {qOptions.map((opt, idx) => {
                        const isCorrect = qCorrectIndex === idx;
                        return (
                          <div
                            key={idx}
                            className={`flex items-center gap-2 p-2 rounded-xl border transition-ui ${
 isCorrect
 ? "border-[#0E5A46] bg-[#EAF2EF]/50"
 : "border-[#E8E5DF] bg-[#FAF9F7]/50"
 }`}
                          >
                            <label className="flex items-center gap-2 cursor-pointer pl-1">
                              <input
                                type="radio"
                                name="correctOptionIdx"
                                checked={isCorrect}
                                onChange={() => setQCorrectIndex(idx)}
                                className="w-4 h-4 text-[#0E5A46] focus:ring-[#0E5A46] cursor-pointer"
                              />
                              <span
                                className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center ${
 isCorrect
 ? "bg-[#0E5A46] text-white"
 : "bg-[#E8E5DF] text-[#4A4A46]"
 }`}
                              >
                                {String.fromCharCode(65 + idx)}
                              </span>
                            </label>

                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => handleOptionChange(idx, e.target.value)}
                              placeholder={`विकल्प ${String.fromCharCode(65 + idx)} दर्ज करें...`}
                              className="flex-1 px-3 py-1.5 bg-white border-[0.75px] border-[#E8E5DF] rounded-lg text-xs font-medium text-[#111110] focus:outline-hidden focus:ring-1 focus:ring-[#0E5A46]"
                            />

                            {qOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(idx)}
                                className="p-1.5 text-[#AAA8A1] hover:text-[#B8422B] cursor-pointer rounded-lg hover:bg-[#F1EFEA]"
                                title="विकल्प हटाएं"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Explanation and Important Facts */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        विस्तृत व्याख्या (Explanation)
                      </label>
                      <textarea
                        value={qExplanation}
                        onChange={(e) => setQExplanation(e.target.value)}
                        rows={3}
                        className="w-full p-3 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#9E6312]"
                        placeholder="विस्तृत समाधान व व्याख्या दर्ज करें..."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        महत्वपूर्ण तथ्य (Important Facts)
                      </label>
                      <textarea
                        value={qImportantFacts}
                        onChange={(e) => setQImportantFacts(e.target.value)}
                        rows={3}
                        className="w-full p-3 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#9E6312]"
                        placeholder="परीक्षा उपयोगी स्मरणीय तथ्य..."
                      />
                    </div>
                  </div>

                  {/* Hierarchy and Difficulty */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        विषय (Subject)
                      </label>
                      <select
                        value={qSubjectId}
                        onChange={(e) => {
                          setQSubjectId(e.target.value);
                          setQChapterId("");
                          setQTopicId("");
                        }}
                        className="w-full px-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110]"
                      >
                        <option value="">(अपरिवर्तित रखें)</option>
                        {subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {(sub as any).title || sub.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        अध्याय (Chapter)
                      </label>
                      <select
                        value={qChapterId}
                        onChange={(e) => {
                          setQChapterId(e.target.value);
                          setQTopicId("");
                        }}
                        className="w-full px-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110]"
                      >
                        <option value="">(अपरिवर्तित रखें)</option>
                        {(qSubjectId ? chapters.filter((ch) => ch.subjectId === qSubjectId) : chapters).map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.title || (ch as any).name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        टॉपिक (Topic)
                      </label>
                      <select
                        value={qTopicId}
                        onChange={(e) => setQTopicId(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110]"
                      >
                        <option value="">(अपरिवर्तित रखें)</option>
                        {(chapters.find((ch) => ch.id === qChapterId)?.topics || []).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        कठिनाई (Difficulty)
                      </label>
                      <select
                        value={qDifficulty}
                        onChange={(e) => setQDifficulty(e.target.value as any)}
                        className="w-full px-3 py-2 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110]"
                      >
                        <option value="easy">सरल (Easy)</option>
                        <option value="medium">मध्यम (Medium)</option>
                        <option value="hard">कठिन (Hard)</option>
                      </select>
                    </div>
                  </div>

                  {/* Resolution & Notification Controls */}
                  <div className="bg-[#FAF9F7] p-4 rounded-[20px] border-[0.75px] border-[#E8E5DF] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <label className="block text-xs font-bold text-[#4A4A46]">
                          आपत्ति की अंतिम स्थिति (Final Objection Status) *
                        </label>
                        <p className="text-[11px] text-[#7D7C76]">
                          सुधार सेव होने के बाद आपत्ति किस स्थिति में चिन्हित हो
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {(["resolved", "under_review", "rejected"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setTargetStatus(st)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-ui cursor-pointer ${
 targetStatus === st
 ? st === "resolved"
 ? "bg-[#0E5A46] text-white"
 : st === "under_review"
 ? "bg-[#111110] text-white"
 : "bg-[#B8422B] text-white"
 : "bg-white border-[0.75px] border-[#E8E5DF] text-[#4A4A46]"
 }`}
                          >
                            {st === "resolved"
                              ? "समाधान (Resolved)"
                              : st === "under_review"
                              ? "समीक्षाधीन"
                              : "अस्वीकार"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                        एडमिन रिज़ॉल्यूशन टिप्पणी (Admin Notes / Feedback to Student)
                      </label>
                      <input
                        type="text"
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        placeholder="उदा. प्रश्न का उत्तर संशोधित कर दिया गया है। आपत्ति दर्ज कराने हेतु धन्यवाद।"
                        className="w-full px-3 py-2 bg-white border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-hidden focus:ring-2 focus:ring-[#9E6312]"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs font-bold text-[#4A4A46] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={notifyStudent}
                        onChange={(e) => setNotifyStudent(e.target.checked)}
                        className="w-4 h-4 text-[#0E5A46] rounded focus:ring-[#0E5A46] cursor-pointer"
                      />
                      <Bell className="w-3.5 h-3.5 text-[#9E6312]" />
                      <span>छात्र को इन-ऐप नोटिफिकेशन भेजें (Send Notification to Reporter)</span>
                    </label>
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-[#F1EFEA] bg-[#FAF9F7]/50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setEditingReport(null);
                  setOriginalQuestion(null);
                }}
                className="px-4 py-2 text-xs font-bold text-[#7D7C76] hover:text-[#4A4A46] cursor-pointer"
              >
                रद्द करें (Cancel)
              </button>

              <button
                type="button"
                onClick={handleSaveQuestionAndResolve}
                disabled={isSaving || isLoadingQuestion}
                className="px-6 py-2.5 bg-[#111110] hover:bg-[#242422] text-white rounded-full text-xs font-semibold flex items-center gap-2 cursor-pointer active:scale-[0.98] transition-colors disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>प्रश्न अपडेट करें व आपत्ति का समाधान करें (Save & Resolve)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Action Note Full Page (e.g. Reject / Mark Under Review) */}
      {quickActionReport && (
        <div className="admin-studio fixed inset-0 z-[190] flex flex-col w-full h-[100dvh] bg-[#FAF9F7] overflow-y-auto px-[22px] sm:px-6 lg:px-8 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">
          <div className="mx-auto my-auto bg-[#FFFFFF] max-w-xl w-full rounded-[24px] border-[0.75px] border-[#E8E5DF] p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div
                className={`p-2.5 rounded-xl ${
 quickActionReport.action === "under_review"
 ? "bg-[#EAF2EF] text-[#0E5A46]"
 : "bg-[#FCEEEB] text-[#B8422B]"
 }`}
              >
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-[#111110]">
                  {quickActionReport.action === "under_review"
                    ? "समीक्षाधीन मार्क करें (Mark Under Review)"
                    : "आपत्ति अस्वीकार करें (Reject Objection)"}
                </h4>
                <p className="text-xs text-[#7D7C76]">
                  {quickActionReport.action === "under_review"
                    ? "क्या आप इस आपत्ति को आंतरिक समीक्षा हेतु चिन्हित करना चाहते हैं?"
                    : "यदि प्रश्न और उत्तर कुंजी सही है, तो अस्वीकार करने का कारण दर्ज करें:"}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#4A4A46] mb-1">
                टिप्पणी / कारण (वैकल्पिक)
              </label>
              <textarea
                value={quickActionNote}
                onChange={(e) => setQuickActionNote(e.target.value)}
                rows={2}
                placeholder="उदा. NCERT पुस्तक के अनुसार प्रश्न व उत्तर कुंजी पूरी तरह सही है।"
                className="w-full p-2.5 bg-[#FAF9F7] border-[0.75px] border-[#E8E5DF] rounded-xl text-xs font-medium text-[#111110] focus:outline-hidden focus:ring-1 focus:ring-[#9E6312]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-bold text-[#4A4A46] cursor-pointer">
              <input
                type="checkbox"
                checked={quickActionNotifyStudent}
                onChange={(e) => setQuickActionNotifyStudent(e.target.checked)}
                className="w-4 h-4 text-[#0E5A46] rounded focus:ring-[#0E5A46] cursor-pointer"
              />
              <Bell className="w-3.5 h-3.5 text-[#9E6312]" />
              <span>छात्र को नोटिफिकेशन भेजें (Notify Reporting Student)</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickActionReport(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#7D7C76] hover:text-[#4A4A46] cursor-pointer"
              >
                रद्द करें
              </button>
              <button
                type="button"
                onClick={handleExecuteQuickAction}
                disabled={isQuickActionProcessing}
                className={`px-4 py-2 text-white text-xs font-bold rounded-xl transition-ui flex items-center gap-1.5 cursor-pointer ${
 quickActionReport.action === "under_review"
 ? "bg-[#111110] hover:bg-[#111110]"
 : "bg-[#B8422B] hover:bg-[#B8422B]"
 }`}
              >
                {isQuickActionProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>पुष्टि करें</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={!!pendingDeleteReportId}
        title="आपत्ति रिकॉर्ड हटाएं"
        message="क्या आप वाकई इस आपत्ति रिकॉर्ड को हटाना चाहते हैं?"
        onConfirm={confirmDeleteReport}
        onClose={() => setPendingDeleteReportId(null)}
      />
    </div>
  );
};

export default QuestionReportDesk;
